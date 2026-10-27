// Testes de ponta a ponta da análise léxica: navegador real → nginx → backend.
import { test, expect } from "@playwright/test";

const campo = (page) => page.getByLabel("Código-fonte MiniC");
const analisar = (page) => page.getByRole("button", { name: "Analisar código" });
const resultado = (page) => page.locator("#resultado");
const analise = (page) => page.locator("#analise-lexica");
const atual = (page) => page.locator("#analise-lexica .fonte .tk.atual");

async function enviar(page, codigo) {
  await campo(page).fill(codigo);
  await analisar(page).click();
  await expect(analise(page)).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("a tabela de tokens reproduz o exemplo do enunciado, com tipo, lexema, linha e coluna", async ({ page }) => {
  await enviar(page, "int numero = 10;");
  await expect(resultado(page)).toContainText("Análise léxica concluída: 5 tokens reconhecidos, nenhum erro léxico.");
  const linhas = analise(page).locator("tbody tr");
  await expect(linhas).toHaveCount(5);
  const esperado = [
    ["1", "int", "Palavra reservada", "1", "1"],
    ["2", "numero", "Identificador", "1", "5"],
    ["3", "=", "Operador", "1", "12"],
    ["4", "10", "Literal inteiro", "1", "14"],
    ["5", ";", "Delimitador", "1", "16"],
  ];
  for (const [k, colunas] of esperado.entries()) {
    const celulas = await linhas.nth(k).locator("td").allTextContents();
    expect(celulas.slice(0, 5)).toEqual(colunas);
  }
});

test("erro léxico aparece com linha, coluna, dica e destaque no código, sem quebrar a página", async ({ page }) => {
  await enviar(page, "int x;\nx = 10 @ 2;");
  await expect(resultado(page)).toContainText("Erros léxicos encontrados");
  await expect(resultado(page).locator(".erro-mensagem")).toHaveText(
    "Erro léxico na linha 2, coluna 8: caractere não reconhecido '@'.",
  );
  await expect(resultado(page).locator(".erro-dica")).toContainText("Dica:");
  await expect(analise(page).locator(".fonte .tk-erro")).toHaveText("@");
  // Os tokens válidos continuam na tabela
  await expect(analise(page).locator("tbody tr")).toHaveCount(8);
  await expect(resultado(page)).not.toContainText(/stack|at \/|Error:/);

  // Corrigir e analisar de novo funciona
  await enviar(page, "int x;\nx = 10 * 2;");
  await expect(resultado(page)).toContainText("Análise léxica concluída");
  await expect(analise(page).locator(".fonte .tk-erro")).toHaveCount(0);
});

test("o exemplo de erros léxicos mostra os 7 erros, cada um com dica", async ({ page }) => {
  await page.getByLabel("Exemplo").selectOption("erros-lexicos");
  await analisar(page).click();
  await expect(resultado(page).locator(".erros-lexicos li")).toHaveCount(7);
  await expect(resultado(page).locator(".erro-dica")).toHaveCount(7);
  for (const trecho of ["#include", "preço", "octal", "++", "&&", "parte fracionária", "string"]) {
    await expect(resultado(page).locator(".erros-lexicos")).toContainText(trecho);
  }
});

test("“Ver no código” leva o passo a passo até o erro", async ({ page }) => {
  await enviar(page, "int a;\n\n\na = 1 $ 2;");
  await resultado(page).getByRole("button", { name: /Ver no código/ }).click();
  await expect(atual(page)).toHaveText("$");
  await expect(analise(page).locator(".explicacao")).toContainText("caractere não reconhecido '$'");
  await expect(analise(page).locator(".visor")).toBeFocused();
});

test("passo a passo com os botões: início, próximo, anterior e fim", async ({ page }) => {
  await enviar(page, "while (i <= n) i = i + 1;");
  const contador = analise(page).locator(".contador");
  await expect(contador).toHaveText("Fim · 12 passos");
  await page.getByRole("button", { name: "Ir para o início" }).click();
  await expect(contador).toHaveText("Início");
  await page.getByRole("button", { name: "Próximo passo" }).click();
  await expect(atual(page)).toHaveText("while");
  await expect(analise(page).locator(".explicacao")).toContainText("Palavra reservada");
  for (let k = 0; k < 3; k += 1) await page.getByRole("button", { name: "Próximo passo" }).click();
  await expect(atual(page)).toHaveText("<=");
  await expect(analise(page).locator(".explicacao")).toContainText("operador composto <=");
  await page.getByRole("button", { name: "Passo anterior" }).click();
  await expect(atual(page)).toHaveText("i");
  await page.getByRole("button", { name: "Ir para o fim" }).click();
  await expect(atual(page)).toHaveCount(0);
});

test("passo a passo pelo teclado, no visor do código", async ({ page }) => {
  await enviar(page, "int x;");
  await analise(page).locator(".visor").focus();
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(atual(page)).toHaveText("x");
  await page.keyboard.press("ArrowLeft");
  await expect(atual(page)).toHaveText("int");
  await page.keyboard.press("End");
  await expect(analise(page).locator(".contador")).toHaveText("Fim · 3 passos");
});

test("clicar numa linha da tabela destaca o token no código, e clicar no código destaca a linha", async ({ page }) => {
  await enviar(page, "int x;\nx = 42;");
  await analise(page).locator("tbody tr", { hasText: "42" }).click();
  await expect(atual(page)).toHaveText("42");
  await analise(page).locator(".fonte .tk", { hasText: "=" }).click();
  await expect(analise(page).locator("tbody tr.atual td").nth(1)).toHaveText("=");
});

test("reprodução automática avança sozinha e para no fim", async ({ page }) => {
  await enviar(page, "x = 1;");
  await analise(page).getByLabel("Velocidade").selectOption("rapida");
  await page.getByRole("button", { name: /Reproduzir/ }).click();
  await expect(page.getByRole("button", { name: /Pausar/ })).toBeVisible();
  await expect(atual(page)).toHaveText("=", { timeout: 3000 });
  await expect(analise(page).locator(".contador")).toHaveText("Fim · 4 passos", { timeout: 5000 });
  await expect(page.getByRole("button", { name: /Reproduzir/ })).toBeVisible();
});

test("comentários aparecem no código, mas ficam fora da tabela e da sequência de tokens", async ({ page }) => {
  await page.getByLabel("Exemplo").selectOption("comentarios");
  await analisar(page).click();
  await expect(analise(page).locator(".fonte .tk-comentario")).toHaveCount(2);
  await expect(analise(page).locator("tbody")).not.toContainText("//");
  await expect(analise(page).locator(".fluxo-tokens")).not.toContainText("nota da prova");
  await expect(analise(page).locator('.legenda-categorias li[data-categoria="COMENTARIO"] .quantidade')).toHaveText("2");
});

test("o tutorial curto explica token, lexema e padrão", async ({ page }) => {
  await page.getByText("O que o analisador léxico faz?").click();
  const ajuda = page.locator("#ajuda");
  await expect(ajuda).toContainText("lexema");
  await expect(ajuda).toContainText("token");
  await expect(ajuda).toContainText("padrão");
});

test("um programa grande (perto do limite) é analisado e exibido", async ({ page }) => {
  const codigo = "int main() {\n" + "    soma = soma + i * 2; // acumula\n".repeat(500) + "}";
  await enviar(page, codigo);
  await expect(resultado(page)).toContainText("Análise léxica concluída");
  await expect(analise(page).locator("tbody tr")).toHaveCount(5 + 500 * 8 + 1);
});

test.describe("celular (375 px, toque)", () => {
  test.use({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true });

  test("depois da análise, a página não rola na horizontal e o passo a passo funciona por toque", async ({ page }) => {
    await page.getByLabel("Exemplo").selectOption("laco");
    await analisar(page).tap();
    await expect(analise(page)).toBeVisible();
    const [largura, janela] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    expect(largura).toBeLessThanOrEqual(janela);

    await page.getByRole("button", { name: "Ir para o início" }).tap();
    await page.getByRole("button", { name: "Próximo passo" }).tap();
    await expect(atual(page)).toHaveText("int");
    await analise(page).locator("tbody tr").nth(4).tap();
    await expect(atual(page)).toHaveText("{");
  });

  test("os botões do passo a passo têm alvo de toque de pelo menos 24 × 24 px", async ({ page }) => {
    await enviar(page, "int x;");
    for (const caixa of await analise(page).locator(".controles button").evaluateAll((bs) =>
      bs.map((b) => b.getBoundingClientRect()).map(({ width, height }) => ({ width, height })),
    )) {
      expect(caixa.width).toBeGreaterThanOrEqual(24);
      expect(caixa.height).toBeGreaterThanOrEqual(24);
    }
  });
});
