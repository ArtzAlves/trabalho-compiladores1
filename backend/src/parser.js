// Analisadores sintáticos do MiniC (etapa 4), dirigidos por tabela e escritos à mão.
//
//   analisarLL  → análise descendente preditiva LL(1). É o analisador principal:
//                 detecta os erros, recupera-se em modo pânico e produz a AST.
//   analisarSLR → análise ascendente SLR(1) sobre os mesmos tokens. Serve para
//                 mostrar a segunda técnica e conferir que ela chega à mesma AST.
//                 Para no primeiro erro.
//   analisarSintaxe → o que o backend usa: roda as duas e monta o resultado.
//
// As tabelas são calculadas uma vez, a partir da gramática (tabelas.js).
const { VAZIO, FIM, EBNF, REGRA_DE, CONSTRUCAO, GRAMATICA_LL, GRAMATICA_SLR, terminalDoToken } = require("./gramatica");
const { construirTabelaLL, construirTabelaSLR } = require("./tabelas");
const { construirAst } = require("./ast");

const MAX_ERROS_SINTATICOS = 20;
// Acima disso o passo a passo não é enviado: a resposta ficaria grande demais para a tela
const MAX_TOKENS_PASSOS = 400;

const LL = construirTabelaLL(GRAMATICA_LL);
const SLR = construirTabelaSLR(GRAMATICA_SLR);

// Em Itens (a lista de declarações e comandos de um bloco), um token estranho é
// erro na hora; nos outros não terminais anuláveis, aplica-se ε e o erro aparece
// no terminal seguinte, o que dá mensagens como "esperava ';'".
const SINCRONIZA = new Set(["Itens"]);

const ARITMETICOS = ["+", "-", "*", "/"];
const RELACIONAIS = ["==", "!=", "<", "<=", ">", ">="];
const TIPOS = ["int", "float", "char"];
const INICIO_DE_COMANDO = ["id", "if", "while", "return", "{"];
const NOME_DO_TERMINAL = { id: "identificador", inteiro: "constante", real: "constante", caractere: "constante", [FIM]: "fim do código" };

// Lista de terminais → nomes para a mensagem, sem repetição e com os operadores agrupados
function nomesEsperados(terminais) {
  const nomes = [];
  const por = (nome) => { if (!nomes.includes(nome)) nomes.push(nome); };
  const tem = (grupo) => grupo.every((t) => terminais.includes(t));
  const declaracao = tem(TIPOS) ? TIPOS : [];
  const comando = tem(INICIO_DE_COMANDO) ? INICIO_DE_COMANDO : [];
  for (const t of terminais) {
    if (declaracao.includes(t)) por("uma declaração");
    else if (comando.includes(t)) por("um comando");
    else if (ARITMETICOS.includes(t)) por("operador aritmético");
    else if (RELACIONAIS.includes(t)) por("operador relacional");
    else por(NOME_DO_TERMINAL[t] || `'${t}'`);
  }
  return nomes;
}

function listar(nomes) {
  if (nomes.length <= 1) return nomes.join("");
  return `${nomes.slice(0, -1).join(", ")} ou ${nomes[nomes.length - 1]}`;
}

function prepararEntrada(tokens) {
  const ultimo = tokens[tokens.length - 1];
  const fim = {
    tipo: "FIM", lexema: "",
    linha: ultimo ? ultimo.linha : 1,
    coluna: ultimo ? ultimo.coluna + [...ultimo.lexema].length : 1,
  };
  return { fim, terminal: (i) => (i < tokens.length ? terminalDoToken(tokens[i], i) : FIM), token: (i) => tokens[i] || fim };
}

const resumoDaEntrada = (tokens, i) => {
  const proximos = tokens.slice(i, i + 6).map((t) => t.lexema);
  return [...proximos, tokens.length - i > 6 ? "…" : FIM].join(" ");
};

function dicaPara({ topo, terminalEncontrado, encontrado, anterior, esperados }) {
  if (topo === FIM) return "O programa termina no '}' que fecha a função main: nada pode vir depois dele.";
  if (topo === "Programa" || topo === "main") return "Todo programa MiniC é uma única função: int main() { ... }.";
  if (terminalEncontrado === FIM) return "O código terminou antes do fim da construção. Verifique se falta fechar algum bloco com '}'.";
  if (terminalEncontrado === "else") return "'else' só pode aparecer logo depois do bloco '{ ... }' de um if.";
  if (topo === "Bloco") return "No MiniC, o corpo de if, else e while precisa estar entre chaves: { ... }.";
  if (topo === "id" && encontrado.tipo === "PALAVRA_RESERVADA") return `'${encontrado.lexema}' é uma palavra reservada e não pode ser usada como nome de variável.`;
  if (esperados.includes(";")) {
    const onde = anterior && anterior.linha < encontrado.linha ? ` no fim da linha ${anterior.linha}` : "";
    return `Verifique se falta ';'${onde}.`;
  }
  if (esperados.includes(")")) return "Verifique se falta ')' para fechar o parêntese aberto.";
  if (["Fator", "Termo", "Aritmetica", "Expressao"].includes(topo) && anterior && anterior.tipo === "OPERADOR") {
    return `Falta um operando depois do operador '${anterior.lexema}'.`;
  }
  if (["Fator", "Termo", "Aritmetica", "Expressao"].includes(topo)) return "Aqui deveria começar uma expressão: um nome de variável, uma constante ou '('.";
  return "Compare o trecho com a regra da gramática indicada.";
}

