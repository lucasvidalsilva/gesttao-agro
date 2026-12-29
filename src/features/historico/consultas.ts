import "server-only";

import { auth } from "@/auth";
import { ehAdmin } from "@/lib/permissoes";
import { prisma } from "@/lib/prisma";

export async function buscarDashboardData() {
  const session = await auth();
  if (!session || !ehAdmin(session.user)) throw new Error("Não autorizado");

  const [
    totalProjetos,
    projetosPorStatus,
    projetosRecentes,
    totalClientes,
    colaboradores,
  ] = await Promise.all([
    prisma.projeto.count(),
    prisma.projeto.groupBy({
      by: ["status"],
      _count: { status: true },
    }),
    prisma.projeto.findMany({
      take: 10,
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        nome: true,
        status: true,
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

  const statusMap: Record<string, number> = {
    INICIAL: 0,
    EM_ANALISE: 0,
    COM_PENDENCIA: 0,
    LIBERADO: 0,
    PAGO: 0,
  };

  projetosPorStatus.forEach((item) => {
    statusMap[item.status] = item._count.status;
  });

  return {
    totalProjetos,
    totalClientes,
    projetosPorStatus: statusMap,
    projetosRecentes,
    colaboradores,
  };
}
