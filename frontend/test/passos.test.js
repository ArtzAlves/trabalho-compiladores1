// Testes da lógica do passo a passo (sem DOM).
import { test, describe } from "node:test";
import assert from "node:assert";
import {
  CATEGORIAS,
  CATEGORIAS_DE_TOKEN,
  categoria,
  montarPassos,
  indexarCodigo,
  intervalo,
  descreverCaractere,
  resumirLexema,
  explicarPasso,
  formatarToken,
} from "../public/js/passos.js";

const tk = (tipo, lexema, linha, coluna, descricao = "") => ({ tipo, lexema, linha, coluna, descricao });

describe("categorias", () => {
  test("toda categoria de token tem rótulo, sigla, classe e explicação", () => {
    for (const tipo of [...CATEGORIAS_DE_TOKEN, "COMENTARIO", "ERRO_LEXICO"]) {
      const info = CATEGORIAS[tipo];
      assert.ok(info.rotulo && info.sigla && info.classe && info.explicacao, tipo);
    }
  });

  test("as categorias de token são as mesmas do backend", () => {
    assert.deepStrictEqual(CATEGORIAS_DE_TOKEN, [
      "PALAVRA_RESERVADA", "IDENTIFICADOR", "LITERAL_INTEIRO", "LITERAL_REAL", "LITERAL_CARACTERE", "OPERADOR", "DELIMITADOR",
    ]);
  });

  test("tipo desconhecido é exibido como erro, sem quebrar", () => {
    assert.strictEqual(categoria("QUALQUER"), CATEGORIAS.ERRO_LEXICO);
  });
});

describe("montarPassos", () => {
  test("junta tokens, erros e comentários na ordem do código", () => {
    const passos = montarPassos({
      tokens: [tk("IDENTIFICADOR", "a", 1, 1), tk("IDENTIFICADOR", "b", 2, 1)],
      erros: [{ tipo: "ERRO_LEXICO", lexema: "@", linha: 1, coluna: 3 }],
      comentarios: [{ tipo: "COMENTARIO", lexema: "// c", linha: 1, coluna: 5 }],
    });
    assert.deepStrictEqual(passos.map((p) => [p.lexema, p.origem, p.indice]), [
      ["a", "token", 0], ["@", "erro", 0], ["// c", "comentario", 0], ["b", "token", 1],
    ]);
  });

  test("listas ausentes contam como vazias", () => {
    assert.deepStrictEqual(montarPassos({}), []);
    assert.deepStrictEqual(montarPassos(), []);
  });
});

describe("indexarCodigo e intervalo", () => {
  test("converte linha e coluna em posição, com LF, CRLF e CR", () => {
    const indice = indexarCodigo("ab\ncd\r\nef\rg");
    assert.strictEqual(indice.linhas, 4);
    assert.strictEqual(indice.posicao(1, 1), 0);
    assert.strictEqual(indice.posicao(2, 2), 4);
    assert.strictEqual(indice.posicao(3, 1), 7);
    assert.strictEqual(indice.posicao(4, 1), 10);
  });

  test("acentos e emoji contam um caractere, como no backend", () => {
    const codigo = "/* ç🚀 */ x";
    const indice = indexarCodigo(codigo);
    const { inicio, fim } = intervalo(tk("IDENTIFICADOR", "x", 1, 10), indice);
    assert.strictEqual(indice.caracteres.slice(inicio, fim).join(""), "x");
  });

  test("intervalo de um comentário de várias linhas", () => {
    const codigo = "a /* 1\n2 */ b";
    const indice = indexarCodigo(codigo);
    const { inicio, fim } = intervalo({ tipo: "COMENTARIO", lexema: "/* 1\n2 */", linha: 1, coluna: 3 }, indice);
    assert.strictEqual(indice.caracteres.slice(inicio, fim).join(""), "/* 1\n2 */");
  });
});

