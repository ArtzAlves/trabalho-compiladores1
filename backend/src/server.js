const { criarApp } = require("./app");

const PORTA = process.env.PORT || 3000;

const servidor = criarApp().listen(PORTA, () => {
  console.log(`AnalisaC backend ouvindo na porta ${PORTA}`);
});

// Encerra de forma limpa quando o Docker para o contêiner
process.on("SIGTERM", () => servidor.close(() => process.exit(0)));
