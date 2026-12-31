"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

/** Vale para a conta, não para o computador: quem já viu não vê de novo em outro lugar. */
export async function concluirGuia(): Promise<void> {
  const session = await auth();
  if (!session) return;
  await prisma.user.update({ where: { id: session.user.id }, data: { guiaVistoEm: new Date() } });
}
