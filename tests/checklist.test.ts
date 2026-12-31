import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const sessao = vi.hoisted(() => ({ atual: null as null | { user: { id: string; name: string; email: string; role: string } } }));
vi.mock("@/auth", () => ({ auth: async () => sessao.atual }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { POST } from "@/app/api/upload/route";
import { alternarStatusTipoDocumento, excluirTipoDocumento, salvarTipoDocumento } from "@/features/configuracoes/actions";
import { buscarProjetoDetalhe, criarProjeto, moverCard } from "@/features/projetos/actions";
import { prisma } from "@/lib/prisma";

// O trecho da migração que põe a lista padrão em um banco novo.
const migracao = readFileSync("prisma/migrations/20261230000000_checklist_configuravel/migration.sql", "utf8");
const inserirPadrao = () => prisma.$executeRawUnsafe(migracao.slice(migracao.indexOf("INSERT")));
const nomesNaLista = async () => (await prisma.tipoDocumento.findMany({ orderBy: { createdAt: "asc" } })).map((t) => t.nome);
const ID = { admin: "00000000-0000-4000-8000-000000000301", beto: "00000000-0000-4000-8000-000000000302" };
let clienteId: string;

const entrarComo = (quem: keyof typeof ID) => {
  sessao.atual = { user: { id: ID[quem], name: quem, email: `${quem}@teste.local`, role: quem === "admin" ? "ADMIN" : "COLABORADOR" } };
};
const form = (campos: Record<string, string>) => {
  const f = new FormData();
  Object.entries(campos).forEach(([k, v]) => f.set(k, v));
  return f;
};
const novoProjeto = async () => {
  const r = await criarProjeto(form({ nome: "Custeio", clienteId, dataInicio: "2026-12-30" }));
  expect(r.success).toBe(true);
  return r.data!.projetoId as string;
};
const checklist = async (p: string) => (await buscarProjetoDetalhe(p))!.checklistItems;
const enviar = async (campos: Record<string, string>) => {
  const f = form(campos);
  f.set("file", new File(["%PDF-1.4\n%fim"], "doc.pdf", { type: "application/pdf" }));
  return (await POST(new NextRequest("http://localhost/api/upload", { method: "POST", body: f }))).status;
};
const analisar = (p: string) => moverCard(p, "EM_ANALISE", form({ dataEnvioAnalise: "2026-12-30" }));

beforeEach(async () => {
  await prisma.$executeRawUnsafe("TRUNCATE users, clientes, tipos_documentos, limites_uso CASCADE");
  await prisma.user.createMany({
    data: [
      { id: ID.admin, name: "admin", email: "admin@teste.local", role: "ADMIN" },
      { id: ID.beto, name: "beto", email: "beto@teste.local", role: "COLABORADOR" },
    ],
  });
  clienteId = (await prisma.cliente.create({ data: { nome: "Cliente", cpfCnpj: "10000000001" } })).id;
  entrarComo("admin");
});

describe("checklist configurável", () => {
  it("banco novo já vem com os sete documentos", async () => {
    await inserirPadrao();
    const tipos = await prisma.tipoDocumento.findMany({ orderBy: { createdAt: "asc" } });
    expect(tipos.map((t) => [t.nome, t.obrigatorio])).toEqual([
      ["DARF", true], ["Documento Pessoal (RG/CPF)", true], ["Comprovante de Endereço", true],
      ["Contrato Social / Matrícula do Imóvel", true], ["Declaração do ITR", true],
      ["Certidão Negativa de Débitos", false], ["Outros Documentos", false],
    ]);
  });

  it("lista já montada não recebe os documentos padrão", async () => {
    await salvarTipoDocumento(form({ nome: "RG", descricao: "Frente e verso", obrigatorio: "on" }));
    await inserirPadrao();
    expect(await nomesNaLista()).toEqual(["RG"]);
    expect((await checklist(await novoProjeto())).map((i) => i.nome)).toEqual(["RG"]);
  });

  it("projeto novo segue a configuração, e o antigo não muda", async () => {
    await inserirPadrao();
    const originais = await nomesNaLista();
    const antigo = await novoProjeto();
    await salvarTipoDocumento(form({ nome: "DARF pago", descricao: "", obrigatorio: "false" }), "DARF");
    await alternarStatusTipoDocumento("ITR", false);
    await excluirTipoDocumento("CND");
    await salvarTipoDocumento(form({ nome: "CAR", obrigatorio: "on" }));

    expect((await checklist(antigo)).map((i) => i.nome)).toEqual(originais);
    const novo = await checklist(await novoProjeto());
    expect(novo.map((i) => i.nome)).toEqual([
      "DARF pago", "Documento Pessoal (RG/CPF)", "Comprovante de Endereço",
      "Contrato Social / Matrícula do Imóvel", "Outros Documentos", "CAR",
    ]);
    expect(novo[0]).toMatchObject({ descricao: null, obrigatorio: false });
  });

  it("recusa nome repetido e quem não é admin", async () => {
    await salvarTipoDocumento(form({ nome: "Matrícula" }));
    expect((await salvarTipoDocumento(form({ nome: " MATRÍCULA " }))).error).toContain("já está na lista");
    const { id } = await prisma.tipoDocumento.findFirstOrThrow();
    expect(await salvarTipoDocumento(form({ nome: "Matrícula" }), id)).toEqual({ success: true });
    entrarComo("beto");
    expect((await salvarTipoDocumento(form({ nome: "X" }), id)).success).toBe(false);
    expect(await prisma.tipoDocumento.count()).toBe(1);
  });

  it("enviar pelo checklist libera só aquele projeto", async () => {
    await salvarTipoDocumento(form({ nome: "DARF", obrigatorio: "on" }));
    const [p, outro] = [await novoProjeto(), await novoProjeto()];
    expect((await analisar(p)).error).toContain("DARF");
    expect(await enviar({ projetoId: p, checklistItemId: (await checklist(p))[0].id })).toBe(201);
    expect(await analisar(p)).toEqual({ success: true });
    expect((await analisar(outro)).error).toContain("DARF");
  });

  it("documento entregue no cadastro do cliente aparece no checklist", async () => {
    await salvarTipoDocumento(form({ nome: "RG", obrigatorio: "on" }));
    const p = await novoProjeto();
    expect((await checklist(p))[0].enviado).toBe(false);
    const { id } = await prisma.tipoDocumento.findFirstOrThrow();
    expect(await enviar({ clienteId, tipoDocumentoId: id })).toBe(201);
    expect((await checklist(p))[0]).toMatchObject({ enviado: true, documento: { nomeOriginal: "doc.pdf" } });
    expect(await analisar(p)).toEqual({ success: true });
  });
});
