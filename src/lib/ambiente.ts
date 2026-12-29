import "server-only";

/** Lê a variável na hora do uso. Assim o build não depende de segredo. */
export function ambiente(
  nome: "SUPABASE_URL" | "SUPABASE_PUBLISHABLE_KEY" | "SUPABASE_SECRET_KEY"
): string {
  const valor = process.env[nome];
  if (!valor) throw new Error(`Variável de ambiente ausente: ${nome}`);
  return valor;
}
