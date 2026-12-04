// Testes de interface da análise semântica (etapa 5), no index.html real (jsdom),
// com as respostas geradas pelo processamento real do backend.
import { test, describe } from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { JSDOM } from "jsdom";
import { iniciar } from "../public/js/interface.js";
import { EXEMPLOS } from "../public/js/exemplos.js";
import { tabelaEmTexto, escoposEmArvore } from "../public/js/semantico.js";
import { textoDoSelo } from "../public/js/fases.js";

const HTML = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const require = createRequire(import.meta.url);
const { processarCodigo } = require("../../backend/src/processamento.js");
const { descreverGramatica } = require("../../backend/src/parser.js");

const aguardar = () => new Promise((ok) => setTimeout(ok, 0));

function relogioFalso() {
  const relogio = {
    tarefa: null,
    setInterval(funcao) {
      relogio.tarefa = funcao;
      return 1;
    },
    clearInterval() {
      relogio.tarefa = null;
    },
    avancar(vezes = 1) {
      for (let k = 0; k < vezes && relogio.tarefa; k += 1) relogio.tarefa();
    },
  };
  return relogio;
}

async function analisar(codigo, { explicar } = {}) {
  const dom = new JSDOM(HTML);
  const documento = dom.window.document;
  const enviar = async (texto) => {
    const { mensagem, ...resultado } = processarCodigo(texto);
    return { tipo: "sucesso", mensagem, resultado };
  };
  const relogio = relogioFalso();
  const app = iniciar({ documento, enviar, verificar: async () => true, gramatica: async () => descreverGramatica(), exemploInicial: "", relogio, explicar });
  const campo = documento.getElementById("codigo");
  campo.value = codigo;
  campo.dispatchEvent(new dom.window.Event("input"));
  documento.getElementById("analisar").click();
  await aguardar();
  const secao = documento.getElementById("analise-semantica");
  const clicar = (elemento) => elemento.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  return {
    documento, app, secao, clicar, relogio,
    resultado: documento.getElementById("resultado"),
    sintatica: documento.getElementById("analise-sintatica"),
    marcas: (classe) => [...secao.querySelectorAll(`.codigo-semantico mark.${classe}`)].map((m) => m.textContent),
    botao: (texto, raiz = secao) => [...raiz.querySelectorAll("button")].find((b) => b.textContent === texto),
  };
}

const VALIDO = "int main() {\n    int x = 10;\n    {\n        float y = 2.5;\n        int x = 20;\n        y = y + x;\n    }\n    return x;\n}";
const COM_ERRO = "int main() {\n    int x = 10;\n    total = x + 5;\n    if (x) { x = 1; }\n    return 0;\n}";

describe("tabela de símbolos na tela", () => {
  test("programa válido: seção visível, situação ok, uma tabela por escopo com os atributos", async () => {
    const ui = await analisar(VALIDO);
    assert.strictEqual(ui.secao.hidden, false);
    assert.strictEqual(ui.secao.dataset.semantico, "ok");
    assert.match(ui.secao.querySelector(".aviso-titulo").textContent, /Análise semântica concluída/);
    const grupos = [...ui.secao.querySelectorAll(".escopo-grupo .escopo-titulo strong")].map((e) => e.textContent);
    assert.deepStrictEqual(grupos, ["Escopo global", "Escopo da função main", "Escopo: bloco (linha 3)"]);
    const cabecalho = [...ui.secao.querySelectorAll(".tabela-simbolos-escopo thead th")].slice(0, 8).map((th) => th.textContent);
    assert.deepStrictEqual(cabecalho, ["Nome", "Categoria", "Tipo", "Linha", "Coluna", "Inicializado", "Usos", "Observação"]);
    const linhas = [...ui.secao.querySelectorAll("tr.linha-simbolo")].map((tr) => [...tr.cells].map((td) => td.textContent));
    assert.deepStrictEqual(linhas[0].slice(0, 5), ["main", "função", "int", "1", "5"]);
    assert.deepStrictEqual(linhas[1].slice(0, 7), ["x", "variável", "int", "2", "9", "sim, na declaração", "1"]);
    assert.match(linhas[3][7], /sombreia 'x' de “main” \(linha 2\)/);
  });

  test("selecionar um símbolo destaca declaração, usos e atribuições no código e mostra o detalhe", async () => {
    const ui = await analisar(VALIDO);
    ui.clicar(ui.secao.querySelector('tr[data-simbolo="2"] .nome-simbolo'));
    assert.deepStrictEqual(ui.marcas("trecho-declaracao"), ["y"]);
    assert.deepStrictEqual(ui.marcas("trecho-uso"), ["y"]);
    assert.deepStrictEqual(ui.marcas("trecho-relacionado"), ["2.5", "y"], "valor inicial e destino da atribuição");
    assert.ok(ui.secao.querySelector('tr[data-simbolo="2"]').classList.contains("atual"));
    const detalhe = ui.secao.querySelector(".detalhe-semantico").textContent;
    assert.match(detalhe, /Símbolo: y/);
    assert.match(detalhe, /bloco \(linha 3\) \(nível 2\)/);
    assert.match(detalhe, /Declaração: float y/);
  });

  test("formato textual da tabela segue o do enunciado", async () => {
    const s = processarCodigo(VALIDO).semantico;
    const texto = tabelaEmTexto(s);
    assert.match(texto, /^Escopo global:\n {2}main: função que devolve int, linha 1, coluna 5/);
    assert.match(texto, /\n {2}Escopo da função main \(linha 1\):\n {4}x: int, linha 2, coluna 9, inicializado, usado 1x/);
    assert.match(texto, /\n {4}Escopo bloco \(linha 3\):\n {6}y: float, linha 4, coluna 15, inicializado, usado 1x\n {6}x: int, linha 5, coluna 13, inicializado, usado 1x, sombreia x de main/);
    assert.deepStrictEqual(escoposEmArvore(s.escopos).map((e) => e.id), [0, 1, 2]);
    const ui = await analisar(VALIDO);
    ui.clicar(ui.botao("Ver em texto"));
    assert.strictEqual(ui.secao.querySelector(".tabela-texto").hidden, false);
    assert.strictEqual(ui.secao.querySelector(".tabela-texto").textContent, texto);
  });

  test("exportar mostra a tabela e os escopos em JSON", async () => {
    const ui = await analisar(VALIDO);
    ui.clicar(ui.botao("Exportar tabela (JSON)"));
    const json = JSON.parse(ui.secao.querySelector("textarea.json-ast").value);
    assert.deepStrictEqual(Object.keys(json), ["escopos", "tabelaSimbolos"]);
    assert.strictEqual(json.tabelaSimbolos.length, 4);
  });
});