// ---------------------------------------------------------------------------
// LL(1)
// ---------------------------------------------------------------------------
function analisarLL(tokens, { registrarPassos = true } = {}) {
  const g = GRAMATICA_LL;
  const entrada = prepararEntrada(tokens);
  // id e passo servem ao passo a passo: "passo" é o índice do passo que criou o nó
  const raiz = { simbolo: g.inicial, filhos: [], id: 0, passo: -1 };
  let proximoId = 1;
  const pilha = [{ simbolo: FIM, origem: g.inicial }, { simbolo: g.inicial, no: raiz, origem: g.inicial }];
  const erros = [];
  const passos = registrarPassos ? [] : null;
  const acumulados = new Set(); // terminais que também seriam aceitos, vindos de produções ε já aplicadas
  let errosOmitidos = 0;
  let casadosDesdeOErro = 2;
  let i = 0;

  // Registra um passo e devolve o seu índice. "no" é o nó da árvore de derivação afetado.
  const passo = (acao, tipo, no) => {
    if (!passos) return -1;
    passos.push({ pilha: pilha.map((e) => e.simbolo).reverse().join(" "), entrada: resumoDaEntrada(tokens, i), acao, tipo, no: no ? no.id : null });
    return passos.length - 1;
  };

  function registrarErro(topo, esperados) {
    const encontrado = entrada.token(i);
    const terminalEncontrado = entrada.terminal(i);
    passo(`Erro: ${topo.simbolo} não aceita '${terminalEncontrado === FIM ? "fim do código" : encontrado.lexema}'`, "erro");
    // Depois de um erro, só volta a relatar quando dois tokens seguidos forem aceitos: evita erros em cascata
    if (casadosDesdeOErro < 2) return;
    casadosDesdeOErro = 0;
    if (erros.length >= MAX_ERROS_SINTATICOS) {
      errosOmitidos += 1;
      return;
    }
    const todos = [...new Set([...esperados, ...acumulados])];
    const nomes = nomesEsperados(todos);
    const regra = REGRA_DE[g.ehNaoTerminal(topo.simbolo) ? topo.simbolo : topo.origem];
    const textoEncontrado = terminalEncontrado === FIM ? "o fim do código" : `'${encontrado.lexema}'`;
    const codigo = terminalEncontrado === FIM ? "FIM_INESPERADO" : topo.simbolo === FIM ? "CODIGO_APOS_O_FIM" : "TOKEN_INESPERADO";
    erros.push({
      tipo: "ERRO_SINTATICO",
      codigo,
      linha: encontrado.linha,
      coluna: encontrado.coluna,
      encontrado: terminalEncontrado === FIM ? "fim do código" : encontrado.lexema,
      esperado: nomes,
      regra: EBNF[regra],
      mensagem: `Erro sintático na linha ${encontrado.linha}, coluna ${encontrado.coluna}: ao analisar ${CONSTRUCAO[regra]}, esperava ${listar(nomes)}, mas encontrou ${textoEncontrado}.`,
      dica: dicaPara({ topo: topo.simbolo, terminalEncontrado, encontrado, anterior: tokens[i - 1], esperados: todos }),
    });
  }

  while (pilha.length) {
    const topo = pilha[pilha.length - 1];
    const a = entrada.terminal(i);

    if (!g.ehNaoTerminal(topo.simbolo)) {
      if (topo.simbolo === a) {
        if (a === FIM) {
          passo("Aceita: a entrada pertence à linguagem", "aceita");
          break;
        }
        topo.no.casado = passo(`Casa '${tokens[i].lexema}' e avança na entrada`, "casa", topo.no);
        topo.no.token = tokens[i];
        pilha.pop();
        i += 1;
        casadosDesdeOErro += 1;
        acumulados.clear();
        continue;
      }
      registrarErro(topo, [topo.simbolo]);
      acumulados.clear();
      if (a === FIM || topo.simbolo === FIM) break;
      // Recuperação: se o token seguinte é o esperado, descarta o atual; senão, supõe que o esperado faltou
      if (entrada.terminal(i + 1) === topo.simbolo) i += 1;
      else pilha.pop();
      continue;
    }

    const linha = LL.tabela[topo.simbolo];
    let indice = linha[a];
    const anulavel = LL.first[topo.simbolo].has(VAZIO);
    if (indice === undefined && anulavel && !SINCRONIZA.has(topo.simbolo)) {
      indice = g.producoes.find((p) => p.cabeca === topo.simbolo && p.corpo.length === 0).indice;
    }

    if (indice !== undefined) {
      const producao = g.producoes[indice];
      const indiceDoPasso = passo(`Expande ${producao.texto}`, "expande", topo.no);
      topo.no.expandido = indiceDoPasso;
      pilha.pop();
      if (producao.corpo.length === 0) {
        for (const t of LL.first[topo.simbolo]) if (t !== VAZIO) acumulados.add(t);
      }
      topo.no.filhos = producao.corpo.map((simbolo) => ({ simbolo, filhos: [], id: proximoId++, passo: indiceDoPasso }));
      for (let k = producao.corpo.length - 1; k >= 0; k--) {
        pilha.push({ simbolo: producao.corpo[k], no: topo.no.filhos[k], origem: topo.simbolo });
      }
      continue;
    }

    // Célula vazia da tabela: erro. Modo pânico: descarta tokens até um que possa
    // começar o não terminal (FIRST) ou vir depois dele (FOLLOW).
    registrarErro(topo, Object.keys(linha));
    acumulados.clear();
    if (a === FIM) break;
    const follow = LL.follow[topo.simbolo];
    while (entrada.terminal(i) !== FIM && linha[entrada.terminal(i)] === undefined && !follow.has(entrada.terminal(i))) i += 1;
    if (linha[entrada.terminal(i)] === undefined) {
      if (entrada.terminal(i) === FIM && !follow.has(FIM)) break;
      pilha.pop();
    }
  }

  const sucesso = erros.length === 0;
  return { sucesso, erros, errosOmitidos, arvore: sucesso ? raiz : null, passos };
}

