// Lógica do passo a passo da análise léxica, sem DOM (testada em test/passos.test.js).
// O backend devolve tokens, erros e comentários com linha e coluna. Aqui eles são
// postos na ordem em que o scanner os encontrou, localizados no texto do código
// e explicados um a um.

export const CATEGORIAS = {
  PALAVRA_RESERVADA: {
    rotulo: "Palavra reservada",
    sigla: "reservada",
    classe: "tk-reservada",
    explicacao:
      "Tem a forma de um nome (só letras), mas está na lista de palavras reservadas do MiniC; por isso recebe categoria própria.",
  },
  IDENTIFICADOR: {
    rotulo: "Identificador",
    sigla: "id",
    classe: "tk-identificador",
    explicacao:
      "Começa com letra ou _ e continua com letras, dígitos ou _. Não é palavra reservada: é um nome escolhido por quem programa.",
  },
  LITERAL_INTEIRO: {
    rotulo: "Literal inteiro",
    sigla: "num",
    classe: "tk-inteiro",
    explicacao: "Uma sequência de dígitos: um valor inteiro escrito diretamente no código.",
  },
  LITERAL_REAL: {
    rotulo: "Literal real",
    sigla: "real",
    classe: "tk-real",
    explicacao: "Dígitos, um ponto e mais dígitos: um número com parte fracionária.",
  },
  LITERAL_CARACTERE: {
    rotulo: "Literal caractere",
    sigla: "car",
    classe: "tk-caractere",
    explicacao: "Um único caractere (ou uma sequência de escape, como \\n) entre aspas simples.",
  },
  OPERADOR: {
    rotulo: "Operador",
    sigla: "op",
    classe: "tk-operador",
    explicacao: "Indica uma operação: uma conta, uma comparação ou uma atribuição.",
  },
  DELIMITADOR: {
    rotulo: "Delimitador",
    sigla: "delim",
    classe: "tk-delimitador",
    explicacao: "Marca o início ou o fim de uma parte do programa.",
  },
  COMENTARIO: {
    rotulo: "Comentário",
    sigla: "comentário",
    classe: "tk-comentario",
    explicacao: "Texto para quem lê o código. O scanner reconhece o comentário e o descarta: ele não vira token.",
  },
  ERRO_LEXICO: {
    rotulo: "Erro léxico",
    sigla: "erro",
    classe: "tk-erro",
    explicacao: "Trecho que não forma nenhum token do MiniC.",
  },
};

// Categorias de token, na ordem usada na legenda e na contagem
export const CATEGORIAS_DE_TOKEN = [
  "PALAVRA_RESERVADA",
  "IDENTIFICADOR",
  "LITERAL_INTEIRO",
  "LITERAL_REAL",
  "LITERAL_CARACTERE",
  "OPERADOR",
  "DELIMITADOR",
];

export const categoria = (tipo) => CATEGORIAS[tipo] ?? CATEGORIAS.ERRO_LEXICO;

// Junta tokens, erros e comentários na ordem em que aparecem no código
export function montarPassos({ tokens = [], erros = [], comentarios = [] } = {}) {
  const passos = [
    ...tokens.map((item, indice) => ({ ...item, origem: "token", indice })),
    ...erros.map((item, indice) => ({ ...item, origem: "erro", indice })),
    ...comentarios.map((item, indice) => ({ ...item, origem: "comentario", indice })),
  ];
  return passos.sort((a, b) => a.linha - b.linha || a.coluna - b.coluna);
}

// Converte (linha, coluna) do backend em posição no texto. Segue as mesmas regras
// do scanner: cada caractere visível conta um, e CRLF é uma só quebra de linha.
export function indexarCodigo(codigo) {
  const caracteres = [...codigo];
  const inicioDaLinha = [0];
  for (let i = 0; i < caracteres.length; i += 1) {
    if (caracteres[i] === "\r" && caracteres[i + 1] === "\n") {
      inicioDaLinha.push(i + 2);
      i += 1;
    } else if (caracteres[i] === "\n" || caracteres[i] === "\r") {
      inicioDaLinha.push(i + 1);
    }
  }
  return {
    caracteres,
    linhas: inicioDaLinha.length,
    posicao: (linha, coluna) => inicioDaLinha[linha - 1] + coluna - 1,
  };
}

