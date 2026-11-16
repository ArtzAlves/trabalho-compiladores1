// Construção das tabelas de análise a partir da gramática (etapa 4):
// conjuntos FIRST e FOLLOW, tabela LL(1) e tabela SLR(1) (itens LR(0)).
// Nada aqui é específico do MiniC: as funções recebem qualquer gramática lida
// por lerGramatica (gramatica.js). Os algoritmos são os dos livros-texto.
const { VAZIO, FIM } = require("./gramatica");

function calcularFirst(g) {
  const first = Object.fromEntries(g.naoTerminais.map((a) => [a, new Set()]));
  let mudou = true;
  while (mudou) {
    mudou = false;
    for (const { cabeca, corpo } of g.producoes) {
      const antes = first[cabeca].size;
      for (const s of firstDaSequencia(g, first, corpo)) first[cabeca].add(s);
      if (first[cabeca].size !== antes) mudou = true;
    }
  }
  return first;
}

// FIRST de uma sequência de símbolos; contém ε se todos puderem sumir
function firstDaSequencia(g, first, simbolos) {
  const resultado = new Set();
  for (const s of simbolos) {
    if (!g.ehNaoTerminal(s)) {
      resultado.add(s);
      return resultado;
    }
    for (const t of first[s]) if (t !== VAZIO) resultado.add(t);
    if (!first[s].has(VAZIO)) return resultado;
  }
  resultado.add(VAZIO);
  return resultado;
}

function calcularFollow(g, first) {
  const follow = Object.fromEntries(g.naoTerminais.map((a) => [a, new Set()]));
  follow[g.inicial].add(FIM);
  let mudou = true;
  while (mudou) {
    mudou = false;
    for (const { cabeca, corpo } of g.producoes) {
      corpo.forEach((s, i) => {
        if (!g.ehNaoTerminal(s)) return;
        const antes = follow[s].size;
        const resto = firstDaSequencia(g, first, corpo.slice(i + 1));
        for (const t of resto) if (t !== VAZIO) follow[s].add(t);
        if (resto.has(VAZIO)) for (const t of follow[cabeca]) follow[s].add(t);
        if (follow[s].size !== antes) mudou = true;
      });
    }
  }
  return follow;
}

// Tabela LL(1): M[A][a] = índice da produção. Conflitos (duas produções na
// mesma célula) são devolvidos em vez de escondidos.
function construirTabelaLL(g) {
  const first = calcularFirst(g);
  const follow = calcularFollow(g, first);
  const tabela = Object.fromEntries(g.naoTerminais.map((a) => [a, {}]));
  const conflitos = [];
  const por = (a, t, indice) => {
    if (tabela[a][t] !== undefined && tabela[a][t] !== indice) conflitos.push({ naoTerminal: a, terminal: t, producoes: [tabela[a][t], indice] });
    else tabela[a][t] = indice;
  };
  for (const p of g.producoes) {
    const f = firstDaSequencia(g, first, p.corpo);
    for (const t of f) if (t !== VAZIO) por(p.cabeca, t, p.indice);
    if (f.has(VAZIO)) for (const t of follow[p.cabeca]) por(p.cabeca, t, p.indice);
  }
  return { first, follow, tabela, conflitos };
}

// Tabela SLR(1). A produção 0 é a aumentada S' → S.
function construirTabelaSLR(g) {
  const producoes = [{ cabeca: g.inicial + "'", corpo: [g.inicial] }, ...g.producoes];
  const first = calcularFirst(g);
  const follow = calcularFollow(g, first);
  const chave = (itens) => itens.map(([p, ponto]) => `${p}.${ponto}`).join(" ");

  function fecho(itens) {
    const resultado = [...itens];
    const visto = new Set(resultado.map(([p, ponto]) => `${p}.${ponto}`));
    for (let i = 0; i < resultado.length; i++) {
      const [p, ponto] = resultado[i];
      const simbolo = producoes[p].corpo[ponto];
      if (!g.ehNaoTerminal(simbolo)) continue;
      producoes.forEach((producao, indice) => {
        if (producao.cabeca === simbolo && !visto.has(`${indice}.0`)) {
          visto.add(`${indice}.0`);
          resultado.push([indice, 0]);
        }
      });
    }
    return resultado.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  }

  function desvio(itens, simbolo) {
    const nucleo = itens.filter(([p, ponto]) => producoes[p].corpo[ponto] === simbolo).map(([p, ponto]) => [p, ponto + 1]);
    return nucleo.length ? fecho(nucleo) : null;
  }

  const estados = [fecho([[0, 0]])];
  const indiceDe = new Map([[chave(estados[0]), 0]]);
  const transicoes = [];
  for (let e = 0; e < estados.length; e++) {
    transicoes[e] = {};
    const simbolos = new Set(estados[e].map(([p, ponto]) => producoes[p].corpo[ponto]).filter(Boolean));
    for (const simbolo of simbolos) {
      const destino = desvio(estados[e], simbolo);
      const k = chave(destino);
      if (!indiceDe.has(k)) {
        indiceDe.set(k, estados.length);
        estados.push(destino);
      }
      transicoes[e][simbolo] = indiceDe.get(k);
    }
  }

  const acao = estados.map(() => ({}));
  const irPara = estados.map(() => ({}));
  const conflitos = [];
  const por = (e, t, valor) => {
    const atual = acao[e][t];
    if (atual && (atual.tipo !== valor.tipo || atual.valor !== valor.valor)) conflitos.push({ estado: e, terminal: t, acoes: [atual, valor] });
    else acao[e][t] = valor;
  };
  estados.forEach((itens, e) => {
    for (const [simbolo, destino] of Object.entries(transicoes[e])) {
      if (g.ehNaoTerminal(simbolo)) irPara[e][simbolo] = destino;
      else por(e, simbolo, { tipo: "empilha", valor: destino });
    }
    for (const [p, ponto] of itens) {
      if (ponto !== producoes[p].corpo.length) continue;
      if (p === 0) por(e, FIM, { tipo: "aceita", valor: 0 });
      else for (const t of follow[producoes[p].cabeca]) por(e, t, { tipo: "reduz", valor: p });
    }
  });

  const textoDoItem = ([p, ponto]) => {
    const corpo = [...producoes[p].corpo];
    corpo.splice(ponto, 0, "•");
    return `${producoes[p].cabeca} → ${corpo.join(" ")}`;
  };
  return { producoes, first, follow, estados: estados.map((itens) => itens.map(textoDoItem)), acao, irPara, conflitos };
}

module.exports = { calcularFirst, calcularFollow, firstDaSequencia, construirTabelaLL, construirTabelaSLR };
