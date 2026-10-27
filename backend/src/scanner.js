// Analisador léxico (scanner) do MiniC, escrito à mão.
// Percorre o código caractere a caractere, agrupa os caracteres em lexemas,
// classifica cada lexema numa categoria e registra a linha e a coluna onde ele
// começa. Um erro não interrompe a análise: o trecho inválido é registrado e
// pulado, e a leitura continua, para que o aluno veja todos os problemas de uma vez.
//
// Posições: linhas e colunas começam em 1. A coluna conta caracteres como o
// usuário os vê ("ç" ou um emoji contam um), a tabulação conta uma coluna e
// CRLF conta como uma só quebra de linha.
const {
  PALAVRAS_RESERVADAS,
  OPERADORES,
  DELIMITADORES,
  PALAVRAS_C_FORA_DO_MINIC,
  SIMBOLOS_C_FORA_DO_MINIC,
  ESCAPES,
} = require("./minic");

// Limite de erros devolvidos. Os demais são só contados (errosOmitidos), para que
// um arquivo cheio de lixo não gere uma resposta enorme.
const MAX_ERROS = 100;

// Todos os símbolos conhecidos, do mais longo para o mais curto: o scanner sempre
// forma o maior lexema possível ("<=" e não "<" seguido de "=").
const SIMBOLOS = [
  ...Object.keys(OPERADORES),
  ...Object.keys(DELIMITADORES),
  ...Object.keys(SIMBOLOS_C_FORA_DO_MINIC),
].sort((a, b) => b.length - a.length);

