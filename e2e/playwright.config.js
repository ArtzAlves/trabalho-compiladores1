// Os testes rodam contra a aplicação já em execução no Docker Compose.
// Endereço padrão: http://localhost:8090 (mude com ANALISAC_URL).
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./testes",
  fullyParallel: true,
  retries: 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "relatorio" }]],
  outputDir: "resultados",
  use: {
    baseURL: process.env.ANALISAC_URL || "http://localhost:8090",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
