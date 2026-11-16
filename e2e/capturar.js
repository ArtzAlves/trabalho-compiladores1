// Gera os prints da interface usados no README (docs/interface*.png).
// Requer a aplicação em execução: docker compose up -d --wait
import { chromium } from "@playwright/test";

const ENDERECO = process.env.ANALISAC_URL || "http://localhost:8090";
const DOCS = new URL("../docs/", import.meta.url);
const salvar = (page, nome) => page.screenshot({ path: new URL(nome, DOCS).pathname, fullPage: true });

const navegador = await chromium.launch();

async function abrir(viewport) {
  const page = await navegador.newPage({ viewport, deviceScaleFactor: 1.5 });
  await page.goto(ENDERECO);
  await page.locator("#selo-servidor", { hasText: "conectado" }).waitFor();
  return page;
}

async function analisarExemplo(page, id) {
  await page.getByLabel("Exemplo").selectOption(id);
  await page.getByRole("button", { name: "Analisar código" }).click();
  await page.locator("#analise-lexica .visor").waitFor();
}

// 1. Análise léxica no meio do passo a passo (operador composto <=)
let page = await abrir({ width: 1366, height: 900 });
await analisarExemplo(page, "laco");
await page.getByRole("button", { name: "Ir para o início" }).click();
for (let k = 0; k < 30; k += 1) await page.getByRole("button", { name: "Próximo passo" }).click();
await salvar(page, "interface.png");

// 2. Erros léxicos com dicas
await analisarExemplo(page, "erros-lexicos");
await salvar(page, "interface-erros.png");

// 3. Entrada vazia (validação da etapa 2)
await page.getByRole("button", { name: "Limpar" }).click();
await page.getByRole("button", { name: "Analisar código" }).click();
await page.locator("#resultado .aviso-entrada").waitFor();
await salvar(page, "interface-entrada-vazia.png");
await page.close();

// 4. Celular: o passo a passo em coluna única
page = await abrir({ width: 390, height: 844 });
await analisarExemplo(page, "comentarios");
await page.getByRole("button", { name: "Ir para o início" }).click();
for (let k = 0; k < 6; k += 1) await page.getByRole("button", { name: "Próximo passo" }).click();
await page.locator("#analise-lexica").scrollIntoViewIfNeeded();
await page.screenshot({ path: new URL("interface-celular.png", DOCS).pathname });

// 5. Etapa 4: AST com um nó selecionado (a multiplicação de 10 + 5 * 2)
const secao = (p) => p.locator("#analise-sintatica");
async function analisarCodigo(p, codigo) {
  await p.getByLabel("Código-fonte MiniC").fill(codigo);
  await p.getByRole("button", { name: "Analisar código" }).click();
  await secao(p).waitFor();
}
page = await abrir({ width: 1366, height: 900 });
await analisarCodigo(page, "int main() {\n    int resultado = 10 + 5 * 2;\n    int outro = (20 - 5 - 3) * 2;\n    if (resultado > outro) {\n        resultado = outro;\n    }\n    return 0;\n}");
await secao(page).getByRole("button", { name: "Expandir Declaração: int resultado" }).click();
await secao(page).getByRole("button", { name: "Expandir Operação: + (adição)" }).click();
await secao(page).locator(".no-rotulo", { hasText: "Operação: * (multiplicação)" }).first().click();
await secao(page).screenshot({ path: new URL("sintatico-ast.png", DOCS).pathname });

// 5b. Etapa 4: passo a passo com a árvore de derivação em construção (LL(1), no meio da análise)
await analisarCodigo(page, "int main() {\n    int r = 10 + 5 * 2;\n    return 0;\n}");
await secao(page).getByRole("button", { name: "Voltar ao começo da análise sintática" }).click();
for (let k = 0; k < 24; k += 1) await secao(page).getByRole("button", { name: "Avançar um passo na análise sintática" }).click();
await secao(page).locator(".sintatico-passos").screenshot({ path: new URL("sintatico-passos-ll1.png", DOCS).pathname });
await page.getByLabel("Técnica").selectOption("slr1");
await secao(page).getByRole("button", { name: "Voltar ao começo da análise sintática" }).click();
for (let k = 0; k < 22; k += 1) await secao(page).getByRole("button", { name: "Avançar um passo na análise sintática" }).click();
await secao(page).locator(".sintatico-passos").screenshot({ path: new URL("sintatico-passos-slr1.png", DOCS).pathname });

// 6. Etapa 4: erros sintáticos (o exemplo com erros, sem o erro léxico)
await analisarCodigo(page, "int main() {\n    int x;\n    x = 10;\n    if (x > ) {\n        x = x + 1\n    }\n    return 0;\n}");
await secao(page).getByRole("button", { name: /Ver no código o erro sintático da linha 6/ }).click();
await secao(page).screenshot({ path: new URL("sintatico-erros.png", DOCS).pathname });
await page.close();

// 7. Etapa 4 no celular
page = await abrir({ width: 390, height: 844 });
await analisarCodigo(page, "int main() {\n    int r = 10 + 5 * 2;\n    return 0;\n}");
await secao(page).getByRole("button", { name: "Expandir tudo" }).click();
await secao(page).locator(".no-rotulo", { hasText: "Operação: * (multiplicação)" }).first().click();
await secao(page).locator(".sintatico-arvore").scrollIntoViewIfNeeded();
await page.screenshot({ path: new URL("sintatico-celular.png", DOCS).pathname });

await navegador.close();
console.log("Prints salvos em docs/: interface.png, interface-erros.png, interface-entrada-vazia.png, interface-celular.png, sintatico-ast.png, sintatico-erros.png e sintatico-celular.png");
