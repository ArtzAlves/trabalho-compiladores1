// Seção "Análise sintática do código enviado" (etapa 4): erros sintáticos, AST
// navegável ligada ao código, passo a passo das técnicas LL(1) e SLR(1) e, sob
// demanda, a gramática com as tabelas de análise.
//
// Tudo o que vem do servidor é inserido com textContent, nunca como HTML.
import { criarQuadroDeIA } from "./ia.js";
import { seloDaFase } from "./fases.js";

const ROTULO_DO_TIPO = {
  Programa: "Programa",
  Bloco: "Bloco",
  Declaracao: "Declaração",
  Atribuicao: "Atribuição",
  Se: "Se (if)",
  Enquanto: "Enquanto (while)",
  Retorno: "Retorno (return)",
  OperacaoBinaria: "Operação binária",
  Identificador: "Identificador",
  Literal: "Literal",
};

// Categoria de cada tipo de nó. O nome da categoria aparece escrito no nó:
// a cor é só um reforço.
const CATEGORIA = {
  Programa: "estrutura", Bloco: "estrutura", Declaracao: "declaração", Atribuicao: "comando", Se: "comando",
  Enquanto: "comando", Retorno: "comando", OperacaoBinaria: "expressão", Identificador: "expressão", Literal: "expressão",
};

const PAPEL_DOS_FILHOS = {
  Se: ["condição", "então", "senão"],
  Enquanto: ["condição", "corpo"],
  OperacaoBinaria: ["esquerda", "direita"],
};

// Texto curto que identifica o nó na árvore
export function rotuloDoNo(no) {
  const a = no.atributos ?? {};
  switch (no.tipo) {
    case "Declaracao": return `Declaração: ${a.tipoDado} ${a.nome}`;
    case "Atribuicao": return `Atribuição: ${a.nome} =`;
    case "OperacaoBinaria": return `Operação: ${a.operador} (${a.operacao})`;
    case "Identificador": return `Identificador: ${a.nome}`;
    case "Literal": return `Literal ${a.tipoDado}: ${a.valor}`;
    case "Se": return a.temSenao ? "Se (if) com senão (else)" : "Se (if)";
    default: return ROTULO_DO_TIPO[no.tipo] ?? no.tipo;
  }
}

export function contarNos(no) {
  return 1 + no.filhos.reduce((soma, filho) => soma + contarNos(filho), 0);
}

// Versão em texto indentado da árvore (para copiar ou para leitores de tela)
export function arvoreEmTexto(no, prefixo = "", ultimo = true, raiz = true) {
  const linha = raiz ? rotuloDoNo(no) : `${prefixo}${ultimo ? "└── " : "├── "}${rotuloDoNo(no)}`;
  const proximo = raiz ? "" : prefixo + (ultimo ? "    " : "│   ");
  return [linha, ...no.filhos.map((f, k) => arvoreEmTexto(f, proximo, k === no.filhos.length - 1, false))].join("\n");
}

