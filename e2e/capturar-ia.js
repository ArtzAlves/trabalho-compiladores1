// Gera os prints da demonstração do assistente de IA (docs/demo-*.png), seguindo
// o roteiro do enunciado. Requer a aplicação no ar e o modelo baixado:
//   docker compose up -d --wait && docker compose exec ollama ollama pull llama3.2
import { chromium } from "@playwright/test";

const ENDERECO = process.env.ANALISAC_URL || "http://localhost:8090";
const DOCS = new URL("../docs/", import.meta.url);
const caminho = (nome) => new URL(nome, DOCS).pathname;
const PROGRAMA = "int main() {\n    int resultado = 10 + 5 * 2;\n    return 0;\n}";
const COM_ERRO = "int main() {\n    int resultado = 10 + 5 * 2\n    return 0;\n}";
const ESPERA = { timeout: 180000 };

const navegador = await chromium.launch();
const page = await navegador.newPage({ viewport: { width: 1366, height: 900 }, deviceScaleFactor: 1.5 });
const lexica = page.locator("#analise-lexica");
const sintatica = page.locator("#analise-sintatica");

async function analisar(codigo) {
  await page.getByLabel("Código-fonte MiniC").fill(codigo);
  await page.getByRole("button", { name: "Analisar código" }).click();
  await sintatica.waitFor();
}

// Passos 1 a 3: aplicação aberta, código inserido, tokens
await page.goto(ENDERECO);
await page.locator("#selo-servidor", { hasText: "conectado" }).waitFor();
await analisar(PROGRAMA);
await page.screenshot({ path: caminho("demo-1-codigo-e-resultado.png") });
await lexica.locator("tbody tr", { hasText: "resultado" }).first().click();
const quadroToken = lexica.locator(".quadro-ia");
await quadroToken.getByRole("button", { name: "Explicar token com IA" }).click();
await quadroToken.locator(".ia-selo").waitFor(ESPERA);
await lexica.screenshot({ path: caminho("demo-2-tokens.png") });

// Passos 4 a 7: AST, nó da multiplicação e explicação da IA
await sintatica.getByRole("button", { name: "Expandir tudo" }).click();
await sintatica.locator(".no-rotulo", { hasText: "Operação: * (multiplicação)" }).click();
const quadroNo = sintatica.locator(".detalhe-no .quadro-ia");
await quadroNo.getByRole("button", { name: "Explicar com IA" }).click();
await quadroNo.locator(".ia-selo").waitFor(ESPERA);
await sintatica.locator(".sintatico-arvore").screenshot({ path: caminho("demo-3-ast-explicada-pela-ia.png") });

// Professor virtual
await page.getByLabel("Sua pergunta").fill("Qual é a diferença entre árvore de derivação e AST?");
const professor = sintatica.locator(".sintatico-ia");
await professor.getByRole("button", { name: "Perguntar" }).click();
await professor.locator(".ia-selo").waitFor(ESPERA);
await professor.screenshot({ path: caminho("demo-4-professor-virtual.png") });

// Passos 8 e 9: erro sintático e a explicação do diagnóstico do parser
await analisar(COM_ERRO);
const quadroErro = sintatica.locator(".erros-sintaticos .quadro-ia").first();
await quadroErro.getByRole("button", { name: "Entender erro com IA" }).click();
await quadroErro.locator(".ia-selo").waitFor(ESPERA);
await sintatica.locator(".erros-sintaticos").screenshot({ path: caminho("demo-5-erro-explicado-pela-ia.png") });

// Textos obtidos, para o registro em docs/
const texto = async (quadro) => (await quadro.locator(".ia-texto").textContent()).trim();
console.log(JSON.stringify({ erro: await texto(quadroErro) }, null, 1));
await navegador.close();
console.log("Prints salvos em docs/: demo-1 a demo-5.");
