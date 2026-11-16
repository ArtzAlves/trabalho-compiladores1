// Testes de ponta a ponta da análise sintática (etapa 4): navegador real → nginx → backend.
import { test, expect } from "@playwright/test";

const campo = (page) => page.getByLabel("Código-fonte MiniC");
const resultado = (page) => page.locator("#resultado");
const sintatica = (page) => page.locator("#analise-sintatica");
const no = (page, texto) => sintatica(page).locator(".no-rotulo", { hasText: texto }).first();
const trecho = (page) => sintatica(page).locator("mark.trecho");

async function enviar(page, codigo) {
  await campo(page).fill(codigo);
  await page.getByRole("button", { name: "Analisar código" }).click();
  await expect(sintatica(page)).toBeVisible();
}

const PROGRAMA = "int main() {\n    int resultado = 10 + 5 * 2;\n    return 0;\n}";
const COM_ERRO = "int main() {\n    int x;\n    if (x > ) {\n        x = x + 1\n    }\n    return 0;\n}";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("fluxo completo: código → tokens → AST, com a multiplicação abaixo da adição", async ({ page }) => {
  await enviar(page, PROGRAMA);
  await expect(resultado(page)).toContainText("Análise léxica concluída: 18 tokens reconhecidos");
  await expect(resultado(page)).toContainText("Análise sintática concluída");
  await expect(page.locator("#analise-lexica tbody tr")).toHaveCount(18);
  await expect(sintatica(page)).toContainText("chegaram à mesma AST");
  await sintatica(page).getByRole("button", { name: "Expandir tudo" }).click();
  await expect(sintatica(page).locator(".no-rotulo")).toHaveCount(10);
  const texto = await sintatica(page).locator(".arvore-texto").first().textContent();
  expect(texto).toContain("│   └── Operação: + (adição)\n    │       ├── Literal int: 10\n    │       └── Operação: * (multiplicação)");
});

test("selecionar um nó destaca o trecho no código e mostra a regra da gramática", async ({ page }) => {
  await enviar(page, PROGRAMA);
  await sintatica(page).getByRole("button", { name: "Expandir tudo" }).click();
  await no(page, "Operação: * (multiplicação)").click();
  await expect(trecho(page)).toHaveText("5 * 2");
  await expect(sintatica(page).locator(".detalhe-no")).toContainText('termo = fator { ( "*" | "/" ) fator } ;');
  await no(page, "Declaração: int resultado").click();
  await expect(trecho(page)).toHaveText("int resultado = 10 + 5 * 2;");
});

test("o JSON da AST só aparece quando pedido", async ({ page }) => {
  await enviar(page, PROGRAMA);
  const area = sintatica(page).locator(".json-ast");
  await expect(area).toBeHidden();
  await sintatica(page).getByRole("button", { name: "Exportar AST (JSON)" }).click();
  await expect(area).toBeVisible();
  expect(JSON.parse(await area.inputValue()).tipo).toBe("Programa");
  await sintatica(page).getByRole("button", { name: "Ocultar JSON" }).click();
  await expect(area).toBeHidden();
});

test("associatividade e parênteses aparecem na forma da árvore", async ({ page }) => {
  await enviar(page, "int main() {\n    int a = 20 - 5 - 3;\n    int b = (10 + 5) * 2;\n    return 0;\n}");
  const texto = await sintatica(page).locator(".arvore-texto").first().textContent();
  expect(texto).toContain("│   └── Operação: - (subtração)\n    │       ├── Operação: - (subtração)\n    │       │   ├── Literal int: 20\n    │       │   └── Literal int: 5\n    │       └── Literal int: 3");
  expect(texto).toContain("│   └── Operação: * (multiplicação)\n    │       ├── Operação: + (adição)");
});

test("a árvore é operável só pelo teclado", async ({ page }) => {
  await enviar(page, PROGRAMA);
  const alternar = sintatica(page).getByRole("button", { name: "Expandir Declaração: int resultado" });
  await alternar.focus();
  await page.keyboard.press("Enter");
  await expect(no(page, "Operação: + (adição)")).toBeVisible();
  await no(page, "Operação: + (adição)").focus();
  await page.keyboard.press("Space");
  await expect(trecho(page)).toHaveText("10 + 5 * 2");
  await expect(no(page, "Operação: + (adição)")).toHaveAttribute("aria-pressed", "true");
});

