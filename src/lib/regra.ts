/** Erro que pode ser mostrado ao usuário. Lançado dentro da transação para desfazer tudo. */
export class RegraDescumprida extends Error {}

export function falha(e: unknown, onde: string): { success: false; error: string } {
  if (e instanceof RegraDescumprida) return { success: false, error: e.message };
  console.error(`Falha ao ${onde}:`, e);
  return { success: false, error: "Não foi possível concluir. Nada foi alterado, tente de novo." };
}
