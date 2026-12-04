// Análise semântica do MiniC (etapa 5).
//
// Recebe a AST da etapa 4 (só quando a análise sintática terminou sem erro) e a
// percorre UMA vez, em pré-ordem, na ordem do texto (tree walk de passada única).
// Passada única basta porque o MiniC, como o C, exige declarar a variável antes
// de usá-la e não tem funções além de main.
//
// Durante o percurso o analisador mantém:
//   - uma PILHA de escopos abertos (global → main → blocos aninhados): cada escopo
//     tem um Map nome → símbolo; a busca vai do topo (mais interno) para a base;
//   - a lista de TODOS os escopos e de TODOS os símbolos, que vira a tabela de
//     símbolos da resposta (os escopos fechados continuam listados);
//   - os diagnósticos: erros (o C recusaria o programa, ou ele não tem
//     significado) e alertas (o C aceita, mas provavelmente não é o que se queria);
//   - as anotações de tipo de cada expressão e, para programas pequenos, o passo
//     a passo usado pelo modo guiado da interface.
//
// Tipos internos: "int", "float", "char" (declaráveis), "lógico" (resultado de
// uma comparação, que em C vale 1 ou 0; não declarável) e "erro" (expressão que
// já gerou erro: some silenciosamente para não produzir erros em cascata).
// Decisão de projeto: seguir o C. Toda combinação de tipos que o C aceita gera,
// no máximo, um ALERTA; ERRO fica para o que o C recusa (nome não declarado,
// redeclaração, função usada como variável) e para a divisão inteira por 0.
//
// O escopo, as regras e as decisões estão documentados em docs/semantica.md.

const MAX_PASSOS_SEMANTICOS = 3000;
const LOGICO = "lógico";
const ERRO = "erro";
const RELACIONAIS = new Set(["==", "!=", "<", "<=", ">", ">="]);

// Catálogo das regras: título curto, gravidade e a regra da linguagem em texto
// acessível. As mensagens de cada ocorrência são montadas no ponto da detecção.
const REGRAS = {
  IDENTIFICADOR_NAO_DECLARADO: {
    gravidade: "erro",
    titulo: "Identificador não declarado",
    explicacao: "A regra da linguagem exige que todo identificador seja declarado (com int, float ou char) antes de ser usado, no mesmo escopo ou num escopo que envolva o uso.",
  },
  REDECLARACAO: {
    gravidade: "erro",
    titulo: "Redeclaração no mesmo escopo",
    explicacao: "Num mesmo escopo, cada nome pode ser declarado uma única vez; senão o compilador não saberia a qual das duas variáveis um uso se refere. Num bloco interno, declarar o mesmo nome é permitido (sombreamento).",
  },
  CONVERSAO_COM_PERDA: {
    gravidade: "alerta",
    titulo: "Conversão que pode perder valor",
    explicacao: "O MiniC segue o C: int, float e char se convertem entre si sem cast. Guardar um float num int (ou num char) descarta a parte fracionária, e guardar um int num char pode cortar o valor (um char guarda de -128 a 127). O programa é aceito, mas o valor guardado pode não ser o esperado.",
  },
  COMPARACAO_COMO_NUMERO: {
    gravidade: "alerta",
    titulo: "Comparação usada como número",
    explicacao: "Em C, uma comparação (==, !=, <, <=, >, >=) produz um número: 1 se for verdadeira e 0 se for falsa. Por isso ela pode ser guardada numa variável ou entrar numa conta, mas isso costuma esconder a intenção de quem escreveu.",
  },
  COMPARACAO_SUSPEITA: {
    gravidade: "alerta",
    titulo: "Comparação de um resultado de comparação",
    explicacao: "Comparar o resultado de uma comparação com outro valor é aceito pelo C (o resultado vale 1 ou 0), mas quase sempre é um engano. Exemplo clássico: em C, 1 < x < 5 não testa se x está entre 1 e 5 (calcula (1 < x), que vale 1 ou 0, e compara esse 1 ou 0 com 5).",
  },
  CONDICAO_NAO_LOGICA: {
    gravidade: "alerta",
    titulo: "Condição sem comparação",
    explicacao: "A condição de um if ou de um while deveria ser uma comparação, que é verdadeira ou falsa. O C também aceita um número (zero é falso, qualquer outro valor é verdadeiro), mas a comparação explícita deixa a intenção clara.",
  },
  RETORNO_COM_CONVERSAO: {
    gravidade: "alerta",
    titulo: "Retorno convertido para int",
    explicacao: "main foi declarada como int, então o valor do return é convertido para int. Um float tem a parte fracionária descartada. O C aceita, mas o valor devolvido pode não ser o esperado.",
  },
  USO_INVALIDO_DE_FUNCAO: {
    gravidade: "erro",
    titulo: "Função usada como variável",
    explicacao: "main é o nome de uma função, e não de uma variável: não pode receber valores nem participar de expressões. O MiniC não tem chamadas de função.",
  },
  DIVISAO_POR_ZERO: {
    gravidade: "erro",
    titulo: "Divisão por zero",
    explicacao: "Uma divisão inteira por zero não tem resultado definido: o programa para ou se comporta de forma imprevisível. Quando o divisor é a constante 0, o erro já pode ser apontado antes da execução. (Em ponto flutuante, 1.0 / 0.0 dá infinito e não é acusado.)",
  },
  VARIAVEL_NAO_INICIALIZADA: {
    gravidade: "alerta",
    titulo: "Variável usada antes de receber valor",
    explicacao: "Uma variável declarada sem valor inicial contém “lixo” até a primeira atribuição. Ler o valor antes disso dá um resultado imprevisível. A verificação segue a ordem do texto e não acompanha todos os caminhos de if e while.",
  },
  VARIAVEL_NAO_USADA: {
    gravidade: "alerta",
    titulo: "Variável declarada e nunca lida",
    explicacao: "A variável foi declarada, mas o valor dela nunca é lido em nenhuma expressão. Ela pode ser removida ou pode indicar um engano (por exemplo, usar outro nome no lugar dela).",
  },
  CODIGO_INALCANCAVEL: {
    gravidade: "alerta",
    titulo: "Código depois do return",
    explicacao: "O return encerra o programa na hora. Os comandos que vêm depois dele, no mesmo bloco, nunca serão executados.",
  },
};

