"use server";

import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { ehAdmin, podeEscrever, projetosVisiveis } from "@/lib/permissoes";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import type { DocumentoFaltando, ProjetoCard } from "@/types";
import { camposDaEtapa, criarProjetoSchema, pagamentoComValores, reordenarSchema } from "./validations";
import { impedimento, nomeDoMotivo } from "@/lib/etapas";
import { falha, RegraDescumprida, SEM_SESSAO, SO_CONSULTA, semAcesso } from "@/lib/regra";

type ActionResult = {
  success: boolean;
  error?: string;
  data?: { projetoId?: string; faltam?: DocumentoFaltando[] };
};

export async function criarProjeto(formData: FormData): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: SEM_SESSAO };
  }

  if (!podeEscrever(session.user)) {
    return { success: false, error: SO_CONSULTA };
  }

  const raw = {
    nome: formData.get("nome") as string,
    clienteId: formData.get("clienteId") as string,
    dataInicio: formData.get("dataInicio") as string,
  };

  const parsed = criarProjetoSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Dados inválidos",
    };
  }

  const clienteExists = await prisma.cliente.findUnique({
    where: { id: parsed.data.clienteId },
  });

  if (!clienteExists) {
    return { success: false, error: "Cliente não encontrado" };
  }

  const projeto = await prisma.$transaction(async (tx) => {
    // Trava a conta: se ela estiver sendo desativada agora, espera e confere o resultado.
    // Sem isso, o projeto nasceria no nome de quem acabou de sair.
    const ativo = await tx.$queryRaw<unknown[]>`
      SELECT 1 FROM "users" WHERE "id" = ${session.user.id}::uuid AND "active" FOR SHARE`;
    if (ativo.length === 0) return null;

    const inicial = await tx.etapa.findFirstOrThrow({ where: { tipo: "INICIAL" } });
    const tipos = await tx.tipoDocumento.findMany({ where: { ativo: true }, orderBy: { createdAt: "asc" } });

    return tx.projeto.create({
      data: {
        nome: parsed.data.nome,
        clienteId: parsed.data.clienteId,
        dataInicio: new Date(parsed.data.dataInicio),
        responsavelId: session.user.id,
        criadorId: session.user.id,
        etapaId: inicial.id,
        posicao: await proximaPosicao(tx, inicial.id),
        checklistItems: {
          create: tipos.map(({ id, nome, descricao, obrigatorio }, ordem) => ({
            nome, descricao, obrigatorio, ordem, tipoDocumentoId: id,
          })),
        },
        historicos: {
          create: {
            tipo: "CRIACAO",
            descricao: `Projeto "${parsed.data.nome}" criado para o cliente ${clienteExists.nome}`,
            userId: session.user.id,
            dados: JSON.stringify({ clienteNome: clienteExists.nome, dataInicio: parsed.data.dataInicio }),
          },
        },
      },
    });
  });

  if (!projeto) {
    return { success: false, error: SEM_SESSAO };
  }

  const faltam = (await documentosFaltando(prisma, [projeto])).get(projeto.id);

  revalidatePath("/projetos");
  return { success: true, data: { projetoId: projeto.id, faltam } };
}

async function proximaPosicao(tx: Prisma.TransactionClient, etapaId: string) {
  const { _max } = await tx.projeto.aggregate({ where: { etapaId }, _max: { posicao: true } });
  return (_max.posicao ?? -1) + 1;
}

/** Obrigatórios que ainda não chegaram, nem pelo cadastro do cliente nem pelo checklist do projeto. */
async function documentosFaltando(tx: Prisma.TransactionClient, projetos: { id: string; clienteId: string }[]) {
  const tipos = await tx.tipoDocumento.findMany({
    where: { ativo: true, obrigatorio: true },
    select: { id: true, nome: true, descricao: true },
    orderBy: { createdAt: "asc" },
  });
  const enviados = await tx.documentoUpload.findMany({
    where: {
      tipoDocumentoId: { in: tipos.map((t) => t.id) },
      OR: [{ projetoId: { in: projetos.map((p) => p.id) } }, { clienteId: { in: projetos.map((p) => p.clienteId) } }],
    },
    select: { tipoDocumentoId: true, projetoId: true, clienteId: true },
  });
  const chegou = new Set(enviados.map((d) => `${d.projetoId ?? d.clienteId} ${d.tipoDocumentoId}`));
  return new Map(
    projetos.map((p) => [p.id, tipos.filter((t) => !chegou.has(`${p.id} ${t.id}`) && !chegou.has(`${p.clienteId} ${t.id}`))])
  );
}

