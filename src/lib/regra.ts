/** Erro que pode ser mostrado ao usuário. Lançado dentro da transação para desfazer tudo. */
export class RegraDescumprida extends Error {}

export const SEM_SESSAO = "Sua sessão terminou. Entre de novo para continuar.";
export const SO_CONSULTA = "Seu perfil é só de consulta. Peça ao administrador para fazer esta mudança.";
export const SO_ADMIN = "Só o administrador pode fazer isso.";
export const SEM_RESPOSTA = "O sistema não respondeu. Confira a internet e veja se a mudança entrou antes de repetir.";

/** Para ações só do admin: separa quem saiu do sistema de quem não tem permissão. */
export const semAcesso = (sessao: unknown) => (sessao ? SO_ADMIN : SEM_SESSAO);

export function falha(e: unknown, onde: string): { success: false; error: string } {
  if (e instanceof RegraDescumprida) return { success: false, error: e.message };
  console.error(`Falha ao ${onde}:`, e);
  return { success: false, error: "Não foi possível concluir. Nada foi alterado, tente de novo." };
}
