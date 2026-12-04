// Aplicação Express do AnalisaC.
// Etapa 1: verificação de saúde e a mensagem "Hello, World!".
// Etapa 2: recebimento e validação do código-fonte (POST /api/analisar).
// Etapa 3: POST /api/analisar devolve os tokens e os erros léxicos.
// Etapa 5: a resposta ganha o campo "semantico" (tabela de símbolos e erros
//          semânticos) e cada análise pode deixar uma linha de log no console.
// Etapa 4: a resposta ganha o campo "sintatico" (AST e erros sintáticos);
//          GET /api/gramatica devolve a gramática e as tabelas LL(1) e SLR(1);
//          POST /api/ia/explicar (opcional) pede uma explicação ao Ollama.
//
// criarApp recebe as dependências por parâmetro para que os testes possam
// trocar o processamento (por exemplo, para simular um erro inesperado).
const express = require("express");
const { version } = require("../package.json");
const { validarRequisicao } = require("./validacao");
const { processarCodigo } = require("./processamento");
const { descreverGramatica } = require("./parser");
const { explicar: explicarComIA, ErroDeIA } = require("./ia");

// Limite do corpo HTTP. O limite em caracteres do código fica em validacao.js;
// este é maior para comportar a codificação UTF-8 e as aspas escapadas do JSON.
const LIMITE_CORPO = "256kb";

const ERRO_INTERNO = {
  tipo: "interno",
  codigo: "ERRO_INTERNO",
  mensagem: "Ocorreu um erro inesperado no servidor. Tente novamente em instantes.",
};

function responderErro(res, status, erro) {
  res.status(status).json({ recebido: false, erro });
}

// Linha de log de uma análise (etapa 5, "logs visíveis"): resume o resultado de
// cada fase sem copiar o código do estudante. Ligada com ANALISAC_LOG=1.
function resumirAnalise(r, milissegundos) {
  const sint = !r.sintatico?.executado ? "não executado" : r.sintatico.sucesso ? "ok" : `${r.sintatico.erros.length} erro(s)`;
  const sem = r.semantico;
  const semTexto = !sem?.executado
    ? "não executado"
    : `${sem.erros.length} erro(s), ${sem.alertas.length} alerta(s), ${sem.tabelaSimbolos.length} símbolo(s)${[...sem.erros, ...sem.alertas].length ? ` [${[...sem.erros, ...sem.alertas].slice(0, 5).map((d) => `${d.regra}@${d.linha}:${d.coluna}`).join(", ")}]` : ""}`;
  return `[analisar] ${r.resumo.linhas} linha(s), ${r.tokens.length} token(s) | léxico: ${r.sucesso ? "ok" : `${r.resumo.erros} erro(s)`} | sintático: ${sint} | semântico: ${semTexto} | ${milissegundos} ms`;
}

const registroPadrao = process.env.ANALISAC_LOG === "1" ? console.log : () => {};

function criarApp({ processar = processarCodigo, registrarErro = console.error, explicar = explicarComIA, registrarAnalise = registroPadrao } = {}) {
  const app = express();
  app.disable("x-powered-by");

  // Usada pelo healthcheck do Docker para saber se o serviço está pronto
  app.get("/api/saude", (req, res) => {
    res.json({ status: "ok" });
  });

  // Mensagem da etapa 1, mantida por compatibilidade
  app.get("/api/ola", (req, res) => {
    res.json({ mensagem: "Hello, World!", servico: "backend", versao: version });
  });

  // Gramática, FIRST, FOLLOW e tabelas: não dependem do código enviado
  const gramatica = descreverGramatica();
  app.get("/api/gramatica", (req, res) => {
    res.json(gramatica);
  });

  app.post("/api/analisar", express.json({ limit: LIMITE_CORPO }), (req, res) => {
    if (!req.is("application/json")) {
      return responderErro(res, 415, {
        tipo: "requisicao",
        codigo: "TIPO_CONTEUDO_INVALIDO",
        mensagem: "Envie o código no formato JSON, com o cabeçalho Content-Type: application/json.",
      });
    }

    const validacao = validarRequisicao(req.body);
    if (!validacao.valido) {
      return responderErro(res, validacao.status, validacao.erro);
    }

    // Erros léxicos fazem parte do resultado da análise (sucesso: false), e não
    // de um pedido inválido: por isso a resposta continua sendo HTTP 200.
    const inicio = Date.now();
    const resultado = processar(validacao.codigo);
    try {
      registrarAnalise(resumirAnalise(resultado, Date.now() - inicio));
    } catch {
      // o log nunca pode derrubar a análise
    }
    res.json({ recebido: true, ...resultado });
  });

  // Diferencial opcional: explicação didática gerada por IA (Ollama + Llama 3.2).
  // O backend monta o contexto com os resultados do próprio scanner e parser; o
  // navegador nunca fala com o Ollama. Se a IA falhar, só esta rota é afetada.
  app.post("/api/ia/explicar", express.json({ limit: LIMITE_CORPO }), async (req, res, next) => {
    if (!req.is("application/json")) {
      return responderErro(res, 415, {
        tipo: "requisicao",
        codigo: "TIPO_CONTEUDO_INVALIDO",
        mensagem: "Envie o pedido no formato JSON, com o cabeçalho Content-Type: application/json.",
      });
    }
    const validacao = validarRequisicao(req.body);
    if (!validacao.valido) return responderErro(res, validacao.status, validacao.erro);
    try {
      res.json({ recebido: true, ...(await explicar(req.body)) });
    } catch (erro) {
      if (erro instanceof ErroDeIA) {
        return responderErro(res, erro.status, { tipo: erro.status === 400 || erro.status === 422 ? "requisicao" : "ia", codigo: erro.codigo, mensagem: erro.message });
      }
      next(erro);
    }
  });

  app.all("/api/analisar", (req, res) => {
    res.set("Allow", "POST");
    responderErro(res, 405, {
      tipo: "requisicao",
      codigo: "METODO_NAO_PERMITIDO",
      mensagem: "Use o método POST para enviar o código-fonte.",
    });
  });

  // Qualquer outra rota da API responde 404 em JSON
  app.use("/api", (req, res) => {
    res.status(404).json({ erro: "Rota não encontrada" });
  });

  // Tratamento central de erros. Nunca devolve rastreamento de pilha ao usuário:
  // o detalhe vai só para o log do contêiner.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === "entity.parse.failed") {
      return responderErro(res, 400, {
        tipo: "requisicao",
        codigo: "JSON_INVALIDO",
        mensagem: "O corpo da requisição não é um JSON válido.",
      });
    }
    if (err.type === "entity.too.large") {
      return responderErro(res, 413, {
        tipo: "entrada",
        codigo: "CODIGO_MUITO_GRANDE",
        mensagem: "O código-fonte enviado é grande demais para ser processado.",
      });
    }
    registrarErro(err);
    responderErro(res, 500, ERRO_INTERNO);
  });

  return app;
}

module.exports = { criarApp, resumirAnalise };
