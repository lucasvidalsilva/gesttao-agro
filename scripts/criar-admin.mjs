/**
 * Cria o primeiro administrador em um banco novo.
 * Uso: npm run admin:criar -- email@dominio "Nome da pessoa"
 * A senha é gerada e mostrada uma única vez.
 */
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { createClient } from "@supabase/supabase-js";

if (existsSync(".env")) process.loadEnvFile(".env");
const [emailBruto, name] = process.argv.slice(2);
const email = emailBruto?.trim().toLowerCase();
if (!email?.includes("@") || !name) {
  console.error('Uso: npm run admin:criar -- email@dominio "Nome da pessoa"');
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
try {
  if (await prisma.user.findFirst({ where: { role: "ADMIN" } })) {
    throw new Error("Já existe um administrador. Crie os outros pela tela de usuários.");
  }
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
  const password = randomBytes(15).toString("base64url");
  const { data, error } = await supabase.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  try {
    await prisma.user.create({ data: { id: data.user.id, email, name, role: "ADMIN" } });
  } catch (e) {
    await supabase.auth.admin.deleteUser(data.user.id);
    throw e;
  }
  console.log(`Administrador criado: ${email}\nSenha inicial (troque depois de entrar): ${password}`);
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
