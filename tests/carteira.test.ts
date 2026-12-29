import { beforeEach, expect, it, vi } from "vitest";

const sessao = vi.hoisted(() => ({ atual: null as null | { user: { id: string; name: string; email: string; role: string } } }));
vi.mock("@/auth", () => ({ auth: async () => sessao.atual }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { prisma } from "@/lib/prisma";
import { buscarProjetoDetalhe, buscarProjetos, criarProjeto } from "@/features/projetos/actions";
import { buscarCarteira, desativarUsuario, reativarUsuario } from "@/features/usuarios/actions";

const PERFIS = { admin: "ADMIN", ana: "COLABORADOR", beto: "COLABORADOR", caio: "COLABORADOR", vis: "VISUALIZADOR" };
type Pessoa = keyof typeof PERFIS;
const id = Object.fromEntries(
  Object.keys(PERFIS).map((n, i) => [n, `00000000-0000-4000-8000-00000000010${i}`])
) as Record<Pessoa, string>;

let clienteId: string;
let abertos: string[];
let pago: string;

const entrarComo = (quem: Pessoa) => {
  sessao.atual = { user: { id: id[quem], name: quem, email: `${quem}@teste.local`, role: PERFIS[quem] } };
};
const donos = async () =>
  Object.fromEntries((await prisma.projeto.findMany()).map((p) => [p.id, p.responsavelId]));

beforeEach(async () => {
  await prisma.$executeRawUnsafe("TRUNCATE users, clientes, tipos_documentos, limites_uso CASCADE");
  await prisma.user.createMany({
    data: Object.entries(PERFIS).map(([name, role]) => ({ id: id[name as Pessoa], name, email: `${name}@teste.local`, role })),
  });
  clienteId = (await prisma.cliente.create({ data: { nome: "Cliente", cpfCnpj: "10000000001" } })).id;
  const criar = (nome: string, etapaId: string) =>
    prisma.projeto.create({
      data: { nome, etapaId, dataInicio: new Date(), clienteId, responsavelId: id.beto, criadorId: id.beto },
    });
  abertos = [];
  for (const s of ["INICIAL", "EM_ANALISE", "LIBERADO"]) abertos.push((await criar(s, s)).id);
  pago = (await criar("PAGO", "PAGO")).id;
  entrarComo("admin");
});

it("divide a carteira, desativa a conta e registra cada mudança", async () => {
  const [a, b, c] = abertos;
  const r = await desativarUsuario(id.beto, [
    { projetoId: a, responsavelId: id.ana },
    { projetoId: b, responsavelId: id.caio },
    { projetoId: c, responsavelId: id.ana },
  ]);
  expect(r).toEqual({ success: true });
  expect(await donos()).toEqual({ [a]: id.ana, [b]: id.caio, [c]: id.ana, [pago]: id.beto });
  expect((await prisma.user.findUniqueOrThrow({ where: { id: id.beto } })).active).toBe(false);
  expect(await prisma.historicoEvento.count({ where: { projetoId: { in: abertos } } })).toBe(3);

  entrarComo("ana");
  expect(await buscarProjetos()).toHaveLength(2);
  const detalhe = await buscarProjetoDetalhe(a);
  expect(detalhe?.historicos[0].descricao).toContain("de beto para ana");
});

it("não desativa se faltar, sobrar ou repetir projeto fora da carteira", async () => {
  const [a, b, c] = abertos;
  const para = (ids: string[]) => ids.map((projetoId) => ({ projetoId, responsavelId: id.ana }));
  const antes = await donos();
  for (const lista of [[], [a, b], [a, b, c, pago], [a, b, pago], [a, b, b]]) {
    const r = await desativarUsuario(id.beto, para(lista));
    expect(r.error).toContain("mudaram");
  }
  expect(await donos()).toEqual(antes);
  expect((await prisma.user.findUniqueOrThrow({ where: { id: id.beto } })).active).toBe(true);
  expect(await prisma.historicoEvento.count()).toBe(0);
});

it("não entrega projeto a quem não pode receber", async () => {
  await prisma.user.update({ where: { id: id.caio }, data: { active: false } });
  for (const destino of [id.vis, id.caio, id.beto, "00000000-0000-4000-8000-000000000999"]) {
    const r = await desativarUsuario(id.beto, abertos.map((projetoId, i) => ({ projetoId, responsavelId: i ? destino : id.ana })));
    expect(r.success).toBe(false);
  }
  expect(new Set(Object.values(await donos()))).toEqual(new Set([id.beto]));
});

it("só o admin distribui, e não desativa a si mesmo", async () => {
  expect((await desativarUsuario(id.admin, [])).success).toBe(false);
  entrarComo("ana");
  expect(await buscarCarteira(id.beto)).toBeNull();
  expect((await desativarUsuario(id.caio, [])).success).toBe(false);
  expect((await reativarUsuario(id.caio)).success).toBe(false);
  expect(await prisma.user.count({ where: { active: false } })).toBe(0);
});

it("a tela recebe só projetos em aberto e pessoas aptas", async () => {
  const c = await buscarCarteira(id.beto);
  expect(c?.projetos.map((p) => p.id).sort()).toEqual([...abertos].sort());
  expect(c?.finalizados).toBe(1);
  expect(c?.destinatarios.map((d) => d.name)).toEqual(["admin", "ana", "caio"]);
});

it("quem não tem projeto em aberto sai direto, e pode voltar", async () => {
  expect(await desativarUsuario(id.caio, [])).toEqual({ success: true });
  expect((await desativarUsuario(id.caio, [])).error).toContain("já está desativada");
  expect(await reativarUsuario(id.caio)).toEqual({ success: true });
});

it("projeto criado durante a saída nunca fica com quem saiu", async () => {
  for (let rodada = 0; rodada < 15; rodada++) {
    await prisma.user.update({ where: { id: id.caio }, data: { active: true } });
    await prisma.projeto.deleteMany({ where: { responsavelId: id.caio } });

    entrarComo("caio");
    const f = new FormData();
    f.set("nome", "Na última hora");
    f.set("clienteId", clienteId);
    f.set("dataInicio", "2026-12-29");
    const criacao = criarProjeto(f);
    entrarComo("admin");
    if (rodada % 3) await new Promise((ok) => setTimeout(ok, rodada));
    const saida = desativarUsuario(id.caio, []);
    await Promise.all([criacao, saida]);

    const caio = await prisma.user.findUniqueOrThrow({ where: { id: id.caio } });
    const orfaos = caio.active ? 0 : await prisma.projeto.count({ where: { responsavelId: id.caio } });
    expect(orfaos).toBe(0);
  }
});

it("dois admins desativando um ao outro não deixam o sistema sem admin", async () => {
  await prisma.user.update({ where: { id: id.ana }, data: { role: "ADMIN" } });
  const como = (quem: "admin" | "ana") => ({ user: { id: id[quem], name: quem, email: "", role: "ADMIN" } });
  for (let i = 0; i < 5; i++) {
    await prisma.user.updateMany({ data: { active: true } });
    sessao.atual = como("admin");
    const um = desativarUsuario(id.ana, []);
    sessao.atual = como("ana");
    const outro = desativarUsuario(id.admin, []);
    await Promise.all([um, outro]);
    expect(await prisma.user.count({ where: { role: "ADMIN", active: true } })).toBe(1);
  }
});
