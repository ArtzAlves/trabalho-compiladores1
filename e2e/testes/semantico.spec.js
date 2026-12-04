// Testes de ponta a ponta da análise semântica (etapa 5): navegador real → nginx → backend.
import { test, expect } from "@playwright/test";

const campo = (page) => page.getByLabel("Código-fonte MiniC");
const resultado = (page) => page.locator("#resultado");
const semantica = (page) => page.locator("#analise-semantica");
const sintatica = (page) => page.locator("#analise-sintatica");

async function enviar(page, codigo) {
  await campo(page).fill(codigo);
  await page.getByRole("button", { name: "Analisar código" }).click();
  await expect(resultado(page)).toContainText("Análise léxica");
}

const VALIDO = "int main() {\n    int x = 10;\n    {\n        float y = 2.5;\n        int x = 20;\n        y = y + x;\n    }\n    return x;\n}";
const COM_ERRO = "int main() {\n    int x = 10;\n    total = x + 5;\n    return 0;\n}";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("fluxo completo: tokens → AST → tabela de símbolos por escopo, com sombreamento", async ({ page }) => {
  await enviar(page, VALIDO);
  await expect(resultado(page)).toContainText("Análise sintática concluída");
  await expect(resultado(page)).toContainText("Análise semântica concluída");
  await expect(page.locator("#analise-lexica tbody tr").first()).toBeVisible();
  await expect(sintatica(page).locator(".no-rotulo").first()).toBeVisible();
  await expect(semantica(page)).toBeVisible();
  await expect(semantica(page).locator(".escopo-titulo strong")).toHaveText(["Escopo global", "Escopo da função main", "Escopo: bloco (linha 3)"]);
  await expect(semantica(page).locator("tr.linha-simbolo")).toHaveCount(4);
  await expect(semantica(page).locator('tr[data-simbolo="3"]')).toContainText("sombreia 'x' de “main” (linha 2)");
});

test("selecionar um símbolo destaca a declaração e os usos no código", async ({ page }) => {
  await enviar(page, VALIDO);
  await semantica(page).locator('tr[data-simbolo="1"] .nome-simbolo').click();
  await expect(semantica(page).locator(".codigo-semantico mark.trecho-declaracao")).toHaveText("x");
  await expect(semantica(page).locator(".codigo-semantico mark.trecho-uso")).toHaveText(["x"]);
  await expect(semantica(page).locator(".semantico-codigo .descricao")).toContainText("Símbolo 'x' (int, escopo “main”)");
  await expect(semantica(page).locator(".detalhe-semantico")).toContainText("Lido emlinha 8, coluna 12");
});

test("erro semântico: mensagem didática com posição, regra violada, correção e destaque", async ({ page }) => {
  await enviar(page, COM_ERRO);
  const caixa = resultado(page).locator(".aviso-semantico-erros");
  await expect(caixa).toContainText("Erro semântico");
  await expect(caixa).toContainText("1 erro semântico");
  const erro = semantica(page).locator(".diagnostico").first();
  await expect(erro.locator(".selo-fase")).toHaveText("x:T Erro semântico");
  await expect(erro).toContainText("Erro semântico na linha 3, coluna 5: o identificador 'total' foi usado como destino de uma atribuição");
  await expect(erro).toContainText("IDENTIFICADOR_NAO_DECLARADO");
  await expect(erro).toContainText("Declare a variável antes de usá-la, por exemplo: int total;");
  await erro.getByRole("button", { name: /Ver no código/ }).click();
  await expect(semantica(page).locator(".codigo-semantico mark.trecho")).toHaveText("total");
});

test("“Ver nó na AST” leva ao nó da árvore sintática que originou o erro", async ({ page }) => {
  await enviar(page, COM_ERRO);
  await semantica(page).locator(".diagnostico").first().getByRole("button", { name: /Ver na árvore sintática/ }).click();
  await expect(sintatica(page).locator(".no-ast.selecionado .no-texto").first()).toHaveText("Atribuição: total =");
  await expect(sintatica(page).locator(".detalhe-no")).toContainText("Identificador não declarado");
});

test("os três tipos de erro têm selos distintos e escritos", async ({ page }) => {
  await enviar(page, "int main() {\n    int x = 10 @ 2;\n}");
  await expect(resultado(page).locator(".aviso-lexico > .selo-fase")).toHaveText("Aa Erro léxico");
  await expect(resultado(page)).toContainText("Análise semântica não executada");
  await expect(semantica(page)).toContainText("não foi executada porque há erro léxico");

  await enviar(page, "int main() {\n    int x = 1\n}");
  await expect(resultado(page).locator(".aviso-sintatico-erros .selo-fase")).toHaveText("{ } Erro sintático");
  await expect(semantica(page)).toContainText("não foi executada porque há erro sintático");

  await enviar(page, COM_ERRO);
  await expect(resultado(page).locator(".aviso-semantico-erros .selo-fase")).toHaveText("x:T Erro semântico");
});

test("exemplo de erros semânticos: três erros e três alertas, cada um com a sua regra", async ({ page }) => {
  await page.getByLabel("Exemplo").selectOption("erros-semanticos");
  await page.getByRole("button", { name: "Analisar código" }).click();
  await expect(semantica(page).locator(".diagnostico")).toHaveCount(6);
  const regras = await semantica(page).locator(".diagnostico").evaluateAll((itens) => itens.map((i) => i.dataset.regra));
  expect(regras).toEqual(["IDENTIFICADOR_NAO_DECLARADO", "IDENTIFICADOR_NAO_DECLARADO", "REDECLARACAO", "CONVERSAO_COM_PERDA", "CONDICAO_NAO_LOGICA", "RETORNO_COM_CONVERSAO"]);
  await expect(semantica(page).locator(".diagnostico-alerta .selo-fase")).toHaveText(["⚠ Alerta semântico", "⚠ Alerta semântico", "⚠ Alerta semântico"]);
  await expect(semantica(page).locator(".codigo-semantico .margem-erro")).toHaveCount(3);
  await expect(semantica(page).locator(".codigo-semantico .margem-alerta")).toHaveCount(3);
});

test("passo a passo guiado mostra a pilha de escopos", async ({ page }) => {
  await page.getByLabel("Exemplo").selectOption("escopos");
  await page.getByRole("button", { name: "Analisar código" }).click();
  const passos = semantica(page).locator(".semantico-passos");
  for (let k = 0; k < 11; k++) await passos.getByRole("button", { name: "Próximo ▶" }).click();
  await expect(passos.locator(".passo-atual")).toContainText("sombreia");
  await expect(passos.locator(".pilha-escopos li strong")).toHaveText(["bloco (linha 4) (topo)", "main", "global"]);
  await expect(semantica(page).locator(".codigo-semantico mark.trecho")).toHaveText("x");
  await passos.getByRole("button", { name: "Fim ⏭" }).click();
  await expect(passos.locator(".passo-atual")).toContainText("Fim do percurso");
});

test("no celular, a seção semântica não cria rolagem horizontal na página", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByLabel("Exemplo").selectOption("erros-semanticos");
  await page.getByRole("button", { name: "Analisar código" }).click();
  await expect(semantica(page).locator(".diagnostico").first()).toBeVisible();
  const larguras = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  expect(larguras[0]).toBeLessThanOrEqual(larguras[1]);
});