/** Leva a lista para a tela abrir o envio em vez de só recusar. */
class FaltamDocumentos extends RegraDescumprida {
  constructor(readonly faltam: DocumentoFaltando[]) {
    super(`Antes de mudar de etapa, envie: ${faltam.map((d) => d.nome).join(", ")}`);
  }
}

export async function moverCard(projetoId: string, etapaId: string, formData?: FormData): Promise<ActionResult> {
  const session = await auth();
  if (!session) return { success: false, error: SEM_SESSAO };
  if (!podeEscrever(session.user)) {
    return { success: false, error: SO_CONSULTA };
  }

  try {
    await prisma.$transaction(async (tx) => {
      // Trava o projeto e a etapa de destino: duas mudanças simultâneas viram uma depois da outra,
      // e a etapa não pode ser excluída nem mudar de tipo no meio.
      await tx.$queryRaw`SELECT 1 FROM "projetos" WHERE "id" = ${String(projetoId)} FOR UPDATE`;
      const projeto = await tx.projeto.findFirst({
        where: { AND: [{ id: String(projetoId) }, projetosVisiveis(session.user)] },
        include: { etapa: true },
      });
      if (!projeto) throw new RegraDescumprida("Projeto não encontrado");

      await tx.$queryRaw`SELECT 1 FROM "etapas" WHERE "id" = ${String(etapaId)} FOR SHARE`;
      const destino = await tx.etapa.findUnique({ where: { id: String(etapaId) } });
      if (!destino) throw new RegraDescumprida("Esta etapa não existe mais. Atualize a página.");

      const motivo = impedimento(projeto.etapa, destino);
      if (motivo) throw new RegraDescumprida(motivo);

      if (projeto.etapa.tipo === "INICIAL" && destino.tipo !== "ENCERRAMENTO") {
        const faltam = (await documentosFaltando(tx, [projeto])).get(projeto.id)!;
        if (faltam.length > 0) throw new FaltamDocumentos(faltam);
      }

      const { dados, registro } = lerCampos(destino.tipo, projeto, formData);
      const anterior = Object.fromEntries(Object.keys(dados).map((k) => [k, projeto[k as keyof typeof projeto]]));

      await tx.projeto.update({
        where: { id: projeto.id },
        data: { ...dados, etapaId: destino.id, posicao: await proximaPosicao(tx, destino.id) },
      });
      await tx.transicaoKanban.create({
        data: {
          projetoId: projeto.id,
          etapaAnteriorId: projeto.etapaId,
          etapaNovaId: destino.id,
          dados: JSON.stringify(registro),
          anterior: JSON.stringify(anterior),
        },
      });
      const porque = "motivoEncerramento" in dados
        ? `. Motivo: ${nomeDoMotivo(String(dados.motivoEncerramento))}${dados.detalheEncerramento ? ` (${dados.detalheEncerramento})` : ""}`
        : "";
      await tx.historicoEvento.create({
        data: {
          tipo: "MOVIMENTACAO",
          descricao: `Projeto movido de "${projeto.etapa.nome}" para "${destino.nome}"${porque}`,
          projetoId: projeto.id,
          userId: session.user.id,
          dados: JSON.stringify({ de: projeto.etapaId, para: destino.id, ...registro }),
        },
      });
    });
  } catch (e) {
    return { ...falha(e, "mover projeto"), ...(e instanceof FaltamDocumentos && { data: { faltam: e.faltam } }) };
  }

  revalidatePath("/projetos");
  return { success: true };
}

/** Confere o formulário que a etapa pede e devolve o que muda no projeto. */
function lerCampos(tipo: string, projeto: { valorProjeto: number | null }, formData?: FormData) {
  if (!Object.hasOwn(camposDaEtapa, tipo)) return { dados: {} as Record<string, unknown>, registro: {} };
  const schema =
    tipo === "PAGAMENTO" && projeto.valorProjeto === null
      ? pagamentoComValores
      : camposDaEtapa[tipo as keyof typeof camposDaEtapa];

  // Campo vazio conta como ausente: Number("") seria 0.
  const campos = Object.fromEntries([...(formData?.entries() ?? [])].filter(([, v]) => v !== ""));
  const parsed = schema.safeParse(campos);
  if (!parsed.success) throw new RegraDescumprida(parsed.error.issues[0].message);

  const registro: Record<string, unknown> = { ...parsed.data };
  delete registro.confirmacao;
  const dados = Object.fromEntries(
    Object.entries(registro).map(([k, v]) => [k, k.startsWith("data") ? new Date(String(v)) : v])
  );
  if (tipo === "ENCERRAMENTO") dados.detalheEncerramento ??= null;
  return { dados: dados as Record<string, unknown>, registro };
}

