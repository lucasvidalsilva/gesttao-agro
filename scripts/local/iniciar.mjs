/** npm run local: sistema completo na máquina, com dados fictícios. */
import { spawn } from "node:child_process";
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

const { PrismaClient } = await import("@prisma/client");
const { PrismaPg } = await import("@prisma/adapter-pg");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: amb.env.DATABASE_URL }) });

const arquivoSenha = join(pasta, "senha.txt");
if (!existsSync(arquivoSenha)) writeFileSync(arquivoSenha, randomBytes(9).toString("base64url"));
const senha = readFileSync(arquivoSenha, "utf8");

const pessoas = [
  ["admin@teste.local", "Admin Teste", "ADMIN"],
  ["ana@teste.local", "Ana Exemplo", "COLABORADOR"],
  ["beto@teste.local", "Beto Exemplo", "COLABORADOR"],
];
const supabase = createClient(amb.env.SUPABASE_URL, amb.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const vazio = (await prisma.user.count()) === 0;
for (const [email, name, role] of pessoas) {
  const existente = await prisma.user.findUnique({ where: { email } });
  const id = existente?.id ?? randomUUID();
  // O emulador guarda contas só na memória: recriar com o mesmo id a cada início.
  const { error } = await supabase.auth.admin.createUser({ id, email, password: senha, email_confirm: true });
  if (error) throw error;
  if (!existente) await prisma.user.create({ data: { id, email, name, role } });
  else await prisma.user.update({ where: { id }, data: { mfaAtivo: false } });
}
if (vazio) {
  const donos = await prisma.user.findMany({ where: { role: "COLABORADOR" }, orderBy: { name: "asc" } });
  const etapas = ["INICIAL", "EM_ANALISE", "COM_PENDENCIA", "LIBERADO", "PAGO"];
  for (let i = 0; i < 10; i++) {
    const dono = donos[i % 2].id;
    await prisma.cliente.create({
      data: {
        nome: `Produtor Exemplo ${i + 1}`, cpfCnpj: String(10000000000 + i), telefone: "62900000000",
        projetos: { create: { nome: `Custeio exemplo ${i + 1}`, etapaId: etapas[i % 5], dataInicio: new Date(), responsavelId: dono, criadorId: dono, posicao: i } },
      },
    });
  }
  await prisma.tipoDocumento.create({ data: { nome: "Documento pessoal", obrigatorio: true } });
}
await prisma.$disconnect();

console.log(`\nSistema local: http://localhost:${porta}\nContas: ${pessoas.map((p) => p[0]).join(", ")}\nSenha das três: ver .local/senha.txt\n`);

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
