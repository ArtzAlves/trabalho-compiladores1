// Gera os prints da análise semântica (etapa 5) usados no README e em docs/semantica.md.
// Requer a aplicação em execução: docker compose up -d --wait
// Uso: npm run capturar:semantico
import { chromium } from "@playwright/test";

const ENDERECO = process.env.ANALISAC_URL || "http://localhost:8090";
const DOCS = new URL("../docs/", import.meta.url);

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
  await page.locator("#analise-semantica .semantico-colunas").waitFor();
}

// Print só da seção semântica (ou de um trecho dela)
async function salvarSecao(page, nome, alvo = "#analise-semantica") {
  await page.locator(alvo).screenshot({ path: new URL(nome, DOCS).pathname });
}

// 1. Diagnósticos do exemplo de erros semânticos, com o primeiro erro destacado no código
let page = await abrir({ width: 1366, height: 900 });
await analisarExemplo(page, "erros-semanticos");
await page.locator("#analise-semantica .diagnostico").nth(1).getByRole("button", { name: /Ver no código/ }).click();
await salvarSecao(page, "semantico-erros.png", "#analise-semantica .semantico-colunas");

// 2. Caixas de resultado das três fases
await page.locator("#resultado").screenshot({ path: new URL("semantico-resultado.png", DOCS).pathname });

// 3. Tabela de símbolos com o x interno selecionado (sombreamento)
await analisarExemplo(page, "escopos");
await page.locator('#analise-semantica tr[data-simbolo="4"] .nome-simbolo').click();
await page.locator("#analise-semantica .tabela-simbolos").scrollIntoViewIfNeeded();
await salvarSecao(page, "semantico-tabela.png", "#analise-semantica .semantico-colunas");

// 4. Modo guiado: declaração do x interno, com a pilha de escopos
for (let k = 0; k < 11; k += 1) await page.locator("#analise-semantica").getByRole("button", { name: "Próximo ▶" }).click();
await salvarSecao(page, "semantico-passos.png", "#analise-semantica .semantico-colunas");

// 5. Ir do diagnóstico ao nó da AST
await analisarExemplo(page, "erros-semanticos");
await page.locator("#analise-semantica .diagnostico").first().getByRole("button", { name: /Ver na árvore sintática/ }).click();
await salvarSecao(page, "semantico-ast.png", "#analise-sintatica .sintatico-arvore");
await page.close();

// 6. Celular
page = await abrir({ width: 390, height: 844 });
await analisarExemplo(page, "erros-semanticos");
await page.locator("#analise-semantica .diagnostico").first().scrollIntoViewIfNeeded();
await page.screenshot({ path: new URL("semantico-celular.png", DOCS).pathname });
await page.close();

await navegador.close();
console.log("Prints da análise semântica gravados em docs/.");