describe("diagnósticos semânticos na tela", () => {
  test("cada erro mostra selo da fase, título, mensagem com posição, regra violada, correção e nó da AST", async () => {
    const ui = await analisar(COM_ERRO);
    assert.strictEqual(ui.secao.dataset.semantico, "erros");
    const itens = [...ui.secao.querySelectorAll(".diagnostico")];
    assert.deepStrictEqual(itens.map((i) => i.dataset.regra), ["IDENTIFICADOR_NAO_DECLARADO", "CONDICAO_NAO_LOGICA"]);
    const primeiro = itens[0];
    assert.strictEqual(primeiro.querySelector(".selo-fase").textContent.trim(), "x:T Erro semântico");
    assert.match(primeiro.textContent, /Identificador não declarado/);
    assert.match(primeiro.textContent, /Erro semântico na linha 3, coluna 5: o identificador 'total'/);
    assert.match(primeiro.textContent, /Regra violada.*IDENTIFICADOR_NAO_DECLARADO.*declarado .* antes de ser usado/s);
    assert.match(primeiro.textContent, /Como corrigir.*int total;/s);
    assert.match(primeiro.textContent, /Nó da AST.*Atribuição: total = \(linha 3, colunas 5 a 18\)/s);
  });

  test("os trechos com diagnóstico aparecem sublinhados e marcados na margem desde o início", async () => {
    const ui = await analisar(COM_ERRO);
    assert.deepStrictEqual(ui.marcas("trecho-erro"), ["total"]);
    assert.deepStrictEqual(ui.marcas("trecho-alerta"), ["x"]);
    const margens = (classe) => [...ui.secao.querySelectorAll(`.codigo-semantico .${classe}`)].map((m) => m.textContent.trim());
    assert.deepStrictEqual([margens("margem-erro"), margens("margem-alerta")], [["✖ 3"], ["⚠ 4"]]);
  });

  test("“Ver no código” destaca o trecho do erro", async () => {
    const ui = await analisar(COM_ERRO);
    ui.clicar(ui.botao("Ver no código", ui.secao.querySelectorAll(".diagnostico")[1]));
    assert.deepStrictEqual(ui.marcas("trecho"), ["x"]);
    assert.match(ui.secao.querySelector(".semantico-codigo .descricao").textContent, /CONDICAO_NAO_LOGICA.*linha 4, colunas 9 a 9/);
    assert.ok(ui.secao.querySelectorAll(".diagnostico")[1].classList.contains("selecionado"));
  });

  test("“Ver nó na AST” seleciona na árvore sintática o nó que originou o diagnóstico", async () => {
    const ui = await analisar(COM_ERRO);
    ui.clicar(ui.botao("Ver nó na AST", ui.secao.querySelectorAll(".diagnostico")[1]));
    const selecionado = ui.sintatica.querySelector(".no-ast.selecionado .no-texto");
    assert.strictEqual(selecionado.textContent, "Se (if)");
    assert.match(ui.sintatica.querySelector(".detalhe-no").textContent, /Diagnósticos semânticos.*alerta: Condição sem comparação/s);
  });

  test("o detalhe de um nó da AST mostra o tipo calculado e o símbolo criado", async () => {
    const ui = await analisar(VALIDO);
    const sintatica = ui.app.sintatica();
    sintatica.selecionarNo({ tipo: "OperacaoBinaria", linha: 6, coluna: 13, linhaFim: 6, colunaFim: 17 });
    assert.match(ui.sintatica.querySelector(".detalhe-no").textContent, /Tipo \(análise semântica\)float/);
    sintatica.selecionarNo({ tipo: "Declaracao", linha: 5, coluna: 9, linhaFim: 5, colunaFim: 19 });
    assert.match(ui.sintatica.querySelector(".detalhe-no").textContent, /Símbolo criado'x' \(int\) no escopo “bloco \(linha 3\)”/);
  });

  test("alertas não reprovam o programa e têm selo próprio", async () => {
    const ui = await analisar("int main() {\n    int a;\n    return 0;\n}");
    assert.strictEqual(ui.secao.dataset.semantico, "alertas");
    assert.strictEqual(ui.resultado.dataset.semantico, "alertas");
    const selo = ui.secao.querySelector(".diagnostico .selo-fase");
    assert.strictEqual(selo.textContent.trim(), "⚠ Alerta semântico");
    assert.ok(selo.classList.contains("gravidade-alerta"));
  });

  test("botões da IA enviam o índice do diagnóstico e do símbolo", async () => {
    const pedidos = [];
    const explicar = async (pedido) => {
      pedidos.push(pedido);
      return { ok: true, modelo: "llama3.2", explicacao: "Explicação." };
    };
    const ui = await analisar(COM_ERRO, { explicar });
    ui.clicar(ui.botao("Entender alerta com IA", ui.secao.querySelectorAll(".diagnostico")[1]));
    ui.clicar(ui.secao.querySelector('tr[data-simbolo="1"] .nome-simbolo'));
    ui.clicar(ui.botao("Explicar símbolo com IA"));
    await aguardar();
    assert.deepStrictEqual(pedidos.map(({ tipo, indice }) => [tipo, indice]), [["semantico", 1], ["simbolo", 1]]);
  });
});

