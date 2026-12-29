"use server";

import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { clientesCompletos, ehAdmin, podeEscrever, projetosVisiveis } from "@/lib/permissoes";
import { revalidatePath } from "next/cache";
import { criarClienteSchema, atualizarClienteSchema } from "@/features/projetos/validations";

type ActionResult = {
  success: boolean;
  error?: string;
  data?: Record<string, unknown>;
};

export async function criarCliente(formData: FormData): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: "Não autorizado" };
  }

  if (!podeEscrever(session.user)) {
    return { success: false, error: "Acesso negado: Perfil visualizador não possui permissão de escrita" };
  }

  const raw = {
    nome: formData.get("nome") as string,
    cpfCnpj: (formData.get("cpfCnpj") as string)?.replace(/\D/g, ""),
    telefone: formData.get("telefone") as string,
    email: formData.get("email") as string,
    dataNascimento: formData.get("dataNascimento") as string,
    observacoes: formData.get("observacoes") as string,
  };

  const parsed = criarClienteSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Dados inválidos",
    };
  }

  const existente = await prisma.cliente.findUnique({
    where: { cpfCnpj: parsed.data.cpfCnpj },
  });

  if (existente) {
    return { success: false, error: "CPF/CNPJ já cadastrado. Procure o cliente na lista ou fale com o administrador." };
  }

  const cliente = await prisma.cliente.create({
    data: {
      nome: parsed.data.nome,
      cpfCnpj: parsed.data.cpfCnpj,
      telefone: parsed.data.telefone || null,
      email: parsed.data.email || null,
      dataNascimento: parsed.data.dataNascimento
        ? new Date(parsed.data.dataNascimento)
        : null,
      observacoes: parsed.data.observacoes || null,
    },
  });

  await prisma.historicoEvento.create({
    data: {
      tipo: "ALTERACAO",
      descricao: `Cliente "${cliente.nome}" cadastrado no sistema`,
      userId: session.user.id,
      dados: JSON.stringify({ clienteId: cliente.id, nome: cliente.nome }),
    },
  });

  revalidatePath("/clientes");
  return { success: true, data: { clienteId: cliente.id } };
}

export async function atualizarCliente(
  formData: FormData
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: "Não autorizado" };
  }

  if (!podeEscrever(session.user)) {
    return { success: false, error: "Acesso negado: Perfil visualizador não possui permissão de escrita" };
  }

  const id = formData.get("id") as string;
  const raw = {
    id,
    nome: formData.get("nome") as string,
    cpfCnpj: (formData.get("cpfCnpj") as string)?.replace(/\D/g, ""),
    telefone: formData.get("telefone") as string,
    email: formData.get("email") as string,
    dataNascimento: formData.get("dataNascimento") as string,
    observacoes: formData.get("observacoes") as string,
  };

  const parsed = atualizarClienteSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Dados inválidos",
    };
  }

  const permitido = await prisma.cliente.findFirst({
    where: { AND: [{ id: parsed.data.id }, clientesCompletos(session.user)] },
    select: { id: true },
  });
  if (!permitido) {
    return { success: false, error: "Cliente não encontrado" };
  }

  const existente = await prisma.cliente.findFirst({
    where: { cpfCnpj: parsed.data.cpfCnpj, NOT: { id } },
  });

  if (existente) {
    return { success: false, error: "CPF/CNPJ já cadastrado para outro cliente" };
  }

  const updatedCliente = await prisma.cliente.update({
    where: { id },
    data: {
      nome: parsed.data.nome,
      cpfCnpj: parsed.data.cpfCnpj,
      telefone: parsed.data.telefone || null,
      email: parsed.data.email || null,
      dataNascimento: parsed.data.dataNascimento
        ? new Date(parsed.data.dataNascimento)
        : null,
      observacoes: parsed.data.observacoes || null,
    },
  });

  await prisma.historicoEvento.create({
    data: {
      tipo: "ALTERACAO",
      descricao: `Cadastro do cliente "${updatedCliente.nome}" atualizado`,
      userId: session.user.id,
      dados: JSON.stringify({ clienteId: id, nome: updatedCliente.nome }),
    },
  });

  revalidatePath("/clientes");
  revalidatePath(`/clientes/${id}`);
  return { success: true };
}

/**
 * Nome e contato de todos os clientes. CPF/CNPJ e projetos só vêm preenchidos
 * para quem é responsável por algum projeto do cliente e para o admin.
 */
export async function buscarClientes() {
  const session = await auth();
  if (!session) return [];

  const visiveis = projetosVisiveis(session.user);
  const clientes = await prisma.cliente.findMany({
    select: {
      id: true,
      nome: true,
      telefone: true,
      email: true,
      cpfCnpj: true,
      projetos: { where: visiveis, select: { id: true, nome: true } },
    },
    orderBy: { nome: "asc" },
  });

  return clientes.map(({ cpfCnpj, ...cliente }) => {
    const completo = ehAdmin(session.user) || cliente.projetos.length > 0;
    return { ...cliente, completo, cpfCnpj: completo ? cpfCnpj : null };
  });
}

export async function buscarClienteDetalhe(clienteId: string) {
  const session = await auth();
  if (!session) return null;

  return prisma.cliente.findFirst({
    where: { AND: [{ id: clienteId }, clientesCompletos(session.user)] },
    include: {
      projetos: {
        where: projetosVisiveis(session.user),
        include: { responsavel: { select: { name: true } }, etapa: { select: { nome: true, cor: true } } },
        orderBy: { createdAt: "desc" },
      },
      // Documentos do cadastro do cliente. Os de projeto ficam no projeto.
      documentos: {
        select: { id: true, nomeOriginal: true, tamanho: true, tipo: true, createdAt: true, tipoDocumentoId: true },
        orderBy: { createdAt: "desc" },
      },
    },
  });
}

/** Lista para escolher o cliente de um projeto novo. Sem CPF/CNPJ. */
export async function buscarClientesSimples() {
  const session = await auth();
  if (!session) return [];

  return prisma.cliente.findMany({
    select: { id: true, nome: true, telefone: true },
    orderBy: { nome: "asc" },
  });
}
