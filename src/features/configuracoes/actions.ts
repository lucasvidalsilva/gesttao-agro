"use server";

import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { revalidatePath } from "next/cache";
import { semAcesso } from "@/lib/regra";

type ActionResult = {
  success: boolean;
  error?: string;
  data?: any;
};

export async function buscarTiposDocumento() {
  const session = await auth();
  if (!session?.user?.id) {
    return [];
  }
  
  return prisma.tipoDocumento.findMany({
    orderBy: { createdAt: "asc" }
  });
}

/** Sem id, cria. Com id, altera. Projetos já criados mantêm o checklist que tinham. */
export async function salvarTipoDocumento(formData: FormData, id?: string): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "ADMIN") {
    return { success: false, error: semAcesso(session) };
  }
  
  const nome = formData.get("nome") as string;
  const descricao = formData.get("descricao") as string;
  const obrigatorio = formData.get("obrigatorio") === "on" || formData.get("obrigatorio") === "true";
  
  if (!nome || nome.trim() === "") {
    return { success: false, error: "Dê um nome ao documento" };
  }

  const data = { nome: nome.trim(), descricao: descricao?.trim() || null, obrigatorio };
  const igual = (t: { nome: string }) => t.nome.toLocaleLowerCase("pt-BR") === data.nome.toLocaleLowerCase("pt-BR");
  const outros = await prisma.tipoDocumento.findMany({ where: id ? { id: { not: String(id) } } : {} });
  if (outros.some(igual)) return { success: false, error: `"${data.nome}" já está na lista` };

  if (id) {
    const { count } = await prisma.tipoDocumento.updateMany({ where: { id: String(id) }, data });
    if (count === 0) return { success: false, error: "Este documento não existe mais. Atualize a página." };
  } else {
    await prisma.tipoDocumento.create({ data });
  }

  revalidatePath("/configuracoes");
  return { success: true };
}

export async function alternarStatusTipoDocumento(id: string, ativo: boolean): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "ADMIN") {
    return { success: false, error: semAcesso(session) };
  }

  await prisma.tipoDocumento.update({
    where: { id },
    data: { ativo }
  });

  revalidatePath("/configuracoes");
  return { success: true };
}

export async function excluirTipoDocumento(id: string): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "ADMIN") {
    return { success: false, error: semAcesso(session) };
  }

  const hasDocuments = await prisma.documentoUpload.findFirst({
    where: { tipoDocumentoId: id }
  });

  if (hasDocuments) {
    return { success: false, error: "Já existem arquivos enviados com ele. Desative para tirar dos projetos novos sem perder o que foi enviado." };
  }

  await prisma.tipoDocumento.delete({
    where: { id }
  });

  revalidatePath("/configuracoes");
  return { success: true };
}