describe("distinção entre erro léxico, sintático e semântico", () => {
  test("cada fase tem selo com nome escrito, não só cor", () => {
    assert.deepStrictEqual(["lexico", "sintatico", "semantico"].map((f) => textoDoSelo(f)), ["Erro léxico", "Erro sintático", "Erro semântico"]);
  });

  test("erro léxico: selo léxico; sintática e semântica não executadas", async () => {
    const ui = await analisar("int main() {\n    int x = 10 @ 2;\n}");
    assert.match(ui.resultado.querySelector(".aviso-lexico .selo-fase").textContent, /Erro léxico/);
    assert.match(ui.resultado.querySelector(".erros-lexicos .selo-fase").textContent, /Erro léxico/);
    assert.strictEqual(ui.resultado.dataset.semantico, "nao-executada");
    assert.strictEqual(ui.secao.dataset.semantico, "nao-executada");
    assert.match(ui.secao.textContent, /não foi executada porque há erro léxico/);
    assert.strictEqual(ui.resultado.querySelectorAll(".fase-sintatico, .fase-semantico").length, 0);
  });

  test("erro sintático: selo sintático; semântica não executada e sem tabela", async () => {
    const ui = await analisar("int main() {\n    int x = 1\n}");
    assert.match(ui.resultado.querySelector(".aviso-sintatico-erros .selo-fase").textContent, /Erro sintático/);
    assert.match(ui.sintatica.querySelector(".erros-sintaticos .selo-fase").textContent, /Erro sintático/);
    assert.strictEqual(ui.secao.dataset.semantico, "nao-executada");
    assert.match(ui.secao.textContent, /erro sintático/);
    assert.strictEqual(ui.secao.querySelector(".tabela-simbolos"), null);
  });

  test("erro semântico: selo semântico no resultado e link para a seção", async () => {
    const ui = await analisar(COM_ERRO);
    const caixa = ui.resultado.querySelector(".aviso-semantico-erros");
    assert.match(caixa.querySelector(".selo-fase").textContent, /Erro semântico/);
    assert.match(caixa.textContent, /1 erro semântico e 1 alerta\. O primeiro: Erro semântico na linha 3/);
    assert.strictEqual(caixa.querySelector("a.link").getAttribute("href"), "#analise-semantica");
    assert.strictEqual(ui.resultado.querySelectorAll(".fase-lexico, .fase-sintatico").length, 0);
  });
});

