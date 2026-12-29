import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { ambiente } from "@/lib/ambiente";

/** Cliente com a sessão de quem fez a requisição. Criar um por requisição. */
export async function supabaseDaSessao() {
  const armazem = await cookies();

  return createServerClient(ambiente("SUPABASE_URL"), ambiente("SUPABASE_PUBLISHABLE_KEY"), {
    // O navegador nunca fala com o Supabase, então o cookie fica fora do alcance do JavaScript.
    cookieOptions: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" },
    cookies: {
      getAll: () => armazem.getAll(),
      setAll: (novos) => {
        try {
          novos.forEach(({ name, value, options }) => armazem.set(name, value, options));
        } catch {
          // Componente de servidor não grava cookie. O proxy renova a sessão.
        }
      },
    },
  });
}

/** Cliente com poder total. Só usar depois de conferir a permissão. */
export function supabaseAdmin() {
  return createClient(ambiente("SUPABASE_URL"), ambiente("SUPABASE_SECRET_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
