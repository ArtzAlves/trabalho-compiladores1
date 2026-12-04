// Seção "Análise semântica do código enviado" (etapa 5): diagnósticos semânticos
// didáticos (regra violada, sugestão de correção, nó da AST de origem), tabela de
// símbolos interativa organizada por escopo, código com destaques e o passo a
// passo do percurso da AST com a pilha de escopos (modo guiado).
//
// Tudo o que vem do servidor é inserido com textContent, nunca como HTML.
import { criarQuadroDeIA } from "./ia.js";
import { seloDaFase } from "./fases.js";

export const ROTULO_DA_ACAO = {
  "abrir-escopo": "Abre escopo",
  "fechar-escopo": "Fecha escopo",
  declarar: "Declara",
  consultar: "Consulta a tabela",
  "verificar-tipo": "Confere tipos",
  "verificar-operacao": "Confere operação",
  "verificar-condicao": "Confere condição",
  retorno: "Confere return",
  diagnostico: "Diagnóstico",
  fim: "Fim",
};

const posicaoEmTexto = (p) => (p.linha === p.linhaFim ? `linha ${p.linha}, colunas ${p.coluna} a ${p.colunaFim}` : `da linha ${p.linha}, coluna ${p.coluna}, à linha ${p.linhaFim}, coluna ${p.colunaFim}`);

// Escopos em ordem de árvore (pai antes dos filhos), para listar a tabela por escopo
export function escoposEmArvore(escopos) {
  const ordem = [];
  (function visitar(pai) {
    for (const e of escopos.filter((x) => x.pai === pai)) {
      ordem.push(e);
      visitar(e.id);
    }
  })(null);
  return ordem;
}

// Formato textual da tabela de símbolos (o mesmo do enunciado da etapa 5)
export function tabelaEmTexto(semantico) {
  const blocos = [];
  for (const escopo of escoposEmArvore(semantico.escopos)) {
    const nome = escopo.tipo === "global" ? "Escopo global" : escopo.tipo === "função" ? `Escopo da função ${escopo.nome} (linha ${escopo.linha})` : `Escopo ${escopo.nome}`;
    const recuo = "  ".repeat(escopo.nivel);
    const simbolos = semantico.tabelaSimbolos.filter((s) => s.escopoId === escopo.id);
    const linhas = simbolos.map((s) => {
      const atributos = [s.categoria === "função" ? `função que devolve ${s.tipo}` : s.tipo, `linha ${s.linha}`, `coluna ${s.coluna}`];
      if (s.categoria === "variável") atributos.push(s.inicializado ? "inicializado" : "não inicializado", s.usado ? `usado ${s.usos.length}x` : "não usado");
      if (s.sombreia) atributos.push(`sombreia ${s.nome} de ${s.sombreia.escopo}`);
      return `${recuo}  ${s.nome}: ${atributos.join(", ")}`;
    });
    blocos.push([`${recuo}${nome}:`, ...(linhas.length ? linhas : [`${recuo}  (nenhuma declaração)`])].join("\n"));
  }
  return blocos.join("\n\n");
}

