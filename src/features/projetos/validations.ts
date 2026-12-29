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

export const transicaoAnaliseSchema = z.object({
  projetoId: z.string().min(1, "Projeto é obrigatório"),
  dataEnvioAnalise: z.string().min(1, "Data de envio para análise é obrigatória"),
});

export const transicaoPendenciaSchema = z.object({
  projetoId: z.string().min(1, "Projeto é obrigatório"),
  dataResposta: z.string().min(1, "Data da resposta é obrigatória"),
  dataOcorrencia: z.string().min(1, "Data da ocorrência é obrigatória"),
  observacao: z
    .string()
    .min(5, "Observação deve ter no mínimo 5 caracteres")
    .max(2000, "Observação deve ter no máximo 2000 caracteres"),
});

export const transicaoLiberadoSchema = z.object({
  projetoId: z.string().min(1, "Projeto é obrigatório"),
  valorProjeto: z
    .number({ message: "Valor do projeto é obrigatório" })
    .positive("Valor deve ser positivo"),
  comissao: z
    .number({ message: "Comissão é obrigatória" })
    .min(0, "Comissão não pode ser negativa"),
});

export const transicaoPagoSchema = z.object({
  projetoId: z.string().min(1, "Projeto é obrigatório"),
  dataPagamento: z.string().min(1, "Data de pagamento é obrigatória"),
  confirmacao: z.literal(true, {
    message: "Confirme o recebimento da comissão",
  }),
});

export const reordenarSchema = z
  .array(z.object({ id: z.string().min(1), posicao: z.number().int().min(0) }))
  .min(1)
  .max(1000);

export const retornoAnaliseSchema = z.object({
  projetoId: z.string().min(1, "Projeto é obrigatório"),
});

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
export type TransicaoAnaliseInput = z.infer<typeof transicaoAnaliseSchema>;
export type TransicaoPendenciaInput = z.infer<typeof transicaoPendenciaSchema>;
export type TransicaoLiberadoInput = z.infer<typeof transicaoLiberadoSchema>;
export type TransicaoPagoInput = z.infer<typeof transicaoPagoSchema>;
export type CriarClienteInput = z.infer<typeof criarClienteSchema>;
export type AtualizarClienteInput = z.infer<typeof atualizarClienteSchema>;
export type CriarUsuarioInput = z.infer<typeof criarUsuarioSchema>;
export type ResetarSenhaInput = z.infer<typeof resetarSenhaSchema>;
