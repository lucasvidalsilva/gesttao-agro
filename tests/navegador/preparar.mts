import { spawn } from "node:child_process";
import prepararBanco from "../preparar.mjs";

/** Banco novo e o sistema compilado na porta 3333. Antes, rode npm run build. */
export default async function preparar() {
  const pararBanco = await prepararBanco();
  const servidor = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3333"], {
    env: process.env,
    stdio: ["ignore", "ignore", "inherit"],
  });
  const parar = async () => {
    servidor.kill();
    await pararBanco();
  };
  for (let i = 0; i < 60; i++) {
    if (servidor.exitCode !== null) break;
    const ok = await fetch("http://localhost:3333/login").then((r) => r.ok, () => false);
    if (ok) return parar;
    await new Promise((r) => setTimeout(r, 500));
  }
  await parar();
  throw new Error("O sistema não subiu na porta 3333. Rode npm run build antes.");
}
