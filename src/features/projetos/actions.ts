"use server";

import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { podeEscrever, projetosVisiveis } from "@/lib/permissoes";
import type { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { KanbanStatus, ProjetoCard, ProjetoComRelacoes } from "@/types";
import {
  criarProjetoSchema,
  transicaoAnaliseSchema,
  transicaoPendenciaSchema,
  transicaoLiberadoSchema,
  transicaoPagoSchema,
  reordenarSchema,
} from "./validations";
import {
  getStatusLabel, isTransicaoPermitida,
  CHECKLIST_DOCUMENTOS_PADRAO,
} from "@/lib/kanban-rules";

type ActionResult = {
  success: boolean;
  error?: string;
  data?: Record<string, unknown>;
};

export async function criarProjeto(formData: FormData): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: "Não autorizado" };
  }

  if (!podeEscrever(session.user)) {
    return { success: false, error: "Acesso negado: Perfil visualizador não possui permissão de escrita" };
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

    const maxPosicao = await tx.projeto.aggregate({
      where: { status: "INICIAL" },
      _max: { posicao: true },
    });

    return tx.projeto.create({
      data: {
        nome: parsed.data.nome,
        clienteId: parsed.data.clienteId,
        dataInicio: new Date(parsed.data.dataInicio),
        responsavelId: session.user.id,
        criadorId: session.user.id,
        posicao: (maxPosicao._max.posicao ?? -1) + 1,
        checklistItems: {
          create: CHECKLIST_DOCUMENTOS_PADRAO.map((doc, ordem) => ({ ...doc, ordem })),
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
    return { success: false, error: "Não autorizado" };
  }

  const tiposObrigatorios = await prisma.tipoDocumento.findMany({
    where: { ativo: true, obrigatorio: true },
  });
  const documentosCliente = await prisma.documentoUpload.findMany({
    where: { clienteId: parsed.data.clienteId },
    select: { tipoDocumentoId: true },
  });
  const enviadoIds = new Set(documentosCliente.map(d => d.tipoDocumentoId).filter(Boolean));
  const missingDocuments = tiposObrigatorios.filter(t => !enviadoIds.has(t.id));

  revalidatePath("/projetos");
  return { success: true, data: { projetoId: projeto.id, missingDocuments, clienteId: parsed.data.clienteId } };
}

export async function moverCard(
  projetoId: string,
  novoStatus: KanbanStatus,
  formData?: FormData
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: "Não autorizado" };
  }

  if (!podeEscrever(session.user)) {
    return { success: false, error: "Acesso negado: Perfil visualizador não possui permissão de escrita" };
  }

  const projeto = await prisma.projeto.findFirst({
    where: { AND: [{ id: projetoId }, projetosVisiveis(session.user)] },
  });

  if (!projeto) {
    return { success: false, error: "Projeto não encontrado" };
  }

  if (!isTransicaoPermitida(projeto.status as KanbanStatus, novoStatus)) {
    return {
      success: false,
      error: `Transição de "${projeto.status}" para "${novoStatus}" não é permitida`,
    };
  }

  const statusAnterior = projeto.status;
  const updateData: Record<string, unknown> = { status: novoStatus };
  let dadosTransicao: Record<string, unknown> = {};

  if (novoStatus === "EM_ANALISE" && statusAnterior === "INICIAL") {
    const raw = {
      projetoId,
      dataEnvioAnalise: formData?.get("dataEnvioAnalise") as string,
    };
    const parsed = transicaoAnaliseSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Dados inválidos",
      };
    }

    const tiposObrigatorios = await prisma.tipoDocumento.findMany({
      where: { ativo: true, obrigatorio: true },
    });
    const documentosCliente = await prisma.documentoUpload.findMany({
      where: { clienteId: projeto.clienteId },
      select: { tipoDocumentoId: true },
    });
    const enviadoIds = new Set(documentosCliente.map(d => d.tipoDocumentoId).filter(Boolean));
    const naoEnviados = tiposObrigatorios.filter(t => !enviadoIds.has(t.id));

    if (naoEnviados.length > 0) {
      return {
        success: false,
        error: `Documentos obrigatórios do cliente pendentes: ${naoEnviados.map((d) => d.nome).join(", ")}`,
      };
    }

    updateData.dataEnvioAnalise = new Date(parsed.data.dataEnvioAnalise);
    dadosTransicao = { dataEnvioAnalise: parsed.data.dataEnvioAnalise };
  }

  if (novoStatus === "COM_PENDENCIA") {
    const raw = {
      projetoId,
      dataResposta: formData?.get("dataResposta") as string,
      dataOcorrencia: formData?.get("dataOcorrencia") as string,
      observacao: formData?.get("observacao") as string,
    };
    const parsed = transicaoPendenciaSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Dados inválidos",
      };
    }
    updateData.dataResposta = new Date(parsed.data.dataResposta);
    updateData.dataOcorrencia = new Date(parsed.data.dataOcorrencia);
    updateData.observacao = parsed.data.observacao;
    dadosTransicao = {
      dataResposta: parsed.data.dataResposta,
      dataOcorrencia: parsed.data.dataOcorrencia,
      observacao: parsed.data.observacao,
    };
  }

  if (novoStatus === "LIBERADO") {
    const valorStr = formData?.get("valorProjeto") as string;
    const comissaoStr = formData?.get("comissao") as string;
    const raw = {
      projetoId,
      valorProjeto: valorStr ? parseFloat(valorStr) : undefined,
      comissao: comissaoStr ? parseFloat(comissaoStr) : undefined,
    };
    const parsed = transicaoLiberadoSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Dados inválidos",
      };
    }
    updateData.valorProjeto = parsed.data.valorProjeto;
    updateData.comissao = parsed.data.comissao;
    dadosTransicao = {
      valorProjeto: parsed.data.valorProjeto,
      comissao: parsed.data.comissao,
    };
  }

  if (novoStatus === "PAGO") {
    const raw = {
      projetoId,
      dataPagamento: formData?.get("dataPagamento") as string,
      confirmacao: formData?.get("confirmacao") === "true",
    };
    const parsed = transicaoPagoSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Dados inválidos",
      };
    }
    updateData.dataPagamento = new Date(parsed.data.dataPagamento);
    dadosTransicao = { dataPagamento: parsed.data.dataPagamento };
  }

  const maxPosicao = await prisma.projeto.aggregate({
    where: { status: novoStatus },
    _max: { posicao: true },
  });
  updateData.posicao = (maxPosicao._max.posicao ?? -1) + 1;

  await prisma.$transaction([
    prisma.projeto.update({
      where: { id: projetoId },
      data: updateData,
    }),
    prisma.transicaoKanban.create({
      data: {
        projetoId,
        statusAnterior,
        statusNovo: novoStatus,
        dados: JSON.stringify(dadosTransicao),
      },
    }),
    prisma.historicoEvento.create({
      data: {
        tipo: "MOVIMENTACAO",
        descricao: `Projeto movido de "${getStatusLabel(statusAnterior)}" para "${getStatusLabel(novoStatus)}"`,
        projetoId,
        userId: session.user.id,
        dados: JSON.stringify({ statusAnterior, statusNovo: novoStatus, ...dadosTransicao }),
      },
    }),
  ]);

  revalidatePath("/projetos");
  return { success: true };
}

export async function buscarProjetos(filtros?: {
  responsavelId?: string;
  status?: KanbanStatus;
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
  if (filtros?.status) {
    condicoes.push({ status: String(filtros.status) });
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
    },
    orderBy: { posicao: "asc" },
  });

  return projetos satisfies ProjetoCard[];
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
      responsavel: { select: { id: true, name: true, email: true } },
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
      transicoes: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  return projeto satisfies ProjetoComRelacoes | null;
}

export async function reordenarCards(
  updates: { id: string; posicao: number }[]
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: "Não autorizado" };
  }

  if (!podeEscrever(session.user)) {
    return { success: false, error: "Acesso negado: Perfil visualizador não possui permissão de escrita" };
  }

  const parsed = reordenarSchema.safeParse(updates);
  if (!parsed.success) {
    return { success: false, error: "Dados inválidos" };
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