// ------------------------------------------------------------------ auxiliares
const posicao = ({ linha, coluna, linhaFim, colunaFim }) => ({ linha, coluna, linhaFim, colunaFim });
const antes = (a, b) => a.linha < b.linha || (a.linha === b.linha && a.coluna < b.coluna);
const contem = (fora, dentro) => !antes(dentro, fora) && !antes({ linha: fora.linhaFim, coluna: fora.colunaFim }, { linha: dentro.linhaFim ?? dentro.linha, coluna: dentro.colunaFim ?? dentro.coluna });
const artigo = (tipo) => (tipo === LOGICO ? "o resultado de uma comparação" : `'${tipo}'`);

function distancia(a, b) {
  const linha = Array.from({ length: b.length + 1 }, (_, k) => k);
  for (let i = 1; i <= a.length; i++) {
    let anterior = linha[0];
    linha[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const guardado = linha[j];
      linha[j] = Math.min(linha[j] + 1, linha[j - 1] + 1, anterior + (a[i - 1] === b[j - 1] ? 0 : 1));
      anterior = guardado;
    }
  }
  return linha[b.length];
}

function trechoDoCodigo(codigo, no) {
  if (!codigo) return "";
  const linhas = codigo.split(/\r\n|\r|\n/).slice(no.linha - 1, no.linhaFim);
  if (!linhas.length) return "";
  linhas[linhas.length - 1] = [...linhas[linhas.length - 1]].slice(0, no.colunaFim).join("");
  linhas[0] = [...linhas[0]].slice(no.linha === no.linhaFim ? no.coluna - 1 : 0).join("");
  return linhas.join(" ").replace(/\s+/g, " ").trim();
}

// Rótulo curto de um nó da AST, para dizer ao estudante qual nó originou o diagnóstico
function rotuloDoNo(no) {
  const a = no.atributos ?? {};
  switch (no.tipo) {
    case "Declaracao": return `Declaração: ${a.tipoDado} ${a.nome}`;
    case "Atribuicao": return `Atribuição: ${a.nome} =`;
    case "OperacaoBinaria": return `Operação: ${a.operador} (${a.operacao})`;
    case "Identificador": return `Identificador: ${a.nome}`;
    case "Literal": return `Literal ${a.tipoDado}: ${a.valor}`;
    case "Se": return "Se (if)";
    case "Enquanto": return "Enquanto (while)";
    case "Retorno": return "Retorno (return)";
    default: return no.tipo;
  }
}

const referenciaAoNo = (no) => ({ tipo: no.tipo, rotulo: rotuloDoNo(no), ...posicao(no) });

