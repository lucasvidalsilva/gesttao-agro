import { beforeEach, describe, expect, it, vi } from "vitest";

const sessao = vi.hoisted(() => ({ atual: null as null | { user: { id: string; name: string; email: string; role: string } } }));
vi.mock("@/auth", () => ({ auth: async () => sessao.atual }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { KanbanStatus } from "@/types";
import * as projetos from "@/features/projetos/actions";
import * as clientes from "@/features/clientes/actions";
import * as usuarios from "@/features/usuarios/actions";
import { buscarDadosNotificacoes } from "@/features/historico/notifications";
import { buscarDashboardData } from "@/features/historico/consultas";
import { POST } from "@/app/api/upload/route";
import { GET } from "@/app/api/documentos/download/route";

const PDF = "%PDF-1.7\nconteudo ficticio";
const ids = {
  admin: "00000000-0000-4000-8000-000000000001",
  ana: "00000000-0000-4000-8000-000000000002",
  beto: "00000000-0000-4000-8000-000000000003",
  vis: "00000000-0000-4000-8000-000000000004",
};
let doBeto: { clienteId: string; projetoId: string };

function entrarComo(quem: keyof typeof ids | null) {
  const role = { admin: "ADMIN", ana: "COLABORADOR", beto: "COLABORADOR", vis: "VISUALIZADOR" };
  sessao.atual = quem && { user: { id: ids[quem], name: quem, email: `${quem}@teste.local`, role: role[quem] } };
}

function form(campos: Record<string, string>) {
  const f = new FormData();
  Object.entries(campos).forEach(([k, v]) => f.set(k, v));
  return f;
}

function enviar(campos: Record<string, string>, nome = "doc.pdf", conteudo: BlobPart = PDF) {
  const f = form(campos);
  f.set("file", new File([conteudo], nome, { type: "application/pdf" }));
  return POST(new NextRequest("http://local/api/upload", { method: "POST", body: f }));
}

const baixar = (id: string) => GET(new NextRequest(`http://local/api/documentos/download?id=${id}`));

beforeEach(async () => {
  await prisma.$executeRawUnsafe('TRUNCATE users, clientes, tipos_documentos, limites_uso CASCADE');
  for (const [nome, id] of Object.entries(ids)) {
    entrarComo(nome as keyof typeof ids);
    await prisma.user.create({ data: { id, name: nome, email: `${nome}@teste.local`, role: sessao.atual!.user.role } });
  }
  const c = await prisma.cliente.create({
    data: {
      nome: "Cliente do Beto", cpfCnpj: "10000000001", telefone: "62900000000", dataNascimento: new Date(),
      projetos: { create: { nome: "Projeto do Beto", dataInicio: new Date(), responsavelId: ids.beto, criadorId: ids.ana } },
    },
    include: { projetos: true },
  });
  doBeto = { clienteId: c.id, projetoId: c.projetos[0].id };
});

describe("clientes", () => {
  it("todos veem nome e contato, só o responsável e o admin veem o CPF", async () => {
    for (const [quem, cpf] of [["ana", null], ["vis", null], ["beto", "10000000001"], ["admin", "10000000001"]] as const) {
      entrarComo(quem);
      const [c] = await clientes.buscarClientes();
      expect([quem, c.nome, c.telefone, c.cpfCnpj]).toEqual([quem, "Cliente do Beto", "62900000000", cpf]);
    }
  });

  it("a lista para criar projeto não leva CPF", async () => {
    entrarComo("ana");
    expect(JSON.stringify(await clientes.buscarClientesSimples())).not.toContain("10000000001");
  });

  it("quem não é responsável não abre nem altera o cadastro", async () => {
    entrarComo("ana");
    expect(await clientes.buscarClienteDetalhe(doBeto.clienteId)).toBeNull();
    const r = await clientes.atualizarCliente(form({ id: doBeto.clienteId, nome: "Invadido", cpfCnpj: "10000000001" }));
    expect(r.success).toBe(false);
    expect((await prisma.cliente.findFirstOrThrow()).nome).toBe("Cliente do Beto");
  });

  it("o responsável altera o cadastro", async () => {
    entrarComo("beto");
    const dados = { id: doBeto.clienteId, nome: "Nome novo", cpfCnpj: "100.000.000-01", telefone: "", email: "", dataNascimento: "", observacoes: "" };
    expect(await clientes.atualizarCliente(form(dados))).toMatchObject({ success: true });
  });
});

describe("projetos", () => {
  it("ter criado o projeto não dá acesso depois que ele passou para outro", async () => {
    entrarComo("ana");
    expect(await projetos.buscarProjetos()).toHaveLength(0);
    expect(await projetos.buscarProjetoDetalhe(doBeto.projetoId)).toBeNull();
    entrarComo("beto");
    expect(await projetos.buscarProjetos()).toHaveLength(1);
    expect(await projetos.buscarProjetoDetalhe(doBeto.projetoId)).not.toBeNull();
  });

  it("filtrar por outro responsável não amplia o acesso", async () => {
    entrarComo("ana");
    expect(await projetos.buscarProjetos({ responsavelId: ids.beto })).toHaveLength(0);
  });

  it("quem não é responsável não move nem reordena", async () => {
    entrarComo("ana");
    const mover = await projetos.moverCard(doBeto.projetoId, KanbanStatus.EM_ANALISE, form({ dataEnvioAnalise: "2026-12-29" }));
    const ordenar = await projetos.reordenarCards([{ id: doBeto.projetoId, posicao: 9 }]);
    expect([mover.success, ordenar.success]).toEqual([false, false]);
    expect(await prisma.projeto.findFirstOrThrow()).toMatchObject({ status: "INICIAL", posicao: 0 });
  });

  it("o responsável move, e a mudança entra no histórico", async () => {
    entrarComo("beto");
    expect(await projetos.moverCard(doBeto.projetoId, KanbanStatus.EM_ANALISE, form({ dataEnvioAnalise: "2026-12-29" }))).toMatchObject({ success: true });
    expect(await prisma.historicoEvento.count({ where: { tipo: "MOVIMENTACAO" } })).toBe(1);
  });

  it("busca ignora maiúsculas", async () => {
    entrarComo("beto");
    expect(await projetos.buscarProjetos({ busca: "PROJETO DO" })).toHaveLength(1);
  });
});

describe("documentos", () => {
  it("só o responsável e o admin enviam e baixam, no projeto e no cliente", async () => {
    for (const alvo of [{ projetoId: doBeto.projetoId }, { clienteId: doBeto.clienteId }] as Record<string, string>[]) {
      entrarComo("ana");
      expect((await enviar(alvo)).status).toBe(404);
      entrarComo("beto");
      const resposta = await enviar(alvo);
      expect(resposta.status).toBe(201);
      const { documento } = await resposta.json();
      const status: Record<string, number> = {};
      for (const quem of ["beto", "admin", "ana", "vis"] as const) {
        entrarComo(quem);
        status[quem] = (await baixar(documento.id)).status;
      }
      expect(status).toEqual({ beto: 200, admin: 200, ana: 404, vis: 404 });
    }
  });

  it("devolve o mesmo conteúdo, com nome acentuado", async () => {
    entrarComo("beto");
    const { documento } = await (await enviar({ projetoId: doBeto.projetoId }, "certidão.pdf")).json();
    const r = await baixar(documento.id);
    expect(await r.text()).toBe(PDF);
    expect(r.headers.get("content-disposition")).toContain("certid%C3%A3o.pdf");
  });

  it("recusa conteúdo falso, extensão fora da lista e arquivo grande", async () => {
    entrarComo("beto");
    const alvo = { projetoId: doBeto.projetoId };
    expect((await enviar(alvo, "falso.pdf", "<script>1</script>")).status).toBe(400);
    expect((await enviar(alvo, "pagina.html", PDF)).status).toBe(400);
    expect((await enviar(alvo, "x.constructor", PDF)).status).toBe(400);
    expect((await enviar(alvo, "grande.pdf", PDF + "x".repeat(4 * 1024 * 1024))).status).toBe(400);
    expect(await prisma.documentoUpload.count()).toBe(0);
  });

  it("não aceita item de checklist de outro projeto", async () => {
    const outro = await prisma.projeto.create({
      data: {
        nome: "Da Ana", dataInicio: new Date(), clienteId: doBeto.clienteId, responsavelId: ids.ana, criadorId: ids.ana,
        checklistItems: { create: { nome: "Item" } },
      },
      include: { checklistItems: true },
    });
    entrarComo("beto");
    expect((await enviar({ projetoId: doBeto.projetoId, checklistItemId: outro.checklistItems[0].id })).status).toBe(404);
  });

  it("limita a 10 envios por minuto, mesmo simultâneos", async () => {
    entrarComo("beto");
    const respostas = await Promise.all(Array.from({ length: 13 }, () => enviar({ projetoId: doBeto.projetoId })));
    expect(respostas.filter((r) => r.status === 429)).toHaveLength(3);
  });
});

describe("administração e avisos", () => {
  it("avisos só trazem o que é da pessoa", async () => {
    await prisma.projeto.updateMany({ data: { status: "COM_PENDENCIA" } });
    await prisma.historicoEvento.create({ data: { tipo: "OBSERVACAO", descricao: "x", userId: ids.beto, projetoId: doBeto.projetoId } });
    await prisma.historicoEvento.create({ data: { tipo: "ALTERACAO", descricao: "geral", userId: ids.admin } });
    entrarComo("ana");
    expect(await buscarDadosNotificacoes()).toEqual({ aniversariantes: [], pendencias: [], recentes: [] });
    entrarComo("beto");
    const n = await buscarDadosNotificacoes();
    expect([n.pendencias.length, n.recentes.length]).toEqual([1, 1]);
  });

  it("colaborador não administra usuários nem vê o painel", async () => {
    entrarComo("ana");
    expect(await usuarios.buscarUsuarios()).toEqual([]);
    expect(await usuarios.buscarColaboradores()).toEqual([]);
    expect((await usuarios.desativarUsuario(ids.beto, [{ projetoId: doBeto.projetoId, responsavelId: ids.ana }])).success).toBe(false);
    expect((await usuarios.resetarSenha(form({ userId: ids.beto, newPassword: "x".repeat(12) }))).success).toBe(false);
    await expect(buscarDashboardData()).rejects.toThrow("Não autorizado");
  });

  it("sem sessão nada é devolvido", async () => {
    entrarComo(null);
    expect(await clientes.buscarClientes()).toEqual([]);
    expect(await clientes.buscarClientesSimples()).toEqual([]);
    expect(await projetos.buscarProjetos()).toEqual([]);
    expect((await enviar({ projetoId: doBeto.projetoId })).status).toBe(401);
    expect((await baixar("x")).status).toBe(401);
  });

  it("visualizador não escreve", async () => {
    entrarComo("vis");
    expect((await clientes.criarCliente(form({ nome: "Novo", cpfCnpj: "10000000002" }))).success).toBe(false);
    expect((await projetos.criarProjeto(form({ nome: "Novo", clienteId: doBeto.clienteId, dataInicio: "2026-12-29" }))).success).toBe(false);
    expect((await enviar({ projetoId: doBeto.projetoId })).status).toBe(403);
  });
});

it("todas as tabelas têm RLS ligado", async () => {
  const abertas = await prisma.$queryRaw<{ relname: string }[]>`
    SELECT relname::text FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND NOT relrowsecurity`;
  expect(abertas).toEqual([]);
});
