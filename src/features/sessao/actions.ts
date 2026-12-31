"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { dentroDoLimite } from "@/lib/rate-limit";
import { supabaseDaSessao } from "@/lib/supabase/servidor";

type Resultado = { success: boolean; mfa?: boolean; error?: string };

const credenciais = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  senha: z.string().min(1).max(200),
});
const codigoMfa = z.string().regex(/^\d{6}$/);

const INVALIDO = "E-mail ou senha não conferem. Confira os dois ou peça uma senha nova ao administrador.";
const MUITAS = "Muitas tentativas. Aguarde um minuto e tente de novo.";

async function registrarEntrada(userId: string, nome: string) {
  await prisma.historicoEvento.create({
    data: { tipo: "AUTENTICACAO", descricao: `Entrada no sistema por ${nome}`, userId },
  });
}

export async function entrar(entrada: { email: string; senha: string }): Promise<Resultado> {
  const dados = credenciais.safeParse(entrada);
  if (!dados.success) return { success: false, error: INVALIDO };

  const { email, senha } = dados.data;
  if (!(await dentroDoLimite(`login:${email}`, { janelaMs: 60_000, maximo: 5 }))) {
    return { success: false, error: MUITAS };
  }

  const supabase = await supabaseDaSessao();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: senha });
  if (error || !data.user) return { success: false, error: INVALIDO };

  const usuario = await prisma.user.findUnique({ where: { id: data.user.id } });
  if (!usuario?.active) {
    await supabase.auth.signOut({ scope: "local" });
    return { success: false, error: INVALIDO };
  }

  // Sessão parcial: auth() só aceita depois do código.
  if (usuario.mfaAtivo) return { success: false, mfa: true };

  await registrarEntrada(usuario.id, usuario.name);
  return { success: true };
}

export async function confirmarMfa(codigo: string): Promise<Resultado> {
  const code = codigoMfa.safeParse(codigo);
  if (!code.success) return { success: false, error: "O código não confere. Use o que está aparecendo agora no aplicativo." };

  const supabase = await supabaseDaSessao();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims.sub;
  if (!id) return { success: false, error: "Sua sessão expirou. Entre de novo." };
  if (!(await dentroDoLimite(`mfa:${id}`, { janelaMs: 60_000, maximo: 5 }))) {
    return { success: false, error: MUITAS };
  }

  const { data: fatores } = await supabase.auth.mfa.listFactors();
  const fator = fatores?.totp[0];
  if (!fator) return { success: false, error: "Segundo fator não encontrado. Fale com o administrador." };

  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: fator.id, code: code.data });
  if (error) return { success: false, error: "O código não confere. Use o que está aparecendo agora no aplicativo." };

  const usuario = await prisma.user.findUnique({ where: { id } });
  if (!usuario?.active) return { success: false, error: INVALIDO };

  await registrarEntrada(usuario.id, usuario.name);
  return { success: true };
}

export async function sair(): Promise<void> {
  const session = await auth();
  if (session) {
    await prisma.historicoEvento.create({
      data: {
        tipo: "AUTENTICACAO",
        descricao: `Saída do sistema por ${session.user.name}`,
        userId: session.user.id,
      },
    });
  }
  const supabase = await supabaseDaSessao();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
