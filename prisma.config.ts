import { existsSync } from "node:fs";
import { defineConfig } from "prisma/config";

if (existsSync(".env")) process.loadEnvFile(".env");

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Só as migrações usam esta conexão. A aplicação usa DATABASE_URL, em src/lib/prisma.ts.
  datasource: { url: process.env.DIRECT_URL ?? "" },
});
