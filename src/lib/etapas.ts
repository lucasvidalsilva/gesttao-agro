import type { Etapa } from "@prisma/client";

/**
 * O admin escolhe nome, cor e ordem. O tipo diz o que a etapa pede ao receber um projeto
 * e se ela é final. Toda regra depende do tipo, nunca do nome.
 */
export const TIPOS_ETAPA = {
  INICIAL: "Começo do projeto",
  COMUM: "Não pede nada",
  ANALISE: "Pede a data de envio para análise",
  PENDENCIA: "Pede os dados da pendência e gera aviso",
  LIBERACAO: "Pede valor do projeto e comissão",
  PAGAMENTO: "Pede a data do pagamento e finaliza",
  ENCERRAMENTO: "Pede o motivo e finaliza",
} as const;

export type TipoEtapa = keyof typeof TIPOS_ETAPA;

/** Existe sempre uma de cada: uma no começo e outra no fim do quadro. */
export const TIPOS_FIXOS: string[] = ["INICIAL", "ENCERRAMENTO"];
export const TIPOS_EDITAVEIS = ["COMUM", "ANALISE", "PENDENCIA", "LIBERACAO", "PAGAMENTO"] as const;

export const TIPOS_FINAIS: string[] = ["PAGAMENTO", "ENCERRAMENTO"];
export const ehFinal = (tipo: string) => TIPOS_FINAIS.includes(tipo);

/** Projeto em aberto precisa sempre de responsável ativo. */
export const PROJETO_EM_ABERTO = { etapa: { tipo: { notIn: TIPOS_FINAIS } } };

export const MOTIVOS_ENCERRAMENTO = {
  NEGADO: "Negado",
  DESISTENCIA: "Desistência do cliente",
  OUTRO: "Outro motivo",
} as const;

export function nomeDoMotivo(motivo: string): string {
  return MOTIVOS_ENCERRAMENTO[motivo as keyof typeof MOTIVOS_ENCERRAMENTO] ?? motivo;
}

/** Devolve por que a mudança não pode ser feita, ou null se pode. Usada na tela e no servidor. */
export function impedimento(
  de: Pick<Etapa, "id" | "nome" | "tipo">,
  para: Pick<Etapa, "id" | "nome" | "tipo">
): string | null {
  if (de.id === para.id) return `O projeto já está em "${para.nome}"`;
  if (ehFinal(de.tipo)) {
    return `"${de.nome}" é uma etapa final. Para reabrir, o administrador desfaz a última mudança.`;
  }
  if (para.tipo === "INICIAL") return `Um projeto em andamento não volta para "${para.nome}"`;
  return null;
}

type Cor = { nome: string; fundo: string; texto: string; borda: string; ponto: string; contador: string };

export const CORES: Record<string, Cor> = {
  cinza: { nome: "Cinza", fundo: "bg-gray-50", texto: "text-gray-700", borda: "border-gray-300", ponto: "bg-gray-400", contador: "bg-gray-200 text-gray-700" },
  azul: { nome: "Azul", fundo: "bg-blue-50", texto: "text-blue-700", borda: "border-blue-300", ponto: "bg-blue-500", contador: "bg-blue-100 text-blue-700" },
  roxo: { nome: "Roxo", fundo: "bg-purple-50", texto: "text-purple-700", borda: "border-purple-300", ponto: "bg-purple-500", contador: "bg-purple-100 text-purple-700" },
  amarelo: { nome: "Amarelo", fundo: "bg-amber-50", texto: "text-amber-700", borda: "border-amber-300", ponto: "bg-amber-500", contador: "bg-amber-100 text-amber-700" },
  laranja: { nome: "Laranja", fundo: "bg-orange-50", texto: "text-orange-700", borda: "border-orange-300", ponto: "bg-orange-500", contador: "bg-orange-100 text-orange-700" },
  verde: { nome: "Verde", fundo: "bg-green-50", texto: "text-green-700", borda: "border-green-300", ponto: "bg-green-500", contador: "bg-green-100 text-green-700" },
  esmeralda: { nome: "Esmeralda", fundo: "bg-emerald-50", texto: "text-emerald-700", borda: "border-emerald-300", ponto: "bg-emerald-500", contador: "bg-emerald-100 text-emerald-700" },
  vermelho: { nome: "Vermelho", fundo: "bg-red-50", texto: "text-red-700", borda: "border-red-300", ponto: "bg-red-500", contador: "bg-red-100 text-red-700" },
};

export const corDaEtapa = (cor: string): Cor => CORES[cor] ?? CORES.cinza;
