import "server-only";

import { auth } from "@/auth";
import { PROJETO_EM_ABERTO } from "@/lib/etapas";
import { ehAdmin, projetosVisiveis } from "@/lib/permissoes";
import { prisma } from "@/lib/prisma";
import { diaLocal } from "@/utils/format";

/** Cada um vê a própria carteira. O admin vê todas, com a divisão da equipe. */
export async function buscarPainel() {
  const session = await auth();
  if (!session) throw new Error("Não autorizado");

  const admin = ehAdmin(session.user);
  const visiveis = projetosVisiveis(session.user);
  const hoje = diaLocal(new Date());
  const [ano, mes] = hoje.split("-").map(Number);

  const [emAberto, etapas, pagosNoMes, eventos, pessoas] = await Promise.all([
    prisma.projeto.findMany({
      where: { AND: [visiveis, PROJETO_EM_ABERTO] },
      select: {
        id: true,
        nome: true,
        observacao: true,
        comissao: true,
        createdAt: true,
        responsavelId: true,
        cliente: { select: { nome: true } },
        responsavel: { select: { name: true } },
        etapa: { select: { nome: true, cor: true, tipo: true } },
        transicoes: { where: { desfeitaEm: null }, orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
      },
    }),
    prisma.etapa.findMany({
      orderBy: { ordem: "asc" },
      select: { id: true, nome: true, tipo: true, _count: { select: { projetos: { where: visiveis } } } },
    }),
    // dataPagamento é dia de calendário, gravado como meia-noite UTC.
    prisma.projeto.aggregate({
      where: {
        AND: [
          visiveis,
          { etapa: { tipo: "PAGAMENTO" }, dataPagamento: { gte: new Date(Date.UTC(ano, mes - 1, 1)), lt: new Date(Date.UTC(ano, mes, 1)) } },
        ],
      },
      _sum: { comissao: true },
      _count: true,
    }),
    prisma.historicoEvento.findMany({
      where: { projeto: { is: visiveis } },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: { id: true, descricao: true, createdAt: true, user: { select: { name: true } }, projeto: { select: { id: true, nome: true } } },
    }),
    admin
      ? prisma.user.findMany({
          where: { active: true, role: { not: "VISUALIZADOR" } },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        })
      : [],
  ]);

  const projetos = emAberto
    .map(({ transicoes, createdAt, ...p }) => ({
      ...p,
      /** Dias de calendário desde que o projeto entrou na etapa atual. */
      dias: (Date.parse(hoje) - Date.parse(diaLocal(transicoes[0]?.createdAt ?? createdAt))) / 86_400_000,
    }))
    .sort((a, b) => b.dias - a.dias || a.nome.localeCompare(b.nome, "pt-BR"));
  const pendentes = projetos.filter((p) => p.etapa.tipo === "PENDENCIA");

  return {
    admin,
    totalEmAberto: projetos.length,
    comissaoAReceber: projetos.reduce((total, p) => total + (p.comissao ?? 0), 0),
    comissaoNoMes: pagosNoMes._sum.comissao ?? 0,
    pagosNoMes: pagosNoMes._count,
    pendentes,
    parados: projetos.filter((p) => p.etapa.tipo !== "PENDENCIA" && p.dias > 0).slice(0, 5),
    etapas: etapas.map(({ _count, ...e }) => ({ ...e, total: _count.projetos })),
    equipe: pessoas
      .map((u) => ({
        ...u,
        emAberto: projetos.filter((p) => p.responsavelId === u.id).length,
        pendentes: pendentes.filter((p) => p.responsavelId === u.id).length,
      }))
      .sort((a, b) => b.emAberto - a.emAberto),
    eventos,
  };
}

export type Painel = Awaited<ReturnType<typeof buscarPainel>>;
