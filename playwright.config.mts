import { defineConfig } from "@playwright/test";

/** Usa o sistema de verdade, no Edge que já vem no Windows. Banco descartável, contas criadas por teste. */
export default defineConfig({
  testDir: "tests/navegador",
  globalSetup: "./tests/navegador/preparar.mts",
  outputDir: ".local/navegador",
  fullyParallel: true,
  workers: 3,
  timeout: 40_000,
  expect: { timeout: 8_000 },
  reporter: "list",
  use: {
    baseURL: "http://localhost:3333",
    channel: "msedge",
    locale: "pt-BR",
    timezoneId: "America/Cuiaba",
    viewport: { width: 1366, height: 768 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
});
