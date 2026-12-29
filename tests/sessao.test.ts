import { randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";

const pote = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [...pote].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string) => void (value ? pote.set(name, value) : pote.delete(name)),
  }),
}));
vi.mock("next/navigation", () => ({ redirect: (para: string) => { throw new Error(`redirect ${para}`); } }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { codigoTotp } from "../scripts/local/emulador-supabase.mjs";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { supabaseAdmin } from "@/lib/supabase/servidor";
import { confirmarMfa, entrar, sair } from "@/features/sessao/actions";
import { ativarMfa, criarUsuario, desativarMfa, desativarUsuario, gerarSegredoMfa, resetarSenha } from "@/features/usuarios/actions";

const senha = "senha-de-teste-1";
let email: string;

function form(campos: Record<string, string>) {
  const f = new FormData();
  Object.entries(campos).forEach(([k, v]) => f.set(k, v));
  return f;
}

beforeEach(async () => {
  pote.clear();
  await prisma.$executeRawUnsafe("TRUNCATE users, clientes, limites_uso CASCADE");
  email = `admin-${randomUUID()}@teste.local`;
  const { data, error } = await supabaseAdmin().auth.admin.createUser({ email, password: senha, email_confirm: true });
  if (error) throw error;
  await prisma.user.create({ data: { id: data.user.id, email, name: "Admin", role: "ADMIN" } });
});

it("entra com a senha certa e recusa a errada", async () => {
  expect((await entrar({ email, senha: "errada" })).success).toBe(false);
  expect(await auth()).toBeNull();
  expect(await entrar({ email: email.toUpperCase(), senha })).toEqual({ success: true });
  expect((await auth())?.user).toMatchObject({ email, role: "ADMIN" });
});

it("bloqueia depois de 5 tentativas, até com a senha certa", async () => {
  for (let i = 0; i < 5; i++) await entrar({ email, senha: "errada" });
  expect((await entrar({ email, senha })).error).toContain("Muitas tentativas");
});

it("desativar a conta corta a sessão aberta e impede nova entrada", async () => {
  await entrar({ email, senha });
  await prisma.user.updateMany({ data: { active: false } });
  expect(await auth()).toBeNull();
  pote.clear();
  expect((await entrar({ email, senha })).success).toBe(false);
  expect(pote.size).toBe(0);
});

it("mudar o perfil vale na hora", async () => {
  await entrar({ email, senha });
  await prisma.user.updateMany({ data: { role: "VISUALIZADOR" } });
  expect((await auth())?.user.role).toBe("VISUALIZADOR");
});

it("conta criada direto no Supabase, sem usuário no sistema, não entra", async () => {
  const outro = `solto-${randomUUID()}@teste.local`;
  await supabaseAdmin().auth.admin.createUser({ email: outro, password: senha, email_confirm: true });
  expect((await entrar({ email: outro, senha })).success).toBe(false);
  expect(await auth()).toBeNull();
});

it("token adulterado não vale", async () => {
  await entrar({ email, senha });
  for (const [nome, valor] of pote) {
    const sessao = JSON.parse(Buffer.from(valor.replace("base64-", ""), "base64url").toString());
    const [cab, dados, ass] = sessao.access_token.split(".");
    const claims = JSON.parse(Buffer.from(dados, "base64url").toString());
    claims.aal = "aal2";
    sessao.access_token = [cab, Buffer.from(JSON.stringify(claims)).toString("base64url"), ass].join(".");
    pote.set(nome, `base64-${Buffer.from(JSON.stringify(sessao)).toString("base64url")}`);
  }
  expect(await auth()).toBeNull();
});

it("com segundo fator, só a senha não basta", async () => {
  await entrar({ email, senha });
  const inicio = await gerarSegredoMfa();
  if (!inicio.success) throw new Error(inicio.error);
  expect((await ativarMfa(inicio.data.factorId, "000000")).success).toBe(false);
  expect((await ativarMfa(inicio.data.factorId, codigoTotp(inicio.data.secret))).success).toBe(true);
  expect(await auth()).not.toBeNull();

  pote.clear();
  expect(await entrar({ email, senha })).toEqual({ success: false, mfa: true });
  expect(await auth()).toBeNull();
  expect((await confirmarMfa("000000")).success).toBe(false);
  expect(await confirmarMfa(codigoTotp(inicio.data.secret))).toEqual({ success: true });
  expect(await auth()).not.toBeNull();

  expect((await desativarMfa(codigoTotp(inicio.data.secret))).success).toBe(true);
  pote.clear();
  expect(await entrar({ email, senha })).toEqual({ success: true });
});

it("sair encerra a sessão", async () => {
  await entrar({ email, senha });
  await expect(sair()).rejects.toThrow("redirect /login");
  expect(await auth()).toBeNull();
});

it("admin cria usuário, redefine a senha e desativa", async () => {
  await entrar({ email, senha });
  const novo = `novo-${randomUUID()}@teste.local`;
  expect((await criarUsuario(form({ name: "Novo", email: novo, password: "curta", role: "COLABORADOR" }))).success).toBe(false);
  const criado = await criarUsuario(form({ name: "Novo", email: novo, password: senha, role: "COLABORADOR" }));
  expect(criado.success).toBe(true);
  const userId = String(criado.data!.userId);
  expect((await resetarSenha(form({ userId, newPassword: "outra-senha-22" }))).success).toBe(true);

  const doAdmin = new Map(pote);
  pote.clear();
  expect((await entrar({ email: novo, senha })).success).toBe(false);
  expect((await entrar({ email: novo, senha: "outra-senha-22" })).success).toBe(true);

  pote.clear();
  doAdmin.forEach((v, k) => pote.set(k, v));
  expect((await desativarUsuario(userId, [])).success).toBe(true);
  pote.clear();
  expect((await entrar({ email: novo, senha: "outra-senha-22" })).success).toBe(false);
});
