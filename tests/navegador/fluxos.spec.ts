import { expect, test } from "@playwright/test";
import { criarCliente, criarConta, criarProjeto, entrar, mover, pdf, prisma } from "./apoio";

// A lista de um banco novo: cinco obrigatórios. Dois bastam para percorrer o fluxo.
test.beforeAll(async () => {
  await prisma.tipoDocumento.updateMany({ where: { id: { notIn: ["DARF", "ITR"] } }, data: { obrigatorio: false } });
});

test("documento que falta leva ao envio, e o envio leva à etapa", async ({ page }) => {
  const conta = await criarConta("COLABORADOR");
  const cliente = await criarCliente();
  await entrar(page, conta);

  await page.getByRole("button", { name: "Novo Projeto" }).click();
  await page.getByRole("button", { name: "Criar projeto" }).click();
  await expect(page.getByText("Dê um nome com pelo menos 3 letras.")).toBeVisible();
  await expect(page.getByText("Escolha o cliente deste projeto.")).toBeVisible();

  await page.getByLabel("Nome do Projeto").fill("Custeio da soja");
  await page.getByLabel("Cliente *").fill(cliente.nome);
  await page.getByRole("button", { name: cliente.nome }).click();
  await page.getByRole("button", { name: "Criar projeto" }).click();
  await expect(page.getByRole("heading", { name: "Projeto criado. Faltam 2 documentos" })).toBeVisible();
  await page.getByRole("button", { name: "Enviar depois" }).click();

  const cartao = page.getByRole("button", { name: "Custeio da soja" });
  await expect(cartao).toContainText("Faltam 2 documentos");
  await mover(page, "Custeio da soja", "Em análise");

  // Nada de aviso de canto nem de pedir a data antes da hora.
  await expect(page.getByRole("heading", { name: "Envie 2 documentos para seguir" })).toBeVisible();
  await expect(page.getByText("Data de Envio para Análise")).toBeHidden();

  // Arquivo recusado explica o motivo na linha dele, e dá para tentar de novo.
  await page.getByLabel("Enviar DARF").setInputFiles({ ...pdf(), buffer: Buffer.alloc(5 * 1024 * 1024) });
  await expect(page.getByRole("listitem").getByRole("alert")).toContainText("5,0 MB e o limite é 4 MB");
  await page.getByLabel("Enviar DARF").setInputFiles({ ...pdf(), buffer: Buffer.from("não é um pdf") });
  await expect(page.getByRole("listitem").getByRole("alert")).toContainText("Não conseguimos ler este arquivo");
  await page.getByLabel("Enviar DARF").setInputFiles(pdf());
  await expect(page.getByRole("heading", { name: "Envie 1 documento para seguir" })).toBeVisible();
  await page.getByLabel("Enviar Declaração do ITR").setInputFiles(pdf());
  await page.getByRole("button", { name: "Continuar para Em análise" }).click();

  await expect(page.getByLabel("Data de Envio para Análise")).toHaveValue(/^\d{4}-\d\d-\d\d$/);
  await page.getByRole("button", { name: "Mover projeto" }).click();
  await expect(page.getByText('Projeto movido para "Em análise"')).toBeVisible();
  await expect(cartao).not.toContainText("Falta");
  expect(await prisma.projeto.findFirst({ where: { responsavelId: conta.id } })).toMatchObject({ etapaId: "EM_ANALISE" });
});