test("erros sintáticos: painel próprio, mensagem com esperado e encontrado, e localização", async ({ page }) => {
  await enviar(page, COM_ERRO);
  await expect(resultado(page)).toContainText("Erros sintáticos encontrados");
  await expect(resultado(page).locator(".erros-lexicos")).toHaveCount(0);
  const itens = sintatica(page).locator(".erros-sintaticos li");
  await expect(itens).toHaveCount(2);
  await expect(itens.nth(0)).toContainText("Erro sintático na linha 3, coluna 13: ao analisar uma expressão, esperava identificador, constante ou '(', mas encontrou ')'.");
  await expect(itens.nth(1)).toContainText("esperava ';'");
  await expect(itens.nth(1)).toContainText("Dica: Verifique se falta ';' no fim da linha 4.");
  await expect(sintatica(page).locator(".arvore-ast")).toHaveCount(0);
  await itens.nth(1).getByRole("button", { name: /Ver no código/ }).click();
  await expect(trecho(page)).toHaveText("}");
});

test("erro léxico: os erros léxicos continuam na tela e o parser não é executado", async ({ page }) => {
  await page.getByLabel("Exemplo").selectOption("com-erros");
  await page.getByRole("button", { name: "Analisar código" }).click();
  await expect(resultado(page)).toContainText("Erros léxicos encontrados");
  await expect(resultado(page)).toContainText("Análise sintática não executada");
  await expect(sintatica(page)).toContainText("corrija o erro léxico primeiro");
  await expect(sintatica(page).locator(".erros-sintaticos")).toHaveCount(0);
  // Corrigido o erro léxico, aparecem os dois erros sintáticos do exemplo
  await campo(page).fill((await campo(page).inputValue()).replace("10 @ 2", "10"));
  await page.getByRole("button", { name: "Analisar código" }).click();
  await expect(sintatica(page).locator(".erros-sintaticos li")).toHaveCount(2);
});

test("cada exemplo válido da interface gera a AST", async ({ page }) => {
  for (const id of ["declaracao", "expressoes", "condicional", "laco", "comentarios"]) {
    await page.getByLabel("Exemplo").selectOption(id);
    await page.getByRole("button", { name: "Analisar código" }).click();
    await expect(sintatica(page).locator(".aviso-titulo").first()).toHaveText("Análise sintática concluída");
    await expect(sintatica(page).locator(".arvore-ast")).toHaveCount(1);
  }
});

test("passo a passo das duas técnicas e tabelas carregadas do backend", async ({ page }) => {
  await enviar(page, "int main() { return 0; }");
  const linhas = sintatica(page).locator(".sintatico-passos tbody tr");
  await expect(linhas.first()).toContainText("Expande Programa → int main ( ) Bloco");
  await page.getByLabel("Técnica").selectOption("slr1");
  await expect(linhas.first()).toContainText("Empilha 'int'");
  await expect(linhas.last()).toContainText("Aceita");
  await sintatica(page).locator("details.gramatica summary").click();
  await expect(sintatica(page).locator("details.gramatica")).toContainText("Tabela SLR(1): 72 estados");
  await expect(sintatica(page).locator("details.gramatica table")).toHaveCount(3);
});

