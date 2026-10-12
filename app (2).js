// Aplicação Express do AnalisaC.
// Etapa 1: apenas verificação de saúde e a mensagem "Hello, World!".
// Nas próximas etapas, entram aqui as rotas do analisador léxico e dos analisadores LL(1) e SLR(1).
const express = require("express");
const { version } = require("../package.json");

const app = express();
app.use(express.json());

// Usada pelo healthcheck do Docker para saber se o serviço está pronto
app.get("/api/saude", (req, res) => {
  res.json({ status: "ok" });
});

// Mensagem exibida pelo frontend
app.get("/api/ola", (req, res) => {
  res.json({ mensagem: "Hello, World!", servico: "backend", versao: version });
});

// Qualquer outra rota da API responde 404 em JSON
app.use("/api", (req, res) => {
  res.status(404).json({ erro: "Rota não encontrada" });
});

module.exports = app;
