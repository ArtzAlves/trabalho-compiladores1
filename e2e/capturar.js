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

await navegador.close();
console.log("Prints salvos em docs/: interface.png, interface-erros.png, interface-entrada-vazia.png e interface-celular.png");