test("passo a passo com controles: a árvore de derivação é construída passo a passo", async ({ page }) => {
  await enviar(page, "int main() { return 0; }");
  const derivacao = sintatica(page).locator(".arvore-derivacao");
  const posicao = sintatica(page).locator(".posicao-sintatica");
  const avancar = sintatica(page).getByRole("button", { name: "Avançar um passo na análise sintática" });
  await expect(derivacao.locator(".simbolo.terminal")).toHaveCount(9);
  await sintatica(page).getByRole("button", { name: "Voltar ao começo da análise sintática" }).click();
  await expect(posicao).toHaveText(/^Passo 0 de \d+$/);
  await expect(derivacao.locator(".no-derivacao")).toHaveCount(1);
  await expect(derivacao).toContainText("Programa (a expandir)");
  await avancar.click();
  await expect(derivacao.locator(".no-derivacao.recente")).toHaveCount(6);
  await expect(sintatica(page).locator(".acao-atual")).toHaveText("Expande Programa → int main ( ) Bloco");
  // O nó do passo atual fica dentro da área visível do quadro da árvore
  for (let k = 0; k < 12; k += 1) await avancar.click();
  const visivel = await derivacao.evaluate((quadro) => {
    const no = quadro.querySelector(".recente").getBoundingClientRect();
    const area = quadro.getBoundingClientRect();
    return no.top >= area.top && no.bottom <= area.bottom;
  });
  expect(visivel).toBe(true);
  await sintatica(page).getByRole("button", { name: "Voltar ao começo da análise sintática" }).click();
  await avancar.click();
  await expect(sintatica(page).locator("tr.passo-atual-linha td").first()).toHaveText("1");
  // Teclado
  await sintatica(page).locator(".visor-sintatico").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(posicao).toHaveText(/^Passo 3 de /);
  await page.keyboard.press("End");
  await expect(avancar).toBeDisabled();
  // SLR(1): de baixo para cima
  await page.getByLabel("Técnica").selectOption("slr1");
  await sintatica(page).getByRole("button", { name: "Voltar ao começo da análise sintática" }).click();
  await expect(derivacao).toContainText("(nada reconhecido ainda)");
  await avancar.click();
  await avancar.click();
  await expect(derivacao.locator(".raiz-derivacao > .no-derivacao")).toHaveCount(2);
});

test("reprodução automática do passo a passo sintático avança sozinha e pode ser pausada", async ({ page }) => {
  await enviar(page, "int main() { return 0; }");
  await page.getByLabel("Velocidade", { exact: false }).last().selectOption("400");
  const reproduzir = sintatica(page).getByRole("button", { name: "Avanço automático da análise sintática" });
  await reproduzir.click();
  await expect(reproduzir).toHaveText("⏸ Pausar");
  await expect(sintatica(page).locator(".posicao-sintatica")).toHaveText(/^Passo [3-9] de /, { timeout: 5000 });
  await reproduzir.click();
  await expect(reproduzir).toHaveText("▶ Reproduzir");
  const parado = await sintatica(page).locator(".posicao-sintatica").textContent();
  await page.waitForTimeout(900);
  await expect(sintatica(page).locator(".posicao-sintatica")).toHaveText(parado);
});

test("programa no limite de tamanho não trava a interface", async ({ page }) => {
  const linha = "    x = x + 1;\n";
  const codigo = `int main() {\n${linha.repeat(1300)}    return 0;\n}`;
  expect(codigo.length).toBeLessThanOrEqual(20000);
  await enviar(page, codigo);
  await expect(sintatica(page).locator(".aviso-titulo").first()).toHaveText("Análise sintática concluída");
  await expect(sintatica(page).locator(".sintatico-passos .aviso-nota")).toContainText("até 400 tokens");
  await sintatica(page).getByRole("button", { name: "Recolher tudo" }).click();
  await expect(sintatica(page).locator(".no-rotulo:visible")).toHaveCount(2);
});

test("entrada vazia continua sendo recusada e esconde a análise sintática", async ({ page }) => {
  await enviar(page, PROGRAMA);
  await campo(page).fill("");
  await page.getByRole("button", { name: "Analisar código" }).click();
  await expect(resultado(page)).toContainText("Informe um código-fonte antes de solicitar a análise.");
  await expect(sintatica(page)).toBeHidden();
});

test.describe("celular (375 px, toque)", () => {
  test.use({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true });

  test("a árvore e os erros cabem na tela, sem rolagem horizontal da página", async ({ page }) => {
    await enviar(page, PROGRAMA);
    await sintatica(page).getByRole("button", { name: "Expandir tudo" }).tap();
    await no(page, "Operação: * (multiplicação)").tap();
    await expect(trecho(page)).toHaveText("5 * 2");
    const semRolagem = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    expect(await semRolagem()).toBe(true);
    const alturas = await sintatica(page).locator(".barra-arvore button").evaluateAll((bs) => bs.map((b) => b.getBoundingClientRect().height));
    expect(Math.min(...alturas)).toBeGreaterThanOrEqual(40);
    await enviar(page, COM_ERRO);
    await expect(sintatica(page).locator(".erros-sintaticos li")).toHaveCount(2);
    expect(await semRolagem()).toBe(true);
  });
});