export function mostrarSintatico({ documento, destino, dados, codigo, buscarGramatica, explicar, relogio = globalThis }) {
  const sintatico = dados.sintatico;
  if (!sintatico) {
    destino.hidden = true;
    destino.replaceChildren();
    return null;
  }

  function criar(tag, classe, texto) {
    const elemento = documento.createElement(tag);
    if (classe) elemento.className = classe;
    if (texto !== undefined) elemento.textContent = texto;
    return elemento;
  }
  function botao(texto, classe = "secundario") {
    const b = criar("button", classe, texto);
    b.type = "button";
    return b;
  }

  // Quadro "explicar com IA" (diferencial opcional): ver ia.js
  const quadroDeIA = (textoDoBotao, pedido) => criarQuadroDeIA({ documento, explicar, codigo, textoDoBotao, pedido });

  destino.replaceChildren();
  destino.hidden = false;
  const titulo = criar("h2", null, "Análise sintática do código enviado");
  titulo.id = "titulo-sintatica";
  destino.append(titulo);

  const situacao = !sintatico.executado ? "nao-executada" : sintatico.sucesso ? "ok" : "erros";
  destino.dataset.sintatico = situacao;

  // ---------------------------------------------------------------- situação
  const aviso = criar("div", `aviso aviso-sintatico-${situacao}`);
  if (situacao === "nao-executada") {
    aviso.append(criar("p", "aviso-titulo", "Análise sintática não executada"), criar("p", "aviso-mensagem", sintatico.motivo));
    destino.append(aviso);
    return { encerrar() {} };
  }
  const totalErros = sintatico.erros.length + (sintatico.errosOmitidos ?? 0);
  if (situacao === "ok") {
    aviso.append(
      criar("p", "aviso-titulo", "Análise sintática concluída"),
      criar("p", "aviso-mensagem", `O programa segue a gramática do MiniC. A árvore sintática abstrata (AST) tem ${contarNos(sintatico.ast)} nós.`),
    );
    if (sintatico.slr1?.mesmaAst) {
      aviso.append(criar("p", "aviso-nota", "As técnicas LL(1) (descendente) e SLR(1) (ascendente) aceitaram o programa e chegaram à mesma AST."));
    }
  } else {
    aviso.append(
      seloDaFase(documento, "sintatico"),
      criar("p", "aviso-titulo", "Erros sintáticos encontrados"),
      criar("p", "aviso-mensagem", `Os tokens estão corretos, mas a ordem deles não segue a gramática: ${totalErros} ${totalErros === 1 ? "erro sintático" : "erros sintáticos"}. A árvore não é exibida enquanto houver erro.`),
    );
  }
  destino.append(aviso);

  // ---------------------------------------------------- código com destaque
  const linhas = codigo.split(/\r\n|\r|\n/).map((linha) => [...linha]);
  const secaoCodigo = criar("section", "sintatico-codigo");
  secaoCodigo.append(criar("h3", null, "Código analisado"));
  const legendaCodigo = criar("p", "descricao", situacao === "ok" ? "Selecione um nó da árvore para ver aqui o trecho correspondente." : "Use “Ver no código” para localizar cada erro.");
  legendaCodigo.setAttribute("aria-live", "polite");
  const pre = criar("pre", "codigo-sintatico");
  pre.tabIndex = 0;
  pre.setAttribute("aria-label", "Código analisado, com o trecho selecionado em destaque");
  secaoCodigo.append(legendaCodigo, pre);

  // Destaca do caractere (linha, coluna) ao (linhaFim, colunaFim), inclusive
  function destacar(trecho, descricao) {
    pre.replaceChildren();
    let marcado = null;
    linhas.forEach((caracteres, k) => {
      const numero = k + 1;
      const linha = criar("span", "linha-codigo");
      linha.append(criar("span", "numero-linha", String(numero).padStart(String(linhas.length).length, " ")));
      const dentro = trecho && numero >= trecho.linha && numero <= trecho.linhaFim;
      if (!dentro) {
        linha.append(caracteres.join(""));
      } else {
        const inicio = numero === trecho.linha ? trecho.coluna - 1 : 0;
        const fim = numero === trecho.linhaFim ? trecho.colunaFim : caracteres.length;
        const marca = criar("mark", "trecho", caracteres.slice(inicio, fim).join("") || " ");
        marcado ??= marca;
        linha.append(caracteres.slice(0, inicio).join(""), marca, caracteres.slice(fim).join(""));
      }
      pre.append(linha, "\n");
    });
    if (descricao) legendaCodigo.textContent = descricao;
    marcado?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }
  destacar(null);

  // ------------------------------------------------------- erros sintáticos
  if (situacao === "erros") {
    const secaoErros = criar("section", "erros-sintaticos");
    secaoErros.append(criar("h3", null, `Erros sintáticos (${totalErros})`));
    const lista = criar("ol");
    for (const erro of sintatico.erros) {
      const item = criar("li");
      const cabeca = criar("p", "diagnostico-cabeca");
      cabeca.append(seloDaFase(documento, "sintatico"));
      item.append(cabeca, criar("p", "erro-mensagem", erro.mensagem));
      const quadro = criar("dl", "erro-detalhes");
      quadro.append(criar("dt", null, "Encontrado"), criar("dd", null, erro.encontrado));
      quadro.append(criar("dt", null, "Esperado"), criar("dd", null, erro.esperado.join(", ")));
      const regra = criar("dd");
      regra.append(criar("code", null, erro.regra));
      quadro.append(criar("dt", null, "Regra da gramática"), regra);
      item.append(quadro);
      if (erro.dica) item.append(criar("p", "erro-dica", `Dica: ${erro.dica}`));
      const ver = botao("Ver no código", "link");
      ver.setAttribute("aria-label", `Ver no código o erro sintático da linha ${erro.linha}, coluna ${erro.coluna}`);
      ver.addEventListener("click", () => {
        const tamanho = erro.codigo === "FIM_INESPERADO" ? 1 : [...erro.encontrado].length;
        destacar(
          { linha: erro.linha, coluna: erro.coluna, linhaFim: erro.linha, colunaFim: erro.coluna + tamanho - 1 },
          `Erro sintático na linha ${erro.linha}, coluna ${erro.coluna}: encontrado ${erro.encontrado}.`,
        );
        pre.focus();
      });
      item.append(ver);
      if (explicar) item.append(quadroDeIA("Entender erro com IA", () => ({ tipo: "erro", indice: sintatico.erros.indexOf(erro) })));
      lista.append(item);
    }
    secaoErros.append(lista);
    if (sintatico.errosOmitidos > 0) {
      secaoErros.append(criar("p", "aviso-nota", `Mais ${sintatico.errosOmitidos} erros não foram listados. Corrija os primeiros e analise de novo.`));
    }
    destino.append(secaoErros, secaoCodigo);
  }

  // -------------------------------------------------------------------- AST
  let selecionado = null;
  let selecionarNo = () => false;
  if (situacao === "ok") {
    const secaoArvore = criar("section", "sintatico-arvore");
    secaoArvore.append(criar("h3", null, "Árvore sintática abstrata (AST)"));
    secaoArvore.append(
      criar("p", "descricao", "A AST guarda só a estrutura do programa: parênteses, chaves e ponto e vírgula não viram nós, porque a própria forma da árvore já diz o que eles diziam. Numa expressão, a operação mais abaixo é calculada primeiro."),
    );

    const barra = criar("div", "barra-arvore");
    const expandir = botao("Expandir tudo");
    const recolher = botao("Recolher tudo");
    const exportar = botao("Exportar AST (JSON)");
    const rotuloFiltro = criar("label", null, "Destacar nós do tipo ");
    const filtro = criar("select");
    filtro.id = "filtro-ast";
    rotuloFiltro.htmlFor = filtro.id;
    const opcaoTodos = criar("option", null, "(nenhum)");
    opcaoTodos.value = "";
    filtro.append(opcaoTodos);
    barra.append(expandir, recolher, exportar, rotuloFiltro, filtro);

    const detalhe = criar("div", "detalhe-no");
    detalhe.setAttribute("aria-live", "polite");
    detalhe.append(criar("p", "descricao", "Nenhum nó selecionado."));

    const itens = [];
    function montarNo(no, nivel, papel) {
      const item = criar("li", `no-ast no-${CATEGORIA[no.tipo] === "declaração" ? "declaracao" : CATEGORIA[no.tipo] === "expressão" ? "expressao" : CATEGORIA[no.tipo]}`);
      item.setAttribute("role", "treeitem");
      item.dataset.tipo = no.tipo;
      const cabeca = criar("div", "no-linha");
      let alternar = null;
      let grupo = null;
      if (no.filhos.length) {
        alternar = botao("", "alternar");
        cabeca.append(alternar);
      } else {
        cabeca.append(criar("span", "alternar-vazio", "•"));
      }
      const rotulo = botao("", "no-rotulo");
      if (papel) rotulo.append(criar("span", "no-papel", `${papel}: `));
      rotulo.append(criar("span", "no-texto", rotuloDoNo(no)), criar("span", "no-categoria", ` [${CATEGORIA[no.tipo]}]`));
      rotulo.setAttribute("aria-pressed", "false");
      cabeca.append(rotulo);
      item.append(cabeca);

      const registro = { no, item, rotulo, alternar, grupo: null };
      itens.push(registro);

      if (no.filhos.length) {
        grupo = criar("ul");
        grupo.setAttribute("role", "group");
        const papeis = PAPEL_DOS_FILHOS[no.tipo] ?? [];
        no.filhos.forEach((filho, k) => grupo.append(montarNo(filho, nivel + 1, papeis[k])));
        item.append(grupo);
        registro.grupo = grupo;
        definirAberto(registro, nivel < 2);
        alternar.addEventListener("click", () => definirAberto(registro, grupo.hidden));
      }
      rotulo.addEventListener("click", () => selecionar(registro));
      return item;
    }

    function definirAberto(registro, aberto) {
      if (!registro.grupo) return;
      registro.grupo.hidden = !aberto;
      registro.item.setAttribute("aria-expanded", String(aberto));
      registro.alternar.textContent = aberto ? "▾" : "▸";
      registro.alternar.setAttribute("aria-label", `${aberto ? "Recolher" : "Expandir"} ${rotuloDoNo(registro.no)}`);
    }

    function selecionar(registro) {
      if (selecionado) {
        selecionado.item.classList.remove("selecionado");
        selecionado.rotulo.setAttribute("aria-pressed", "false");
      }
      selecionado = registro;
      registro.item.classList.add("selecionado");
      registro.rotulo.setAttribute("aria-pressed", "true");
      const { no } = registro;
      const onde = no.linha === no.linhaFim ? `linha ${no.linha}, colunas ${no.coluna} a ${no.colunaFim}` : `da linha ${no.linha}, coluna ${no.coluna}, à linha ${no.linhaFim}, coluna ${no.colunaFim}`;
      destacar(no, `Nó selecionado: ${rotuloDoNo(no)} (${onde}).`);

      detalhe.replaceChildren();
      detalhe.append(criar("p", "detalhe-titulo", rotuloDoNo(no)));
      const quadro = criar("dl", "erro-detalhes");
      quadro.append(criar("dt", null, "Tipo do nó"), criar("dd", null, `${no.tipo} (${CATEGORIA[no.tipo]})`));
      quadro.append(criar("dt", null, "Trecho no código"), criar("dd", null, onde));
      for (const [chave, valor] of Object.entries(no.atributos ?? {})) {
        if (chave.endsWith("Operador")) continue;
        quadro.append(criar("dt", null, chave), criar("dd", null, String(valor)));
      }
      quadro.append(criar("dt", null, "Filhos"), criar("dd", null, no.filhos.length ? no.filhos.map((f) => f.tipo).join(", ") : "nenhum (é uma folha)"));
      // Etapa 5: relação com a análise semântica (tipo calculado e símbolo criado)
      const mesmaPosicao = (a) => a.linha === no.linha && a.coluna === no.coluna && a.linhaFim === no.linhaFim && a.colunaFim === no.colunaFim;
      const anotacao = dados.semantico?.anotacoes?.find((a) => a.tipoNo === no.tipo && mesmaPosicao(a));
      if (anotacao) quadro.append(criar("dt", null, "Tipo (análise semântica)"), criar("dd", null, anotacao.tipo === "erro" ? "indefinido (a expressão tem erro semântico)" : anotacao.tipo));
      const simboloCriado = dados.semantico?.tabelaSimbolos?.find((s) => s.no.tipo === no.tipo && mesmaPosicao(s.no) && s.categoria === "variável");
      if (simboloCriado) quadro.append(criar("dt", null, "Símbolo criado"), criar("dd", null, `'${simboloCriado.nome}' (${simboloCriado.tipo}) no escopo “${simboloCriado.escopo}”`));
      const diagnosticosDoNo = [...(dados.semantico?.erros ?? []), ...(dados.semantico?.alertas ?? [])].filter((d) => d.no.tipo === no.tipo && mesmaPosicao(d.no));
      if (diagnosticosDoNo.length) quadro.append(criar("dt", null, "Diagnósticos semânticos"), criar("dd", null, diagnosticosDoNo.map((d) => `${d.gravidade}: ${d.titulo}`).join("; ")));
      const regra = criar("dd");
      regra.append(criar("code", null, no.regra));
      quadro.append(criar("dt", null, "Regra da gramática"), regra);
      detalhe.append(quadro);
      if (explicar) {
        const { tipo, linha, coluna, linhaFim, colunaFim } = no;
        detalhe.append(quadroDeIA("Explicar com IA", () => ({ tipo: "no", no: { tipo, linha, coluna, linhaFim, colunaFim } })));
      }
    }

    const arvore = criar("ul", "arvore-ast");
    arvore.setAttribute("role", "tree");
    arvore.setAttribute("aria-label", "Árvore sintática abstrata");
    arvore.append(montarNo(sintatico.ast, 0));

    for (const tipo of [...new Set(itens.map((r) => r.no.tipo))]) {
      const quantidade = itens.filter((r) => r.no.tipo === tipo).length;
      const opcao = criar("option", null, `${ROTULO_DO_TIPO[tipo] ?? tipo} (${quantidade})`);
      opcao.value = tipo;
      filtro.append(opcao);
    }
    filtro.addEventListener("change", () => {
      for (const registro of itens) registro.item.classList.toggle("filtrado", registro.no.tipo === filtro.value);
      if (!filtro.value) return;
      // Abre o caminho até cada nó do tipo escolhido
      for (const registro of itens) if (registro.grupo && registro.item.querySelector(`[data-tipo="${filtro.value}"]`)) definirAberto(registro, true);
    });
    expandir.addEventListener("click", () => itens.forEach((r) => definirAberto(r, true)));
    recolher.addEventListener("click", () => itens.forEach((r, k) => definirAberto(r, k === 0)));

    const areaJson = criar("textarea", "json-ast");
    areaJson.readOnly = true;
    areaJson.hidden = true;
    areaJson.rows = 12;
    areaJson.setAttribute("aria-label", "AST em JSON");
    exportar.addEventListener("click", () => {
      areaJson.hidden = !areaJson.hidden;
      exportar.textContent = areaJson.hidden ? "Exportar AST (JSON)" : "Ocultar JSON";
      if (!areaJson.hidden) {
        areaJson.value = JSON.stringify(sintatico.ast, null, 2);
        areaJson.focus();
        areaJson.select?.();
      }
    });

    const colunas = criar("div", "arvore-e-codigo");
    const ladoArvore = criar("div", "lado-arvore");
    ladoArvore.append(arvore);
    const ladoCodigo = criar("div", "lado-codigo");
    ladoCodigo.append(secaoCodigo, detalhe);
    colunas.append(ladoArvore, ladoCodigo);

    const textual = criar("details", "ajuda");
    textual.append(criar("summary", null, "Ver a árvore como texto"));
    textual.append(criar("pre", "arvore-texto", arvoreEmTexto(sintatico.ast)));

    secaoArvore.append(barra, colunas, areaJson, textual);
    destino.append(secaoArvore);

    // Etapa 5: a seção semântica pede para mostrar o nó da AST que originou um diagnóstico ou símbolo
    selecionarNo = (alvo) => {
      const registro = itens.find(({ no }) => ["tipo", "linha", "coluna", "linhaFim", "colunaFim"].every((c) => no[c] === alvo[c]));
      if (!registro) return false;
      for (const r of itens) if (r.grupo && r.item.contains(registro.item) && r !== registro) definirAberto(r, true);
      selecionar(registro);
      registro.rotulo.scrollIntoView?.({ block: "center" });
      registro.rotulo.focus();
      return true;
    };
  }

  // ------------------------------------------------------- passo a passo
  // A posição vai de 0 (nenhum passo aplicado) a N (todos). Um nó da árvore de
  // derivação é visível quando o passo que o criou já foi aplicado: por isso a
  // mesma árvore serve para mostrar a construção de cima para baixo (LL(1)) e
  // de baixo para cima (SLR(1)).
  const passos = sintatico.passos;
  const secaoPassos = criar("section", "sintatico-passos");
  secaoPassos.append(criar("h3", null, "Passo a passo do analisador sintático"));
  let pausarPassos = () => {};
  if (!passos?.ll1) {
    secaoPassos.append(criar("p", "aviso-nota", passos?.motivo ?? "Passo a passo indisponível."));
  } else {
    const EXPLICACAO = {
      ll1: "LL(1), descendente: começa pelo símbolo inicial e, olhando só o próximo token, escolhe na tabela a produção que expande o não terminal do topo da pilha. Quando o topo é um terminal igual ao token, os dois são consumidos (“casa”). A árvore de derivação cresce da raiz para as folhas.",
      slr1: "SLR(1), ascendente: empilha tokens e, quando o topo da pilha forma o lado direito de uma produção, troca-o pelo não terminal (“reduz”). Os números na pilha são os estados do autômato LR(0). A árvore de derivação cresce das folhas para a raiz.",
    };
    const barra = criar("div", "barra-arvore");
    const rotulo = criar("label", null, "Técnica ");
    const tecnica = criar("select");
    tecnica.id = "tecnica-sintatica";
    rotulo.htmlFor = tecnica.id;
    for (const [valor, texto] of [["ll1", "LL(1) — descendente"], ["slr1", "SLR(1) — ascendente"]]) {
      const opcao = criar("option", null, texto);
      opcao.value = valor;
      tecnica.append(opcao);
    }
    const contagem = criar("span", "contagem-passos");
    barra.append(rotulo, tecnica, contagem);
    const explicacao = criar("p", "descricao");

    // Controles, com nomes acessíveis diferentes dos do passo a passo do scanner
    const controles = criar("div", "barra-arvore controles-sintaticos");
    const controle = (texto, nome) => {
      const b = botao(texto);
      b.setAttribute("aria-label", nome);
      return b;
    };
    const bInicio = controle("⏮ Início", "Voltar ao começo da análise sintática");
    const bAnterior = controle("◀ Anterior", "Recuar um passo na análise sintática");
    const bProximo = controle("Próximo ▶", "Avançar um passo na análise sintática");
    const bFim = controle("Fim ⏭", "Ir ao fim da análise sintática");
    const bReproduzir = controle("▶ Reproduzir", "Avanço automático da análise sintática");
    bReproduzir.setAttribute("aria-pressed", "false");
    const rotuloVelocidade = criar("label", null, "Velocidade ");
    const velocidade = criar("select");
    velocidade.id = "velocidade-sintatica";
    rotuloVelocidade.htmlFor = velocidade.id;
    for (const [valor, texto] of [["1600", "lenta"], ["900", "normal"], ["400", "rápida"]]) {
      const opcao = criar("option", null, texto);
      opcao.value = valor;
      velocidade.append(opcao);
    }
    velocidade.value = "900";
    const posicaoTexto = criar("span", "contagem-passos posicao-sintatica");
    controles.append(bInicio, bAnterior, bProximo, bFim, bReproduzir, rotuloVelocidade, velocidade, posicaoTexto);

    const visor = criar("div", "visor-sintatico");
    visor.tabIndex = 0;
    visor.setAttribute("role", "group");
    visor.setAttribute("aria-label", "Passo atual da análise sintática. Use as setas para recuar e avançar, Home e End para ir ao começo e ao fim.");
    const atual = criar("dl", "erro-detalhes passo-atual");
    atual.setAttribute("aria-live", "polite");
    const tituloDerivacao = criar("h4", null, "Árvore de derivação em construção");
    const notaDerivacao = criar("p", "descricao");
    const derivacao = criar("div", "arvore-derivacao");
    visor.append(atual, tituloDerivacao, notaDerivacao, derivacao);

    const quadro = criar("div", "rolagem-tabela");
    quadro.tabIndex = 0;
    quadro.setAttribute("role", "region");
    quadro.setAttribute("aria-label", "Passos da análise sintática");

    let lista = [];
    let linhasDaTabela = [];
    let posicao = 0;
    let cronometro = null;

    // Desenha os nós já criados. Se um nó ainda não existe (SLR(1), antes da
    // redução), os filhos que já existem aparecem soltos, lado a lado.
    function desenhar(no, destinoDaLista, recem) {
      if (no.passo >= posicao) {
        no.filhos.forEach((f) => desenhar(f, destinoDaLista, recem));
        return;
      }
      const item = criar("li", "no-derivacao");
      const terminal = !/^[A-Z]/.test(no.simbolo); // os não terminais da gramática começam com maiúscula
      const etiqueta = criar("span", terminal ? "simbolo terminal" : "simbolo nao-terminal", no.simbolo);
      item.append(etiqueta);
      if (terminal) {
        const casado = tecnica.value === "slr1" || (no.casado !== undefined && no.casado < posicao);
        if (casado && no.lexema !== undefined && no.lexema !== no.simbolo) item.append(criar("span", "lexema-derivacao", ` “${no.lexema}”`));
        if (!casado) item.append(criar("span", "pendente-derivacao", " (aguardando o token)"));
      } else if (tecnica.value === "ll1" && !(no.expandido < posicao)) {
        item.append(criar("span", "pendente-derivacao", " (a expandir)"));
      }
      if (recem.has(no.id)) {
        item.classList.add("recente");
        item.append(criar("span", "marca-recente", " ← neste passo"));
      }
      const derivouVazio = !terminal && !no.filhos.length && (tecnica.value === "slr1" || no.expandido < posicao);
      const grupo = criar("ul");
      if (derivouVazio) grupo.append(criar("li", "no-derivacao vazio", "ε (vazio)"));
      no.filhos.forEach((f) => desenhar(f, grupo, recem));
      if (grupo.children.length) item.append(grupo);
      destinoDaLista.append(item);
    }

    function atualizar() {
      const total = lista.length;
      posicaoTexto.textContent = `Passo ${posicao} de ${total}`;
      bInicio.disabled = bAnterior.disabled = posicao === 0;
      bProximo.disabled = bFim.disabled = posicao === total;
      linhasDaTabela.forEach((tr, k) => {
        tr.classList.toggle("passo-atual-linha", k === posicao - 1);
        tr.classList.toggle("passo-futuro", k >= posicao);
        if (k === posicao - 1) tr.setAttribute("aria-current", "step");
        else tr.removeAttribute("aria-current");
      });
      const linhaAtual = linhasDaTabela[posicao - 1];
      if (linhaAtual && (linhaAtual.offsetTop < quadro.scrollTop || linhaAtual.offsetTop + linhaAtual.offsetHeight > quadro.scrollTop + quadro.clientHeight)) {
        quadro.scrollTop = linhaAtual.offsetTop - quadro.clientHeight / 2;
      }

      atual.replaceChildren();
      const p = lista[posicao - 1];
      const proximo = lista[posicao];
      if (!p) {
        atual.append(criar("dt", null, "Início"), criar("dd", null, "Nenhum passo foi aplicado. Use Próximo (ou a seta →) para acompanhar a análise."));
      } else {
        atual.append(criar("dt", null, "Ação deste passo"), criar("dd", "acao-atual", p.acao));
      }
      if (proximo) {
        atual.append(criar("dt", null, "Pilha agora"), criar("dd", "mono", proximo.pilha), criar("dt", null, "Entrada restante"), criar("dd", "mono", proximo.entrada));
      } else if (p) {
        atual.append(criar("dt", null, "Situação"), criar("dd", null, p.tipo === "aceita" ? "Fim da análise: a pilha e a entrada foram consumidas." : "Fim dos passos registrados."));
      }

      derivacao.replaceChildren();
      const arvoreDaTecnica = passos.derivacao?.[tecnica.value];
      if (!arvoreDaTecnica) {
        notaDerivacao.textContent = "A árvore de derivação só é mostrada para programas sem erro sintático. Os passos acima mostram até onde a análise chegou.";
        return;
      }
      notaDerivacao.textContent = tecnica.value === "ll1"
        ? "É a árvore concreta: tem todos os não terminais da gramática LL(1) e todos os tokens, inclusive ; ( ) { }. Compare com a AST, mais acima, que guarda só a estrutura."
        : "É a árvore concreta da gramática SLR(1). Enquanto um não terminal ainda não foi reduzido, os pedaços já reconhecidos aparecem soltos, lado a lado.";
      const recem = new Set(p && p.no !== null ? [p.no] : []);
      // Na LL(1), "expande" cria os filhos do nó indicado: são eles os recém-chegados
      if (p && p.tipo === "expande") {
        const achar = (no) => (no.id === p.no ? no : no.filhos.map(achar).find(Boolean));
        const expandido = achar(arvoreDaTecnica);
        expandido?.filhos.forEach((f) => recem.add(f.id));
      }
      const raizDaLista = criar("ul", "raiz-derivacao");
      desenhar(arvoreDaTecnica, raizDaLista, recem);
      if (!raizDaLista.children.length) raizDaLista.append(criar("li", "no-derivacao vazio", "(nada reconhecido ainda)"));
      derivacao.append(raizDaLista);
      // Mantém à vista o nó criado ou casado neste passo (rola só o quadro da árvore)
      const recente = derivacao.querySelector(".recente");
      if (recente && (recente.offsetTop < derivacao.scrollTop || recente.offsetTop + recente.offsetHeight > derivacao.scrollTop + derivacao.clientHeight)) {
        derivacao.scrollTop = Math.max(0, recente.offsetTop - derivacao.clientHeight / 2);
      }
    }

    function irPara(nova) {
      posicao = Math.min(Math.max(nova, 0), lista.length);
      atualizar();
    }
    function pausar() {
      if (cronometro !== null) relogio.clearInterval(cronometro);
      cronometro = null;
      bReproduzir.textContent = "▶ Reproduzir";
      bReproduzir.setAttribute("aria-pressed", "false");
    }
    pausarPassos = pausar;
    function reproduzir() {
      if (cronometro !== null) return;
      if (posicao >= lista.length) irPara(0);
      bReproduzir.textContent = "⏸ Pausar";
      bReproduzir.setAttribute("aria-pressed", "true");
      cronometro = relogio.setInterval(() => {
        if (posicao >= lista.length) pausar();
        else irPara(posicao + 1);
      }, Number(velocidade.value));
    }
    const manual = (acao) => () => {
      pausar();
      acao();
    };

    function preencher() {
      pausar();
      lista = passos[tecnica.value];
      explicacao.textContent = EXPLICACAO[tecnica.value];
      contagem.textContent = `${lista.length} passos`;
      const tabelaDePassos = criar("table", "tabela-passos");
      const cabecalho = criar("tr");
      for (const coluna of ["#", "Pilha (topo à " + (tecnica.value === "ll1" ? "esquerda" : "direita") + ")", "Entrada restante", "Ação"]) {
        const th = criar("th", null, coluna);
        th.scope = "col";
        cabecalho.append(th);
      }
      const thead = criar("thead");
      thead.append(cabecalho);
      const tbody = criar("tbody");
      linhasDaTabela = lista.map((p, k) => {
        const tr = criar("tr", p.acao.startsWith("Erro") ? "passo-erro" : null);
        tr.append(criar("td", null, String(k + 1)), criar("td", "mono", p.pilha), criar("td", "mono", p.entrada), criar("td", null, p.acao));
        tr.addEventListener("click", manual(() => irPara(k + 1)));
        tbody.append(tr);
        return tr;
      });
      tabelaDePassos.append(thead, tbody);
      quadro.replaceChildren(tabelaDePassos);
      irPara(lista.length); // como no scanner, começa mostrando o resultado final
    }

    bInicio.addEventListener("click", manual(() => irPara(0)));
    bAnterior.addEventListener("click", manual(() => irPara(posicao - 1)));
    bProximo.addEventListener("click", manual(() => irPara(posicao + 1)));
    bFim.addEventListener("click", manual(() => irPara(lista.length)));
    bReproduzir.addEventListener("click", () => (cronometro === null ? reproduzir() : pausar()));
    velocidade.addEventListener("change", () => {
      if (cronometro !== null) {
        pausar();
        reproduzir();
      }
    });
    const TECLAS = { ArrowRight: () => irPara(posicao + 1), ArrowLeft: () => irPara(posicao - 1), Home: () => irPara(0), End: () => irPara(lista.length) };
    for (const alvo of [visor, controles]) {
      alvo.addEventListener("keydown", (evento) => {
        if (evento.target.tagName === "SELECT" || !TECLAS[evento.key]) return;
        evento.preventDefault();
        manual(TECLAS[evento.key])();
      });
    }
    tecnica.addEventListener("change", preencher);
    preencher();
    secaoPassos.append(barra, explicacao, controles, visor, criar("h4", null, "Todos os passos"), quadro);
  }
  destino.append(secaoPassos);

  // ------------------------------------------- professor virtual (IA, opcional)
  if (explicar) {
    const secaoIA = criar("section", "sintatico-ia");
    secaoIA.append(criar("h3", null, "Professor virtual (IA)"));
    secaoIA.append(criar("p", "descricao", "Faça uma pergunta sobre compiladores ou sobre o código analisado. A resposta é gerada por um modelo de linguagem (Llama 3.2, executado localmente pelo Ollama) e serve de apoio: quem analisa o código é o AnalisaC."));
    const rotuloPergunta = criar("label", null, "Sua pergunta");
    const campoPergunta = criar("input");
    campoPergunta.type = "text";
    campoPergunta.id = "pergunta-ia";
    campoPergunta.maxLength = 500;
    campoPergunta.placeholder = "Ex.: Qual é a diferença entre árvore de derivação e AST?";
    rotuloPergunta.htmlFor = campoPergunta.id;
    const quadro = quadroDeIA("Perguntar", () => {
      const pergunta = campoPergunta.value.trim();
      if (!pergunta) {
        campoPergunta.focus();
        return null;
      }
      return { tipo: "pergunta", pergunta };
    });
    campoPergunta.addEventListener("keydown", (evento) => {
      if (evento.key === "Enter") {
        evento.preventDefault();
        quadro.querySelector("button").click();
      }
    });
    secaoIA.append(rotuloPergunta, campoPergunta, quadro);
    destino.append(secaoIA);
  }

  // -------------------------------------------- gramática e tabelas (sob demanda)
  if (buscarGramatica) {
    const detalhes = criar("details", "ajuda gramatica");
    detalhes.append(criar("summary", null, "Gramática do MiniC, FIRST, FOLLOW e tabelas de análise"));
    const corpo = criar("div", "gramatica-corpo");
    corpo.append(criar("p", "descricao", "Abra para carregar."));
    detalhes.append(corpo);
    let carregada = false;
    detalhes.addEventListener("toggle", async () => {
      if (!detalhes.open || carregada) return;
      carregada = true;
      corpo.replaceChildren(criar("p", "descricao", "Carregando…"));
      const g = await buscarGramatica();
      if (!g) {
        carregada = false;
        corpo.replaceChildren(criar("p", "aviso-nota", "Não foi possível carregar a gramática. Feche e abra de novo para tentar outra vez."));
        return;
      }
      corpo.replaceChildren(...montarGramatica(g));
    });
    destino.append(detalhes);
  }

  function tabela(cabecalhos, linhasDaTabela, rotulo) {
    const quadro = criar("div", "rolagem-tabela");
    quadro.tabIndex = 0;
    quadro.setAttribute("role", "region");
    quadro.setAttribute("aria-label", rotulo);
    const t = criar("table", "tabela-passos tabela-analise");
    const tr = criar("tr");
    cabecalhos.forEach((c) => {
      const th = criar("th", null, c);
      th.scope = "col";
      tr.append(th);
    });
    const thead = criar("thead");
    thead.append(tr);
    const tbody = criar("tbody");
    for (const linha of linhasDaTabela) {
      const l = criar("tr");
      linha.forEach((celula, k) => {
        const c = criar(k === 0 ? "th" : "td", "mono", celula);
        if (k === 0) c.scope = "row";
        l.append(c);
      });
      tbody.append(l);
    }
    t.append(thead, tbody);
    quadro.append(t);
    return quadro;
  }

  function montarGramatica(g) {
    const partes = [];
    partes.push(criar("h4", null, "Gramática (EBNF)"), criar("pre", "arvore-texto", g.ebnf.join("\n")));
    partes.push(criar("h4", null, "Conjuntos FIRST e FOLLOW (gramática LL(1))"));
    partes.push(tabela(["Não terminal", "FIRST", "FOLLOW"], g.ll1.naoTerminais.map((a) => [a, g.ll1.first[a].join("  "), g.ll1.follow[a].join("  ")]), "Conjuntos FIRST e FOLLOW"));
    partes.push(criar("h4", null, "Tabela LL(1)"));
    partes.push(criar("p", "descricao", "Cada célula M[A, a] traz a produção usada quando o não terminal A está no topo da pilha e o próximo token é a. Célula vazia é erro sintático."));
    partes.push(tabela(["", ...g.ll1.terminais], g.ll1.naoTerminais.map((a) => [a, ...g.ll1.terminais.map((t) => (g.ll1.tabela[a][t] === undefined ? "" : g.ll1.producoes[g.ll1.tabela[a][t]].replace(/^.*→ /, "→ ")))]), "Tabela LL(1)"));
    partes.push(criar("h4", null, `Tabela SLR(1): ${g.slr1.estados.length} estados`));
    partes.push(criar("p", "descricao", "e5 = empilha e vai para o estado 5; r7 = reduz pela produção 7; ac = aceita. As colunas à direita (não terminais) são os desvios."));
    partes.push(tabela(["Estado", ...g.slr1.terminais, ...g.slr1.naoTerminais], g.slr1.acao.map((linha, e) => [String(e), ...g.slr1.terminais.map((t) => linha[t] ?? ""), ...g.slr1.naoTerminais.map((a) => (g.slr1.irPara[e][a] === undefined ? "" : String(g.slr1.irPara[e][a])))]), "Tabela SLR(1)"));
    partes.push(criar("h4", null, "Produções numeradas (gramática SLR(1))"), criar("pre", "arvore-texto", g.slr1.producoes.join("\n")));
    return partes;
  }

  return {
    encerrar() {
      pausarPassos();
    },
    selecionado: () => selecionado?.no ?? null,
    selecionarNo: (alvo) => selecionarNo(alvo),
  };
}
