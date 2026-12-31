import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

export const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

export type Conta = { id: string; email: string; senha: string };

/** Uma conta por teste: nenhum depende do que o outro fez. */
export async function criarConta(role: "ADMIN" | "COLABORADOR" | "VISUALIZADOR", { guiaVisto = true } = {}): Promise<Conta> {
  const id = randomUUID();
  const email = `${id}@teste.local`;
  const senha = randomUUID();
  await prisma.user.create({ data: { id, email, name: "Maria Souza", role, guiaVistoEm: guiaVisto ? new Date() : null } });
  const { error } = await supabase.auth.admin.createUser({ id, email, password: senha, email_confirm: true });
  if (error) throw error;
  return { id, email, senha };
}

export async function entrar(page: Page, conta: Conta) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(conta.email);
  await page.getByLabel("Senha", { exact: true }).fill(conta.senha);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { name: "Projetos", level: 1 })).toBeVisible();
}

export const criarCliente = (nome = `Cliente ${randomUUID().slice(0, 6)}`) =>
  prisma.cliente.create({ data: { nome, cpfCnpj: String(Math.floor(Math.random() * 9e10) + 1e10) } });

export const criarProjeto = (conta: Conta, clienteId: string, etapaId = "INICIAL") =>
  prisma.projeto.create({
    data: { nome: `Projeto ${randomUUID().slice(0, 6)}`, clienteId, etapaId, responsavelId: conta.id, criadorId: conta.id, dataInicio: new Date() },
  });

export const pdf = (nome = "documento.pdf") => ({ name: nome, mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%fim") });

/** Escolhe a etapa no projeto aberto, como no celular. */
export async function mover(page: Page, projeto: string, etapa: string) {
  await page.getByRole("button", { name: projeto }).click();
  await page.getByLabel("Mover para").selectOption({ label: etapa });
  await page.getByRole("button", { name: "Mover", exact: true }).click();
}
