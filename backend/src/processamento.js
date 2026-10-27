// Processamento do código-fonte já validado.
// Etapa 3: executa o analisador léxico e monta a resposta de POST /api/analisar.
// Na etapa 4, o resultado das análises LL(1) e SLR(1) entrará aqui, a partir dos tokens.
const { contarCaracteres } = require("./validacao");
const { analisarLexico } = require("./scanner");
const { CATEGORIAS } = require("./minic");

const PROXIMA_ETAPA = "A análise sintática (LL(1) e SLR(1)) ainda não foi implementada: ela chega na etapa 4.";

const plural = (n, singular, varios) => `${n} ${n === 1 ? singular : varios}`;

function montarMensagem(totalTokens, totalErros) {
  const tokens = plural(totalTokens, "token reconhecido", "tokens reconhecidos");
  if (totalErros === 0) return `Análise léxica concluída: ${tokens}, nenhum erro léxico.`;
  return `Análise léxica concluída com ${plural(totalErros, "erro léxico", "erros léxicos")}; ${tokens}.`;
}

function processarCodigo(codigo) {
  const { tokens, erros, comentarios, errosOmitidos } = analisarLexico(codigo);
  const totalErros = erros.length + errosOmitidos;

  const porCategoria = Object.fromEntries(CATEGORIAS.map((categoria) => [categoria, 0]));
  for (const { tipo } of tokens) porCategoria[tipo] += 1;

  return {
    sucesso: totalErros === 0,
    mensagem: montarMensagem(tokens.length, totalErros),
    tokens,
    erros,
    comentarios,
    resumo: {
      linhas: codigo.split(/\r\n|\r|\n/).length,
      caracteres: contarCaracteres(codigo),
      tokens: tokens.length,
      erros: totalErros,
      errosOmitidos,
      comentarios: comentarios.length,
      porCategoria,
    },
    proximaEtapa: PROXIMA_ETAPA,
  };
}

module.exports = { processarCodigo };
