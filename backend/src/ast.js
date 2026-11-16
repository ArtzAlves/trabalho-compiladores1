// Árvore sintática abstrata (AST) do MiniC.
//
// Os analisadores LL(1) e SLR(1) produzem uma árvore de derivação (concreta):
//   nó interno → { simbolo, filhos }      folha → { simbolo, token }
// Este módulo converte essa árvore na AST, que guarda só o que importa para as
// próximas etapas: delimitadores e não terminais auxiliares não viram nós.
// O mesmo conversor aceita as árvores das duas gramáticas, que têm formas
// diferentes para listas e expressões, e deve chegar à mesma AST.
//
// Todo nó da AST tem o mesmo formato:
//   { tipo, linha, coluna, linhaFim, colunaFim, regra, atributos, filhos }
const { EBNF } = require("./gramatica");

const OPERACOES = {
  "+": "adição", "-": "subtração", "*": "multiplicação", "/": "divisão",
  "==": "igual a", "!=": "diferente de", "<": "menor que", "<=": "menor ou igual a", ">": "maior que", ">=": "maior ou igual a",
};
const TIPO_DO_LITERAL = { LITERAL_INTEIRO: "int", LITERAL_REAL: "float", LITERAL_CARACTERE: "char" };

const REGRA_DO_NO = {
  Programa: "programa", Bloco: "bloco", Declaracao: "declaracao", Atribuicao: "atribuicao", Se: "condicional",
  Enquanto: "repeticao", Retorno: "retorno", Identificador: "fator", Literal: "literal",
};
const REGRA_DO_OPERADOR = { "+": "aritmetica", "-": "aritmetica", "*": "termo", "/": "termo" };

const fimDoToken = (token) => ({ linhaFim: token.linha, colunaFim: token.coluna + [...token.lexema].length - 1 });

function folhas(arvore, lista = []) {
  if (arvore.token) lista.push(arvore.token);
  else for (const filho of arvore.filhos) folhas(filho, lista);
  return lista;
}

function no(tipo, primeiro, ultimo, atributos, filhos, regra = REGRA_DO_NO[tipo]) {
  return { tipo, linha: primeiro.linha, coluna: primeiro.coluna, ...fimDoToken(ultimo), regra: EBNF[regra], atributos, filhos };
}

// Nó cujo trecho vai do primeiro ao último token da subárvore de derivação
function noDaArvore(tipo, arvore, atributos, filhos) {
  const tokens = folhas(arvore);
  return no(tipo, tokens[0], tokens[tokens.length - 1], atributos, filhos);
}

function binaria(esquerda, operador, direita) {
  return {
    tipo: "OperacaoBinaria",
    linha: esquerda.linha, coluna: esquerda.coluna, linhaFim: direita.linhaFim, colunaFim: direita.colunaFim,
    regra: EBNF[REGRA_DO_OPERADOR[operador.lexema] || "expressao"],
    atributos: { operador: operador.lexema, operacao: OPERACOES[operador.lexema], linhaOperador: operador.linha, colunaOperador: operador.coluna },
    filhos: [esquerda, direita],
  };
}

const filho = (arvore, simbolo) => arvore.filhos.find((f) => f.simbolo === simbolo);
const filhosDe = (arvore, simbolo) => arvore.filhos.filter((f) => f.simbolo === simbolo);

// Itens → Item Itens | ε (LL)   ou   Itens → Itens Item | ε (SLR)
function itens(arvore, lista = []) {
  for (const f of arvore.filhos) {
    if (f.simbolo === "Itens") itens(f, lista);
    else lista.push(converter(f));
  }
  return lista;
}

function converter(a) {
  switch (a.simbolo) {
    case "Programa":
      return noDaArvore("Programa", a, {}, [converter(filho(a, "Bloco"))]);
    case "Bloco":
      return noDaArvore("Bloco", a, {}, itens(filho(a, "Itens")));
    case "Item":
    case "Comando":
      return converter(a.filhos[0]);
    case "Declaracao": {
      const inicializacao = filho(a, "Inicializacao") || a; // na gramática SLR, "= Expressao" fica na própria produção
      const expressao = filho(inicializacao, "Expressao");
      const atributos = { tipoDado: filho(a, "Tipo").filhos[0].token.lexema, nome: filho(a, "id").token.lexema };
      return noDaArvore("Declaracao", a, atributos, expressao ? [converter(expressao)] : []);
    }
    case "Atribuicao":
      return noDaArvore("Atribuicao", a, { nome: filho(a, "id").token.lexema }, [converter(filho(a, "Expressao"))]);
    case "Condicional": {
      const senao = filho(a, "Senao") || a;
      const blocos = [...filhosDe(a, "Bloco"), ...(senao === a ? [] : filhosDe(senao, "Bloco"))];
      return noDaArvore("Se", a, { temSenao: blocos.length === 2 }, [converter(filho(a, "Expressao")), ...blocos.map(converter)]);
    }
    case "Repeticao":
      return noDaArvore("Enquanto", a, {}, [converter(filho(a, "Expressao")), converter(filho(a, "Bloco"))]);
    case "Retorno":
      return noDaArvore("Retorno", a, {}, [converter(filho(a, "Expressao"))]);
    case "Expressao": {
      const relacional = filho(a, "Relacional") || a;
      const operador = filho(relacional, "OpRel");
      const esquerda = converter(filho(a, "Aritmetica"));
      if (!operador) return esquerda;
      const direita = relacional === a ? filhosDe(a, "Aritmetica")[1] : filho(relacional, "Aritmetica");
      return binaria(esquerda, operador.filhos[0].token, converter(direita));
    }
    case "Aritmetica":
    case "Termo": {
      // SLR: A → A op B (3 filhos) | B (1 filho).  LL: A → B A' (2 filhos), com A' → op B A' | ε.
      if (a.filhos.length === 1) return converter(a.filhos[0]);
      if (a.filhos.length === 3) return binaria(converter(a.filhos[0]), a.filhos[1].token, converter(a.filhos[2]));
      let esquerda = converter(a.filhos[0]);
      // Percorre a cauda da esquerda para a direita: é isso que dá a associatividade à esquerda
      for (let resto = a.filhos[1]; resto.filhos.length; resto = resto.filhos[2]) {
        esquerda = binaria(esquerda, resto.filhos[0].token, converter(resto.filhos[1]));
      }
      return esquerda;
    }
    case "Fator": {
      if (a.filhos.length === 3) return converter(a.filhos[1]); // ( Expressao ): os parênteses não viram nó
      const token = a.filhos[0].token;
      if (token.tipo === "IDENTIFICADOR") return no("Identificador", token, token, { nome: token.lexema }, []);
      return no("Literal", token, token, { tipoDado: TIPO_DO_LITERAL[token.tipo], valor: token.lexema }, []);
    }
    default:
      throw new Error(`Símbolo sem conversão para a AST: ${a.simbolo}`);
  }
}

const TIPOS_DE_NO = ["Programa", "Bloco", "Declaracao", "Atribuicao", "Se", "Enquanto", "Retorno", "OperacaoBinaria", "Identificador", "Literal"];

module.exports = { construirAst: converter, TIPOS_DE_NO, OPERACOES };
