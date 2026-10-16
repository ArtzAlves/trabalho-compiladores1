// Executado com o contêiner do backend PARADO (ver scripts/testar.sh):
//   docker compose stop backend && npm run test:backend-parado
// Verifica a falha de comunicação real, sem simulação: o nginx não alcança o backend.
import { test, expect } from "@playwright/test";

test("@backend-parado servidor fora do ar: selo indisponível e mensagem de comunicação", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#selo-servidor")).toHaveText("indisponível");

  await page.getByRole("button", { name: "Analisar código" }).click();
  await expect(page.locator("#resultado")).toContainText("Falha de comunicação");
  await expect(page.locator("#resultado")).not.toContainText(/nginx|Bad Gateway/i);
  await expect(page.getByRole("button", { name: "Analisar código" })).toBeEnabled();
  await expect(page.getByLabel("Código-fonte MiniC")).not.toHaveValue("");
});
