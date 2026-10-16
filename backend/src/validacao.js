// Validação do corpo recebido em POST /api/analisar.
// Não depende do Express: recebe o corpo já convertido de JSON e devolve
// { valido: true, codigo } ou { valido: false, status, erro }.

// Limite de tamanho do código-fonte, em caracteres. Programas MiniC usados na
// disciplina têm poucas dezenas de linhas; o limite evita abusos.
const LIMITE_CARACTERES = 20000;

// Tipos de erro (o frontend usa o tipo para escolher o título da mensagem):
//   "entrada"    → o código informado pelo usuário não pode ser processado;
//   "requisicao" → o pedido HTTP não segue o contrato da API.
const MENSAGENS = {
  CODIGO_VAZIO: "Informe um código-fonte antes de solicitar a análise.",
  CODIGO_EM_BRANCO:
    "O código informado contém apenas espaços em branco. Escreva um programa ou escolha um exemplo.",
  CODIGO_MUITO_GRANDE: `O código-fonte excede o limite de ${LIMITE_CARACTERES} caracteres.`,
  CORPO_INVALIDO: 'O corpo da requisição deve ser um objeto JSON no formato {"codigo": "..."}.',
  CAMPO_AUSENTE: 'O campo obrigatório "codigo" não foi enviado.',
  CAMPO_TIPO_INVALIDO: 'O campo "codigo" deve ser um texto (string).',
};

function falha(status, tipo, codigo) {
  return { valido: false, status, erro: { tipo, codigo, mensagem: MENSAGENS[codigo] } };
}

// Conta caracteres como o usuário os vê: "ç" ou um emoji contam como um só.
function contarCaracteres(texto) {
  return [...texto].length;
}

function validarRequisicao(corpo) {
  if (corpo === null || typeof corpo !== "object" || Array.isArray(corpo)) {
    return falha(400, "requisicao", "CORPO_INVALIDO");
  }
  if (!Object.hasOwn(corpo, "codigo") || corpo.codigo === undefined) {
    return falha(400, "requisicao", "CAMPO_AUSENTE");
  }
  if (typeof corpo.codigo !== "string") {
    return falha(400, "requisicao", "CAMPO_TIPO_INVALIDO");
  }
  if (corpo.codigo.length === 0) {
    return falha(400, "entrada", "CODIGO_VAZIO");
  }
  if (corpo.codigo.trim().length === 0) {
    return falha(400, "entrada", "CODIGO_EM_BRANCO");
  }
  if (contarCaracteres(corpo.codigo) > LIMITE_CARACTERES) {
    return falha(413, "entrada", "CODIGO_MUITO_GRANDE");
  }
  return { valido: true, codigo: corpo.codigo };
}

module.exports = { validarRequisicao, contarCaracteres, LIMITE_CARACTERES, MENSAGENS };