export function mostrarSemantico({ documento, destino, dados, codigo, explicar, relogio = globalThis, irParaNoDaAst }) {
  const semantico = dados.semantico;
  if (!semantico) {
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
  const quadroDeIA = (textoDoBotao, pedido) => criarQuadroDeIA({ documento, explicar, codigo, textoDoBotao, pedido });

  destino.replaceChildren();
  destino.hidden = false;
  const titulo = criar("h2", null, "Análise semântica do código enviado");
  titulo.id = "titulo-semantica";
  destino.append(titulo);

  const diagnosticos = [...semantico.erros, ...semantico.alertas];
  const situacao = !semantico.executado ? "nao-executada" : !semantico.sucesso ? "erros" : semantico.alertas.length ? "alertas" : "ok";
  destino.dataset.semantico = situacao;

  // ---------------------------------------------------------------- situação
  const aviso = criar("div", `aviso aviso-semantico-${situacao}`);
  const { erros: nErros, alertas: nAlertas, simbolos: nSimbolos, escopos: nEscopos } = semantico.resumo;
  const textos = {
    "nao-executada": ["Análise semântica não executada", semantico.motivo],
    ok: ["Análise semântica concluída", `O programa faz sentido: nenhum erro nem alerta semântico. A tabela de símbolos tem ${nSimbolos} ${nSimbolos === 1 ? "símbolo" : "símbolos"} em ${nEscopos} escopos.`],
    alertas: ["Análise semântica concluída, com alertas", `Nenhum erro semântico, mas ${nAlertas} ${nAlertas === 1 ? "alerta" : "alertas"}: o programa é aceito, porém algo provavelmente não está como você queria.`],
    erros: ["Erros semânticos encontrados", `A escrita (léxico) e a gramática (sintaxe) estão corretas, mas o programa não faz sentido: ${nErros} ${nErros === 1 ? "erro semântico" : "erros semânticos"}${nAlertas ? ` e ${nAlertas} ${nAlertas === 1 ? "alerta" : "alertas"}` : ""}.`],
  };
  if (situacao === "erros") aviso.append(seloDaFase(documento, "semantico"));
  aviso.append(criar("p", "aviso-titulo", textos[situacao][0]), criar("p", "aviso-mensagem", textos[situacao][1]));
  destino.append(aviso);
  if (situacao === "nao-executada") return { encerrar() {} };
  aviso.append(criar("p", "aviso-nota", `Estratégia: ${semantico.estrategia}.`));

  // ---------------------------------------------------- código com destaques
  // Cada caractere recebe no máximo uma classe; a de maior prioridade vence.
  const linhas = codigo.split(/\r\n|\r|\n/).map((linha) => [...linha]);
  const PRIORIDADE = { trecho: 5, "trecho-declaracao": 4, "trecho-relacionado": 3, "trecho-uso": 2, "trecho-erro": 1, "trecho-alerta": 0 };
  const marcasDeFundo = diagnosticos.map((d) => ({ ...d, classe: d.gravidade === "erro" ? "trecho-erro" : "trecho-alerta" }));
  const linhasComDiagnostico = new Map();
  for (const d of diagnosticos) {
    const atual = linhasComDiagnostico.get(d.linha);
    if (atual !== "erro") linhasComDiagnostico.set(d.linha, d.gravidade);
  }

  const secaoCodigo = criar("section", "semantico-codigo");
  secaoCodigo.append(criar("h3", null, "Código analisado"));
  const legenda = criar("p", "descricao", diagnosticos.length ? "Os trechos com diagnóstico estão sublinhados (✖ erro, ⚠ alerta na margem). Selecione um diagnóstico ou um símbolo para destacá-lo." : "Selecione um símbolo da tabela para ver onde ele é declarado e usado.");
  legenda.setAttribute("aria-live", "polite");
  const pre = criar("pre", "codigo-sintatico codigo-semantico");
  pre.tabIndex = 0;
  pre.setAttribute("aria-label", "Código analisado, com os trechos selecionados em destaque");
  const legendaCores = criar("p", "legenda-destaques");
  for (const [classe, texto] of [["trecho-declaracao", "declaração"], ["trecho-uso", "uso (leitura)"], ["trecho-relacionado", "recebe valor / trecho relacionado"], ["trecho", "trecho selecionado"]]) {
    const item = criar("span", "item-legenda");
    item.append(criar("mark", classe, "abc"), ` ${texto}`);
    legendaCores.append(item);
  }
  secaoCodigo.append(legenda, pre, legendaCores);

  function destacar(marcas, descricao) {
    const todas = [...marcasDeFundo, ...marcas];
    pre.replaceChildren();
    let primeira = null;
    const largura = String(linhas.length).length;
    linhas.forEach((caracteres, k) => {
      const numero = k + 1;
      const classes = new Array(caracteres.length).fill(null);
      for (const m of todas) {
        if (numero < m.linha || numero > m.linhaFim) continue;
        const inicio = numero === m.linha ? m.coluna - 1 : 0;
        const fim = numero === m.linhaFim ? m.colunaFim : caracteres.length;
        for (let c = inicio; c < fim && c < caracteres.length; c++) {
          if (classes[c] === null || PRIORIDADE[m.classe] > PRIORIDADE[classes[c]]) classes[c] = m.classe;
        }
      }
      const linha = criar("span", "linha-codigo");
      const gravidade = linhasComDiagnostico.get(numero);
      const margem = criar("span", `numero-linha${gravidade ? ` margem-${gravidade}` : ""}`, `${gravidade === "erro" ? "✖" : gravidade === "alerta" ? "⚠" : " "} ${String(numero).padStart(largura, " ")}`);
      if (gravidade) margem.title = gravidade === "erro" ? "Linha com erro semântico" : "Linha com alerta semântico";
      linha.append(margem);
      let c = 0;
      while (c < caracteres.length) {
        const classe = classes[c];
        let fim = c;
        while (fim < caracteres.length && classes[fim] === classe) fim++;
        const texto = caracteres.slice(c, fim).join("");
        if (classe) {
          const marca = criar("mark", classe, texto);
          if (classe !== "trecho-erro" && classe !== "trecho-alerta") primeira ??= marca;
          linha.append(marca);
        } else {
          linha.append(texto);
        }
        c = fim;
      }
      pre.append(linha, "\n");
    });
    if (descricao) legenda.textContent = descricao;
    primeira?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }
  destacar([]);

  // ---------------------------------------------------- detalhe selecionado
  const detalhe = criar("div", "detalhe-no detalhe-semantico");
  detalhe.setAttribute("aria-live", "polite");
  detalhe.append(criar("p", "descricao", "Nenhum diagnóstico ou símbolo selecionado."));

  // ------------------------------------------------------------ diagnósticos
  const secaoDiag = criar("section", "diagnosticos-semanticos");
  secaoDiag.append(criar("h3", null, `Diagnósticos semânticos (${nErros} ${nErros === 1 ? "erro" : "erros"}, ${nAlertas} ${nAlertas === 1 ? "alerta" : "alertas"})`));
  if (!diagnosticos.length) {
    secaoDiag.append(criar("p", "descricao", "Nenhum diagnóstico: todas as regras semânticas verificadas foram respeitadas."));
  } else {
    secaoDiag.append(criar("p", "descricao", "Um erro impede que o programa seja aceito. Um alerta não impede, mas aponta algo que provavelmente não é o que você queria."));
    const lista = criar("ol", "lista-diagnosticos");
    diagnosticos.forEach((d, indice) => {
      const item = criar("li", `diagnostico diagnostico-${d.gravidade}`);
      item.dataset.regra = d.regra;
      const cabeca = criar("p", "diagnostico-cabeca");
      cabeca.append(seloDaFase(documento, "semantico", d.gravidade), " ", criar("strong", null, d.titulo));
      item.append(cabeca, criar("p", "erro-mensagem", d.mensagem));
      const quadro = criar("dl", "erro-detalhes");
      const regra = criar("dd");
      regra.append(criar("code", null, d.regra), ` — ${d.explicacao}`);
      quadro.append(criar("dt", null, "Regra violada"), regra);
      quadro.append(criar("dt", null, "Como corrigir"), criar("dd", "sugestao", d.sugestao));
      quadro.append(criar("dt", null, "Nó da AST"), criar("dd", null, `${d.no.rotulo} (${posicaoEmTexto(d.no)})`));
      if (d.relacionado) quadro.append(criar("dt", null, "Relacionado"), criar("dd", null, `${d.relacionado.descricao}: linha ${d.relacionado.linha}, coluna ${d.relacionado.coluna}`));
      if (d.outrasOcorrencias.length) quadro.append(criar("dt", null, "Outras ocorrências"), criar("dd", null, `${d.outrasOcorrencias.map((o) => `linha ${o.linha}, coluna ${o.coluna}`).join("; ")} (o erro não é repetido para não gerar cascata)`));
      item.append(quadro);
      const acoes = criar("div", "acoes-diagnostico");
      const ver = botao("Ver no código", "link");
      ver.setAttribute("aria-label", `Ver no código o ${d.gravidade} semântico da linha ${d.linha}, coluna ${d.coluna}`);
      ver.addEventListener("click", () => {
        const marcas = [{ ...d, classe: "trecho" }, ...d.outrasOcorrencias.map((o) => ({ ...o, classe: "trecho-uso" }))];
        if (d.relacionado) marcas.push({ linha: d.relacionado.linha, coluna: d.relacionado.coluna, linhaFim: d.relacionado.linha, colunaFim: d.relacionado.coluna, classe: "trecho-relacionado" });
        destacar(marcas, `${d.gravidade === "erro" ? "Erro" : "Alerta"} semântico (${d.regra}) na ${posicaoEmTexto(d)}.`);
        selecionarItem(item);
        pre.focus();
      });
      acoes.append(ver);
      if (irParaNoDaAst) {
        const verNo = botao("Ver nó na AST", "link");
        verNo.setAttribute("aria-label", `Ver na árvore sintática o nó ${d.no.rotulo}`);
        verNo.addEventListener("click", () => irParaNoDaAst(d.no));
        acoes.append(verNo);
      }
      item.append(acoes);
      if (explicar) item.append(quadroDeIA(d.gravidade === "erro" ? "Entender erro com IA" : "Entender alerta com IA", () => ({ tipo: "semantico", indice })));
      lista.append(item);
    });
    secaoDiag.append(lista);
  }

  let itemSelecionado = null;
  function selecionarItem(elemento) {
    itemSelecionado?.classList.remove("selecionado");
    itemSelecionado = elemento;
    elemento?.classList.add("selecionado");
  }

  // ------------------------------------------------------ tabela de símbolos
  const secaoTabela = criar("section", "tabela-simbolos");
  secaoTabela.append(criar("h3", null, `Tabela de símbolos (${nSimbolos} ${nSimbolos === 1 ? "símbolo" : "símbolos"}, ${nEscopos} escopos)`));
  secaoTabela.append(
    criar("p", "descricao", "Cada nome declarado fica registrado no escopo em que foi declarado. A busca por um nome começa no escopo mais interno e sobe até o global; por isso um nome declarado num bloco interno sombreia (esconde) o de fora. Selecione um símbolo para ver a declaração e os usos no código."),
  );
  const barraTabela = criar("div", "barra-arvore");
  const verTexto = botao("Ver em texto");
  const exportar = botao("Exportar tabela (JSON)");
  barraTabela.append(verTexto, exportar);
  const textoTabela = criar("pre", "arvore-texto tabela-texto", tabelaEmTexto(semantico));
  textoTabela.hidden = true;
  const jsonTabela = criar("textarea", "json-ast");
  jsonTabela.readOnly = true;
  jsonTabela.hidden = true;
  jsonTabela.rows = 12;
  jsonTabela.setAttribute("aria-label", "Tabela de símbolos e escopos em JSON");
  verTexto.addEventListener("click", () => {
    textoTabela.hidden = !textoTabela.hidden;
    verTexto.textContent = textoTabela.hidden ? "Ver em texto" : "Ocultar texto";
  });
  exportar.addEventListener("click", () => {
    jsonTabela.hidden = !jsonTabela.hidden;
    exportar.textContent = jsonTabela.hidden ? "Exportar tabela (JSON)" : "Ocultar JSON";
    if (!jsonTabela.hidden) {
      jsonTabela.value = JSON.stringify({ escopos: semantico.escopos, tabelaSimbolos: semantico.tabelaSimbolos }, null, 2);
      jsonTabela.focus();
    }
  });
  secaoTabela.append(barraTabela, textoTabela, jsonTabela);

  const linhasDaTabela = [];
  for (const escopo of escoposEmArvore(semantico.escopos)) {
    const grupo = criar("div", "escopo-grupo");
    grupo.style.marginLeft = `${Math.min(escopo.nivel, 6) * 14}px`;
    grupo.dataset.escopo = String(escopo.id);
    const nomeEscopo = escopo.tipo === "global" ? "Escopo global" : escopo.tipo === "função" ? `Escopo da função ${escopo.nome}` : `Escopo: ${escopo.nome}`;
    const pai = semantico.escopos[escopo.pai];
    const cabeca = criar("p", "escopo-titulo");
    cabeca.append(criar("strong", null, nomeEscopo), criar("span", "escopo-info", ` — nível ${escopo.nivel}${pai ? `, dentro de “${pai.nome}”` : ""}, linhas ${escopo.linha} a ${escopo.linhaFim}`));
    grupo.append(cabeca);
    const simbolos = semantico.tabelaSimbolos.filter((s) => s.escopoId === escopo.id);
    if (!simbolos.length) {
      grupo.append(criar("p", "descricao", "Nenhuma declaração neste escopo."));
    } else {
      const rolagem = criar("div", "rolagem-tabela");
      const tabela = criar("table", "tabela-passos tabela-simbolos-escopo");
      const cab = criar("thead");
      const linhaCab = criar("tr");
      for (const coluna of ["Nome", "Categoria", "Tipo", "Linha", "Coluna", "Inicializado", "Usos", "Observação"]) {
        const th = criar("th", null, coluna);
        th.scope = "col";
        linhaCab.append(th);
      }
      cab.append(linhaCab);
      const corpo = criar("tbody");
      for (const s of simbolos) {
        const tr = criar("tr", "linha-simbolo");
        tr.dataset.simbolo = String(s.id);
        const celulaNome = criar("td");
        const nome = botao(s.nome, "link nome-simbolo");
        nome.setAttribute("aria-label", `Selecionar o símbolo ${s.nome}, declarado na linha ${s.linha}`);
        celulaNome.append(nome);
        const observacoes = [];
        if (s.sombreia) observacoes.push(`sombreia '${s.nome}' de “${s.sombreia.escopo}” (linha ${s.sombreia.linha})`);
        if (s.categoria === "variável" && !s.usado) observacoes.push("nunca lida");
        if (s.categoria === "função") observacoes.push("ponto de entrada do programa");
        tr.append(
          celulaNome,
          criar("td", null, s.categoria),
          criar("td", "mono", s.tipo),
          criar("td", "mono", String(s.linha)),
          criar("td", "mono", String(s.coluna)),
          criar("td", null, s.categoria === "função" ? "—" : s.inicializado ? (s.inicializadoNaDeclaracao ? "sim, na declaração" : "sim") : "não"),
          criar("td", "mono", s.categoria === "função" ? "—" : String(s.usos.length)),
          criar("td", null, observacoes.join("; ") || "—"),
        );
        tr.addEventListener("click", () => selecionarSimbolo(s, tr));
        corpo.append(tr);
        linhasDaTabela.push(tr);
      }
      tabela.append(cab, corpo);
      rolagem.append(tabela);
      grupo.append(rolagem);
    }
    secaoTabela.append(grupo);
  }

  function selecionarSimbolo(s, tr) {
    for (const linha of linhasDaTabela) linha.classList.toggle("atual", linha === tr);
    selecionarItem(null);
    const marcas = [
      { ...s, classe: "trecho-declaracao" },
      ...s.usos.map((u) => ({ ...u, classe: "trecho-uso" })),
      ...s.atribuicoes.map((a) => ({ ...a, classe: "trecho-relacionado" })),
    ];
    destacar(marcas, `Símbolo '${s.nome}' (${s.tipo}, escopo “${s.escopo}”): declarado na linha ${s.linha}, coluna ${s.coluna}; ${s.usos.length} ${s.usos.length === 1 ? "leitura" : "leituras"}.`);
    detalhe.replaceChildren();
    detalhe.append(criar("p", "detalhe-titulo", `Símbolo: ${s.nome}`));
    const quadro = criar("dl", "erro-detalhes");
    const linhasDetalhe = [
      ["Categoria", s.categoria],
      ["Tipo", s.categoria === "função" ? `devolve ${s.tipo}` : s.tipo],
      ["Escopo", `${s.escopo} (nível ${s.nivel})`],
      ["Declaração", `linha ${s.linha}, coluna ${s.coluna}`],
      ["Nó da AST", `${s.no.rotulo} (${posicaoEmTexto(s.no)})`],
    ];
    if (s.categoria === "variável") {
      linhasDetalhe.push(
        ["Inicializado", s.inicializado ? (s.inicializadoNaDeclaracao ? "sim, na própria declaração" : "sim, por atribuição") : "não"],
        ["Lido em", s.usos.length ? s.usos.map((u) => `linha ${u.linha}, coluna ${u.coluna}`).join("; ") : "nenhum lugar"],
        ["Recebe valor em", s.atribuicoes.length ? s.atribuicoes.map((a) => `linha ${a.linha}`).join("; ") : "nenhum lugar"],
        ["Sombreamento", s.sombreia ? `esconde '${s.nome}' de “${s.sombreia.escopo}”, declarada na linha ${s.sombreia.linha}` : "não sombreia outro nome"],
      );
    }
    for (const [rotulo, valor] of linhasDetalhe) quadro.append(criar("dt", null, rotulo), criar("dd", null, valor));
    detalhe.append(quadro);
    if (irParaNoDaAst) {
      const verNo = botao("Ver declaração na AST", "link");
      verNo.addEventListener("click", () => irParaNoDaAst(s.no));
      detalhe.append(verNo);
    }
    if (explicar) detalhe.append(quadroDeIA("Explicar símbolo com IA", () => ({ tipo: "simbolo", indice: s.id })));
  }

  // ---------------------------------------------------- passo a passo guiado
  const secaoPassos = criar("section", "semantico-passos");
  secaoPassos.append(criar("h3", null, "Passo a passo da análise semântica"));
  let pausar = () => {};
  let irParaPasso = null;
  if (!semantico.passos) {
    secaoPassos.append(criar("p", "aviso-nota", "O passo a passo é exibido para programas pequenos (até 400 tokens). A tabela e os diagnósticos acima continuam completos."));
  } else {
    const passos = semantico.passos;
    secaoPassos.append(
      criar("p", "descricao", "O analisador percorre a AST de cima para baixo, na ordem do texto. Ao entrar num bloco, abre um escopo (empilha); ao sair, fecha (desempilha). Cada uso de nome é procurado do topo da pilha para a base."),
    );
    const controles = criar("div", "controles");
    const inicio = botao("⏮ Início");
    const anterior = botao("◀ Anterior");
    const proximo = botao("Próximo ▶");
    const fim = botao("Fim ⏭");
    const reproduzir = botao("▶ Reproduzir");
    const contador = criar("span", "contador");
    contador.setAttribute("aria-live", "polite");
    controles.append(inicio, anterior, proximo, fim, reproduzir, contador);
    const visor = criar("div", "visor-sintatico visor-semantico");
    const descricao = criar("p", "passo-atual");
    const pilhaTitulo = criar("h4", null, "Pilha de escopos (topo em cima)");
    const pilha = criar("ol", "pilha-escopos");
    pilha.setAttribute("aria-label", "Pilha de escopos, do mais interno ao mais externo");
    visor.append(descricao, pilhaTitulo, pilha);
    secaoPassos.append(controles, visor);
    if (semantico.passosOmitidos) secaoPassos.append(criar("p", "aviso-nota", "O passo a passo foi interrompido por ser longo demais; a análise em si foi completa."));

    let atual = -1; // nenhum passo exibido ainda
    let temporizador = null;
    function mostrarPasso(k) {
      atual = Math.max(0, Math.min(passos.length - 1, k));
      const p = passos[atual];
      contador.textContent = `Passo ${atual + 1} de ${passos.length}`;
      descricao.replaceChildren();
      if (p.diagnostico) descricao.append(seloDaFase(documento, "semantico", p.diagnostico.gravidade), " ");
      descricao.append(criar("span", "acao-atual", `${ROTULO_DA_ACAO[p.acao] ?? p.acao}: `), p.diagnostico ? p.diagnostico.mensagem : p.descricao);
      pilha.replaceChildren();
      [...p.pilha].reverse().forEach((escopo, k2) => {
        const item = criar("li", `escopo-na-pilha${k2 === 0 ? " no-topo" : ""}`);
        item.append(criar("strong", null, `${escopo.escopo}${k2 === 0 ? " (topo)" : ""}`));
        item.append(criar("span", "simbolos-da-pilha", escopo.simbolos.length ? `: ${escopo.simbolos.map((s) => `${s.nome}: ${s.tipo}${s.inicializado ? "" : " (sem valor)"}`).join(", ")}` : ": vazio"));
        pilha.append(item);
      });
      if (!p.pilha.length) pilha.append(criar("li", "descricao", "Pilha vazia: todos os escopos foram fechados."));
      destacar(p.trecho ? [{ ...p.trecho, classe: "trecho" }] : [], `Passo ${atual + 1}: ${ROTULO_DA_ACAO[p.acao] ?? p.acao}${p.trecho ? ` (${posicaoEmTexto(p.trecho)})` : ""}.`);
      anterior.disabled = inicio.disabled = atual === 0;
      proximo.disabled = fim.disabled = atual === passos.length - 1;
    }
    pausar = () => {
      if (temporizador !== null) relogio.clearInterval(temporizador);
      temporizador = null;
      reproduzir.textContent = "▶ Reproduzir";
    };
    inicio.addEventListener("click", () => { pausar(); mostrarPasso(0); });
    anterior.addEventListener("click", () => { pausar(); mostrarPasso(atual - 1); });
    proximo.addEventListener("click", () => { pausar(); mostrarPasso(atual + 1); });
    fim.addEventListener("click", () => { pausar(); mostrarPasso(passos.length - 1); });
    reproduzir.addEventListener("click", () => {
      if (temporizador !== null) return pausar();
      if (atual >= passos.length - 1) mostrarPasso(0);
      reproduzir.textContent = "⏸ Pausar";
      temporizador = relogio.setInterval(() => {
        if (atual >= passos.length - 1) return pausar();
        mostrarPasso(atual + 1);
      }, 900);
    });
    irParaPasso = mostrarPasso;
    // Começa mostrando o primeiro passo só no texto; o código fica com os sublinhados gerais
    contador.textContent = `${passos.length} passos`;
    descricao.textContent = "Use “Próximo ▶” ou “▶ Reproduzir” para acompanhar o percurso da AST.";
    anterior.disabled = inicio.disabled = true;
  }

  // -------------------------------------------------------------- montagem
  const colunas = criar("div", "arvore-e-codigo semantico-colunas");
  const esquerda = criar("div", "semantico-esquerda");
  // O passo a passo fica na coluna da esquerda: assim o código (coluna da
  // direita, fixa na tela) continua visível enquanto os passos avançam
  esquerda.append(secaoDiag, secaoPassos, secaoTabela);
  const direita = criar("div", "semantico-direita");
  direita.append(secaoCodigo, detalhe);
  colunas.append(esquerda, direita);
  destino.append(colunas);

  return {
    encerrar() {
      pausar();
    },
    mostrarPasso: (k) => irParaPasso?.(k),
    selecionarSimbolo: (id) => {
      const tr = linhasDaTabela.find((l) => l.dataset.simbolo === String(id));
      const s = semantico.tabelaSimbolos[id];
      if (tr && s) selecionarSimbolo(s, tr);
    },
  };
}