const ehDigito = (c) => c >= "0" && c <= "9";
const ehLetraAscii = (c) => (c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || c === "_";
const ehLetra = (c) => ehLetraAscii(c) || /\p{L}/u.test(c);
// Continua uma palavra: inclui letras acentuadas, para que "ação" vire um erro só
const ehParteDePalavra = (c) => c !== undefined && (ehLetraAscii(c) || ehDigito(c) || /[\p{L}\p{M}\p{N}]/u.test(c));
const ehQuebra = (c) => c === "\n" || c === "\r";
const ehEspaco = (c) => c === " " || c === "\t" || c === "\f" || c === "\v" || ehQuebra(c);

// Nomes de caracteres invisíveis comuns ao colar texto de outros programas
const INVISIVEIS = {
  " ": "espaço não separável",
  "​": "espaço de largura zero",
  "﻿": "marca de ordem de bytes",
};

// Cita um lexema numa mensagem. Trechos longos (strings, diretivas) são encurtados,
// e lexemas que já começam com aspas ('a', "texto") não ganham aspas extras.
function citar(texto) {
  const partes = [...texto];
  if (partes.length === 1) return `'${texto}'`;
  const curto = partes.length > 30 ? `${partes.slice(0, 30).join("")}…` : texto;
  return texto.startsWith("'") || texto.startsWith('"') ? curto : `“${curto}”`;
}

function analisarLexico(codigo) {
  const c = [...codigo];
  let i = 0;
  let linha = 1;
  let coluna = 1;
  const tokens = [];
  const erros = [];
  const comentarios = [];
  let errosOmitidos = 0;

  // Consome um caractere e atualiza linha e coluna. Devolve o que foi lido.
  function avancar() {
    const atual = c[i];
    if (atual === "\r" && c[i + 1] === "\n") {
      i += 2;
      linha += 1;
      coluna = 1;
      return "\r\n";
    }
    i += 1;
    if (ehQuebra(atual)) {
      linha += 1;
      coluna = 1;
    } else {
      coluna += 1;
    }
    return atual;
  }

  function lerEnquanto(condicao) {
    let texto = "";
    while (i < c.length && condicao(c[i])) texto += avancar();
    return texto;
  }

  // Lê até o fim da linha (sem consumir a quebra). Usado nas recuperações de erro.
  const lerAteFimDaLinha = () => lerEnquanto((x) => !ehQuebra(x));

  function token(tipo, lexema, l, col, descricao) {
    tokens.push({ tipo, lexema, linha: l, coluna: col, descricao });
  }

  function erro(codigoErro, lexema, l, col, descricao, dica) {
    if (erros.length >= MAX_ERROS) {
      errosOmitidos += 1;
      return;
    }
    erros.push({
      tipo: "ERRO_LEXICO",
      codigo: codigoErro,
      lexema,
      linha: l,
      coluna: col,
      mensagem: `Erro léxico na linha ${l}, coluna ${col}: ${descricao}.`,
      dica,
    });
  }

  function lerComentarioBloco(l, col) {
    let texto = avancar() + avancar(); // "/*"
    while (i < c.length && !(c[i] === "*" && c[i + 1] === "/")) texto += avancar();
    if (i >= c.length) {
      erro(
        "COMENTARIO_NAO_FECHADO",
        texto,
        l,
        col,
        "o comentário aberto com /* nunca é fechado",
        "Feche o comentário com */. Tudo o que vem depois de /* foi lido como comentário.",
      );
      return;
    }
    texto += avancar() + avancar(); // "*/"
    comentarios.push({ tipo: "COMENTARIO", lexema: texto, linha: l, coluna: col });
  }

  function lerPalavra(l, col) {
    const texto = lerEnquanto(ehParteDePalavra);
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(texto)) {
      const estranhos = [...new Set([...texto].filter((x) => !/[A-Za-z0-9_]/.test(x)))].join(" ");
      erro(
        "IDENTIFICADOR_INVALIDO",
        texto,
        l,
        col,
        `o nome ${citar(texto)} tem caracteres que C não aceita em identificadores (${estranhos})`,
        "Use só letras sem acento, dígitos e _, por exemplo: acao em vez de ação.",
      );
    } else if (Object.hasOwn(PALAVRAS_RESERVADAS, texto)) {
      token("PALAVRA_RESERVADA", texto, l, col, `palavra reservada: ${PALAVRAS_RESERVADAS[texto]}`);
    } else if (Object.hasOwn(PALAVRAS_C_FORA_DO_MINIC, texto)) {
      erro(
        "PALAVRA_RESERVADA_FORA_DO_MINIC",
        texto,
        l,
        col,
        `${citar(texto)} é palavra reservada de C, mas não faz parte do MiniC`,
        PALAVRAS_C_FORA_DO_MINIC[texto],
      );
    } else {
      token("IDENTIFICADOR", texto, l, col, "identificador (nome escolhido pelo programador)");
    }
  }

  function lerNumero(l, col) {
    let texto = lerEnquanto(ehDigito); // vazio quando o número começa com "."
    let real = false;

    if (c[i] === "." && ehDigito(c[i + 1])) {
      texto += avancar() + lerEnquanto(ehDigito);
      real = true;
    } else if (c[i] === ".") {
      texto += avancar();
      const resto = lerEnquanto((x) => ehParteDePalavra(x) || x === ".");
      if (resto === "") {
        erro(
          "NUMERO_MALFORMADO",
          texto,
          l,
          col,
          `o número ${citar(texto)} termina em ponto, sem a parte fracionária`,
          `Escreva ${texto}0 para um número real.`,
        );
      } else {
        erro(
          "NUMERO_MALFORMADO",
          texto + resto,
          l,
          col,
          `o número ${citar(texto + resto)} está malformado`,
          "Números reais têm dígitos, um ponto e mais dígitos, como 3.14.",
        );
      }
      return;
    }

    // Notação científica (1e5, 2.5E-3): válida em C, mas fora do MiniC
    const sinal = c[i + 1] === "+" || c[i + 1] === "-";
    if ((c[i] === "e" || c[i] === "E") && (ehDigito(c[i + 1]) || (sinal && ehDigito(c[i + 2])))) {
      texto += avancar() + (sinal ? avancar() : "") + lerEnquanto(ehDigito);
      texto += lerEnquanto((x) => ehParteDePalavra(x) || x === ".");
      erro(
        "NUMERO_MALFORMADO",
        texto,
        l,
        col,
        `a notação científica de ${citar(texto)} não faz parte do MiniC`,
        "Escreva o número por extenso, por exemplo: 100000.0 em vez de 1e5.",
      );
      return;
    }

    // Letras, dígitos ou pontos colados ao número ("12abc", "1.2.3")
    if (ehParteDePalavra(c[i]) || c[i] === ".") {
      texto += lerEnquanto((x) => ehParteDePalavra(x) || x === ".");
      const pontos = [...texto].filter((x) => x === ".").length;
      erro(
        "NUMERO_MALFORMADO",
        texto,
        l,
        col,
        pontos > 1
          ? `o número ${citar(texto)} tem mais de um ponto`
          : `o número ${citar(texto)} está colado a letras`,
        pontos > 1
          ? "Um número real tem um único ponto, como 3.14."
          : "Nomes de variáveis não podem começar com dígito; separe o número do nome com um espaço ou operador.",
      );
      return;
    }

    if (texto.startsWith(".")) {
      erro(
        "NUMERO_MALFORMADO",
        texto,
        l,
        col,
        `o número ${citar(texto)} não tem a parte inteira antes do ponto`,
        `Escreva 0${texto} em vez de ${texto}.`,
      );
    } else if (!real && texto.length > 1 && texto.startsWith("0")) {
      erro(
        "NUMERO_COM_ZERO_A_ESQUERDA",
        texto,
        l,
        col,
        `em C, o inteiro ${citar(texto)} começa com 0 e por isso seria lido em base 8 (octal)`,
        `Escreva sem o zero à esquerda: ${texto.replace(/^0+(?=\d)/, "")}.`,
      );
    } else if (real) {
      token("LITERAL_REAL", texto, l, col, "constante real");
    } else {
      token("LITERAL_INTEIRO", texto, l, col, "constante inteira");
    }
  }

  // Lê o conteúdo entre aspas até a aspa de fechamento ou o fim da linha.
  // A barra invertida protege o caractere seguinte ('\'' e "\"").
  function lerEntreAspas(aspa) {
    let conteudo = "";
    avancar();
    while (i < c.length && !ehQuebra(c[i])) {
      if (c[i] === "\\") {
        conteudo += avancar();
        if (i < c.length && !ehQuebra(c[i])) conteudo += avancar();
      } else if (c[i] === aspa) {
        avancar();
        return { conteudo, fechado: true };
      } else {
        conteudo += avancar();
      }
    }
    return { conteudo, fechado: false };
  }

  function lerCaractere(l, col) {
    const { conteudo, fechado } = lerEntreAspas("'");
    const lexema = `'${conteudo}${fechado ? "'" : ""}`;
    const partes = [...conteudo];
    if (!fechado) {
      erro(
        "CARACTERE_NAO_FECHADO",
        lexema,
        l,
        col,
        `a constante de caractere ${citar(lexema)} não tem a aspa simples de fechamento`,
        "Feche a constante na mesma linha, por exemplo: 'a'.",
      );
    } else if (partes.length === 0) {
      erro(
        "CARACTERE_VAZIO",
        lexema,
        l,
        col,
        "a constante de caractere '' está vazia",
        "Coloque exatamente um caractere entre as aspas simples, por exemplo: 'a'.",
      );
    } else if (partes[0] === "\\" && partes.length === 2 && Object.hasOwn(ESCAPES, partes[1])) {
      token("LITERAL_CARACTERE", lexema, l, col, `constante de caractere: ${ESCAPES[partes[1]]}`);
    } else if (partes[0] === "\\" && partes.length === 2) {
      erro(
        "ESCAPE_INVALIDO",
        lexema,
        l,
        col,
        `a sequência de escape \\${partes[1]} não existe`,
        "Use uma destas: \\n, \\t, \\r, \\0, \\\\, \\' ou \\\".",
      );
    } else if (partes.length > 1) {
      erro(
        "CARACTERE_LONGO",
        lexema,
        l,
        col,
        `a constante ${citar(lexema)} tem mais de um caractere`,
        "Uma constante char guarda um único caractere, como 'a'. Textos (strings) não fazem parte do MiniC.",
      );
    } else if (partes[0].codePointAt(0) > 127) {
      erro(
        "CARACTERE_FORA_DO_ASCII",
        lexema,
        l,
        col,
        `a constante ${citar(lexema)} não cabe num char: em C, ${partes[0]} ocupa mais de um byte`,
        "Use uma letra sem acento.",
      );
    } else {
      token("LITERAL_CARACTERE", lexema, l, col, `constante de caractere: ${partes[0] === " " ? "espaço" : partes[0]}`);
    }
  }

  function lerString(l, col) {
    const { conteudo, fechado } = lerEntreAspas('"');
    const lexema = `"${conteudo}${fechado ? '"' : ""}`;
    erro(
      "STRING_FORA_DO_MINIC",
      lexema,
      l,
      col,
      `o texto ${citar(lexema)} entre aspas duplas (string) não faz parte do MiniC${
        fechado ? "" : ", e falta a aspa de fechamento"
      }`,
      "O MiniC não tem strings nem comandos de saída. Para um único caractere, use aspas simples: 'a'.",
    );
  }

  function lerSimbolo(simbolo, l, col) {
    for (let k = 0; k < simbolo.length; k += 1) avancar();
    if (Object.hasOwn(OPERADORES, simbolo)) {
      token("OPERADOR", simbolo, l, col, OPERADORES[simbolo]);
    } else if (Object.hasOwn(DELIMITADORES, simbolo)) {
      token("DELIMITADOR", simbolo, l, col, `delimitador: ${DELIMITADORES[simbolo]}`);
    } else {
      erro(
        "SIMBOLO_FORA_DO_MINIC",
        simbolo,
        l,
        col,
        `o símbolo ${citar(simbolo)} existe em C, mas não faz parte do MiniC`,
        SIMBOLOS_C_FORA_DO_MINIC[simbolo],
      );
    }
  }

  function lerInvalido(l, col) {
    const atual = avancar();
    const codigoUnicode = `U+${atual.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}`;
    const visivel = /[\p{L}\p{N}\p{P}\p{S}]/u.test(atual);
    const nome = INVISIVEIS[atual] ? `, ${INVISIVEIS[atual]}` : "";
    erro(
      "CARACTERE_INVALIDO",
      atual,
      l,
      col,
      visivel
        ? `caractere não reconhecido ${citar(atual)}`
        : `caractere invisível não reconhecido (${codigoUnicode}${nome})`,
      atual === " "
        ? "É um espaço especial, comum ao copiar texto da web ou de PDFs. Apague-o e digite um espaço comum."
        : "Verifique se ele faz parte do subconjunto suportado (veja a tabela de categorias do MiniC).",
    );
  }

  while (i < c.length) {
    const atual = c[i];
    const l = linha;
    const col = coluna;

    if (ehEspaco(atual)) {
      avancar();
    } else if (atual === "/" && c[i + 1] === "/") {
      comentarios.push({ tipo: "COMENTARIO", lexema: lerAteFimDaLinha(), linha: l, coluna: col });
    } else if (atual === "/" && c[i + 1] === "*") {
      lerComentarioBloco(l, col);
    } else if (ehLetra(atual)) {
      lerPalavra(l, col);
    } else if (ehDigito(atual) || (atual === "." && ehDigito(c[i + 1]))) {
      lerNumero(l, col);
    } else if (atual === "'") {
      lerCaractere(l, col);
    } else if (atual === '"') {
      lerString(l, col);
    } else if (atual === "#") {
      const texto = lerAteFimDaLinha();
      erro(
        "DIRETIVA_FORA_DO_MINIC",
        texto,
        l,
        col,
        `a diretiva de pré-processador ${citar(texto)} não faz parte do MiniC`,
        "O MiniC não usa bibliotecas nem diretivas (#include, #define): apague a linha.",
      );
    } else {
      const simbolo = SIMBOLOS.find((s) => [...s].every((x, k) => c[i + k] === x));
      if (simbolo) lerSimbolo(simbolo, l, col);
      else lerInvalido(l, col);
    }
  }

  return { tokens, erros, comentarios, errosOmitidos };
}

module.exports = { analisarLexico, MAX_ERROS };
