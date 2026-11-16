// Gramática do MiniC (etapa 4).
//
// A mesma linguagem é descrita de três formas:
//   EBNF          → documentação e mensagens (docs/gramatica.md);
//   GRAMATICA_LL  → BNF sem recursão à esquerda e fatorada, para a análise LL(1);
//   GRAMATICA_SLR → BNF com recursão à esquerda, para a análise SLR(1).
// Um teste garante que as duas BNF não têm conflitos e produzem a mesma AST.
//
// Terminais: palavras reservadas, operadores e delimitadores aparecem pelo
// próprio lexema; "id", "inteiro", "real" e "caractere" representam categorias
// de token do scanner; "main" é o identificador main na posição do nome da função.

const VAZIO = "ε";
const FIM = "$";

const EBNF = {
  programa: 'programa = "int" "main" "(" ")" bloco ;',
  bloco: 'bloco = "{" { item } "}" ;',
  item: "item = declaracao | comando ;",
  declaracao: 'declaracao = tipo IDENTIFICADOR [ "=" expressao ] ";" ;',
  tipo: 'tipo = "int" | "float" | "char" ;',
  comando: "comando = atribuicao | condicional | repeticao | retorno | bloco ;",
  atribuicao: 'atribuicao = IDENTIFICADOR "=" expressao ";" ;',
  condicional: 'condicional = "if" "(" expressao ")" bloco [ "else" bloco ] ;',
  repeticao: 'repeticao = "while" "(" expressao ")" bloco ;',
  retorno: 'retorno = "return" expressao ";" ;',
  expressao: "expressao = aritmetica [ op_relacional aritmetica ] ;",
  aritmetica: 'aritmetica = termo { ( "+" | "-" ) termo } ;',
  termo: 'termo = fator { ( "*" | "/" ) fator } ;',
  fator: 'fator = IDENTIFICADOR | literal | "(" expressao ")" ;',
  literal: "literal = LITERAL_INTEIRO | LITERAL_REAL | LITERAL_CARACTERE ;",
  op_relacional: 'op_relacional = "==" | "!=" | "<" | "<=" | ">" | ">=" ;',
};

const TEXTO_LL = `
Programa -> int main ( ) Bloco
Bloco -> { Itens }
Itens -> Item Itens | ε
Item -> Declaracao | Comando
Declaracao -> Tipo id Inicializacao ;
Inicializacao -> = Expressao | ε
Tipo -> int | float | char
Comando -> Atribuicao | Condicional | Repeticao | Retorno | Bloco
Atribuicao -> id = Expressao ;
Condicional -> if ( Expressao ) Bloco Senao
Senao -> else Bloco | ε
Repeticao -> while ( Expressao ) Bloco
Retorno -> return Expressao ;
Expressao -> Aritmetica Relacional
Relacional -> OpRel Aritmetica | ε
OpRel -> == | != | < | <= | > | >=
Aritmetica -> Termo Aritmetica'
Aritmetica' -> + Termo Aritmetica' | - Termo Aritmetica' | ε
Termo -> Fator Termo'
Termo' -> * Fator Termo' | / Fator Termo' | ε
Fator -> id | inteiro | real | caractere | ( Expressao )
`;

const TEXTO_SLR = `
Programa -> int main ( ) Bloco
Bloco -> { Itens }
Itens -> Itens Item | ε
Item -> Declaracao | Comando
Declaracao -> Tipo id ; | Tipo id = Expressao ;
Tipo -> int | float | char
Comando -> Atribuicao | Condicional | Repeticao | Retorno | Bloco
Atribuicao -> id = Expressao ;
Condicional -> if ( Expressao ) Bloco | if ( Expressao ) Bloco else Bloco
Repeticao -> while ( Expressao ) Bloco
Retorno -> return Expressao ;
Expressao -> Aritmetica | Aritmetica OpRel Aritmetica
OpRel -> == | != | < | <= | > | >=
Aritmetica -> Aritmetica + Termo | Aritmetica - Termo | Termo
Termo -> Termo * Fator | Termo / Fator | Fator
Fator -> id | inteiro | real | caractere | ( Expressao )
`;

// Regra da EBNF a que cada não terminal das BNF corresponde (para as mensagens)
const REGRA_DE = {
  Programa: "programa", Bloco: "bloco", Itens: "bloco", Item: "item",
  Declaracao: "declaracao", Inicializacao: "declaracao", Tipo: "tipo", Comando: "comando",
  Atribuicao: "atribuicao", Condicional: "condicional", Senao: "condicional",
  Repeticao: "repeticao", Retorno: "retorno", Expressao: "expressao", Relacional: "expressao",
  OpRel: "op_relacional", Aritmetica: "aritmetica", "Aritmetica'": "aritmetica",
  Termo: "termo", "Termo'": "termo", Fator: "fator",
};

// Nome da construção em português, para as mensagens de erro
const CONSTRUCAO = {
  programa: "o programa", bloco: "um bloco", item: "um bloco", declaracao: "uma declaração de variável",
  tipo: "uma declaração de variável", comando: "um comando", atribuicao: "uma atribuição",
  condicional: "um comando if", repeticao: "um comando while", retorno: "um comando return",
  expressao: "uma expressão", op_relacional: "uma expressão", aritmetica: "uma expressão",
  termo: "uma expressão", fator: "uma expressão",
};

function lerGramatica(texto) {
  const producoes = [];
  for (const linha of texto.trim().split("\n")) {
    const [cabeca, corpos] = linha.split("->").map((parte) => parte.trim());
    for (const corpo of corpos.split(" | ")) {
      const simbolos = corpo.trim().split(/\s+/);
      producoes.push({ cabeca, corpo: simbolos[0] === VAZIO ? [] : simbolos });
    }
  }
  const naoTerminais = [...new Set(producoes.map((p) => p.cabeca))];
  const conjunto = new Set(naoTerminais);
  const terminais = [...new Set(producoes.flatMap((p) => p.corpo).filter((s) => !conjunto.has(s)))];
  producoes.forEach((p, indice) => {
    p.indice = indice;
    p.texto = `${p.cabeca} → ${p.corpo.length ? p.corpo.join(" ") : VAZIO}`;
  });
  return { inicial: producoes[0].cabeca, producoes, naoTerminais, terminais, ehNaoTerminal: (s) => conjunto.has(s) };
}

const GRAMATICA_LL = lerGramatica(TEXTO_LL);
const GRAMATICA_SLR = lerGramatica(TEXTO_SLR);

// Converte um token do scanner no terminal da gramática.
// "main" só é o terminal main na posição do nome da função (2.º token).
function terminalDoToken(token, indice) {
  switch (token.tipo) {
    case "PALAVRA_RESERVADA": return token.lexema;
    case "IDENTIFICADOR": return indice === 1 && token.lexema === "main" ? "main" : "id";
    case "LITERAL_INTEIRO": return "inteiro";
    case "LITERAL_REAL": return "real";
    case "LITERAL_CARACTERE": return "caractere";
    default: return token.lexema;
  }
}

module.exports = {
  VAZIO, FIM, EBNF, REGRA_DE, CONSTRUCAO, GRAMATICA_LL, GRAMATICA_SLR, lerGramatica, terminalDoToken,
};
