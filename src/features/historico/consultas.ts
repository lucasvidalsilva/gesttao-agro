import "server-only";

import { auth } from "@/auth";
import { ehAdmin } from "@/lib/permissoes";
import { prisma } from "@/lib/prisma";

export async function buscarDashboardData() {
  const session = await auth();
  if (!session || !ehAdmin(session.user)) throw new Error("Não autorizado");

  const [
    totalProjetos,
    etapas,
    projetosRecentes,
    totalClientes,
    colaboradores,
  ] = await Promise.all([
    prisma.projeto.count(),
    prisma.etapa.findMany({
      orderBy: { ordem: "asc" },
      include: { _count: { select: { projetos: true } } },
    }),
    prisma.projeto.findMany({
      take: 10,
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        nome: true,
        etapa: { select: { nome: true, cor: true } },
        updatedAt: true,
        valorProjeto: true,
        cliente: { select: { nome: true } },
        responsavel: { select: { name: true } },
      },
    }),
    prisma.cliente.count(),
    prisma.user.findMany({
      where: { active: true },
      select: {
        id: true,
        name: true,
        _count: {
          select: { projetosResponsavel: true },
        },
      },
    }),
  ]);

  return {
    totalProjetos,
    totalClientes,
    etapas,
    projetosRecentes,
    colaboradores,
  };
}