// Trecho do código ocupado por um passo: [inicio, fim)
export function intervalo(passo, indice) {
  const inicio = indice.posicao(passo.linha, passo.coluna);
  return { inicio, fim: inicio + [...passo.lexema].length };
}

export function descreverCaractere(c) {
  if (c === undefined) return "o fim do código";
  if (c === " ") return "um espaço";
  if (c === "\t") return "uma tabulação";
  if (c === "\n" || c === "\r") return "uma quebra de linha";
  return `'${c}'`;
}

// Lexema pronto para exibição: quebras de linha viram ⏎ e trechos longos são cortados
export function resumirLexema(lexema, maximo = 40) {
  const partes = [...lexema.replace(/\r\n|\r|\n/g, "⏎")];
  return partes.length > maximo ? `${partes.slice(0, maximo).join("")}…` : partes.join("");
}

// Por que o scanner terminou o lexema onde terminou (regra do maior lexema possível)
function motivoDaParada(passo, proximo) {
  const { tipo, lexema } = passo;
  if (["IDENTIFICADOR", "PALAVRA_RESERVADA", "LITERAL_INTEIRO", "LITERAL_REAL"].includes(tipo)) {
    const texto = `O scanner parou antes de ${descreverCaractere(proximo)}, que não pode continuar este lexema.`;
    return tipo === "PALAVRA_RESERVADA"
      ? `${texto} Só depois de ler a palavra inteira ele a compara com a lista de palavras reservadas.`
      : texto;
  }
  if (tipo === "OPERADOR" && lexema.length === 2) {
    return `Leu '${lexema[0]}' e olhou o caractere seguinte: '${lexema[1]}' forma com ele o operador composto ${lexema}. O scanner sempre forma o maior lexema possível.`;
  }
  if (tipo === "OPERADOR" && "=<>".includes(lexema)) {
    return `Depois de '${lexema}', olhou o caractere seguinte (${descreverCaractere(proximo)}): como não é '=', o token é só ${lexema}.`;
  }
  if (tipo === "OPERADOR" || tipo === "DELIMITADOR") {
    return "Este símbolo tem um caractere só e não começa nenhum símbolo maior do MiniC.";
  }
  if (tipo === "LITERAL_CARACTERE") return "O scanner leu da aspa de abertura até a aspa de fechamento.";
  if (tipo === "COMENTARIO") {
    return lexema.startsWith("//")
      ? "Um comentário // vai até o fim da linha."
      : "Um comentário /* vai até o primeiro */ que aparecer, mesmo em outra linha.";
  }
  return "O scanner pulou este trecho e continuou a leitura no caractere seguinte.";
}

// Texto do painel de explicação para um passo
export function explicarPasso(passo, indice) {
  const { fim } = intervalo(passo, indice);
  const info = categoria(passo.tipo);
  const paragrafos = [];
  if (passo.origem === "erro") {
    paragrafos.push(passo.mensagem);
    if (passo.dica) paragrafos.push(`Dica: ${passo.dica}`);
    paragrafos.push(`${info.explicacao} ${motivoDaParada(passo, indice.caracteres[fim])}`);
  } else {
    paragrafos.push(info.explicacao);
    if (passo.descricao) paragrafos.push(`Classificação: ${passo.descricao}.`);
    paragrafos.push(motivoDaParada(passo, indice.caracteres[fim]));
  }
  return {
    local: `Linha ${passo.linha}, coluna ${passo.coluna}`,
    rotulo: info.rotulo,
    classe: info.classe,
    leitura: [...resumirLexema(passo.lexema)],
    paragrafos,
  };
}

// Forma compacta do token na sequência entregue ao analisador sintático: ⟨id, soma⟩
export function formatarToken({ tipo, lexema }) {
  const info = categoria(tipo);
  return ["PALAVRA_RESERVADA", "OPERADOR", "DELIMITADOR"].includes(tipo)
    ? `⟨${lexema}⟩`
    : `⟨${info.sigla}, ${lexema}⟩`;
}