describe("textos de apoio", () => {
  test("descreverCaractere", () => {
    assert.strictEqual(descreverCaractere(undefined), "o fim do código");
    assert.strictEqual(descreverCaractere(" "), "um espaço");
    assert.strictEqual(descreverCaractere("\t"), "uma tabulação");
    assert.strictEqual(descreverCaractere("\n"), "uma quebra de linha");
    assert.strictEqual(descreverCaractere(";"), "';'");
  });

  test("resumirLexema troca quebras de linha por ⏎ e corta trechos longos", () => {
    assert.strictEqual(resumirLexema("/* a\nb */"), "/* a⏎b */");
    assert.strictEqual(resumirLexema("x".repeat(50), 10), `${"x".repeat(10)}…`);
  });

  test("formatarToken usa a notação ⟨categoria, lexema⟩ dos livros-texto", () => {
    assert.strictEqual(formatarToken(tk("IDENTIFICADOR", "soma")), "⟨id, soma⟩");
    assert.strictEqual(formatarToken(tk("LITERAL_INTEIRO", "10")), "⟨num, 10⟩");
    assert.strictEqual(formatarToken(tk("LITERAL_REAL", "1.5")), "⟨real, 1.5⟩");
    assert.strictEqual(formatarToken(tk("LITERAL_CARACTERE", "'a'")), "⟨car, 'a'⟩");
    assert.strictEqual(formatarToken(tk("PALAVRA_RESERVADA", "while")), "⟨while⟩");
    assert.strictEqual(formatarToken(tk("OPERADOR", "<=")), "⟨<=⟩");
    assert.strictEqual(formatarToken(tk("DELIMITADOR", ";")), "⟨;⟩");
  });
});

describe("explicarPasso", () => {
  const explicar = (codigo, passo) => explicarPasso({ origem: "token", ...passo }, indexarCodigo(codigo));

  test("identificador: categoria, posição, caracteres lidos e onde parou", () => {
    const e = explicar("soma;", tk("IDENTIFICADOR", "soma", 1, 1, "identificador (nome escolhido pelo programador)"));
    assert.strictEqual(e.rotulo, "Identificador");
    assert.strictEqual(e.local, "Linha 1, coluna 1");
    assert.deepStrictEqual(e.leitura, ["s", "o", "m", "a"]);
    assert.match(e.paragrafos.join(" "), /Classificação: identificador/);
    assert.match(e.paragrafos.join(" "), /parou antes de ';'/);
  });

  test("palavra reservada explica a consulta à lista depois de ler a palavra", () => {
    const e = explicar("int x", tk("PALAVRA_RESERVADA", "int", 1, 1));
    assert.match(e.paragrafos.join(" "), /parou antes de um espaço/);
    assert.match(e.paragrafos.join(" "), /lista de palavras reservadas/);
  });

  test("último token do código para no fim do código", () => {
    const e = explicar("x", tk("IDENTIFICADOR", "x", 1, 1));
    assert.match(e.paragrafos.join(" "), /o fim do código/);
  });

  test("operador composto explica o maior lexema possível", () => {
    const e = explicar("a<=b", tk("OPERADOR", "<=", 1, 2));
    assert.match(e.paragrafos.join(" "), /olhou o caractere seguinte: '=' forma com ele o operador composto <=/);
  });

  test("operador simples que poderia ser composto explica por que não é", () => {
    const e = explicar("a < b", tk("OPERADOR", "<", 1, 3));
    assert.match(e.paragrafos.join(" "), /como não é '=', o token é só </);
  });

  test("delimitador e operador de um caractere", () => {
    assert.match(explicar("(", tk("DELIMITADOR", "(", 1, 1)).paragrafos.join(" "), /um caractere só/);
    assert.match(explicar("+", tk("OPERADOR", "+", 1, 1)).paragrafos.join(" "), /um caractere só/);
  });

  test("comentários de linha e de bloco", () => {
    const linha = explicarPasso({ origem: "comentario", tipo: "COMENTARIO", lexema: "// x", linha: 1, coluna: 1 }, indexarCodigo("// x"));
    assert.match(linha.paragrafos.join(" "), /não vira token/);
    assert.match(linha.paragrafos.join(" "), /fim da linha/);
    const bloco = explicarPasso({ origem: "comentario", tipo: "COMENTARIO", lexema: "/* x */", linha: 1, coluna: 1 }, indexarCodigo("/* x */"));
    assert.match(bloco.paragrafos.join(" "), /primeiro \*\//);
  });

  test("erro: mensagem, dica e o que o scanner faz em seguida", () => {
    const erro = {
      origem: "erro",
      tipo: "ERRO_LEXICO",
      lexema: "@",
      linha: 1,
      coluna: 3,
      mensagem: "Erro léxico na linha 1, coluna 3: caractere não reconhecido '@'.",
      dica: "Verifique o subconjunto.",
    };
    const e = explicarPasso(erro, indexarCodigo("a @ b"));
    assert.strictEqual(e.rotulo, "Erro léxico");
    assert.strictEqual(e.paragrafos[0], erro.mensagem);
    assert.strictEqual(e.paragrafos[1], "Dica: Verifique o subconjunto.");
    assert.match(e.paragrafos[2], /pulou este trecho e continuou/);
  });
});