/** A mudança que "desfazer" reverteria e para onde o projeto voltaria. */
async function ultimaMudanca(tx: Prisma.TransactionClient, projetoId: string) {
  const transicao = await tx.transicaoKanban.findFirst({
    where: { projetoId, desfeitaEm: null },
    orderBy: { createdAt: "desc" },
  });
  if (!transicao) return null;
  const anterior = await tx.etapa.findUnique({ where: { id: transicao.etapaAnteriorId } });
  // Etapa excluída depois da mudança: volta para o começo, senão um projeto finalizado ficaria preso.
  const destino = anterior ?? (await tx.etapa.findFirstOrThrow({ where: { tipo: "INICIAL" } }));
  return { transicao, destino, etapaExcluida: !anterior };
}

const podeAssumir: Prisma.UserWhereInput = { active: true, role: { in: ["ADMIN", "COLABORADOR"] } };

/**
 * Só o admin. Devolve o projeto à etapa anterior, com os valores que tinha.
 * Se o responsável já saiu, é preciso dizer quem assume.
 */
export async function desfazerMudanca(
  projetoId: string,
  transicaoId: string,
  novoResponsavelId?: string
): Promise<ActionResult> {
  const session = await auth();
  if (!session || !ehAdmin(session.user)) return { success: false, error: semAcesso(session) };

  try {
    await prisma.$transaction(async (tx) => {
      const id = String(projetoId);
      const antes = await tx.projeto.findUnique({ where: { id }, select: { responsavelId: true } });
      if (!antes) throw new RegraDescumprida("Projeto não encontrado");

      // Contas antes do projeto, na mesma ordem da saída de colaborador. Assim, ou a saída espera
      // e enxerga o projeto reaberto, ou o desfazer espera e enxerga a conta já desativada.
      const candidatos = [antes.responsavelId, ...(novoResponsavelId ? [String(novoResponsavelId)] : [])];
      await tx.$queryRaw`SELECT 1 FROM "users" WHERE "id" = ANY(${candidatos}::uuid[]) ORDER BY "id" FOR SHARE`;
      await tx.$queryRaw`SELECT 1 FROM "projetos" WHERE "id" = ${id} FOR UPDATE`;

      const projeto = await tx.projeto.findUniqueOrThrow({
        where: { id },
        include: { etapa: true, responsavel: { select: { name: true } } },
      });
      const ultima = await ultimaMudanca(tx, id);
      if (projeto.responsavelId !== antes.responsavelId || !ultima || ultima.transicao.id !== transicaoId) {
        throw new RegraDescumprida("O projeto mudou. Confira de novo antes de desfazer.");
      }

      const aptos = await tx.user.findMany({ where: { AND: [podeAssumir, { id: { in: candidatos } }] } });
      const dono = aptos.find((u) => u.id === projeto.responsavelId) ?? aptos.find((u) => u.id === novoResponsavelId);
      if (!dono) throw new RegraDescumprida("O responsável não está mais ativo. Escolha quem assume o projeto.");

      await tx.$queryRaw`SELECT 1 FROM "etapas" WHERE "id" = ${ultima.destino.id} FOR SHARE`;
      await tx.projeto.update({
        where: { id },
        data: {
          ...JSON.parse(ultima.transicao.anterior ?? "{}"),
          etapaId: ultima.destino.id,
          posicao: await proximaPosicao(tx, ultima.destino.id),
          responsavelId: dono.id,
        },
      });
      await tx.transicaoKanban.update({ where: { id: ultima.transicao.id }, data: { desfeitaEm: new Date() } });

      const trocou = dono.id !== projeto.responsavelId;
      await tx.historicoEvento.create({
        data: {
          tipo: "ALTERACAO",
          descricao:
            `Última mudança desfeita: voltou de "${projeto.etapa.nome}" para "${ultima.destino.nome}"` +
            (trocou ? `. Responsável alterado de ${projeto.responsavel.name} para ${dono.name}` : ""),
          projetoId: id,
          userId: session.user.id,
          dados: JSON.stringify({ transicaoId, de: projeto.etapaId, para: ultima.destino.id, responsavelId: dono.id }),
        },
      });
    });
  } catch (e) {
    return falha(e, "desfazer mudança");
  }

  revalidatePath("/projetos");
  return { success: true };
}

