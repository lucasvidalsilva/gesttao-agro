import { expect, test, type Page } from "@playwright/test";
import { criarConta, entrar, prisma } from "./apoio";

test("a entrada mostra que está trabalhando até a tela abrir", async ({ page }) => {
  const conta = await criarConta("COLABORADOR");
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(conta.email);
  await page.getByLabel("Senha", { exact: true }).fill("senha errada");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "não conferem" })).toBeVisible();

  // Rede lenta de propósito: o aviso não pode sumir entre a senha aceita e a próxima tela.
  await page.route("**/*", async (r) => {
    if (r.request().resourceType() === "fetch") await new Promise((ok) => setTimeout(ok, 1200));
    await r.continue();
  });
  await page.getByLabel("Senha", { exact: true }).fill(conta.senha);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("button", { name: "Conferindo..." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Abrindo seus projetos..." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Entrar", exact: true })).toBeHidden();
  await expect(page.getByRole("heading", { name: "Projetos", level: 1 })).toBeVisible();
});

async function percorrer(page: Page) {
  const titulos: string[] = [];
  const guia = page.getByRole("dialog");
  for (;;) {
    const titulo = (await guia.getByRole("heading").textContent())!;
    titulos.push(titulo);
    // O balão cabe inteiro na tela em todos os passos.
    await page.waitForTimeout(350);
    for (const botao of await guia.getByRole("button").all()) await expect(botao).toBeInViewport({ ratio: 1 });
    if (titulos.length > 1) await expect(guia.locator(".outline-acao")).toBeVisible();
    const fim = guia.getByRole("button", { name: "Concluir" });
    if (await fim.isVisible()) {
      await fim.click();
      return titulos;
    }
    await guia.getByRole("button", { name: /^(Começar|Próximo)$/ }).click();
    await expect(guia.getByRole("heading")).not.toHaveText(titulo);
  }
}

const COMUM = ["O quadro de projetos", "Ache qualquer coisa", "Avisos do dia", "Painel", "Clientes", "Tudo pronto"];
const SO_ADMIN = ["Usuários", "Configurações", "Proteja sua conta"];

for (const [perfil, tem, naoTem] of [
  ["ADMIN", [...COMUM, ...SO_ADMIN, "Comece um projeto aqui"], []],
  ["COLABORADOR", [...COMUM, "Comece um projeto aqui"], SO_ADMIN],
  ["VISUALIZADOR", COMUM, [...SO_ADMIN, "Comece um projeto aqui"]],
] as const) {
  test(`guia de primeiro acesso: ${perfil}`, async ({ page }) => {
    const conta = await criarConta(perfil, { guiaVisto: false });
    await entrar(page, conta).catch(() => {});
    await expect(page.getByRole("heading", { name: "Boas-vindas ao Gestão Agro, Maria" })).toBeVisible();
    const titulos = await percorrer(page);
    expect(titulos).toEqual(expect.arrayContaining([...tem]));
    for (const t of naoTem) expect(titulos).not.toContain(t);

    // Só na primeira vez, mas dá para rever de qualquer tela.
    await expect.poll(async () => (await prisma.user.findUnique({ where: { id: conta.id } }))?.guiaVistoEm).not.toBeNull();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Projetos", level: 1 })).toBeVisible();
    await expect(page.getByRole("dialog")).toBeHidden();
    await page.getByRole("link", { name: "Clientes" }).click();
    await page.getByRole("button", { name: "Como usar" }).click();
    await expect(page.getByRole("heading", { name: /^Boas-vindas/ })).toBeVisible();
  });
}

test("guia no celular abre o menu para mostrar os itens", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await entrar(page, await criarConta("ADMIN", { guiaVisto: false })).catch(() => {});
  await expect(page.getByRole("heading", { name: /^Boas-vindas/ })).toBeVisible();
  expect(await percorrer(page)).toHaveLength(11);
  await expect(page.getByRole("link", { name: "Clientes" })).toBeHidden();
});
