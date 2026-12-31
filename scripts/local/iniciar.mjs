/** npm run local: sistema completo na máquina, com uma conta de administrador e o resto vazio. */
import { execFileSync, spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { subirAmbiente } from "./ambiente.mjs";

const pasta = resolve(import.meta.dirname, "../../.local");
mkdirSync(pasta, { recursive: true });
const porta = process.env.PORT ?? "3000";
const amb = await subirAmbiente({ pasta, portaBanco: 54329, portaSupabase: 54321 });
Object.assign(process.env, amb.env);

// Depois de uma atualização, o código que fala com o banco precisa ser refeito junto com as migrações.
execFileSync(process.execPath, [join(amb.raiz, "node_modules/prisma/build/index.js"), "generate"], { cwd: amb.raiz, stdio: "pipe" });

const { PrismaClient } = await import("@prisma/client");
const { PrismaPg } = await import("@prisma/adapter-pg");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: amb.env.DATABASE_URL }) });

const arquivoSenha = join(pasta, "senha.txt");
if (!existsSync(arquivoSenha)) writeFileSync(arquivoSenha, randomBytes(9).toString("base64url"));
const senha = readFileSync(arquivoSenha, "utf8");

const supabase = createClient(amb.env.SUPABASE_URL, amb.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
if ((await prisma.user.count({ where: { role: "ADMIN" } })) === 0) {
  await prisma.user.create({ data: { id: randomUUID(), email: "admin@teste.local", name: "Admin Teste", role: "ADMIN" } });
}
// O emulador guarda contas só na memória: recriar todas, com o mesmo id, a cada início.
const pessoas = await prisma.user.findMany({ orderBy: { createdAt: "asc" } });
for (const { id, email } of pessoas) {
  const { error } = await supabase.auth.admin.createUser({ id, email, password: senha, email_confirm: true });
  if (error) throw error;
}
await prisma.user.updateMany({ data: { mfaAtivo: false } });
await prisma.$disconnect();

console.log(`\nSistema local: http://localhost:${porta}\nContas: ${pessoas.map((p) => p.email).join(", ")}\nSenha de todas: ver .local/senha.txt\n`);

const next = spawn(process.execPath, [join(amb.raiz, "node_modules/next/dist/bin/next"), "dev", "-p", porta], { stdio: "inherit", env: process.env });
let encerrando = false;
async function encerrar() {
  if (encerrando) return;
  encerrando = true;
  next.kill();
  await amb.parar();
  process.exit(0);
}
next.on("exit", encerrar);
process.on("SIGINT", encerrar);
process.on("SIGTERM", encerrar);
