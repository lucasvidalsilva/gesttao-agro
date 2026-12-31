import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "src"),
      // Só existe para barrar importação no navegador. No teste, não faz nada.
      "server-only": resolve(import.meta.dirname, "tests/vazio.ts"),
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    globalSetup: "tests/preparar.mts",
    // Os arquivos dividem o mesmo banco.
    fileParallelism: false,
    testTimeout: 15_000,
    hookTimeout: 30_000,
  },
});