// ---------------------------------------------------------------------------
// SLR(1)
// ---------------------------------------------------------------------------
function analisarSLR(tokens, { registrarPassos = true } = {}) {
  const entrada = prepararEntrada(tokens);
  const estados = [0];
  const nos = [];
  const passos = registrarPassos ? [] : null;
  let i = 0;

  let proximoId = 0;
  const passo = (acao, tipo) => {
    if (!passos) return -1;
    const pilha = estados.map((e, k) => (k === 0 ? `${e}` : `${nos[k - 1].simbolo} ${e}`)).join(" ");
    passos.push({ pilha, entrada: resumoDaEntrada(tokens, i), acao, tipo, no: null });
    return passos.length - 1;
  };
  // O nó criado por um passo recebe o índice desse passo
  const criar = (no, indiceDoPasso) => {
    no.id = proximoId++;
    no.passo = indiceDoPasso;
    if (passos && indiceDoPasso >= 0) passos[indiceDoPasso].no = no.id;
    return no;
  };

  for (;;) {
    const estado = estados[estados.length - 1];
    const a = entrada.terminal(i);
    const acao = SLR.acao[estado][a];
    if (!acao) {
      const encontrado = entrada.token(i);
      passo(`Erro: o estado ${estado} não tem ação para '${a === FIM ? "fim do código" : encontrado.lexema}'`, "erro");
      const erro = { linha: encontrado.linha, coluna: encontrado.coluna, encontrado: a === FIM ? "fim do código" : encontrado.lexema, esperado: nomesEsperados(Object.keys(SLR.acao[estado])) };
      return { sucesso: false, erro, arvore: null, passos };
    }
    if (acao.tipo === "aceita") {
      passo("Aceita: a entrada pertence à linguagem", "aceita");
      return { sucesso: true, erro: null, arvore: nos[0], passos };
    }
    if (acao.tipo === "empilha") {
      const indiceDoPasso = passo(`Empilha '${tokens[i].lexema}' e vai para o estado ${acao.valor}`, "empilha");
      nos.push(criar({ simbolo: a, token: tokens[i] }, indiceDoPasso));
      estados.push(acao.valor);
      i += 1;
      continue;
    }
    const producao = SLR.producoes[acao.valor];
    const tamanho = producao.corpo.length;
    const destino = SLR.irPara[estados[estados.length - 1 - tamanho]][producao.cabeca];
    const indiceDoPasso = passo(`Reduz por ${producao.cabeca} → ${tamanho ? producao.corpo.join(" ") : VAZIO} e desvia para o estado ${destino}`, "reduz");
    const filhos = tamanho ? nos.splice(-tamanho) : [];
    estados.length -= tamanho;
    nos.push(criar({ simbolo: producao.cabeca, filhos }, indiceDoPasso));
    estados.push(destino);
  }
}

