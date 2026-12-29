/** Sobe PostgreSQL e emulador do Supabase em uma pasta própria e aplica as migrações. */
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { iniciarEmulador } from "./emulador-supabase.mjs";

const RAIZ = resolve(import.meta.dirname, "../..");

// O pacote embedded-postgres só fornece os programas. O encerramento dele no Windows
// mata o processo à força e deixa filhos abertos; o pg_ctl desliga do jeito certo.
const SISTEMA = process.platform === "win32" ? "windows" : process.platform;
const BIN = join(RAIZ, "node_modules/@embedded-postgres", `${SISTEMA}-${process.arch}`, "native/bin");

function programa(nome, args) {
  // stdio "ignore": o servidor herdaria o canal de saída e a chamada nunca voltaria.
  execFileSync(join(BIN, nome), args, { stdio: "ignore", windowsHide: true });
}

export async function subirAmbiente({ pasta, portaBanco, portaSupabase }) {
  const dados = join(pasta, "postgres");
  const novo = !existsSync(join(dados, "PG_VERSION"));
  if (novo) {
    const arquivoSenha = join(pasta, "senha-inicial.txt");
    writeFileSync(arquivoSenha, "local");
    programa("initdb", ["-D", dados, "-U", "postgres", "-A", "scram-sha-256", `--pwfile=${arquivoSenha}`, "--encoding=UTF8", "--locale=C"]);
    rmSync(arquivoSenha);
  }
  if (!novo) {
    // Sessão anterior encerrada à força pode ter deixado o banco desta pasta ligado.
    try { programa("pg_ctl", ["stop", "-w", "-m", "fast", "-D", dados]); } catch { /* já estava desligado */ }
  }
  programa("pg_ctl", ["start", "-w", "-D", dados, "-l", join(pasta, "postgres.log"), "-o", `-p ${portaBanco} -c listen_addresses=127.0.0.1`]);
  const pararBanco = () => programa("pg_ctl", ["stop", "-w", "-m", "fast", "-D", dados]);

  let emulador;
  try {
    const url = `postgresql://postgres:local@127.0.0.1:${portaBanco}/postgres`;
    const chaves = { chavePublica: `local_pub_${randomBytes(8).toString("hex")}`, chaveSecreta: `local_sec_${randomBytes(16).toString("hex")}` };
    emulador = await iniciarEmulador({ porta: portaSupabase, ...chaves });

    const env = {
      DATABASE_URL: url,
      DIRECT_URL: url,
      SUPABASE_URL: emulador.url,
      SUPABASE_PUBLISHABLE_KEY: chaves.chavePublica,
      SUPABASE_SECRET_KEY: chaves.chaveSecreta,
    };
    execFileSync(process.execPath, [join(RAIZ, "node_modules/prisma/build/index.js"), "migrate", "deploy"], {
      cwd: RAIZ, env: { ...process.env, ...env }, stdio: "pipe",
    });
    return { env, raiz: RAIZ, emulador, parar: async () => { await emulador.parar(); pararBanco(); } };
  } catch (e) {
    await emulador?.parar();
    pararBanco();
    throw e;
  }
}