test("arrastar o cartão sem documento também abre o envio", async ({ page }) => {
  const conta = await criarConta("COLABORADOR");
  const p = await criarProjeto(conta, (await criarCliente()).id);
  await entrar(page, conta);
  await page.getByRole("button", { name: p.nome }).focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(400);
  await page.keyboard.press("Space");
  await expect(page.getByRole("heading", { name: "Envie 2 documentos para seguir" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(await prisma.projeto.findUnique({ where: { id: p.id } })).toMatchObject({ etapaId: "INICIAL" });
});

test("documento que passou a ser exigido com a tela aberta também abre o envio", async ({ page }) => {
  const conta = await criarConta("COLABORADOR");
  const cliente = await criarCliente();
  const p = await criarProjeto(conta, cliente.id);
  const enviar = (tipoDocumentoId: string) =>
    prisma.documentoUpload.create({
      data: { nomeOriginal: "a.pdf", nomeStorage: `${p.id}-${tipoDocumentoId}`, tamanho: 1, tipo: "application/pdf", uploadPorId: conta.id, clienteId: cliente.id, tipoDocumentoId },
    });
  await enviar("DARF");
  const itr = await enviar("ITR");
  await entrar(page, conta);
  await expect(page.getByRole("button", { name: p.nome })).not.toContainText("Falta");
  await prisma.documentoUpload.delete({ where: { id: itr.id } });

  await mover(page, p.nome, "Em análise");
  await page.getByRole("button", { name: "Mover projeto" }).click();
  await expect(page.getByRole("heading", { name: "Envie 1 documento para seguir" })).toBeVisible();
});

test("cadastra o cliente sem sair do projeto novo", async ({ page }) => {
  await entrar(page, await criarConta("COLABORADOR"));
  await page.getByRole("button", { name: "Novo Projeto" }).click();
  await page.getByLabel("Nome do Projeto").fill("Investimento em pastagem");
  await page.getByLabel("Cliente *").fill("Ninguém com este nome");
  await page.getByRole("button", { name: "Cadastrar cliente novo" }).click();

  const janela = page.getByRole("dialog", { name: "Novo cliente" });
  await janela.getByLabel("Nome *").fill("João da Fazenda Nova");
  await janela.getByLabel("CPF/CNPJ *").fill("123");
  await janela.getByRole("button", { name: "Criar Cliente" }).click();
  await expect(janela.getByRole("alert")).toContainText("são 11 ou 14 números");
  await janela.getByLabel("CPF/CNPJ *").fill("39053344705");
  await janela.getByRole("button", { name: "Criar Cliente" }).click();

  await expect(janela).toBeHidden();
  await expect(page.getByLabel("Cliente *")).toHaveValue("João da Fazenda Nova");
  await expect(page.getByLabel("Nome do Projeto")).toHaveValue("Investimento em pastagem");
  await page.getByRole("button", { name: "Criar projeto" }).click();
  await expect(page.getByRole("heading", { name: /^Projeto criado/ })).toBeVisible();
});

test("sem conexão, o erro fica no formulário e nada digitado se perde", async ({ page }) => {
  const conta = await criarConta("COLABORADOR");
  const p = await criarProjeto(conta, (await criarCliente()).id, "EM_ANALISE");
  await entrar(page, conta);
  await mover(page, p.nome, "Liberado");
  await page.getByLabel("Valor do Projeto").fill("150000");
  await page.getByLabel("Comissão").fill("3000");
  await page.route("**/projetos*", (r) => (r.request().method() === "POST" ? r.abort() : r.continue()));
  await page.getByRole("button", { name: "Mover projeto" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "não respondeu" })).toBeVisible();
  await expect(page.getByLabel("Valor do Projeto")).toHaveValue("150000");

  await page.unroute("**/projetos*");
  await page.getByRole("button", { name: "Mover projeto" }).click();
  await expect(page.getByText('Projeto movido para "Liberado"')).toBeVisible();
});

test("sessão encerrada oferece entrar de novo", async ({ page, context }) => {
  const conta = await criarConta("COLABORADOR");
  const p = await criarProjeto(conta, (await criarCliente()).id, "EM_ANALISE");
  await entrar(page, conta);
  await mover(page, p.nome, "Liberado");
  await page.getByLabel("Valor do Projeto").fill("1000");
  await page.getByLabel("Comissão").fill("10");
  await prisma.user.update({ where: { id: conta.id }, data: { active: false } });
  await page.getByRole("button", { name: "Mover projeto" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Sua sessão terminou" })).toBeVisible();
  await context.clearCookies();
  await page.getByRole("alert").getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/login/);
});

test("perfil de consulta não vê botão que não pode usar", async ({ page }) => {
  await entrar(page, await criarConta("VISUALIZADOR"));
  await expect(page.getByRole("button", { name: "Novo Projeto" })).toBeHidden();
  await page.getByRole("link", { name: "Clientes" }).click();
  await expect(page.getByRole("heading", { name: "Clientes", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Novo Cliente" })).toBeHidden();
});

test("configurações: excluir pede confirmação, e o que está em uso oferece desativar", async ({ page }) => {
  const conta = await criarConta("ADMIN");
  const cliente = await criarCliente();
  const nome = `Laudo ${Date.now()}`;
  await entrar(page, conta);
  await page.getByRole("link", { name: "Configurações" }).click();
  await page.getByPlaceholder("Ex: RG/CPF").fill(nome);
  await page.getByLabel("Documento Obrigatório").uncheck();
  await page.getByRole("button", { name: "Adicionar documento" }).click();
  await expect(page.getByRole("button", { name: `Editar ${nome}` })).toBeVisible();
  await expect(page.getByPlaceholder("Ex: RG/CPF")).toHaveValue("");

  await page.getByPlaceholder("Ex: RG/CPF").fill(nome);
  await page.getByRole("button", { name: "Adicionar documento" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "já está na lista" })).toBeVisible();

  const tipo = await prisma.tipoDocumento.findFirstOrThrow({ where: { nome } });
  await prisma.documentoUpload.create({
    data: { nomeOriginal: "a.pdf", nomeStorage: tipo.id, tamanho: 1, tipo: "application/pdf", uploadPorId: conta.id, clienteId: cliente.id, tipoDocumentoId: tipo.id },
  });
  await page.getByRole("button", { name: `Excluir ${nome}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Excluir documento" }).click();
  await expect(page.getByRole("heading", { name: `"${nome}" não foi excluído` })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Desativar" }).click();
  await expect(page.getByRole("button", { name: `Ativar ${nome}` })).toBeVisible();

  await page.getByRole("button", { name: "Excluir Inicial" }).waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Excluir Liberado" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();
  expect(await prisma.etapa.count({ where: { id: "LIBERADO" } })).toBe(1);
});
