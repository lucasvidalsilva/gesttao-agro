"use server";

import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { revalidatePath } from "next/cache";
import { supabaseAdmin, supabaseDaSessao } from "@/lib/supabase/servidor";
import { dentroDoLimite } from "@/lib/rate-limit";
import { criarUsuarioSchema, resetarSenhaSchema } from "@/features/projetos/validations";

type ActionResult = {
  success: boolean;
  error?: string;
  data?: Record<string, unknown>;
};

export async function criarUsuario(formData: FormData): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "ADMIN") {
    return { success: false, error: "Não autorizado" };
  }

  const raw = {
    name: formData.get("name") as string,
    email: formData.get("email") as string,
    password: formData.get("password") as string,
    role: formData.get("role") as string,
  };

  const parsed = criarUsuarioSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Dados inválidos",
    };
  }

  const existente = await prisma.user.findUnique({
    where: { email: parsed.data.email },
  });

  if (existente) {
    return { success: false, error: "E-mail já cadastrado" };
  }

  const admin = supabaseAdmin();
  const { data: conta, error } = await admin.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
  });
  if (error || !conta.user) {
    console.error("Falha ao criar conta:", error?.code);
    return { success: false, error: "Não foi possível criar a conta. Confira o e-mail e a senha." };
  }

  let usuario;
  try {
    usuario = await prisma.user.create({
      data: {
        id: conta.user.id,
        name: parsed.data.name,
        email: parsed.data.email,
        role: parsed.data.role,
      },
    });
  } catch (e) {
    console.error("Falha ao gravar usuário:", e);
    await admin.auth.admin.deleteUser(conta.user.id);
    return { success: false, error: "Não foi possível criar o usuário" };
  }

  await prisma.historicoEvento.create({
    data: {
      tipo: "ALTERACAO",
      descricao: `Novo colaborador "${usuario.name}" criado no sistema`,
      userId: session.user.id,
      dados: JSON.stringify({ userId: usuario.id, email: usuario.email, role: usuario.role }),
    },
  });

  revalidatePath("/usuarios");
  return { success: true, data: { userId: usuario.id } };
}

export async function resetarSenha(formData: FormData): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "ADMIN") {
    return { success: false, error: "Não autorizado" };
  }

  const raw = {
    userId: formData.get("userId") as string,
    newPassword: formData.get("newPassword") as string,
  };

  const parsed = resetarSenhaSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Dados inválidos",
    };
  }

  const user = await prisma.user.findUnique({
    where: { id: parsed.data.userId },
  });

  if (!user) {
    return { success: false, error: "Usuário não encontrado" };
  }

  const { error } = await supabaseAdmin().auth.admin.updateUserById(user.id, {
    password: parsed.data.newPassword,
  });
  if (error) {
    console.error("Falha ao redefinir senha:", error.code);
    return { success: false, error: "Não foi possível redefinir a senha" };
  }

  await prisma.historicoEvento.create({
    data: {
      tipo: "ALTERACAO",
      descricao: `Senha do colaborador "${user.name}" redefinida`,
      userId: session.user.id,
      dados: JSON.stringify({ userId: user.id, email: user.email }),
    },
  });

  revalidatePath("/usuarios");
  return { success: true };
}

export async function desativarUsuario(userId: string): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "ADMIN") {
    return { success: false, error: "Não autorizado" };
  }

  if (userId === session.user.id) {
    return { success: false, error: "Não é possível desativar sua própria conta" };
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    return { success: false, error: "Usuário não encontrado" };
  }

  const updatedUser = await prisma.user.update({
    where: { id: userId },
    data: { active: !user.active },
  });

  await prisma.historicoEvento.create({
    data: {
      tipo: "ALTERACAO",
      descricao: `Colaborador "${updatedUser.name}" ${updatedUser.active ? "ativado" : "desativado"} no sistema`,
      userId: session.user.id,
      dados: JSON.stringify({ userId: updatedUser.id, email: updatedUser.email, active: updatedUser.active }),
    },
  });

  revalidatePath("/usuarios");
  return { success: true };
}

export async function buscarUsuarios() {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "ADMIN") {
    return [];
  }

  const usuarios = await prisma.user.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      active: true,
      createdAt: true,
      _count: {
        select: { projetosResponsavel: true },
      },
    },
    orderBy: { name: "asc" },
  });

  return usuarios;
}

