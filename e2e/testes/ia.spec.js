// Testes de ponta a ponta do assistente de IA (diferencial opcional).
// Não entram na suíte padrão, porque dependem do modelo:
//   npm run test:ia          → com o Ollama no ar e o modelo llama3.2 baixado (@ia-real)
//   npm run test:ia-parada   → com o contêiner do Ollama parado (@ia-parada)
// Com o modelo real, o texto da resposta varia; os testes conferem só que uma
// explicação chega, vem identificada como gerada por IA e não quebra a página.
import { test, expect } from "@playwright/test";

const PROGRAMA = "int main() {\n    int resultado = 10 + 5 * 2;\n    return 0;\n}";
const COM_ERRO = "int main() {\n    int x = 1\n    return 0;\n}";
const sintatica = (page) => page.locator("#analise-sintatica");

async function enviar(page, codigo) {
  await page.goto("/");
  await page.getByLabel("Código-fonte MiniC").fill(codigo);
  await page.getByRole("button", { name: "Analisar código" }).click();
  await expect(sintatica(page)).toBeVisible();
}

test.describe("com o modelo real @ia @ia-real", () => {
  test.setTimeout(400000);
  const resposta = { timeout: 180000 };

  test("explica o nó da multiplicação selecionado na AST", async ({ page }) => {
    await enviar(page, PROGRAMA);
    await sintatica(page).getByRole("button", { name: "Expandir tudo" }).click();
    await sintatica(page).locator(".no-rotulo", { hasText: "Operação: * (multiplicação)" }).click();
    const quadro = sintatica(page).locator(".detalhe-no .quadro-ia");
    await quadro.getByRole("button", { name: "Explicar com IA" }).click();
    await expect(quadro.locator(".ia-carregando")).toBeVisible();
    await expect(quadro.locator(".ia-selo")).toContainText("Explicação gerada por IA (llama3.2)", resposta);
    expect((await quadro.locator(".ia-texto").textContent()).length).toBeGreaterThan(80);
    await expect(quadro.getByRole("button", { name: "Explicar com IA" })).toBeEnabled();
  });

  test("explica o erro sintático a partir do diagnóstico do parser", async ({ page }) => {
    await enviar(page, COM_ERRO);
    const quadro = sintatica(page).locator(".erros-sintaticos .quadro-ia").first();
    await quadro.getByRole("button", { name: "Entender erro com IA" }).click();
    await expect(quadro.locator(".ia-selo")).toBeVisible(resposta);
    await expect(sintatica(page).locator(".erros-sintaticos .erro-mensagem")).toContainText("esperava ';'");
  });

  test("explica um token e responde a uma pergunta conceitual", async ({ page }) => {
    await enviar(page, PROGRAMA);
    await page.locator("#analise-lexica tbody tr", { hasText: "resultado" }).first().click();
    const token = page.locator("#analise-lexica .quadro-ia");
    await token.getByRole("button", { name: "Explicar token com IA" }).click();
    await expect(token.locator(".ia-selo")).toBeVisible(resposta);
    await page.getByLabel("Sua pergunta").fill("O que é um símbolo terminal?");
    const professor = sintatica(page).locator(".sintatico-ia .quadro-ia");
    await professor.getByRole("button", { name: "Perguntar" }).click();
    await expect(professor.locator(".ia-selo")).toBeVisible(resposta);
  });
});

// Etapa 5: diagnóstico semântico e símbolo da tabela
test.describe("análise semântica com o modelo real @ia @ia-real", () => {
  test.setTimeout(400000);
  const resposta = { timeout: 180000 };
  const semantica = (page) => page.locator("#analise-semantica");

  test("explica um erro semântico e um símbolo da tabela", async ({ page }) => {
    await enviar(page, "int main() {\n    int x = 10;\n    total = x + 5;\n    return 0;\n}");
    const erro = semantica(page).locator(".diagnostico .quadro-ia").first();
    await erro.getByRole("button", { name: "Entender erro com IA" }).click();
    await expect(erro.locator(".ia-selo")).toContainText("Explicação gerada por IA (llama3.2)", resposta);
    expect((await erro.locator(".ia-texto").textContent()).length).toBeGreaterThan(80);
    await semantica(page).locator('tr[data-simbolo="1"] .nome-simbolo').click();
    const simbolo = semantica(page).locator(".detalhe-semantico .quadro-ia");
    await simbolo.getByRole("button", { name: "Explicar símbolo com IA" }).click();
    await expect(simbolo.locator(".ia-selo")).toBeVisible(resposta);
  });
});

test.describe("com o Ollama parado @ia @ia-parada", () => {
  test("a IA avisa que está indisponível, e a análise continua funcionando", async ({ page }) => {
    await enviar(page, PROGRAMA);
    await expect(sintatica(page).locator(".aviso-titulo").first()).toHaveText("Análise sintática concluída");
    await sintatica(page).getByRole("button", { name: "Expandir tudo" }).click();
    await sintatica(page).locator(".no-rotulo", { hasText: "Operação: * (multiplicação)" }).click();
    const quadro = sintatica(page).locator(".detalhe-no .quadro-ia");
    await quadro.getByRole("button", { name: "Explicar com IA" }).click();
    await expect(quadro.locator(".ia-erro")).toContainText("não está disponível", { timeout: 30000 });
    await expect(quadro.locator(".ia-texto")).toHaveCount(0);
    // Nada mais foi afetado: a árvore responde e uma nova análise funciona
    await expect(sintatica(page).locator("mark.trecho")).toHaveText("5 * 2");
    await page.getByRole("button", { name: "Analisar código" }).click();
    await expect(page.locator("#analise-lexica tbody tr")).toHaveCount(18);
  });
});