describe("passo a passo guiado", () => {
  test("avança mostrando a ação, o trecho e a pilha de escopos com o topo em cima", async () => {
    const ui = await analisar(VALIDO);
    const contador = ui.secao.querySelector(".semantico-passos .contador");
    const total = processarCodigo(VALIDO).semantico.passos.length;
    assert.strictEqual(contador.textContent, `${total} passos`);
    ui.app.semantica().mostrarPasso(0);
    assert.strictEqual(contador.textContent, `Passo 1 de ${total}`);
    assert.match(ui.secao.querySelector(".passo-atual").textContent, /Abre escopo: Abre o escopo “global”/);
    // Avança até declarar o x interno
    const passos = processarCodigo(VALIDO).semantico.passos;
    const k = passos.findIndex((p) => p.acao === "declarar" && p.trecho?.linha === 5);
    ui.app.semantica().mostrarPasso(k);
    assert.match(ui.secao.querySelector(".passo-atual").textContent, /sombreia/);
    const pilha = [...ui.secao.querySelectorAll(".pilha-escopos li strong")].map((e) => e.textContent);
    assert.deepStrictEqual(pilha, ["bloco (linha 3) (topo)", "main", "global"]);
    assert.deepStrictEqual(ui.marcas("trecho"), ["x"]);
  });

  test("os botões e a reprodução automática percorrem os passos até o fim", async () => {
    const ui = await analisar(VALIDO);
    const total = processarCodigo(VALIDO).semantico.passos.length;
    ui.clicar(ui.botao("Próximo ▶"));
    ui.clicar(ui.botao("Próximo ▶"));
    assert.match(ui.secao.querySelector(".semantico-passos .contador").textContent, new RegExp(`Passo 2 de ${total}`));
    ui.clicar(ui.botao("◀ Anterior"));
    assert.match(ui.secao.querySelector(".semantico-passos .contador").textContent, /Passo 1 de/);
    ui.clicar(ui.botao("▶ Reproduzir"));
    ui.relogio.avancar(total + 5);
    assert.strictEqual(ui.secao.querySelector(".semantico-passos .contador").textContent, `Passo ${total} de ${total}`);
    assert.match(ui.secao.querySelector(".passo-atual").textContent, /Fim/);
    assert.ok(ui.botao("Próximo ▶").disabled);
  });
});

describe("robustez e regressão da interface", () => {
  test("os exemplos válidos da interface mostram a tabela de símbolos sem erros semânticos", async () => {
    for (const exemplo of EXEMPLOS.filter((e) => !e.comErros && !e.comErrosSemanticos)) {
      const ui = await analisar(exemplo.codigo);
      assert.notStrictEqual(ui.secao.dataset.semantico, "erros", exemplo.id);
      assert.ok(ui.secao.querySelectorAll("tr.linha-simbolo").length >= 1, exemplo.id);
    }
  });

  test("os exemplos com erro semântico mostram os diagnósticos", async () => {
    for (const exemplo of EXEMPLOS.filter((e) => e.comErrosSemanticos)) {
      const ui = await analisar(exemplo.codigo);
      assert.strictEqual(ui.secao.dataset.semantico, "erros", exemplo.id);
    }
  });

  test("programa grande: tabela completa, sem passo a passo, sem quebrar a interface", async () => {
    const codigo = `int main() {\n${Array.from({ length: 150 }, (_, k) => `    int v${k} = ${k};`).join("\n")}\n    return v0;\n}`;
    const ui = await analisar(codigo);
    assert.strictEqual(ui.secao.querySelectorAll("tr.linha-simbolo").length, 151);
    assert.match(ui.secao.querySelector(".semantico-passos").textContent, /programas pequenos/);
  });

  test("texto vindo do servidor nunca é interpretado como HTML", async () => {
    const ui = await analisar("int main() {\n    int a;\n    b_img_onerror = 1;\n    return 0;\n}");
    assert.strictEqual(ui.secao.querySelectorAll("img, script").length, 0);
  });

  test("tabela de tokens e AST continuam sendo exibidas", async () => {
    const ui = await analisar(VALIDO);
    assert.ok(ui.documento.querySelectorAll("#analise-lexica tbody tr").length > 0);
    assert.ok(ui.sintatica.querySelectorAll(".no-rotulo").length > 0);
  });

  test("uma nova análise substitui a seção semântica anterior", async () => {
    const ui = await analisar(COM_ERRO);
    const campo = ui.documento.getElementById("codigo");
    campo.value = VALIDO;
    ui.documento.getElementById("analisar").click();
    await aguardar();
    assert.strictEqual(ui.secao.dataset.semantico, "ok");
    assert.strictEqual(ui.secao.querySelectorAll(".diagnostico").length, 0);
  });
});
