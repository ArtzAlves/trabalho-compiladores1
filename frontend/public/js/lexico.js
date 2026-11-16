// Seção "Análise léxica" da página: código colorido por categoria, passo a passo
// do scanner, tabela de tokens, contagem por categoria e sequência de tokens.
// Recebe o documento e o relógio por parâmetro, para os testes usarem jsdom e
// um relógio falso. Tudo o que vem do servidor entra na página como texto.
import { criarQuadroDeIA } from "./ia.js";
import {
  CATEGORIAS,
  CATEGORIAS_DE_TOKEN,
  categoria,
  montarPassos,
  indexarCodigo,
  intervalo,
  explicarPasso,
  formatarToken,
} from "./passos.js";

export const VELOCIDADES = { lenta: 1600, normal: 900, rapida: 400 };

export function mostrarLexico({ documento, destino, dados, codigo, relogio = globalThis, explicar }) {
  const criar = (tag, classe, texto) => {
    const elemento = documento.createElement(tag);
    if (classe) elemento.className = classe;
    if (texto !== undefined) elemento.textContent = texto;
    return elemento;
  };
  const botao = (texto, rotulo) => {
    const b = criar("button", "secundario", texto);
    b.type = "button";
    if (rotulo) b.setAttribute("aria-label", rotulo);
    return b;
  };

  const indice = indexarCodigo(codigo);
  const passos = montarPassos(dados);
  const total = passos.length;
  const tokens = dados.tokens ?? [];
  const erros = dados.erros ?? [];
  const comentarios = dados.comentarios ?? [];

  // Posição atual: 0 = antes do primeiro passo, 1..total = passo atual,
  // total + 1 = fim (tudo lido). A seção abre no fim, com o código todo colorido.
  let posicao = total + 1;
  let cronometro = null;

  destino.replaceChildren();
  destino.hidden = false;

  const cabecalho = criar("div", "cabecalho-painel");
  const titulo = criar("h2", null, "Análise léxica do código enviado");
  titulo.id = "titulo-analise";
  cabecalho.append(titulo);
  destino.append(cabecalho);

  const grade = criar("div", "grade-analise");
  destino.append(grade);

  // ── Passo a passo ─────────────────────────────────────────────
  const passoAPasso = criar("section", "passo-a-passo");
  passoAPasso.setAttribute("aria-labelledby", "titulo-passos");
  const tituloPassos = criar("h3", null, "Passo a passo do scanner");
  tituloPassos.id = "titulo-passos";
  passoAPasso.append(tituloPassos);

  const controles = criar("div", "controles");
  controles.setAttribute("role", "group");
  controles.setAttribute("aria-label", "Controles do passo a passo");
  const bInicio = botao("⏮ Início", "Ir para o início");
  const bAnterior = botao("◀ Anterior", "Passo anterior");
  const bReproduzir = botao("▶ Reproduzir");
  bReproduzir.setAttribute("aria-pressed", "false");
  const bProximo = botao("Próximo ▶", "Próximo passo");
  const bFim = botao("Fim ⏭", "Ir para o fim");
  const rotuloVelocidade = criar("label", "velocidade", "Velocidade ");
  const velocidade = criar("select");
  for (const [valor, texto] of [["lenta", "lenta"], ["normal", "normal"], ["rapida", "rápida"]]) {
    const opcao = criar("option", null, texto);
    opcao.value = valor;
    velocidade.append(opcao);
  }
  velocidade.value = "normal";
  rotuloVelocidade.append(velocidade);
  const contador = criar("span", "contador");
  contador.setAttribute("aria-hidden", "true");
  controles.append(bInicio, bAnterior, bReproduzir, bProximo, bFim, rotuloVelocidade, contador);
  passoAPasso.append(controles);

  // Visor do código: números de linha + código com um <span> por lexema
  const visor = criar("div", "visor");
  visor.tabIndex = 0;
  visor.setAttribute("role", "region");
  visor.setAttribute(
    "aria-label",
    "Código analisado. Use as setas para a direita e para a esquerda para avançar e voltar, Home e End para ir ao início e ao fim.",
  );
  const numeros = criar("pre", "numeros");
  numeros.setAttribute("aria-hidden", "true");
  numeros.textContent = Array.from({ length: indice.linhas }, (_, k) => k + 1).join("\n");
  const fonte = criar("pre", "fonte");
  const codigoEl = criar("code");
  fonte.append(codigoEl);
  visor.append(numeros, fonte);

  const spans = [];
  let cursor = 0;
  passos.forEach((passo, k) => {
    const { inicio, fim } = intervalo(passo, indice);
    if (inicio > cursor) codigoEl.append(indice.caracteres.slice(cursor, inicio).join(""));
    const info = categoria(passo.tipo);
    const span = criar("span", `tk ${info.classe}`, indice.caracteres.slice(inicio, fim).join(""));
    span.dataset.passo = String(k + 1);
    span.title = `${info.rotulo} · linha ${passo.linha}, coluna ${passo.coluna}`;
    span.addEventListener("click", () => irPara(k + 1));
    codigoEl.append(span);
    spans.push(span);
    cursor = Math.max(cursor, fim);
  });
  if (cursor < indice.caracteres.length) codigoEl.append(indice.caracteres.slice(cursor).join(""));
  passoAPasso.append(visor);

  const explicacao = criar("div", "explicacao");
  explicacao.setAttribute("aria-live", "polite");
  passoAPasso.append(explicacao);
  grade.append(passoAPasso);

  // ── Tabela de tokens ──────────────────────────────────────────
  const secaoTabela = criar("section", "tabela-tokens");
  secaoTabela.setAttribute("aria-labelledby", "titulo-tabela");
  const tituloTabela = criar("h3", null, `Tabela de tokens (${tokens.length})`);
  tituloTabela.id = "titulo-tabela";
  secaoTabela.append(tituloTabela);
  const rolagem = criar("div", "rolagem");
  const tabela = criar("table");
  const legendaTabela = criar("caption", "oculto", "Tokens reconhecidos, na ordem de leitura");
  const thead = criar("thead");
  const linhaCabecalho = criar("tr");
  for (const nome of ["#", "Lexema", "Categoria", "Linha", "Coluna", "Descrição"]) {
    const th = criar("th", null, nome);
    th.scope = "col";
    linhaCabecalho.append(th);
  }
  thead.append(linhaCabecalho);
  const tbody = criar("tbody");
  const linhasDaTabela = new Map(); // número do passo → <tr>
  passos.forEach((passo, k) => {
    if (passo.origem !== "token") return;
    const tr = criar("tr");
    tr.tabIndex = 0;
    tr.dataset.passo = String(k + 1);
    const info = categoria(passo.tipo);
    const celulaLexema = criar("td");
    celulaLexema.append(criar("code", `tk ${info.classe}`, passo.lexema));
    tr.append(
      criar("td", "numero", String(passo.indice + 1)),
      celulaLexema,
      criar("td", null, info.rotulo),
      criar("td", "numero", String(passo.linha)),
      criar("td", "numero", String(passo.coluna)),
      criar("td", "descricao-token", passo.descricao ?? ""),
    );
    tr.addEventListener("click", () => irPara(k + 1));
    tr.addEventListener("keydown", (evento) => {
      if (evento.key === "Enter" || evento.key === " ") {
        evento.preventDefault();
        irPara(k + 1);
      }
    });
    tbody.append(tr);
    linhasDaTabela.set(k + 1, tr);
  });
  tabela.append(legendaTabela, thead, tbody);
  rolagem.append(tabela);
  secaoTabela.append(rolagem);
  if (tokens.length === 0) secaoTabela.append(criar("p", "vazio", "Nenhum token foi reconhecido."));
  grade.append(secaoTabela);

  // ── Contagem por categoria (também é a legenda das cores) ─────
  const secaoContagem = criar("section", "contagem-categorias");
  secaoContagem.setAttribute("aria-labelledby", "titulo-contagem");
  const tituloContagem = criar("h3", null, "Tokens por categoria");
  tituloContagem.id = "titulo-contagem";
  const lista = criar("ul", "legenda-categorias");
  const porCategoria = dados.resumo?.porCategoria ?? {};
  for (const tipo of CATEGORIAS_DE_TOKEN) {
    lista.append(itemDeLegenda(tipo, porCategoria[tipo] ?? 0));
  }
  lista.append(itemDeLegenda("COMENTARIO", comentarios.length, "ignorados"));
  lista.append(itemDeLegenda("ERRO_LEXICO", dados.resumo?.erros ?? erros.length));
  secaoContagem.append(tituloContagem, lista);
  destino.append(secaoContagem);

  function itemDeLegenda(tipo, quantidade, complemento) {
    const info = CATEGORIAS[tipo];
    const li = criar("li");
    li.dataset.categoria = tipo;
    const amostra = criar("span", `amostra tk ${info.classe}`, "Aa");
    amostra.setAttribute("aria-hidden", "true");
    li.append(amostra, criar("span", "nome", info.rotulo), criar("strong", "quantidade", String(quantidade)));
    if (complemento) li.append(criar("span", "complemento", complemento));
    return li;
  }

  // ── Sequência de tokens (entrada do analisador sintático) ──────
  const secaoFluxo = criar("section", "fluxo");
  secaoFluxo.setAttribute("aria-labelledby", "titulo-fluxo");
  const tituloFluxo = criar("h3", null, "Sequência de tokens");
  tituloFluxo.id = "titulo-fluxo";
  const nota = criar(
    "p",
    "nota",
    "É isto que o analisador sintático recebe: não o texto original, mas a sequência de tokens, sem espaços nem comentários. Nomes e constantes levam também o lexema.",
  );
  const fluxo = criar("p", "fluxo-tokens");
  for (const t of tokens) fluxo.append(criar("code", `tk ${categoria(t.tipo).classe}`, formatarToken(t)), " ");
  secaoFluxo.append(tituloFluxo, nota, fluxo);
  destino.append(secaoFluxo);

  // ── Comportamento ─────────────────────────────────────────────
  function mostrarExplicacao() {
    explicacao.replaceChildren();
    if (posicao === 0) {
      explicacao.append(
        criar("p", "explicacao-titulo", "Início"),
        criar(
          "p",
          null,
          "O scanner está antes do primeiro caractere. Use Próximo (ou a seta →) para ver cada lexema ser lido e classificado.",
        ),
      );
      return;
    }
    if (posicao === total + 1) {
      explicacao.append(
        criar("p", "explicacao-titulo", "Fim da leitura"),
        criar(
          "p",
          null,
          `O scanner percorreu as ${indice.linhas} ${indice.linhas === 1 ? "linha" : "linhas"} do código: ${tokens.length} ${
            tokens.length === 1 ? "token" : "tokens"
          }, ${erros.length} ${erros.length === 1 ? "erro léxico" : "erros léxicos"} e ${comentarios.length} ${
            comentarios.length === 1 ? "comentário ignorado" : "comentários ignorados"
          }. Espaços e quebras de linha só separam os lexemas e foram descartados.`,
        ),
        criar("p", "nota", "Use Início (ou Home) para acompanhar a leitura desde o começo, ou clique num token."),
      );
      return;
    }
    const passo = passos[posicao - 1];
    const texto = explicarPasso(passo, indice);
    const topo = criar("p", "explicacao-titulo");
    topo.append(
      criar("span", `selo-categoria tk ${texto.classe}`, texto.rotulo),
      ` ${texto.local}`,
    );
    const leitura = criar("p", "leitura");
    // Lexemas curtos aparecem caractere a caractere; os longos (comentários), inteiros
    if (texto.leitura.length <= 12) {
      leitura.append(criar("span", "rotulo-leitura", "Caracteres lidos: "));
      for (const c of texto.leitura) leitura.append(criar("kbd", null, c === " " ? "␠" : c));
    } else {
      leitura.append(criar("span", "rotulo-leitura", "Trecho lido: "), criar("code", null, texto.leitura.join("")));
    }
    explicacao.append(topo, leitura);
    for (const paragrafo of texto.paragrafos) explicacao.append(criar("p", null, paragrafo));
    // Diferencial opcional: pedir à IA uma explicação do token deste passo
    if (explicar && passo.origem === "token") {
      explicacao.append(
        criarQuadroDeIA({ documento, explicar, codigo, textoDoBotao: "Explicar token com IA", pedido: () => ({ tipo: "token", indice: passo.indice }) }),
      );
    }
  }

  function atualizar() {
    spans.forEach((span, k) => {
      const numero = k + 1;
      span.classList.toggle("lido", posicao === total + 1 || numero < posicao);
      span.classList.toggle("atual", numero === posicao);
      span.classList.toggle("pendente", posicao <= total && numero > posicao);
    });
    for (const [numero, tr] of linhasDaTabela) {
      const atual = numero === posicao;
      tr.classList.toggle("atual", atual);
      if (atual) tr.setAttribute("aria-current", "true");
      else tr.removeAttribute("aria-current");
    }
    const naoComeco = posicao > 0;
    const naoFim = posicao < total + 1;
    bInicio.disabled = !naoComeco;
    bAnterior.disabled = !naoComeco;
    bProximo.disabled = !naoFim;
    bFim.disabled = !naoFim;
    contador.textContent =
      posicao === 0 ? "Início" : posicao === total + 1 ? `Fim · ${total} passos` : `Passo ${posicao} de ${total}`;
    mostrarExplicacao();

    // Mantém o passo atual visível. A tabela rola só por dentro, para a página
    // não pular até ela a cada passo (scrollIntoView não existe no jsdom).
    if (posicao >= 1 && posicao <= total) {
      spans[posicao - 1].scrollIntoView?.({ block: "nearest", inline: "nearest" });
      const tr = linhasDaTabela.get(posicao);
      if (tr && (tr.offsetTop < rolagem.scrollTop || tr.offsetTop + tr.offsetHeight > rolagem.scrollTop + rolagem.clientHeight)) {
        rolagem.scrollTop = tr.offsetTop - rolagem.clientHeight / 2;
      }
    }
  }

  function irPara(nova) {
    posicao = Math.min(Math.max(nova, 0), total + 1);
    atualizar();
  }

  function pausar() {
    if (cronometro !== null) relogio.clearInterval(cronometro);
    cronometro = null;
    bReproduzir.textContent = "▶ Reproduzir";
    bReproduzir.setAttribute("aria-pressed", "false");
  }

  function reproduzir() {
    if (cronometro !== null) return;
    if (posicao >= total + 1) irPara(0);
    bReproduzir.textContent = "⏸ Pausar";
    bReproduzir.setAttribute("aria-pressed", "true");
    cronometro = relogio.setInterval(() => {
      if (posicao >= total + 1) pausar();
      else irPara(posicao + 1);
    }, VELOCIDADES[velocidade.value]);
  }

  // Ações manuais interrompem a reprodução automática
  const manual = (acao) => () => {
    pausar();
    acao();
  };
  bInicio.addEventListener("click", manual(() => irPara(0)));
  bAnterior.addEventListener("click", manual(() => irPara(posicao - 1)));
  bProximo.addEventListener("click", manual(() => irPara(posicao + 1)));
  bFim.addEventListener("click", manual(() => irPara(total + 1)));
  bReproduzir.addEventListener("click", () => (cronometro === null ? reproduzir() : pausar()));
  velocidade.addEventListener("change", () => {
    if (cronometro !== null) {
      pausar();
      reproduzir();
    }
  });

  const TECLAS = {
    ArrowRight: () => irPara(posicao + 1),
    ArrowLeft: () => irPara(posicao - 1),
    Home: () => irPara(0),
    End: () => irPara(total + 1),
  };
  for (const alvo of [visor, controles]) {
    alvo.addEventListener("keydown", (evento) => {
      const acao = TECLAS[evento.key];
      if (!acao || evento.target.tagName === "SELECT") return;
      evento.preventDefault();
      pausar();
      acao();
    });
  }

  atualizar();

  return {
    total,
    passos,
    irPara,
    reproduzir,
    pausar,
    posicao: () => posicao,
    reproduzindo: () => cronometro !== null,
    // Leva o visor até um passo e coloca o foco nele (usado pelo "Ver no código" dos erros)
    mostrarPasso(numero) {
      pausar();
      irPara(numero);
      visor.focus?.();
    },
    encerrar() {
      pausar();
      destino.hidden = true;
      destino.replaceChildren();
    },
  };
}
