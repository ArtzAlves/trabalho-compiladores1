// Testes de ponta a ponta: navegador real → nginx → backend, tudo no Docker Compose.
import { test, expect } from "@playwright/test";
import { EXEMPLOS } from "../../frontend/public/js/exemplos.js";

const campo = (page) => page.getByLabel("Código-fonte MiniC");
const botao = (page) => page.getByRole("button", { name: /Analisar código|Enviando/ });
const resultado = (page) => page.locator("#resultado");

// Registra as chamadas a /api/analisar feitas pela página
function vigiarEnvios(page) {
  const envios = [];
  page.on("request", (req) => {
    if (req.url().endsWith("/api/analisar")) envios.push(req.postDataJSON());
  });
  return envios;
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("a tela identifica o sistema, a linguagem e mostra o servidor conectado", async ({ page }) => {
  await expect(page).toHaveTitle(/AnalisaC/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("AnalisaC");
  await expect(page.locator("#linguagem")).toContainText("MiniC");
  await expect(page.locator("#linguagem")).toContainText("subconjunto de C");
  await expect(campo(page)).toBeVisible();
  await expect(botao(page)).toBeEnabled();
  await expect(page.getByLabel("Exemplo")).toBeVisible();
  await expect(page.locator("#selo-servidor")).toHaveText("conectado");
});

for (const exemplo of EXEMPLOS) {
  test(`o exemplo "${exemplo.titulo}" é carregado, enviado e analisado`, async ({ page }) => {
    const envios = vigiarEnvios(page);
    await page.getByLabel("Exemplo").selectOption(exemplo.id);
    await expect(campo(page)).toHaveValue(exemplo.codigo);
    await expect(page.locator("#descricao-exemplo")).toHaveText(exemplo.demonstra);

    await botao(page).click();
    await expect(resultado(page)).toContainText(exemplo.comErros ? "Erros léxicos encontrados" : "Análise léxica concluída");
    await expect(resultado(page).locator(".medidas dd").first()).toHaveText(String(exemplo.codigo.split("\n").length));
    await expect(page.locator("#analise-lexica .tabela-tokens tbody tr").first()).toBeVisible();
    expect(envios).toEqual([{ codigo: exemplo.codigo }]);
  });
}

test("fluxo completo: escolher exemplo, editar e analisar o código editado", async ({ page }) => {
  const envios = vigiarEnvios(page);
  await page.getByLabel("Exemplo").selectOption("condicional");
  await campo(page).click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("\n// comentário do aluno");

  const editado = EXEMPLOS.find((e) => e.id === "condicional").codigo + "\n// comentário do aluno";
  await expect(campo(page)).toHaveValue(editado);
  await expect(page.getByLabel("Exemplo")).toHaveValue("");

  await botao(page).click();
  await expect(resultado(page)).toContainText("Análise léxica concluída");
  expect(envios).toEqual([{ codigo: editado }]);
  await expect(campo(page)).toHaveValue(editado);
});

test("escolher outro exemplo substitui o código anterior", async ({ page }) => {
  await campo(page).fill("int main() { return 1; }");
  await page.getByLabel("Exemplo").selectOption("laco");
  await expect(campo(page)).toHaveValue(EXEMPLOS.find((e) => e.id === "laco").codigo);
});

test("caracteres especiais chegam ao backend e são contados corretamente", async ({ page }) => {
  const codigo = "char c;\nc = 'ç'; /* → ✓ 🚀 \"aspas\" \\ <tag> */";
  await campo(page).fill(codigo);
  await botao(page).click();
  // 'ç' não cabe num char de C: é um erro léxico, mas o texto chega intacto
  await expect(resultado(page)).toContainText("Erros léxicos encontrados");
  await expect(resultado(page)).toContainText("'ç' não cabe num char");
  await expect(page.locator("#analise-lexica .fonte")).toHaveText(codigo);
  await expect(resultado(page).locator(".medidas dd").nth(0)).toHaveText("2");
  await expect(resultado(page).locator(".medidas dd").nth(1)).toHaveText(String([...codigo].length));
});

test("Ctrl+Enter envia o código", async ({ page }) => {
  await campo(page).click();
  await page.keyboard.press("Control+Enter");
  await expect(resultado(page)).toContainText("Análise léxica concluída");
});

test("entrada vazia mostra orientação e não faz requisição", async ({ page }) => {
  const envios = vigiarEnvios(page);
  await page.getByRole("button", { name: "Limpar" }).click();
  await botao(page).click();
  await expect(resultado(page)).toContainText("Problema na entrada");
  await expect(resultado(page)).toContainText("Informe um código-fonte antes de solicitar a análise.");
  await expect(campo(page)).toBeFocused();
  expect(envios).toEqual([]);
});

test("entrada só com espaços mostra orientação e não faz requisição", async ({ page }) => {
  const envios = vigiarEnvios(page);
  await campo(page).fill("   \n\t   ");
  await botao(page).click();
  await expect(resultado(page)).toContainText("apenas espaços em branco");
  expect(envios).toEqual([]);
});

test("o backend valida a entrada mesmo quando a interface é contornada", async ({ request }) => {
  const r = await request.post("/api/analisar", { data: { codigo: "   " } });
  expect(r.status()).toBe(400);
  expect((await r.json()).erro.codigo).toBe("CODIGO_EM_BRANCO");

  const semCampo = await request.post("/api/analisar", { data: { texto: "int x;" } });
  expect(semCampo.status()).toBe(400);
  expect((await semCampo.json()).erro.codigo).toBe("CAMPO_AUSENTE");
});

test("erro de entrada vindo do backend (código grande demais) é exibido", async ({ page }) => {
  await campo(page).fill("x".repeat(20001));
  await botao(page).click();
  await expect(resultado(page)).toContainText("Problema na entrada");
  await expect(resultado(page)).toContainText("excede o limite");
});

test("falha de rede mostra falha de comunicação e mantém a interface utilizável", async ({ page }) => {
  await page.route("**/api/analisar", (rota) => rota.abort("connectionrefused"));
  await botao(page).click();
  await expect(resultado(page)).toContainText("Falha de comunicação");
  await expect(resultado(page)).toContainText("Não foi possível comunicar com o servidor");
  await expect(botao(page)).toBeEnabled();
  await expect(botao(page)).toHaveText("Analisar código");

  // Quando a rede volta, o mesmo código pode ser reenviado
  await page.unroute("**/api/analisar");
  await botao(page).click();
  await expect(resultado(page)).toContainText("Análise léxica concluída");
});

test("página de erro 502 do proxy é tratada como falha de comunicação", async ({ page }) => {
  await page.route("**/api/analisar", (rota) =>
    rota.fulfill({ status: 502, contentType: "text/html", body: "<html>502 Bad Gateway</html>" }),
  );
  await botao(page).click();
  await expect(resultado(page)).toContainText("Falha de comunicação");
});

test("erro interno do servidor mostra mensagem genérica sem detalhes", async ({ page }) => {
  await page.route("**/api/analisar", (rota) =>
    rota.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ recebido: false, erro: { tipo: "interno", mensagem: "TypeError at /app/src/x.js:10" } }),
    }),
  );
  await botao(page).click();
  await expect(resultado(page)).toContainText("Erro inesperado");
  await expect(resultado(page)).not.toContainText("/app/src");
});

test("em tela de celular não há rolagem horizontal", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  const larguras = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  expect(larguras[0]).toBeLessThanOrEqual(larguras[1]);
});
