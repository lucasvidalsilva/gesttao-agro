import { beforeEach, describe, expect, it, vi } from "vitest";

const sessao = vi.hoisted(() => ({ atual: null as null | { user: { id: string; name: string; email: string; role: string } } }));
vi.mock("@/auth", () => ({ auth: async () => sessao.atual }));

import { buscarGeral } from "@/features/busca/actions";
import { buscarPainel } from "@/features/historico/consultas";
import { prisma } from "@/lib/prisma";
import { combina } from "@/lib/texto";
import { diaLocal } from "@/utils/format";

const ids = {
  admin: "00000000-0000-4000-8000-000000000001",
  ana: "00000000-0000-4000-8000-000000000002",
  beto: "00000000-0000-4000-8000-000000000003",
  vis: "00000000-0000-4000-8000-000000000004",
};
const papeis = { admin: "ADMIN", ana: "COLABORADOR", beto: "COLABORADOR", vis: "VISUALIZADOR" };
const DIA = 86_400_000;

function entrarComo(quem: keyof typeof ids) {
  sessao.atual = { user: { id: ids[quem], name: quem, email: `${quem}@teste.local`, role: papeis[quem] } };
}

let n = 0;
async function projeto(nome: string, cliente: string, dono: "ana" | "beto", etapaId: string, extra: object = {}) {
  const p = await prisma.projeto.create({
    data: {
      nome, dataInicio: new Date(), ...extra,
      responsavel: { connect: { id: ids[dono] } },
      criador: { connect: { id: ids.admin } },
      etapa: { connect: { id: etapaId } },
      cliente: { create: { nome: cliente, cpfCnpj: String(12345678900 + n++), telefone: "(62) 98888-7777", email: "contato@exemplo.test" } },
    },
  });
  return p.id;
}

beforeEach(async () => {
  n = 0;
  await prisma.$executeRawUnsafe("TRUNCATE users, clientes CASCADE");
  for (const quem of Object.keys(ids) as (keyof typeof ids)[]) {
    await prisma.user.create({ data: { id: ids[quem], name: quem, email: `${quem}@teste.local`, role: papeis[quem] } });
  }
});

describe("comparação da busca", () => {
  it("ignora acento, maiúscula e ordem das palavras", () => {
    expect(combina("joao custeio", ["Custeio 2026", "João da Silva"])).toBe(true);
    expect(combina("JOÃO", ["joao"])).toBe(true);
    expect(combina("joao pecuaria", ["Custeio 2026", "João da Silva"])).toBe(false);
  });
  it("acha número com ou sem pontuação, sem confundir com texto", () => {
    expect(combina("123.456", ["x"], ["12345678900"])).toBe(true);
    expect(combina("62 98888", ["x"], ["(62) 98888-7777"])).toBe(true);
    expect(combina("custeio 123", ["x"], ["12345678900"])).toBe(false);
    expect(combina("12", ["x"], ["12345678900"])).toBe(false);
  });
});

describe("busca", () => {
  it("cada um acha só os próprios projetos, e o admin acha todos", async () => {
    await projeto("Custeio da Ana", "João", "ana", "INICIAL");
    await projeto("Custeio do Beto", "Maria", "beto", "INICIAL");
    const nomes = async (quem: keyof typeof ids) => {
      entrarComo(quem);
      return (await buscarGeral("custeio")).projetos.map((p) => p.nome);
    };
    expect(await nomes("ana")).toEqual(["Custeio da Ana"]);
    expect(await nomes("beto")).toEqual(["Custeio do Beto"]);
    expect(await nomes("admin")).toEqual(["Custeio da Ana", "Custeio do Beto"]);
    expect(await nomes("vis")).toEqual([]);
  });

  it("todos acham o cliente por nome e telefone, mas o CPF só acha para quem pode ver", async () => {
    await projeto("Custeio", "João", "beto", "INICIAL");
    for (const [quem, completo] of [["ana", false], ["vis", false], ["beto", true], ["admin", true]] as const) {
      entrarComo(quem);
      for (const termo of ["joao", "988887777"]) {
        const { clientes } = await buscarGeral(termo);
        expect([quem, termo, clientes.map((c) => [c.nome, c.completo])]).toEqual([quem, termo, [["João", completo]]]);
      }
      const porCpf = await buscarGeral("123.456.789-00");
      expect([quem, porCpf.clientes.length]).toEqual([quem, completo ? 1 : 0]);
      expect(JSON.stringify(porCpf)).not.toContain("12345678900");
    }
  });

  it("projeto finalizado vem depois, e a lista avisa quando há mais", async () => {
    await projeto("Custeio A", "Um", "ana", "PAGO");
    for (let i = 0; i < 6; i++) await projeto(`Custeio B${i}`, "Outro", "ana", "INICIAL");
    entrarComo("ana");
    const r = await buscarGeral("custeio");
    expect(r.projetos).toHaveLength(6);
    expect(r.projetos.map((p) => p.nome)).not.toContain("Custeio A");
    expect(r.temMais).toBe(true);
  });

  it("recusa sem sessão e ignora termo curto ou inválido", async () => {
    entrarComo("admin");
    for (const termo of ["", "a", "x".repeat(101), { nome: "x" } as never]) {
      expect(await buscarGeral(termo)).toEqual({ projetos: [], clientes: [], temMais: false });
    }
    sessao.atual = null;
    await expect(buscarGeral("custeio")).rejects.toThrow("Não autorizado");
  });
});

