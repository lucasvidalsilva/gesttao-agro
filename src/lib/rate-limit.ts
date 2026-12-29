import "server-only";
import { prisma } from "@/lib/prisma";

/**
 * Conta tentativas no banco, em uma única instrução. A memória do servidor não
 * serve: na Vercel cada instância teria o seu próprio contador.
 */
export async function dentroDoLimite(
  chave: string,
  { janelaMs, maximo }: { janelaMs: number; maximo: number }
): Promise<boolean> {
  const agora = new Date();
  const expira = new Date(agora.getTime() + janelaMs);

  const [linha] = await prisma.$queryRaw<{ contagem: number }[]>`
    INSERT INTO "limites_uso" ("chave", "contagem", "expiraEm")
    VALUES (${chave}, 1, ${expira})
    ON CONFLICT ("chave") DO UPDATE SET
      "contagem" = CASE WHEN "limites_uso"."expiraEm" <= ${agora} THEN 1 ELSE "limites_uso"."contagem" + 1 END,
      "expiraEm" = CASE WHEN "limites_uso"."expiraEm" <= ${agora} THEN ${expira} ELSE "limites_uso"."expiraEm" END
    RETURNING "contagem"`;

  return linha.contagem <= maximo;
}
