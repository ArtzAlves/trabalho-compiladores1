// Processamento do código-fonte já validado.
// Etapa 3: executa o analisador léxico e monta a resposta de POST /api/analisar.
// Etapa 4: se não houve erro léxico, os tokens seguem para a análise sintática.
// Os campos da etapa 3 não mudam de significado: "sucesso", "mensagem" e "erros"
// continuam se referindo à análise léxica; o resultado sintático fica em "sintatico".
const { contarCaracteres } = require("./validacao");
const { analisarLexico } = require("./scanner");
const { CATEGORIAS } = require("./minic");
const { analisarSintaxe, naoExecutado } = require("./parser");

const PROXIMA_ETAPA = "A análise semântica ainda não foi implementada: ela chega na etapa 5.";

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
    // Decisão de projeto: com erro léxico, o parser não é executado (ver docs/gramatica.md)
    sintatico: totalErros === 0 ? analisarSintaxe(tokens) : naoExecutado(totalErros),
    proximaEtapa: PROXIMA_ETAPA,
  };
}

module.exports = { processarCodigo };