// ------------------------------------------------------------------ analisador
function analisarSemantica(ast, { tokens = [], codigo = "", registrarPassos = true } = {}) {
  const escopos = [];
  const simbolos = [];
  const diagnosticos = [];
  const anotacoes = [];
  const passos = [];
  let passosOmitidos = false;
  const pilha = []; // escopos abertos: { escopo, tabela: Map }
  const naoDeclarados = new Map(); // nome → diagnóstico já emitido (evita erro em cascata)
  const inicioDosTokens = new Map(tokens.map((t, k) => [`${t.linha}:${t.coluna}`, k]));
  const declaracoesDoPrograma = []; // pré-coleta, só para enriquecer mensagens

  // Posição do identificador de uma declaração: o token logo depois do tipo
  function tokenDoNome(declaracao) {
    const k = inicioDosTokens.get(`${declaracao.linha}:${declaracao.coluna}`);
    const token = k === undefined ? null : tokens[k + 1];
    if (token && token.lexema === declaracao.atributos.nome) {
      return { linha: token.linha, coluna: token.coluna, linhaFim: token.linha, colunaFim: token.coluna + [...token.lexema].length - 1 };
    }
    return posicao(declaracao);
  }

  // Foto da pilha de escopos, para o passo a passo
  const fotoDaPilha = () =>
    pilha.map(({ escopo, tabela }) => ({
      escopo: escopo.nome,
      id: escopo.id,
      simbolos: [...tabela.values()].map((s) => ({ nome: s.nome, tipo: s.tipo, inicializado: s.inicializado })),
    }));

  function passo(acao, descricao, trecho, extra = {}) {
    if (!registrarPassos) return;
    if (passos.length >= MAX_PASSOS_SEMANTICOS) {
      passosOmitidos = true;
      return;
    }
    passos.push({ acao, descricao, trecho: trecho ? posicao(trecho) : null, pilha: fotoDaPilha(), ...extra });
  }

  function diagnosticar(regra, trecho, no, mensagem, sugestao, extra = {}) {
    const { gravidade, titulo, explicacao } = REGRAS[regra];
    const tipo = gravidade === "erro" ? "ERRO_SEMANTICO" : "ALERTA_SEMANTICO";
    const prefixo = `${gravidade === "erro" ? "Erro semântico" : "Alerta semântico"} na linha ${trecho.linha}, coluna ${trecho.coluna}`;
    const diagnostico = {
      tipo,
      gravidade,
      regra,
      titulo,
      ...posicao(trecho),
      mensagem: `${prefixo}: ${mensagem}`,
      explicacao,
      sugestao,
      no: referenciaAoNo(no),
      relacionado: extra.relacionado ?? null,
      outrasOcorrencias: [],
    };
    diagnosticos.push(diagnostico);
    passo("diagnostico", `${gravidade === "erro" ? "Erro" : "Alerta"}: ${titulo}.`, trecho, { diagnostico });
    return diagnostico;
  }

  function buscar(nome) {
    for (let k = pilha.length - 1; k >= 0; k--) {
      const simbolo = pilha[k].tabela.get(nome);
      if (simbolo) return simbolo;
    }
    return null;
  }

  // ---------------------------------------------------------------- escopos
  function abrirEscopo(nome, tipo, no) {
    const pai = pilha[pilha.length - 1]?.escopo ?? null;
    const escopo = { id: escopos.length, nome, tipo, pai: pai?.id ?? null, nivel: pilha.length, ...posicao(no) };
    escopos.push(escopo);
    pilha.push({ escopo, tabela: new Map() });
    passo("abrir-escopo", `Abre o escopo “${nome}”${pai ? `, dentro de “${pai.nome}”` : ""}. As declarações a partir daqui ficam nele.`, no);
    return escopo;
  }

  function fecharEscopo() {
    const { escopo, tabela } = pilha[pilha.length - 1];
    for (const simbolo of tabela.values()) {
      if (simbolo.categoria === "variável" && !simbolo.usado) {
        diagnosticar(
          "VARIAVEL_NAO_USADA",
          simbolo,
          simbolo.noDeclaracao,
          `a variável '${simbolo.nome}' (${simbolo.tipo}) foi declarada, mas o valor dela nunca é lido.`,
          simbolo.atribuicoes.length
            ? `Se '${simbolo.nome}' não serve para nada, remova a declaração e as atribuições. Se ela devia ser usada, confira se outro nome não foi escrito no lugar dela.`
            : `Remova a declaração de '${simbolo.nome}' ou use a variável em alguma expressão.`,
        );
      }
    }
    pilha.pop();
    const nomes = [...tabela.keys()];
    passo("fechar-escopo", `Fecha o escopo “${escopo.nome}”${nomes.length ? `: ${nomes.map((n) => `'${n}'`).join(", ")} deixa${nomes.length > 1 ? "m" : ""} de ser visíve${nomes.length > 1 ? "is" : "l"}` : ""}.`, { linha: escopo.linhaFim, coluna: escopo.colunaFim, linhaFim: escopo.linhaFim, colunaFim: escopo.colunaFim });
  }

  // ------------------------------------------------------- uso de um nome
  // Explica por que um nome não foi encontrado e sugere a correção
  // "trecho" é o lugar do nome no código; "noAst" é o nó da AST que o contém
  function diagnosticarNaoDeclarado(nome, trecho, noAst, papel) {
    const no = trecho;
    const ja = naoDeclarados.get(nome);
    if (ja) {
      ja.outrasOcorrencias.push(posicao(no));
      passo("consultar", `Procura '${nome}' de novo: continua sem declaração (o erro já foi apontado na linha ${ja.linha}; não é repetido).`, no);
      return;
    }
    const pos = { linha: no.linha, coluna: no.coluna };
    const fechado = simbolos.find((s) => s.nome === nome && !pilha.some((p) => p.escopo.id === s.escopoId) && antes(s, pos));
    const depois = declaracoesDoPrograma.find((d) => d.nome === nome && antes(pos, d) && contem(d.bloco, pos));
    const parecidos = [];
    for (let k = pilha.length - 1; k >= 0; k--) {
      for (const s of pilha[k].tabela.values()) {
        if (s.categoria === "variável" && distancia(s.nome, nome) <= (nome.length > 3 ? 2 : 1) && !parecidos.includes(s.nome)) parecidos.push(s.nome);
      }
    }
    let mensagem = `o identificador '${nome}' foi ${papel}, mas não foi declarado neste escopo nem em escopos externos.`;
    let sugestao = `Declare a variável antes de usá-la, por exemplo: int ${nome};`;
    let relacionado = null;
    if (depois) {
      mensagem += ` Existe uma declaração de '${nome}' na linha ${depois.linha}, mas ela vem depois deste uso.`;
      sugestao = `Mova a declaração de '${nome}' (linha ${depois.linha}) para antes da linha ${no.linha}.`;
      relacionado = { descricao: `declaração de '${nome}' que vem depois do uso`, linha: depois.linha, coluna: depois.coluna };
    } else if (fechado) {
      const escopo = escopos[fechado.escopoId];
      mensagem += ` Havia uma variável '${nome}' declarada na linha ${fechado.linha}, mas dentro de “${escopo.nome}”, que termina na linha ${escopo.linhaFim}: fora dele ela não é visível.`;
      sugestao = `Declare '${nome}' num escopo que envolva os dois usos (por exemplo, no início de main), ou use '${nome}' só dentro de “${escopo.nome}”.`;
      relacionado = { descricao: `declaração de '${nome}' num escopo já fechado`, linha: fechado.linha, coluna: fechado.coluna };
    } else if (parecidos.length) {
      sugestao = `Você quis dizer ${parecidos.map((p) => `'${p}'`).join(" ou ")}? Se não, declare '${nome}' antes de usá-la, por exemplo: int ${nome};`;
    }
    naoDeclarados.set(nome, diagnosticar("IDENTIFICADOR_NAO_DECLARADO", trecho, noAst, mensagem, sugestao, { relacionado }));
  }

  // ----------------------------------------------------------- compatibilidade
  // Decide o que acontece ao guardar um valor do tipo "origem" num lugar do tipo
  // "destino". Como em C, nenhuma combinação é recusada: int, float e char se
  // convertem entre si, e uma comparação vale 1 (verdadeiro) ou 0 (falso).
  //   "ok"     → cabe sem perda (iguais, ou alargamento char → int → float);
  //   "perda"  → o C converte, mas o valor pode mudar (alerta);
  //   "logico" → o resultado de uma comparação usado como número (alerta).
  function compatibilidade(destino, origem, expressao) {
    if (origem === ERRO || origem === destino) return "ok";
    if (origem === LOGICO) return "logico";
    if (destino === "float") return "ok";
    if (destino === "int") return origem === "char" ? "ok" : "perda"; // float → int descarta a fração
    if (origem === "float") return "perda"; // float → char
    const constantePequena = expressao.tipo === "Literal" && expressao.atributos.tipoDado === "int" && Number(expressao.atributos.valor) <= 127;
    return constantePequena ? "ok" : "perda"; // int → char pode não caber
  }

  const explicarPerda = (destino, origem) =>
    origem === "float"
      ? `O C aceita e converte sozinho, mas descarta a parte fracionária (por exemplo, 7.9 vira 7)`
      : `O C aceita e converte sozinho, mas um char guarda só de -128 a 127, e o valor pode não caber`;

  function verificarAtribuicao(simbolo, tipo, expressao, no, comoDeclaracao) {
    const situacao = compatibilidade(simbolo.tipo, tipo, expressao);
    const acao = comoDeclaracao ? "foi inicializada com" : "recebeu";
    const texto = trechoDoCodigo(codigo, expressao);
    if (situacao === "ok") {
      if (tipo !== ERRO) passo("verificar-tipo", `Confere os tipos: '${simbolo.nome}' é ${simbolo.tipo} e a expressão é ${tipo}${tipo === simbolo.tipo ? "" : ` (${tipo} cabe em ${simbolo.tipo})`}. Compatível.`, expressao);
      return;
    }
    if (situacao === "logico") {
      diagnosticar(
        "COMPARACAO_COMO_NUMERO",
        expressao,
        no,
        `a variável '${simbolo.nome}' (${simbolo.tipo}) ${acao} o resultado de uma comparação (${texto}). Em C isso guarda 1 se a comparação for verdadeira e 0 se for falsa.`,
        `Se a intenção era decidir algo, use a comparação num if: if (${texto}) { ${simbolo.nome} = 1; } else { ${simbolo.nome} = 0; }`,
      );
      return;
    }
    diagnosticar(
      "CONVERSAO_COM_PERDA",
      expressao,
      no,
      `a variável '${simbolo.nome}' foi declarada como '${simbolo.tipo}', mas ${acao} uma expressão do tipo '${tipo}' (${texto}). ${explicarPerda(simbolo.tipo, tipo)}.`,
      tipo === "float" ? `Se '${simbolo.nome}' precisa guardar a parte fracionária, declare-a como float.` : `Se '${simbolo.nome}' precisa guardar números maiores, declare-a como int.`,
    );
  }

  // ------------------------------------------------------------- expressões
  function anotar(no, tipo) {
    anotacoes.push({ tipoNo: no.tipo, ...posicao(no), tipo });
    return tipo;
  }

  function avaliar(no) {
    switch (no.tipo) {
      case "Literal":
        return anotar(no, no.atributos.tipoDado);
      case "Identificador": {
        const nome = no.atributos.nome;
        const simbolo = buscar(nome);
        if (!simbolo) {
          diagnosticarNaoDeclarado(nome, no, no, "usado");
          return anotar(no, ERRO);
        }
        if (simbolo.categoria === "função") {
          diagnosticar("USO_INVALIDO_DE_FUNCAO", no, no, `'${nome}' é uma função e foi usada como valor numa expressão.`, "Use uma variável no lugar de main.");
          return anotar(no, ERRO);
        }
        simbolo.usado = true;
        simbolo.usos.push(posicao(no));
        const escopo = escopos[simbolo.escopoId];
        passo("consultar", `Procura '${nome}' na pilha de escopos, do mais interno para o mais externo: encontrada em “${escopo.nome}” (declarada na linha ${simbolo.linha}, tipo ${simbolo.tipo}).`, no, { simbolo: simbolo.id });
        if (!simbolo.inicializado && !simbolo.alertaDeInicializacao) {
          simbolo.alertaDeInicializacao = true;
          const propria = simbolo.emInicializacao;
          diagnosticar(
            "VARIAVEL_NAO_INICIALIZADA",
            no,
            no,
            propria
              ? `a variável '${nome}' é usada no próprio valor inicial. Nesse ponto ela já existe (e esconde qualquer '${nome}' de fora), mas ainda não tem valor.`
              : `a variável '${nome}' é lida aqui, mas até este ponto do código não recebeu nenhum valor.`,
            propria ? `Use outro nome para a nova variável, ou calcule o valor inicial sem usar '${nome}'.` : `Atribua um valor a '${nome}' antes desta linha, por exemplo na declaração: ${simbolo.tipo} ${nome} = 0;`,
            { relacionado: { descricao: `declaração de '${nome}'`, linha: simbolo.linha, coluna: simbolo.coluna } },
          );
        }
        return anotar(no, simbolo.tipo);
      }
      case "OperacaoBinaria": {
        const [esquerda, direita] = no.filhos;
        const a = avaliar(esquerda);
        const b = avaliar(direita);
        const { operador, operacao } = no.atributos;
        const opNo = { linha: no.atributos.linhaOperador, coluna: no.atributos.colunaOperador, linhaFim: no.atributos.linhaOperador, colunaFim: no.atributos.colunaOperador + operador.length - 1 };
        if (RELACIONAIS.has(operador)) {
          if (a !== ERRO && b !== ERRO) {
            const doisLogicos = a === LOGICO && b === LOGICO;
            if ((a === LOGICO) !== (b === LOGICO) || (doisLogicos && operador !== "==" && operador !== "!=")) {
              diagnosticar(
                "COMPARACAO_SUSPEITA",
                no,
                no,
                doisLogicos
                  ? `o operador '${operador}' (${operacao}) compara dois resultados de comparação (${trechoDoCodigo(codigo, no)}). Em C cada um vale 1 ou 0, então a conta é feita, mas raramente é o que se quer.`
                  : `o operador '${operador}' (${operacao}) compara ${artigo(a)} com ${artigo(b)} (${trechoDoCodigo(codigo, no)}). Em C a comparação de dentro vale 1 ou 0, e é esse 1 ou 0 que é comparado.`,
                "Para testar se um valor está entre dois limites, use dois if aninhados: if (1 < x) { if (x < 5) { ... } }",
              );
            } else {
              passo("verificar-operacao", `Confere a comparação '${operador}': ${a} com ${b}. O resultado é um valor lógico (em C, 1 para verdadeiro e 0 para falso).`, no);
            }
          }
          return anotar(no, LOGICO);
        }
        if (a === ERRO || b === ERRO) return anotar(no, ERRO);
        const logico = a === LOGICO ? esquerda : b === LOGICO ? direita : null;
        if (logico) {
          diagnosticar(
            "COMPARACAO_COMO_NUMERO",
            logico,
            no,
            `o operador '${operador}' (${operacao}) recebeu o resultado de uma comparação (${trechoDoCodigo(codigo, logico)}) como operando. Em C ele vale 1 (verdadeiro) ou 0 (falso), e a conta é feita com esse número.`,
            "Se a intenção era contar ou decidir algo, deixe isso explícito com um if.",
          );
        }
        const numero = (t) => (t === LOGICO ? "int" : t);
        if (operador === "/" && direita.tipo === "Literal" && direita.atributos.tipoDado === "int" && Number(direita.atributos.valor) === 0 && numero(a) !== "float") {
          diagnosticar("DIVISAO_POR_ZERO", direita, no, `a divisão inteira ${trechoDoCodigo(codigo, no)} tem como divisor a constante 0.`, "Troque o divisor por um valor diferente de zero ou teste com if antes de dividir.");
        }
        const resultado = numero(a) === "float" || numero(b) === "float" ? "float" : "int";
        passo("verificar-operacao", `Confere a operação '${operador}' (${operacao}): ${a} ${operador} ${b} → ${resultado}${a === "char" || b === "char" ? " (char entra na conta como inteiro)" : ""}${resultado === "float" && (a !== "float" || b !== "float") ? " (com um float, o resultado é float)" : ""}.`, opNo);
        return anotar(no, resultado);
      }
      default:
        return ERRO;
    }
  }

  function verificarCondicao(no, construcao) {
    const condicao = no.filhos[0];
    const tipo = avaliar(condicao);
    if (tipo === ERRO) return;
    if (tipo === LOGICO) {
      passo("verificar-condicao", `A condição do ${construcao} é uma comparação (valor lógico). Válida.`, condicao);
      return;
    }
    const texto = trechoDoCodigo(codigo, condicao);
    diagnosticar(
      "CONDICAO_NAO_LOGICA",
      condicao,
      no,
      `a condição do '${construcao}' deveria ser uma comparação, mas foi encontrada uma expressão do tipo '${tipo}' (${texto}). Em C ela é aceita: zero conta como falso e qualquer outro valor, como verdadeiro.`,
      `Escreva a comparação explicitamente, por exemplo: ${construcao} (${texto} != 0)`,
    );
  }

  // --------------------------------------------------------------- comandos
  function visitarDeclaracao(no) {
    const { nome, tipoDado } = no.atributos;
    const local = tokenDoNome(no);
    const atual = pilha[pilha.length - 1];
    const existente = atual.tabela.get(nome);
    const expressao = no.filhos[0];
    if (existente) {
      diagnosticar(
        "REDECLARACAO",
        local,
        no,
        `'${nome}' já foi declarado neste mesmo escopo (“${atual.escopo.nome}”), na linha ${existente.linha}, coluna ${existente.coluna}.`,
        existente.categoria === "função"
          ? `Escolha outro nome para a variável: '${nome}' já é o nome da função.`
          : `Se a ideia era mudar o valor, troque a declaração por uma atribuição: ${nome} = ...; Se é outra variável, use outro nome.`,
        { relacionado: { descricao: `primeira declaração de '${nome}'`, linha: existente.linha, coluna: existente.coluna } },
      );
      if (expressao) avaliar(expressao);
      return;
    }
    const externo = buscar(nome);
    const simbolo = {
      id: simbolos.length,
      nome,
      categoria: "variável",
      tipo: tipoDado,
      escopo: atual.escopo.nome,
      escopoId: atual.escopo.id,
      nivel: atual.escopo.nivel,
      ...local,
      inicializado: false,
      inicializadoNaDeclaracao: Boolean(expressao),
      usado: false,
      usos: [],
      atribuicoes: [],
      sombreia: externo ? { escopo: externo.escopo, simbolo: externo.id, linha: externo.linha, coluna: externo.coluna } : null,
      no: referenciaAoNo(no),
      noDeclaracao: no,
      emInicializacao: Boolean(expressao),
    };
    simbolos.push(simbolo);
    atual.tabela.set(nome, simbolo);
    passo(
      "declarar",
      `Declara '${nome}' do tipo ${tipoDado} no escopo “${atual.escopo.nome}”${externo ? `. Ela sombreia (esconde) a '${nome}' de “${externo.escopo}”, declarada na linha ${externo.linha}` : ""}.`,
      local,
      { simbolo: simbolo.id },
    );
    if (expressao) {
      const tipo = avaliar(expressao);
      simbolo.emInicializacao = false;
      verificarAtribuicao(simbolo, tipo, expressao, no, true);
      simbolo.inicializado = true;
      simbolo.atribuicoes.push(posicao(expressao));
    }
  }

  function visitarAtribuicao(no) {
    const { nome } = no.atributos;
    const destino = { linha: no.linha, coluna: no.coluna, linhaFim: no.linha, colunaFim: no.coluna + [...nome].length - 1 };
    const expressao = no.filhos[0];
    const simbolo = buscar(nome);
    if (!simbolo) {
      diagnosticarNaoDeclarado(nome, destino, no, "usado como destino de uma atribuição");
      avaliar(expressao);
      return;
    }
    if (simbolo.categoria === "função") {
      diagnosticar("USO_INVALIDO_DE_FUNCAO", destino, no, `'${nome}' é uma função e não pode receber um valor.`, "Atribua o valor a uma variável declarada com int, float ou char.");
      avaliar(expressao);
      return;
    }
    passo("consultar", `Procura '${nome}' (destino da atribuição): encontrada em “${simbolo.escopo}”, tipo ${simbolo.tipo}.`, destino, { simbolo: simbolo.id });
    const tipo = avaliar(expressao);
    verificarAtribuicao(simbolo, tipo, expressao, no, false);
    simbolo.inicializado = true;
    simbolo.atribuicoes.push(destino);
  }

  function visitarRetorno(no) {
    const expressao = no.filhos[0];
    const tipo = avaliar(expressao);
    const situacao = compatibilidade("int", tipo, expressao);
    const texto = trechoDoCodigo(codigo, expressao);
    if (situacao === "perda") {
      diagnosticar("RETORNO_COM_CONVERSAO", expressao, no, `main devolve 'int', mas o return entrega uma expressão do tipo '${tipo}' (${texto}). O C converte o valor para int e descarta a parte fracionária.`, "Retorne um valor inteiro, por exemplo: return 0;");
    } else if (situacao === "logico") {
      diagnosticar("COMPARACAO_COMO_NUMERO", expressao, no, `o return entrega o resultado de uma comparação (${texto}). Em C, main devolve 1 se ela for verdadeira e 0 se for falsa.`, "Se a intenção era devolver um código, deixe isso explícito: if (...) { return 1; } return 0;");
    } else if (tipo !== ERRO) {
      passo("retorno", `Confere o return: main devolve int e o valor é ${tipo}. Compatível.`, expressao);
    }
  }

  function visitarItem(no) {
    switch (no.tipo) {
      case "Declaracao": return visitarDeclaracao(no);
      case "Atribuicao": return visitarAtribuicao(no);
      case "Retorno": return visitarRetorno(no);
      case "Se":
        verificarCondicao(no, "if");
        visitarBloco(no.filhos[1], `bloco do if (linha ${no.linha})`, "if");
        if (no.filhos[2]) visitarBloco(no.filhos[2], `bloco do else (linha ${no.filhos[2].linha})`, "else");
        return undefined;
      case "Enquanto":
        verificarCondicao(no, "while");
        visitarBloco(no.filhos[1], `bloco do while (linha ${no.linha})`, "while");
        return undefined;
      case "Bloco":
        return visitarBloco(no, `bloco (linha ${no.linha})`, "bloco");
      default:
        return undefined;
    }
  }

  function visitarBloco(bloco, nome, tipo) {
    abrirEscopo(nome, tipo, bloco);
    let retorno = null;
    let avisado = false;
    for (const item of bloco.filhos) {
      if (retorno && !avisado) {
        avisado = true;
        diagnosticar(
          "CODIGO_INALCANCAVEL",
          item,
          item,
          `este comando vem depois do return da linha ${retorno.linha}, no mesmo bloco, e nunca será executado.`,
          "Remova os comandos depois do return ou mova o return para o fim do bloco.",
          { relacionado: { descricao: "return que encerra o programa", linha: retorno.linha, coluna: retorno.coluna } },
        );
      }
      visitarItem(item);
      if (item.tipo === "Retorno" && !retorno) retorno = item;
    }
    fecharEscopo();
  }

  // Pré-coleta das declarações (nome, posição e bloco que as contém), usada só
  // para explicar melhor um "não declarado" (declaração que vem depois do uso)
  (function coletar(no, bloco) {
    if (no.tipo === "Declaracao") declaracoesDoPrograma.push({ nome: no.atributos.nome, ...tokenDoNome(no), bloco });
    for (const filho of no.filhos) coletar(filho, filho.tipo === "Bloco" ? filho : bloco);
  })(ast, ast);

  // ------------------------------------------------------------------ início
  const global = abrirEscopo("global", "global", ast);
  const tokenMain = tokens[1]?.lexema === "main" ? tokens[1] : null;
  const funcaoMain = {
    id: 0,
    nome: "main",
    categoria: "função",
    tipo: "int",
    escopo: global.nome,
    escopoId: global.id,
    nivel: 0,
    ...(tokenMain ? { linha: tokenMain.linha, coluna: tokenMain.coluna, linhaFim: tokenMain.linha, colunaFim: tokenMain.coluna + 3 } : posicao(ast)),
    inicializado: true,
    inicializadoNaDeclaracao: true,
    usado: false,
    usos: [],
    atribuicoes: [],
    sombreia: null,
    no: referenciaAoNo(ast),
  };
  simbolos.push(funcaoMain);
  pilha[0].tabela.set("main", funcaoMain);
  passo("declarar", "Declara a função main, que devolve int, no escopo global.", funcaoMain, { simbolo: 0 });
  visitarBloco(ast.filhos[0], "main", "função");
  pilha.pop();
  passo("fim", "Fim do percurso da AST: todos os escopos foram fechados.", null);

  diagnosticos.sort((a, b) => a.linha - b.linha || a.coluna - b.coluna);
  const erros = diagnosticos.filter((d) => d.gravidade === "erro");
  const alertas = diagnosticos.filter((d) => d.gravidade === "alerta");
  const tabelaSimbolos = simbolos.map(({ noDeclaracao, emInicializacao, alertaDeInicializacao, ...s }) => s);

  return {
    executado: true,
    motivo: null,
    sucesso: erros.length === 0,
    estrategia: "percurso da AST em passada única (tree walk), com pilha de escopos",
    tabelaSimbolos,
    escopos,
    erros,
    alertas,
    anotacoes,
    resumo: { simbolos: tabelaSimbolos.length, escopos: escopos.length, erros: erros.length, alertas: alertas.length },
    passos: registrarPassos ? passos : null,
    passosOmitidos,
  };
}

// Resposta quando a análise semântica não roda: com erro léxico ou sintático a
// AST não existe (ou estaria incompleta), e os diagnósticos não fariam sentido.
function naoExecutado(motivo) {
  return {
    executado: false,
    motivo,
    sucesso: false,
    estrategia: null,
    tabelaSimbolos: [],
    escopos: [],
    erros: [],
    alertas: [],
    anotacoes: [],
    resumo: { simbolos: 0, escopos: 0, erros: 0, alertas: 0 },
    passos: null,
    passosOmitidos: false,
  };
}

module.exports = { analisarSemantica, naoExecutado, REGRAS, MAX_PASSOS_SEMANTICOS, LOGICO };
