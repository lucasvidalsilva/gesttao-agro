import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { subirAmbiente } from "../scripts/local/ambiente.mjs";

function portaLivre(): Promise<number> {
  return new Promise((ok, erro) => {
    const s = createServer().once("error", erro).listen(0, "127.0.0.1", () => {
      const { port } = s.address() as AddressInfo;
      s.close(() => ok(port));
    });
  });
}

/** PostgreSQL novo e descartável a cada execução. */
export default async function preparar() {
  const pasta = mkdtempSync(join(tmpdir(), "gestao-agro-"));
  const amb = await subirAmbiente({ pasta, portaBanco: await portaLivre(), portaSupabase: await portaLivre() });
  Object.assign(process.env, amb.env);
  return async () => {
    await amb.parar();
    rmSync(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
}