export async function buscarColaboradores() {
  const session = await auth();
  if (!session || session.user.role !== "ADMIN") {
    return [];
  }

  const colaboradores = await prisma.user.findMany({
    where: { active: true },
    select: { id: true, name: true, email: true, role: true },
    orderBy: { name: "asc" },
  });
  return colaboradores;
}

export async function obterStatusMfa() {
  const session = await auth();
  if (!session) return { enabled: false, email: "" };

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { mfaAtivo: true },
  });
  return { enabled: user?.mfaAtivo ?? false, email: session.user.email };
}

type SegredoMfa = { factorId: string; secret: string; qrCodeUrl: string };

export async function gerarSegredoMfa(): Promise<
  { success: true; data: SegredoMfa } | { success: false; error: string }
> {
  const session = await auth();
  if (!session || session.user.role !== "ADMIN") return { success: false, error: "Não autorizado" };

  const atual = await prisma.user.findUnique({ where: { id: session.user.id }, select: { mfaAtivo: true } });
  if (atual?.mfaAtivo) return { success: false, error: "O segundo fator já está ativo" };

  const { auth: conta } = await supabaseDaSessao();

  // Uma tentativa abandonada deixa um fator pendente, que impede criar outro.
  const { data: fatores } = await conta.mfa.listFactors();
  for (const fator of fatores?.all ?? []) {
    if (fator.status === "unverified") await conta.mfa.unenroll({ factorId: fator.id });
  }

  const { data, error } = await conta.mfa.enroll({ factorType: "totp", issuer: "Gestão Agro" });
  if (error) {
    console.error("Falha ao gerar segundo fator:", error.code);
    return { success: false, error: "Não foi possível iniciar a configuração" };
  }
  return {
    success: true,
    data: { factorId: data.id, secret: data.totp.secret, qrCodeUrl: data.totp.qr_code },
  };
}

async function conferirCodigo(userId: string, factorId: string, code: string): Promise<string | null> {
  if (!/^\d{6}$/.test(code)) return "Código de verificação inválido.";
  if (!(await dentroDoLimite(`mfa:${userId}`, { janelaMs: 60_000, maximo: 5 }))) {
    return "Muitas tentativas. Aguarde um minuto e tente de novo.";
  }
  const supabase = await supabaseDaSessao();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  return error ? "Código de verificação inválido." : null;
}

export async function ativarMfa(factorId: string, code: string): Promise<ActionResult> {
  const session = await auth();
  if (!session || session.user.role !== "ADMIN") return { success: false, error: "Não autorizado" };

  const erro = await conferirCodigo(session.user.id, factorId, code);
  if (erro) return { success: false, error: erro };

  await prisma.$transaction([
    prisma.user.update({ where: { id: session.user.id }, data: { mfaAtivo: true } }),
    prisma.historicoEvento.create({
      data: {
        tipo: "ALTERACAO",
        descricao: `Segundo fator ativado por "${session.user.name}"`,
        userId: session.user.id,
      },
    }),
  ]);
  return { success: true };
}

export async function desativarMfa(code: string): Promise<ActionResult> {
  const session = await auth();
  if (!session || session.user.role !== "ADMIN") return { success: false, error: "Não autorizado" };

  const supabase = await supabaseDaSessao();
  const { data: fatores } = await supabase.auth.mfa.listFactors();
  const fator = fatores?.totp[0];
  if (!fator) return { success: false, error: "O segundo fator não está ativo nesta conta." };

  const erro = await conferirCodigo(session.user.id, fator.id, code);
  if (erro) return { success: false, error: erro };

  const { error } = await (await supabaseDaSessao()).auth.mfa.unenroll({ factorId: fator.id });
  if (error) return { success: false, error: "Não foi possível desativar o segundo fator" };

  await prisma.$transaction([
    prisma.user.update({ where: { id: session.user.id }, data: { mfaAtivo: false } }),
    prisma.historicoEvento.create({
      data: {
        tipo: "ALTERACAO",
        descricao: `Segundo fator desativado por "${session.user.name}"`,
        userId: session.user.id,
      },
    }),
  ]);
  return { success: true };
}
