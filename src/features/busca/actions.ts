"use server";

import { auth } from "@/auth";
import { ehFinal } from "@/lib/etapas";
import { clientesCompletos, projetosVisiveis } from "@/lib/permissoes";
import { prisma } from "@/lib/prisma";
import { combina } from "@/lib/texto";

const LIMITE = 6;

export interface ResultadoBusca {
  projetos: { id: string; nome: string; cliente: string; etapa: { nome: string; cor: string } }[];
  /** completo: quem busca pode abrir o cadastro. */
  clientes: { id: string; nome: string; telefone: string | null; completo: boolean }[];
  temMais: boolean;
}

/**
 * Projetos que a pessoa pode abrir e clientes por nome e contato.
 * CPF ou CNPJ só acha cliente que a pessoa já pode ver completo: senão a busca confirmaria o número.
 */
export async function buscarGeral(termo: string): Promise<ResultadoBusca> {
  const session = await auth();
  if (!session) throw new Error("Não autorizado");
  if (typeof termo !== "string" || termo.trim().length < 2 || termo.length > 100) {
    return { projetos: [], clientes: [], temMais: false };
  }

  // ponytail: compara na memória para ignorar acento. Com dezenas de milhares de cadastros, usar unaccent no banco.
  const [projetos, clientes, completos] = await Promise.all([
    prisma.projeto.findMany({
      where: projetosVisiveis(session.user),
      select: { id: true, nome: true, cliente: { select: { nome: true } }, etapa: { select: { nome: true, cor: true, tipo: true } } },
      orderBy: { nome: "asc" },
    }),
    prisma.cliente.findMany({ select: { id: true, nome: true, telefone: true, email: true }, orderBy: { nome: "asc" } }),
    prisma.cliente.findMany({ where: clientesCompletos(session.user), select: { id: true, cpfCnpj: true } }),
  ]);
  const cpf = new Map(completos.map((c) => [c.id, c.cpfCnpj]));

  const achados = projetos
    .filter((p) => combina(termo, [p.nome, p.cliente.nome]))
    .sort((a, b) => Number(ehFinal(a.etapa.tipo)) - Number(ehFinal(b.etapa.tipo)));
  const pessoas = clientes.filter((c) => combina(termo, [c.nome, c.email], [c.telefone, cpf.get(c.id) ?? null]));

  return {
    projetos: achados.slice(0, LIMITE).map((p) => ({
      id: p.id,
      nome: p.nome,
      cliente: p.cliente.nome,
      etapa: { nome: p.etapa.nome, cor: p.etapa.cor },
    })),
    clientes: pessoas.slice(0, LIMITE).map((c) => ({ id: c.id, nome: c.nome, telefone: c.telefone, completo: cpf.has(c.id) })),
    temMais: achados.length > LIMITE || pessoas.length > LIMITE,
  };
}
