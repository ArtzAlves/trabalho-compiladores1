// Processamento do código-fonte já validado.
// Etapa 2: o backend apenas confirma o recebimento e mede o texto.
// Nas próximas etapas, os analisadores léxico, LL(1) e SLR(1) serão chamados daqui,
// e o resultado deles entrará no objeto "resultado".
const { contarCaracteres } = require("./validacao");

function processarCodigo(codigo) {
  return {
    mensagem: "Código recebido com sucesso.",
    resultado: {
      linhas: codigo.split(/\r\n|\r|\n/).length,
      caracteres: contarCaracteres(codigo),
      analises: "As análises léxica e sintática serão implementadas nas próximas etapas.",
    },
  };
}

module.exports = { processarCodigo };
