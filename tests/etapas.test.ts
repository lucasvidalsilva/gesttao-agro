import { beforeEach, describe, expect, it, vi } from "vitest";

const sessao = vi.hoisted(() => ({ atual: null as null | { user: { id: string; name: string; email: string; role: string } } }));
vi.mock("@/auth", () => ({ auth: async () => sessao.atual }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { prisma } from "@/lib/prisma";
import { buscarProjetoDetalhe, criarProjeto, desfazerMudanca, moverCard } from "@/features/projetos/actions";
import { buscarEtapas, excluirEtapa, reordenarEtapas, salvarEtapa } from "@/features/etapas/actions";
import { desativarUsuario } from "@/features/usuarios/actions";

const PERFIS = { admin: "ADMIN", ana: "COLABORADOR", beto: "COLABORADOR", vis: "VISUALIZADOR" };
type Pessoa = keyof typeof PERFIS;
const id = Object.fromEntries(
  Object.keys(PERFIS).map((n, i) => [n, `00000000-0000-4000-8000-00000000020${i}`])
) as Record<Pessoa, string>;
const PADRAO = await prisma.etapa.findMany();

let clienteId: string;
let p: string;

const entrarComo = (quem: Pessoa) => {
  sessao.atual = { user: { id: id[quem], name: quem, email: `${quem}@teste.local`, role: PERFIS[quem] } };
};
const form = (campos: Record<string, string>) => {
  const f = new FormData();
  Object.entries(campos).forEach(([k, v]) => f.set(k, v));
  return f;
};
const projeto = () => prisma.projeto.findUniqueOrThrow({ where: { id: p } });
const mover = (etapa: string, campos: Record<string, string> = {}) => moverCard(p, etapa, form(campos));
const detalhe = async () => (await buscarProjetoDetalhe(p))!;
const desfazer = async (assume?: string) => desfazerMudanca(p, (await detalhe()).desfazer!.transicaoId, assume);

const ANALISE = { dataEnvioAnalise: "2026-12-29" };
const LIBERADO = { valorProjeto: "1000.50", comissao: "20" };
const PAGO = { dataPagamento: "2026-12-30", confirmacao: "true" };

beforeEach(async () => {
  await prisma.$executeRawUnsafe("TRUNCATE users, clientes, tipos_documentos, limites_uso, etapas CASCADE");
  await prisma.etapa.createMany({ data: PADRAO });
  await prisma.user.createMany({
    data: Object.entries(PERFIS).map(([name, role]) => ({ id: id[name as Pessoa], name, email: `${name}@teste.local`, role })),
  });
  clienteId = (await prisma.cliente.create({ data: { nome: "Cliente", cpfCnpj: "10000000001" } })).id;
  p = (await prisma.projeto.create({
    data: { nome: "Custeio", dataInicio: new Date(), clienteId, responsavelId: id.beto, criadorId: id.beto },
  })).id;
  entrarComo("beto");
});

describe("padrão", () => {
  it("vem pronto e na ordem combinada", async () => {
    expect((await buscarEtapas()).map((e) => e.nome)).toEqual([
      "Inicial", "Em análise", "Com pendência", "Liberado", "Pago", "Encerrado",
    ]);
  });
});

describe("mudar de etapa", () => {
  it("cada etapa cobra os seus campos", async () => {
    for (const [etapa, ruim, bom] of [
      ["EM_ANALISE", { dataEnvioAnalise: "29/12/2026" }, ANALISE],
      ["COM_PENDENCIA", { dataResposta: "2026-12-29", dataOcorrencia: "2026-12-29" }, { dataResposta: "2026-12-29", dataOcorrencia: "2026-12-29", observacao: "Falta matrícula" }],
      ["LIBERADO", { valorProjeto: "", comissao: "" }, LIBERADO],
      ["PAGO", { dataPagamento: "2026-12-30" }, PAGO],
    ] as [string, Record<string, string>, Record<string, string>][]) {
      expect([etapa, (await mover(etapa, ruim)).success]).toEqual([etapa, false]);
      expect([etapa, await mover(etapa, bom)]).toEqual([etapa, { success: true }]);
    }
    expect(await projeto()).toMatchObject({ etapaId: "PAGO", valorProjeto: 1000.5, comissao: 20 });
  });

  it("pagamento sem liberação antes exige os valores", async () => {
    expect((await mover("PAGO", PAGO)).error).toContain("valor do projeto");
    expect(await mover("PAGO", { ...PAGO, ...LIBERADO })).toEqual({ success: true });
  });

  it("sair do começo exige os documentos do cliente, seja qual for a etapa; encerrar não", async () => {
    await prisma.tipoDocumento.create({ data: { nome: "Matrícula", obrigatorio: true } });
    entrarComo("admin");
    await salvarEtapa({ nome: "Visita", cor: "roxo", tipo: "COMUM" });
    const visita = await prisma.etapa.findUniqueOrThrow({ where: { nome: "Visita" } });
    entrarComo("beto");
    expect((await mover(visita.id)).error).toContain("Matrícula");
    expect((await mover("LIBERADO", LIBERADO)).error).toContain("Matrícula");
    expect(await mover("ENCERRADO", { motivoEncerramento: "DESISTENCIA" })).toEqual({ success: true });
  });

  it("etapa final não tem saída e ninguém volta ao começo", async () => {
    await mover("EM_ANALISE", ANALISE);
    expect((await mover("INICIAL")).success).toBe(false);
    await mover("ENCERRADO", { motivoEncerramento: "NEGADO" });
    expect((await mover("EM_ANALISE", ANALISE)).error).toContain("etapa final");
  });

  it("encerrar pede motivo, e Outro pede explicação", async () => {
    expect((await mover("ENCERRADO")).success).toBe(false);
    expect((await mover("ENCERRADO", { motivoEncerramento: "INVENTADO" })).success).toBe(false);
    expect((await mover("ENCERRADO", { motivoEncerramento: "OUTRO" })).success).toBe(false);
    expect(await mover("ENCERRADO", { motivoEncerramento: "OUTRO", detalheEncerramento: "Mudou de banco" })).toEqual({ success: true });
    expect((await detalhe()).historicos[0].descricao).toContain("Outro motivo (Mudou de banco)");
  });

  it("quem não é responsável e o visualizador não movem", async () => {
    for (const quem of ["ana", "vis"] as const) {
      entrarComo(quem);
      expect((await mover("ENCERRADO", { motivoEncerramento: "NEGADO" })).success).toBe(false);
    }
    expect((await projeto()).etapaId).toBe("INICIAL");
  });

  it("duas mudanças ao mesmo tempo: só uma finaliza", async () => {
    const r = await Promise.all([
      mover("ENCERRADO", { motivoEncerramento: "NEGADO" }),
      mover("PAGO", { ...PAGO, ...LIBERADO }),
    ]);
    expect(r.filter((x) => x.success)).toHaveLength(1);
    expect(await prisma.transicaoKanban.count()).toBe(1);
  });
});

describe("desfazer", () => {
  it("volta etapa e valores, um passo de cada vez", async () => {
    await mover("LIBERADO", LIBERADO);
    await mover("ENCERRADO", { motivoEncerramento: "NEGADO", detalheEncerramento: "Restrição" });
    entrarComo("admin");
    expect(await desfazer()).toEqual({ success: true });
    expect(await projeto()).toMatchObject({ etapaId: "LIBERADO", valorProjeto: 1000.5, motivoEncerramento: null, detalheEncerramento: null });
    expect(await desfazer()).toEqual({ success: true });
    expect(await projeto()).toMatchObject({ etapaId: "INICIAL", valorProjeto: null, comissao: null });
    expect((await detalhe()).desfazer).toBeNull();
  });

  it("devolve a data anterior, não apaga", async () => {
    await mover("EM_ANALISE", ANALISE);
    await mover("COM_PENDENCIA", { dataResposta: "2026-12-29", dataOcorrencia: "2026-12-29", observacao: "Falta matrícula" });
    await mover("EM_ANALISE", { dataEnvioAnalise: "2027-01-10" });
    entrarComo("admin");
    await desfazer();
    expect((await projeto()).dataEnvioAnalise).toEqual(new Date("2026-12-29"));
  });

  it("só o admin, e só a mudança que ele viu", async () => {
    await mover("EM_ANALISE", ANALISE);
    expect((await detalhe()).desfazer).toBeNull();
    const vista = (await prisma.transicaoKanban.findFirstOrThrow()).id;
    expect((await desfazerMudanca(p, vista)).error).toBe("Só o administrador pode fazer isso.");
    await mover("LIBERADO", LIBERADO);
    entrarComo("admin");
    expect((await desfazerMudanca(p, vista)).error).toContain("mudou");
    expect((await projeto()).etapaId).toBe("LIBERADO");
  });

  it("clique duplo desfaz uma vez só", async () => {
    await mover("EM_ANALISE", ANALISE);
    await mover("LIBERADO", LIBERADO);
    entrarComo("admin");
    const t = (await detalhe()).desfazer!.transicaoId;
    const r = await Promise.all([desfazerMudanca(p, t), desfazerMudanca(p, t)]);
    expect(r.filter((x) => x.success)).toHaveLength(1);
    expect((await projeto()).etapaId).toBe("EM_ANALISE");
  });

  it("responsável que saiu não recebe o projeto reaberto", async () => {
    await mover("ENCERRADO", { motivoEncerramento: "NEGADO" });
    entrarComo("admin");
    expect(await desativarUsuario(id.beto, [])).toEqual({ success: true });
    expect((await detalhe()).desfazer?.assumir?.map((u) => u.name)).toEqual(["admin", "ana"]);
    expect((await desfazer()).error).toContain("quem assume");
    expect((await desfazer(id.vis)).success).toBe(false);
    expect(await desfazer(id.ana)).toEqual({ success: true });
    expect(await projeto()).toMatchObject({ etapaId: "INICIAL", responsavelId: id.ana });
  });

  it("com o responsável ativo, desfazer não troca o dono", async () => {
    await mover("EM_ANALISE", ANALISE);
    entrarComo("admin");
    await desfazer(id.ana);
    expect((await projeto()).responsavelId).toBe(id.beto);
  });

  it("desfazer durante a saída do responsável nunca deixa projeto aberto sem dono ativo", async () => {
    for (let i = 0; i < 10; i++) {
      await prisma.user.update({ where: { id: id.beto }, data: { active: true } });
      await prisma.projeto.update({ where: { id: p }, data: { etapaId: "INICIAL", responsavelId: id.beto } });
      entrarComo("beto");
      await mover("ENCERRADO", { motivoEncerramento: "NEGADO" });
      entrarComo("admin");
      const t = (await detalhe()).desfazer!.transicaoId;
      await Promise.all(i % 2
        ? [desfazerMudanca(p, t), desativarUsuario(id.beto, [])]
        : [desativarUsuario(id.beto, []), desfazerMudanca(p, t)]);
      const orfaos = await prisma.projeto.count({
        where: { etapa: { tipo: { notIn: ["PAGAMENTO", "ENCERRAMENTO"] } }, responsavel: { active: false } },
      });
      expect(orfaos).toBe(0);
    }
  });

  it("etapa anterior excluída: volta para o começo", async () => {
    await mover("LIBERADO", LIBERADO);
    await mover("PAGO", PAGO);
    entrarComo("admin");
    expect(await excluirEtapa("LIBERADO")).toEqual({ success: true });
    expect((await detalhe()).desfazer).toMatchObject({ para: "Inicial", etapaExcluida: true });
    expect(await desfazer()).toEqual({ success: true });
    expect((await projeto()).etapaId).toBe("INICIAL");
  });
});

describe("editar etapas", () => {
  beforeEach(() => entrarComo("admin"));

  it("só o admin", async () => {
    for (const quem of ["ana", "vis"] as const) {
      entrarComo(quem);
      expect((await salvarEtapa({ nome: "Nova", cor: "azul", tipo: "COMUM" })).success).toBe(false);
      expect((await excluirEtapa("LIBERADO")).success).toBe(false);
      expect((await reordenarEtapas(["PAGO", "LIBERADO", "COM_PENDENCIA", "EM_ANALISE"])).success).toBe(false);
    }
    expect(await prisma.etapa.count()).toBe(6);
  });

  it("cria antes do encerramento, renomeia e reordena", async () => {
    expect(await salvarEtapa({ nome: "Vistoria", cor: "roxo", tipo: "COMUM" })).toEqual({ success: true });
    expect(await salvarEtapa({ id: "INICIAL", nome: "Entrada", cor: "azul" })).toEqual({ success: true });
    const nova = (await buscarEtapas()).at(-2)!;
    expect(nova.nome).toBe("Vistoria");
    expect(await reordenarEtapas([nova.id, "EM_ANALISE", "COM_PENDENCIA", "LIBERADO", "PAGO"])).toEqual({ success: true });
    expect((await buscarEtapas()).map((e) => e.nome)).toEqual([
      "Entrada", "Vistoria", "Em análise", "Com pendência", "Liberado", "Pago", "Encerrado",
    ]);
  });

  it("projeto novo entra no começo mesmo com outro nome", async () => {
    await salvarEtapa({ id: "INICIAL", nome: "Entrada", cor: "azul" });
    const r = await criarProjeto(form({ nome: "Outro custeio", clienteId, dataInicio: "2026-12-29" }));
    const novo = await prisma.projeto.findUniqueOrThrow({ where: { id: r.data!.projetoId as string } });
    expect(novo).toMatchObject({ etapaId: "INICIAL", posicao: 1 });
  });

  it("recusa nome repetido, cor inválida, tipo fixo e lista incompleta", async () => {
    const recusas = await Promise.all([
      salvarEtapa({ nome: "em ANÁLISE", cor: "azul", tipo: "COMUM" }),
      salvarEtapa({ nome: "Nova", cor: "constructor", tipo: "COMUM" }),
      salvarEtapa({ nome: "Nova", cor: "azul", tipo: "INICIAL" as never }),
      salvarEtapa({ nome: "Nova", cor: "azul" }),
      salvarEtapa({ id: "ENCERRADO", nome: "Encerrado", cor: "azul", tipo: "COMUM" }),
      excluirEtapa("INICIAL"),
      excluirEtapa("ENCERRADO"),
      reordenarEtapas(["PAGO"]),
      reordenarEtapas(["PAGO", "PAGO", "LIBERADO", "EM_ANALISE"]),
      reordenarEtapas(["INICIAL", "EM_ANALISE", "COM_PENDENCIA", "LIBERADO", "PAGO"]),
    ]);
    expect(recusas.map((r) => r.success)).toEqual(recusas.map(() => false));
    expect(await prisma.etapa.findMany({ orderBy: { id: "asc" } })).toEqual([...PADRAO].sort((a, b) => (a.id < b.id ? -1 : 1)));
  });

  it("etapa com projeto não é excluída nem passa a finalizar", async () => {
    await mover("LIBERADO", LIBERADO);
    expect((await excluirEtapa("LIBERADO")).error).toContain("1 projeto");
    expect((await salvarEtapa({ id: "LIBERADO", nome: "Liberado", cor: "verde", tipo: "PAGAMENTO" })).success).toBe(false);
    expect(await salvarEtapa({ id: "LIBERADO", nome: "Aprovado", cor: "verde", tipo: "COMUM" })).toEqual({ success: true });
    await mover("PAGO", PAGO);
    expect(await salvarEtapa({ id: "LIBERADO", nome: "Aprovado", cor: "verde", tipo: "PAGAMENTO" })).toEqual({ success: true });
  });

  it("mover para uma etapa no instante em que ela é excluída ou vira final", async () => {
    for (let i = 0; i < 10; i++) {
      await prisma.etapa.upsert({ where: { id: "X" }, update: { tipo: "COMUM" }, create: { id: "X", nome: "X da vez", cor: "azul", tipo: "COMUM", ordem: 9 } });
      await prisma.projeto.update({ where: { id: p }, data: { etapaId: "INICIAL" } });
      const mudanca = i % 2 ? () => excluirEtapa("X") : () => salvarEtapa({ id: "X", nome: "X da vez", cor: "azul", tipo: "PAGAMENTO" });
      const [a, b] = await Promise.all([mover("X"), mudanca()]);
      expect([a.success, b.success].filter(Boolean)).toHaveLength(1);
    }
  });
});
