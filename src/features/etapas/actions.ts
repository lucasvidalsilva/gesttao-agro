"use server";

import type { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "@/auth";
import { CORES, ehFinal, TIPOS_EDITAVEIS, TIPOS_FIXOS } from "@/lib/etapas";
import { ehAdmin } from "@/lib/permissoes";
import { prisma } from "@/lib/prisma";
import { falha, RegraDescumprida, semAcesso } from "@/lib/regra";

type Resultado = { success: boolean; error?: string };

const LIMITE = 20;

const etapaSchema = z.object({
  id: z.string().min(1).optional(),
  nome: z.string().trim().min(2, "O nome precisa de pelo menos 2 letras").max(40, "O nome pode ter até 40 letras"),
  cor: z.string().refine((c) => Object.hasOwn(CORES, c), "Cor inválida"),
  // Ausente nas etapas fixas, que não mudam de tipo.
  tipo: z.enum(TIPOS_EDITAVEIS, { message: "Escolha o que a etapa pede" }).optional(),
});

export async function buscarEtapas() {
  if (!(await auth())) return [];
  return prisma.etapa.findMany({ orderBy: { ordem: "asc" } });
}

/** Trava a etapa: enquanto isso nenhum projeto entra nela. */
async function travar(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT 1 FROM "etapas" WHERE "id" = ${id} FOR UPDATE`;
  const etapa = await tx.etapa.findUnique({ where: { id }, include: { _count: { select: { projetos: true } } } });
  if (!etapa) throw new RegraDescumprida("Esta etapa não existe mais");
  return etapa;
}

async function comoAdmin(
  onde: string,
  fazer: (tx: Prisma.TransactionClient) => Promise<string>
): Promise<Resultado> {
  const session = await auth();
  if (!session || !ehAdmin(session.user)) return { success: false, error: semAcesso(session) };
  try {
    await prisma.$transaction(async (tx) => {
      // Uma edição de etapas por vez: ordem, limite e nome repetido dependem do conjunto.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('etapas'))`;
      const descricao = await fazer(tx);
      await tx.historicoEvento.create({ data: { tipo: "ALTERACAO", descricao, userId: session.user.id } });
    });
  } catch (e) {
    return falha(e, onde);
  }
  revalidatePath("/configuracoes");
  revalidatePath("/projetos");
  return { success: true };
}

export async function salvarEtapa(entrada: z.input<typeof etapaSchema>): Promise<Resultado> {
  const parsed = etapaSchema.safeParse(entrada);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0].message };
  const { id, nome, cor, tipo } = parsed.data;

  return comoAdmin("salvar etapa", async (tx) => {
    // Comparação aqui e não no banco: nem todo banco iguala "Á" e "á".
    const igual = (outro: string) => outro.toLocaleLowerCase("pt-BR") === nome.toLocaleLowerCase("pt-BR");
    const repetida = (await tx.etapa.findMany()).find((e) => e.id !== id && igual(e.nome));
    if (repetida) throw new RegraDescumprida(`Já existe uma etapa chamada "${repetida.nome}"`);

    if (!id) {
      if (!tipo) throw new RegraDescumprida("Escolha o que a etapa pede");
      if ((await tx.etapa.count()) >= LIMITE) throw new RegraDescumprida(`O quadro aceita até ${LIMITE} etapas`);
      const ultima = await tx.etapa.aggregate({ where: { tipo: { not: "ENCERRAMENTO" } }, _max: { ordem: true } });
      await tx.etapa.create({ data: { nome, cor, tipo, ordem: (ultima._max.ordem ?? 0) + 1 } });
      return `Etapa "${nome}" criada`;
    }

    const etapa = await travar(tx, id);
    const novoTipo = tipo ?? etapa.tipo;
    if (novoTipo !== etapa.tipo) {
      if (TIPOS_FIXOS.includes(etapa.tipo)) throw new RegraDescumprida("Esta etapa é fixa: só nome e cor mudam");
      // Mudar isso com projetos dentro reabriria ou finalizaria todos de uma vez.
      if (ehFinal(novoTipo) !== ehFinal(etapa.tipo) && etapa._count.projetos > 0) {
        throw new RegraDescumprida("Só dá para mudar se a etapa finaliza o projeto quando ela está vazia");
      }
    }
    await tx.etapa.update({ where: { id }, data: { nome, cor, tipo: novoTipo } });
    return nome === etapa.nome ? `Etapa "${nome}" alterada` : `Etapa "${etapa.nome}" renomeada para "${nome}"`;
  });
}

export async function excluirEtapa(id: string): Promise<Resultado> {
  return comoAdmin("excluir etapa", async (tx) => {
    const etapa = await travar(tx, String(id));
    if (TIPOS_FIXOS.includes(etapa.tipo)) throw new RegraDescumprida("Esta etapa é fixa e não pode ser excluída");
    const n = etapa._count.projetos;
    if (n > 0) {
      throw new RegraDescumprida(`"${etapa.nome}" ainda tem ${n} projeto${n > 1 ? "s" : ""}. Mova ${n > 1 ? "eles" : "ele"} para outra etapa e tente de novo.`);
    }
    await tx.etapa.delete({ where: { id: etapa.id } });
    return `Etapa "${etapa.nome}" excluída`;
  });
}

/** Recebe só as etapas do meio, na ordem nova. Começo e encerramento não saem do lugar. */
export async function reordenarEtapas(ids: string[]): Promise<Resultado> {
  const parsed = z.array(z.string()).max(LIMITE).safeParse(ids);
  if (!parsed.success) return { success: false, error: "Algo no pedido veio incompleto. Atualize a página e tente de novo." };

  return comoAdmin("reordenar etapas", async (tx) => {
    const meio = await tx.etapa.findMany({ where: { tipo: { notIn: TIPOS_FIXOS } }, select: { id: true } });
    const novos = new Set(parsed.data);
    if (novos.size !== parsed.data.length || novos.size !== meio.length || meio.some((e) => !novos.has(e.id))) {
      throw new RegraDescumprida("As etapas mudaram. Atualize a página e tente de novo.");
    }
    for (const [i, id] of parsed.data.entries()) {
      await tx.etapa.update({ where: { id }, data: { ordem: i + 1 } });
    }
    return "Ordem das etapas alterada";
  });
}
