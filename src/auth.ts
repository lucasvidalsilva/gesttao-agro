import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { supabaseDaSessao } from "@/lib/supabase/servidor";
import type { UsuarioSessao } from "@/lib/permissoes";

export type Sessao = { user: UsuarioSessao };

/**
 * Sessão válida ou null. O token só diz quem é a pessoa: perfil, conta ativa e
 * exigência de segundo fator vêm do banco a cada requisição. Por isso desativar
 * alguém corta o acesso na hora.
 */
export const auth = cache(async (): Promise<Sessao | null> => {
  const supabase = await supabaseDaSessao();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims.sub) return null;

  const usuario = await prisma.user.findUnique({
    where: { id: data.claims.sub },
    select: { id: true, name: true, email: true, role: true, active: true, mfaAtivo: true },
  });

  if (!usuario?.active) return null;
  if (usuario.mfaAtivo && data.claims.aal !== "aal2") return null;

  return {
    user: { id: usuario.id, name: usuario.name, email: usuario.email, role: usuario.role },
  };
});
