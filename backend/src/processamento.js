// Processamento do código-fonte já validado.
// Etapa 3: executa o analisador léxico e monta a resposta de POST /api/analisar.
// Etapa 4: se não houve erro léxico, os tokens seguem para a análise sintática.
// Etapa 5: se a AST foi construída, ela segue para a análise semântica (campo "semantico").
// Os campos da etapa 3 não mudam de significado: "sucesso", "mensagem" e "erros"
// continuam se referindo à análise léxica; o resultado sintático fica em "sintatico".
const { contarCaracteres } = require("./validacao");
const { analisarLexico } = require("./scanner");
const { CATEGORIAS } = require("./minic");
const { analisarSintaxe, naoExecutado, MAX_TOKENS_PASSOS } = require("./parser");
const semantico = require("./semantico");

const PROXIMA_ETAPA = "A análise semântica (etapa 5) verifica declarações, escopos e tipos. A representação semântica mais elaborada, com a árvore anotada, chega na etapa 6.";

const plural = (n, singular, varios) => `${n} ${n === 1 ? singular : varios}`;

function montarMensagem(totalTokens, totalErros) {
  const tokens = plural(totalTokens, "token reconhecido", "tokens reconhecidos");
  if (totalErros === 0) return `Análise léxica concluída: ${tokens}, nenhum erro léxico.`;
  return `Análise léxica concluída com ${plural(totalErros, "erro léxico", "erros léxicos")}; ${tokens}.`;
}

function processarCodigo(codigo) {
  const { tokens, erros, comentarios, errosOmitidos } = analisarLexico(codigo);
  const totalErros = erros.length + errosOmitidos;
  const sintatico = totalErros === 0 ? analisarSintaxe(tokens) : naoExecutado(totalErros);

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
    sintatico,
    // Etapa 5. Decisão de projeto: só roda sobre uma AST completa (ver docs/semantica.md)
    semantico: analisarSemanticaSePossivel(sintatico, tokens, codigo, totalErros),
    proximaEtapa: PROXIMA_ETAPA,
  };
}

function analisarSemanticaSePossivel(sintatico, tokens, codigo, totalErrosLexicos) {
  if (totalErrosLexicos > 0) {
    return semantico.naoExecutado("A análise semântica não foi executada porque há erro léxico. Sem os tokens corretos não existe árvore sintática para verificar declarações e tipos.");
  }
  if (!sintatico.sucesso || !sintatico.ast) {
    return semantico.naoExecutado("A análise semântica não foi executada porque há erro sintático. Ela percorre a árvore sintática (AST), que só é construída quando o programa segue a gramática; com a árvore incompleta, ela apontaria erros que não existem.");
  }
  return semantico.analisarSemantica(sintatico.ast, { tokens, codigo, registrarPassos: tokens.length <= MAX_TOKENS_PASSOS });
}

module.exports = { processarCodigo };
