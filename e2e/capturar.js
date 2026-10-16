// Gera os prints da interface usados no README (docs/interface*.png).
// Requer a aplicação em execução: docker compose up -d --wait
import { chromium } from "@playwright/test";

const ENDERECO = process.env.ANALISAC_URL || "http://localhost:8090";
const DOCS = new URL("../docs/", import.meta.url);

const navegador = await chromium.launch();
const page = await navegador.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 });

await page.goto(ENDERECO);
await page.locator("#selo-servidor", { hasText: "conectado" }).waitFor();
await page.getByLabel("Exemplo").selectOption("laco");
await page.getByRole("button", { name: "Analisar código" }).click();
await page.locator("#resultado .aviso-sucesso").waitFor();
await page.screenshot({ path: new URL("interface.png", DOCS).pathname, fullPage: true });

await page.getByRole("button", { name: "Limpar" }).click();
await page.getByRole("button", { name: "Analisar código" }).click();
await page.locator("#resultado .aviso-entrada").waitFor();
await page.screenshot({ path: new URL("interface-entrada-vazia.png", DOCS).pathname, fullPage: true });

await navegador.close();
console.log("Prints salvos em docs/interface.png e docs/interface-entrada-vazia.png");
