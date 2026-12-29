import { z } from "zod";

export const SENHA_MINIMA = 10;

export const criarProjetoSchema = z.object({
  nome: z
    .string()
    .min(3, "Nome do projeto deve ter no mínimo 3 caracteres")
    .max(200, "Nome do projeto deve ter no máximo 200 caracteres"),
  clienteId: z.string().min(1, "Selecione um cliente"),
  dataInicio: z.string().min(1, "Data de início é obrigatória"),
});

const dia = (mensagem: string) => z.iso.date(mensagem);
const valorProjeto = z.coerce.number("Valor do projeto é obrigatório").positive("Valor deve ser positivo");
const comissao = z.coerce.number("Comissão é obrigatória").min(0, "Comissão não pode ser negativa");

/** O que cada tipo de etapa pede ao receber um projeto. */
export const camposDaEtapa = {
  ANALISE: z.object({ dataEnvioAnalise: dia("Data de envio para análise é obrigatória") }),
  PENDENCIA: z.object({
    dataResposta: dia("Data da resposta é obrigatória"),
    dataOcorrencia: dia("Data da ocorrência é obrigatória"),
    observacao: z
      .string("Descreva a pendência")
      .trim()
      .min(5, "Observação deve ter no mínimo 5 caracteres")
      .max(2000, "Observação deve ter no máximo 2000 caracteres"),
  }),
  LIBERACAO: z.object({ valorProjeto, comissao }),
  PAGAMENTO: z.object({
    dataPagamento: dia("Data de pagamento é obrigatória"),
    confirmacao: z.literal("true", "Confirme o pagamento"),
  }),
  ENCERRAMENTO: z
    .object({
      motivoEncerramento: z.enum(["NEGADO", "DESISTENCIA", "OUTRO"], "Escolha o motivo"),
      detalheEncerramento: z.string().trim().max(2000, "O detalhe pode ter até 2000 caracteres").optional(),
    })
    .refine((d) => d.motivoEncerramento !== "OUTRO" || (d.detalheEncerramento?.length ?? 0) >= 5, "Explique o motivo do encerramento"),
};

/** Projeto que chega ao pagamento sem passar pela liberação ainda precisa dos valores. */
export const pagamentoComValores = camposDaEtapa.PAGAMENTO.extend({ valorProjeto, comissao });

export const reordenarSchema = z
  .array(z.object({ id: z.string().min(1), posicao: z.number().int().min(0) }))
  .min(1)
  .max(1000);

export const criarClienteSchema = z.object({
  nome: z
    .string()
    .min(3, "Nome deve ter no mínimo 3 caracteres")
    .max(200, "Nome deve ter no máximo 200 caracteres"),
  cpfCnpj: z.string().regex(/^(\d{11}|\d{14})$/, "CPF/CNPJ inválido"),
  telefone: z.string().optional(),
  email: z.string().email("E-mail inválido").optional().or(z.literal("")),
  dataNascimento: z.string().optional(),
  observacoes: z.string().max(2000).optional(),
});

export const atualizarClienteSchema = criarClienteSchema.partial().extend({
  id: z.string().min(1),
});

export const criarUsuarioSchema = z.object({
  name: z
    .string()
    .min(3, "Nome deve ter no mínimo 3 caracteres")
    .max(100, "Nome deve ter no máximo 100 caracteres"),
  email: z.string().trim().toLowerCase().email("E-mail inválido"),
  password: z
    .string()
    .min(SENHA_MINIMA, `Senha deve ter no mínimo ${SENHA_MINIMA} caracteres`)
    .max(100, "Senha deve ter no máximo 100 caracteres"),
  role: z.enum(["ADMIN", "COLABORADOR", "VISUALIZADOR"], {
    message: "Perfil inválido",
  }),
});

export const resetarSenhaSchema = z.object({
  userId: z.uuid(),
  newPassword: z
    .string()
    .min(SENHA_MINIMA, `Nova senha deve ter no mínimo ${SENHA_MINIMA} caracteres`)
    .max(100, "Nova senha deve ter no máximo 100 caracteres"),
});

export const distribuicaoSchema = z.object({
  userId: z.uuid(),
  destinos: z.array(z.object({ projetoId: z.string().min(1), responsavelId: z.uuid() })).max(5000),
});

export type Distribuicao = z.infer<typeof distribuicaoSchema>["destinos"];

export type CriarProjetoInput = z.infer<typeof criarProjetoSchema>;
export type CriarClienteInput = z.infer<typeof criarClienteSchema>;
export type AtualizarClienteInput = z.infer<typeof atualizarClienteSchema>;
export type CriarUsuarioInput = z.infer<typeof criarUsuarioSchema>;
export type ResetarSenhaInput = z.infer<typeof resetarSenhaSchema>;