export async function buscarProjetos(filtros?: {
  responsavelId?: string;
  busca?: string;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    return [];
  }

  // A regra de acesso entra em AND: filtro do usuário só restringe, nunca amplia.
  const condicoes: Prisma.ProjetoWhereInput[] = [projetosVisiveis(session.user)];

  if (filtros?.responsavelId) {
    condicoes.push({ responsavelId: String(filtros.responsavelId) });
  }
  if (filtros?.busca) {
    const contains = String(filtros.busca);
    condicoes.push({
      OR: [
        { nome: { contains, mode: "insensitive" } },
        { cliente: { nome: { contains, mode: "insensitive" } } },
      ],
    });
  }

  const projetos = await prisma.projeto.findMany({
    where: { AND: condicoes },
    include: {
      cliente: { select: { id: true, nome: true } },
      responsavel: { select: { id: true, name: true, email: true } },
      etapa: { select: { tipo: true } },
    },
    orderBy: { posicao: "asc" },
  });

  // Só segura quem está no começo, então só esses precisam da conta.
  const faltam = await documentosFaltando(prisma, projetos.filter((p) => p.etapa.tipo === "INICIAL"));
  return projetos.map(({ etapa: _, ...p }): ProjetoCard => ({ ...p, faltam: faltam.get(p.id) ?? [] }));
}

export async function buscarProjetoDetalhe(projetoId: string) {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }

  const projeto = await prisma.projeto.findFirst({
    where: { AND: [{ id: projetoId }, projetosVisiveis(session.user)] },
    include: {
      cliente: true,
      etapa: true,
      responsavel: { select: { id: true, name: true, email: true, active: true } },
      criador: { select: { id: true, name: true, email: true } },
      checklistItems: {
        include: {
          documento: true,
        },
        orderBy: { ordem: "asc" },
      },
      documentos: {
        orderBy: { createdAt: "desc" },
      },
      historicos: {
        include: {
          user: { select: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!projeto) return null;

  // O que o cliente já entregou no cadastro vale no checklist, sem enviar de novo.
  const doCliente = await prisma.documentoUpload.findMany({
    where: { clienteId: projeto.clienteId, tipoDocumentoId: { not: null } },
    orderBy: { createdAt: "desc" },
  });
  for (const item of projeto.checklistItems) {
    item.documento ??= doCliente.find((d) => d.tipoDocumentoId === item.tipoDocumentoId) ?? null;
    item.enviado = !!item.documento;
  }

  if (!ehAdmin(session.user)) return { ...projeto, desfazer: null };

  const ultima = await ultimaMudanca(prisma, projeto.id);
  const desfazer = ultima && {
    transicaoId: ultima.transicao.id,
    para: ultima.destino.nome,
    etapaExcluida: ultima.etapaExcluida,
    // Só vem preenchido quando o responsável saiu e alguém precisa assumir.
    assumir: projeto.responsavel.active
      ? null
      : await prisma.user.findMany({ where: podeAssumir, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  };
  return { ...projeto, desfazer };
}

export async function reordenarCards(
  updates: { id: string; posicao: number }[]
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: SEM_SESSAO };
  }

  if (!podeEscrever(session.user)) {
    return { success: false, error: SO_CONSULTA };
  }

  const parsed = reordenarSchema.safeParse(updates);
  if (!parsed.success) {
    return { success: false, error: "Algo no pedido veio incompleto. Atualize a página e tente de novo." };
  }

  const ids = new Set(parsed.data.map((u) => u.id));
  const permitidos = await prisma.projeto.count({
    where: { AND: [{ id: { in: [...ids] } }, projetosVisiveis(session.user)] },
  });
  if (permitidos !== ids.size) {
    return { success: false, error: "Um ou mais projetos não estão sob sua responsabilidade" };
  }

  await prisma.$transaction(
    parsed.data.map((update) =>
      prisma.projeto.update({
        where: { id: update.id },
        data: { posicao: update.posicao },
      })
    )
  );

  revalidatePath("/projetos");
  return { success: true };
}
