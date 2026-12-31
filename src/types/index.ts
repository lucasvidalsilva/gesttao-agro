import type { Etapa, Prisma } from "@prisma/client";

export enum Role {
  ADMIN = "ADMIN",
  COLABORADOR = "COLABORADOR",
  VISUALIZADOR = "VISUALIZADOR",
}

export enum TipoEvento {
  CRIACAO = "CRIACAO",
  MOVIMENTACAO = "MOVIMENTACAO",
  UPLOAD = "UPLOAD",
  DOWNLOAD = "DOWNLOAD",
  EXCLUSAO = "EXCLUSAO",
  AUTENTICACAO = "AUTENTICACAO",
  ALTERACAO = "ALTERACAO",
  OBSERVACAO = "OBSERVACAO",
}

export type DocumentoFaltando = { id: string; nome: string; descricao: string | null };

export type ProjetoCard = Prisma.ProjetoGetPayload<{
  include: {
    cliente: {
      select: {
        id: true;
        nome: true;
      };
    };
    responsavel: {
      select: {
        id: true;
        name: true;
        email: true;
      };
    };
  };
}> & { faltam: DocumentoFaltando[] };

export type ClienteComRelacoes = Prisma.ClienteGetPayload<{
  include: {
    projetos: {
      select: {
        id: true;
        nome: true;
        etapaId: true;
      };
    };
    documentos: true;
  };
}>;

export type HistoricoComUsuario = Prisma.HistoricoEventoGetPayload<{
  include: {
    user: {
      select: {
        name: true;
        email: true;
      };
    };
  };
}>;

export type KanbanColumn = Etapa & { projetos: ProjetoCard[] };