// ---------------------------------------------------------------------------
// Resultado da etapa sintática, como vai na resposta de POST /api/analisar
// ---------------------------------------------------------------------------
// Árvore de derivação (concreta) em formato serializável, para o passo a passo.
// "passo" é o índice do passo em que o nó passa a existir; "casado", na LL(1),
// o passo em que o terminal foi casado com o token; "expandido", o passo em que
// o não terminal recebeu os filhos (um não terminal sem filhos derivou ε).
function serializarDerivacao(no) {
  const saida = { id: no.id, simbolo: no.simbolo, passo: no.passo, filhos: (no.filhos || []).map(serializarDerivacao) };
  if (no.token) saida.lexema = no.token.lexema;
  if (no.casado !== undefined) saida.casado = no.casado;
  if (no.expandido !== undefined) saida.expandido = no.expandido;
  return saida;
}

function analisarSintaxe(tokens) {
  const registrarPassos = tokens.length <= MAX_TOKENS_PASSOS;
  const ll = analisarLL(tokens, { registrarPassos });
  const slr = analisarSLR(tokens, { registrarPassos });
  const ast = ll.sucesso ? construirAst(ll.arvore) : null;
  const astSlr = slr.sucesso ? construirAst(slr.arvore) : null;
  return {
    executado: true,
    motivo: null,
    sucesso: ll.sucesso,
    tecnica: "LL(1)",
    erros: ll.erros,
    errosOmitidos: ll.errosOmitidos,
    ast,
    slr1: {
      sucesso: slr.sucesso,
      erro: slr.erro,
      // As duas técnicas precisam concordar: mesma decisão e, se aceitam, mesma AST
      mesmaAst: ll.sucesso && slr.sucesso ? JSON.stringify(ast) === JSON.stringify(astSlr) : null,
    },
    passos: registrarPassos
      ? {
          ll1: ll.passos,
          slr1: slr.passos,
          motivo: null,
          // A árvore de derivação só acompanha o passo a passo de programas aceitos
          derivacao: ll.sucesso && slr.sucesso ? { ll1: serializarDerivacao(ll.arvore), slr1: serializarDerivacao(slr.arvore) } : null,
        }
      : { ll1: null, slr1: null, derivacao: null, motivo: `O passo a passo é exibido para programas de até ${MAX_TOKENS_PASSOS} tokens; este tem ${tokens.length}.` },
  };
}

function naoExecutado(totalErrosLexicos) {
  const erros = totalErrosLexicos === 1 ? "o erro léxico" : `os ${totalErrosLexicos} erros léxicos`;
  return {
    executado: false,
    motivo: `A análise sintática não foi executada: corrija ${erros} primeiro. Com tokens faltando, o analisador sintático apontaria erros que não existem no seu código.`,
    sucesso: false,
    tecnica: "LL(1)",
    erros: [],
    errosOmitidos: 0,
    ast: null,
    slr1: null,
    passos: null,
  };
}

// Tabelas e conjuntos em formato serializável, para GET /api/gramatica
function descreverGramatica() {
  const conjuntos = (obj) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, [...v]]));
  return {
    ebnf: Object.values(EBNF),
    ll1: {
      producoes: GRAMATICA_LL.producoes.map((p) => p.texto),
      naoTerminais: GRAMATICA_LL.naoTerminais,
      terminais: [...GRAMATICA_LL.terminais, FIM],
      first: conjuntos(LL.first),
      follow: conjuntos(LL.follow),
      tabela: LL.tabela,
      conflitos: LL.conflitos,
    },
    slr1: {
      producoes: SLR.producoes.map((p, k) => `${k}. ${p.cabeca} → ${p.corpo.length ? p.corpo.join(" ") : VAZIO}`),
      naoTerminais: GRAMATICA_SLR.naoTerminais,
      terminais: [...GRAMATICA_SLR.terminais, FIM],
      estados: SLR.estados,
      acao: SLR.acao.map((linha) => Object.fromEntries(Object.entries(linha).map(([t, a]) => [t, a.tipo === "empilha" ? `e${a.valor}` : a.tipo === "reduz" ? `r${a.valor}` : "ac"]))),
      irPara: SLR.irPara,
      conflitos: SLR.conflitos,
    },
  };
}

module.exports = { analisarLL, analisarSLR, analisarSintaxe, naoExecutado, descreverGramatica, MAX_ERROS_SINTATICOS, MAX_TOKENS_PASSOS, LL, SLR };