describe("painel", () => {
  it("cada um vê a própria carteira, e só o admin vê a equipe", async () => {
    await projeto("Da Ana", "João", "ana", "COM_PENDENCIA", { observacao: "Falta matrícula" });
    await projeto("Do Beto", "Maria", "beto", "INICIAL");

    entrarComo("ana");
    const ana = await buscarPainel();
    expect([ana.totalEmAberto, ana.equipe]).toEqual([1, []]);
    expect(ana.pendentes.map((p) => p.observacao)).toEqual(["Falta matrícula"]);
    expect(ana.etapas.reduce((t, e) => t + e.total, 0)).toBe(1);
    expect(JSON.stringify(ana)).not.toContain("Do Beto");

    entrarComo("vis");
    expect(JSON.stringify(await buscarPainel())).not.toMatch(/Da Ana|Do Beto/);

    entrarComo("admin");
    const admin = await buscarPainel();
    expect(admin.totalEmAberto).toBe(2);
    expect(admin.equipe.map((u) => [u.name, u.emAberto, u.pendentes])).toEqual([["ana", 1, 1], ["beto", 1, 0], ["admin", 0, 0]]);
  });

  it("conta os dias desde a entrada na etapa e ignora a mudança desfeita", async () => {
    const atras = (dias: number) => new Date(Date.now() - dias * DIA);
    const antigo = await projeto("Antigo", "João", "ana", "EM_ANALISE", { createdAt: atras(30) });
    const mudanca = { projetoId: antigo, etapaAnteriorId: "INICIAL", etapaNovaId: "EM_ANALISE" };
    await prisma.transicaoKanban.create({ data: { ...mudanca, createdAt: atras(10) } });
    await prisma.transicaoKanban.create({ data: { ...mudanca, createdAt: atras(2), desfeitaEm: atras(1) } });
    await projeto("Sem mudança", "Maria", "ana", "INICIAL", { createdAt: atras(4) });
    await projeto("De hoje", "José", "ana", "INICIAL");
    entrarComo("ana");
    expect((await buscarPainel()).parados.map((p) => [p.nome, p.dias])).toEqual([["Antigo", 10], ["Sem mudança", 4]]);
  });

  it("separa comissão a receber da paga no mês", async () => {
    const [ano, mes] = diaLocal(new Date()).split("-").map(Number);
    await projeto("Liberado", "A", "ana", "LIBERADO", { comissao: 100 });
    await projeto("Pago dia 1", "B", "ana", "PAGO", { comissao: 40, dataPagamento: new Date(Date.UTC(ano, mes - 1, 1)) });
    await projeto("Pago antes", "C", "ana", "PAGO", { comissao: 7, dataPagamento: new Date(Date.UTC(ano, mes - 1, 0)) });
    await projeto("Encerrado", "D", "ana", "ENCERRADO", { comissao: 900 });
    entrarComo("ana");
    const p = await buscarPainel();
    expect([p.comissaoAReceber, p.comissaoNoMes, p.pagosNoMes, p.totalEmAberto]).toEqual([100, 40, 1, 1]);
  });

  it("o dia segue o fuso da consultoria, não o do servidor", () => {
    expect(diaLocal(new Date("2026-12-29T03:30:00Z"))).toBe("2026-12-28");
  });
});
