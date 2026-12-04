// Testes de interface da análise sintática (etapa 4), no index.html real (jsdom),
// com as respostas geradas pelo processamento real do backend.
import { test, describe } from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { JSDOM } from "jsdom";
import { iniciar } from "../public/js/interface.js";
import { EXEMPLOS } from "../public/js/exemplos.js";
import { rotuloDoNo, contarNos, arvoreEmTexto } from "../public/js/sintatico.js";
import { buscarGramatica } from "../public/js/api.js";

const HTML = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const require = createRequire(import.meta.url);
const { processarCodigo } = require("../../backend/src/processamento.js");
const { descreverGramatica } = require("../../backend/src/parser.js");

const aguardar = () => new Promise((ok) => setTimeout(ok, 0));

// Relógio falso: a reprodução automática avança quando o teste manda
function relogioFalso() {
  const relogio = {
    tarefa: null,
    periodo: null,
    setInterval(funcao, periodo) {
      relogio.tarefa = funcao;
      relogio.periodo = periodo;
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

async function analisar(codigo, { gramatica = async () => descreverGramatica(), relogio = relogioFalso() } = {}) {
  const dom = new JSDOM(HTML);
  const documento = dom.window.document;
  const enviar = async (texto) => {
    const { mensagem, ...resultado } = processarCodigo(texto);
    return { tipo: "sucesso", mensagem, resultado };
  };
  const app = iniciar({ documento, enviar, verificar: async () => true, gramatica, exemploInicial: "", relogio });
  const campo = documento.getElementById("codigo");
  campo.value = codigo;
  campo.dispatchEvent(new dom.window.Event("input"));
  documento.getElementById("analisar").click();
  await aguardar();
  const secao = documento.getElementById("analise-sintatica");
  const clicar = (elemento) => elemento.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  return {
    dom, documento, app, secao, clicar, relogio,
    controle: (nome) => secao.querySelector(`.controles-sintaticos button[aria-label="${nome}"]`),
    posicao: () => secao.querySelector(".posicao-sintatica").textContent,
    tecla: (key) => secao.querySelector(".visor-sintatico").dispatchEvent(new dom.window.KeyboardEvent("keydown", { key, bubbles: true })),
    // Árvore de derivação como texto: um nó por linha, com dois espaços por nível
    derivacao: () => {
      const linhas = [];
      (function percorrer(lista, nivel) {
        for (const li of lista.children) {
          const rotulo = [...li.childNodes].filter((n) => n.nodeName !== "UL").map((n) => n.textContent).join("").trim();
          linhas.push(`${"  ".repeat(nivel)}${rotulo}`);
          const sub = [...li.children].find((e) => e.tagName === "UL");
          if (sub) percorrer(sub, nivel + 1);
        }
      })(secao.querySelector(".arvore-derivacao > ul"), 0);
      return linhas;
    },
    trocarTecnica: (valor) => {
      const tecnica = documento.getElementById("tecnica-sintatica");
      tecnica.value = valor;
      tecnica.dispatchEvent(new dom.window.Event("change"));
    },
    resultado: documento.getElementById("resultado"),
    rotulos: () => [...secao.querySelectorAll(".no-rotulo .no-texto")].map((e) => e.textContent),
    visiveis: () => [...secao.querySelectorAll(".no-rotulo")].filter((b) => !b.closest("ul[hidden]")).map((b) => b.querySelector(".no-texto").textContent),
    no: (texto) => [...secao.querySelectorAll(".no-rotulo")].find((b) => b.querySelector(".no-texto").textContent === texto),
    trecho: () => secao.querySelector("mark.trecho")?.textContent ?? null,
    botao: (texto) => [...secao.querySelectorAll("button")].find((b) => b.textContent === texto),
  };
}

const PROGRAMA = "int main() {\n    int resultado = 10 + 5 * 2;\n    return 0;\n}";

describe("funções puras da árvore", () => {
  const { ast } = processarCodigo(PROGRAMA).sintatico;

  test("rótulos identificam tipo e valor de cada nó", () => {
    const declaracao = ast.filhos[0].filhos[0];
    assert.strictEqual(rotuloDoNo(ast), "Programa");
    assert.strictEqual(rotuloDoNo(declaracao), "Declaração: int resultado");
    assert.strictEqual(rotuloDoNo(declaracao.filhos[0]), "Operação: + (adição)");
    assert.strictEqual(rotuloDoNo(declaracao.filhos[0].filhos[0]), "Literal int: 10");
    assert.strictEqual(contarNos(ast), 10);
  });

  test("a versão em texto mostra a multiplicação abaixo da adição", () => {
    assert.strictEqual(arvoreEmTexto(ast), [
      "Programa",
      "└── Bloco",
      "    ├── Declaração: int resultado",
      "    │   └── Operação: + (adição)",
      "    │       ├── Literal int: 10",
      "    │       └── Operação: * (multiplicação)",
      "    │           ├── Literal int: 5",
      "    │           └── Literal int: 2",
      "    └── Retorno (return)",
      "        └── Literal int: 0",
    ].join("\n"));
  });
});

describe("árvore na tela (código válido)", () => {
  test("antes de analisar, a seção fica escondida; depois, mostra a AST", async () => {
    const dom = new JSDOM(HTML);
    assert.strictEqual(dom.window.document.getElementById("analise-sintatica").hidden, true);
    const ui = await analisar(PROGRAMA);
    assert.strictEqual(ui.secao.hidden, false);
    assert.strictEqual(ui.secao.dataset.sintatico, "ok");
    assert.strictEqual(ui.secao.querySelector(".aviso-titulo").textContent, "Análise sintática concluída");
    assert.match(ui.secao.textContent, /10 nós/);
    assert.match(ui.secao.textContent, /LL\(1\).*SLR\(1\).*mesma AST/);
    assert.strictEqual(ui.secao.querySelector(".arvore-ast").getAttribute("role"), "tree");
    assert.strictEqual(ui.rotulos().length, 10);
    assert.strictEqual(ui.secao.querySelector(".erros-sintaticos"), null);
  });

  test("a árvore abre até o segundo nível, e os botões expandem e recolhem", async () => {
    const ui = await analisar(PROGRAMA);
    assert.deepStrictEqual(ui.visiveis(), ["Programa", "Bloco", "Declaração: int resultado", "Retorno (return)"]);
    ui.clicar(ui.botao("Expandir tudo"));
    assert.strictEqual(ui.visiveis().length, 10);
    ui.clicar(ui.botao("Recolher tudo"));
    assert.deepStrictEqual(ui.visiveis(), ["Programa", "Bloco"]);
    const alternar = ui.no("Bloco").parentElement.querySelector(".alternar");
    assert.strictEqual(alternar.getAttribute("aria-label"), "Expandir Bloco");
    ui.clicar(alternar);
    assert.strictEqual(ui.no("Bloco").closest("li").getAttribute("aria-expanded"), "true");
    assert.ok(ui.visiveis().includes("Retorno (return)"));
  });

  test("selecionar um nó destaca exatamente o trecho dele no código e mostra a regra", async () => {
    const ui = await analisar(PROGRAMA);
    assert.strictEqual(ui.trecho(), null);
    ui.clicar(ui.no("Operação: * (multiplicação)"));
    assert.strictEqual(ui.trecho(), "5 * 2");
    assert.strictEqual(ui.no("Operação: * (multiplicação)").getAttribute("aria-pressed"), "true");
    const detalhe = ui.secao.querySelector(".detalhe-no").textContent;
    assert.match(detalhe, /linha 2, colunas 26 a 30/);
    assert.match(detalhe, /termo = fator \{ \( "\*" \| "\/" \) fator \} ;/);
    ui.clicar(ui.no("Declaração: int resultado"));
    assert.strictEqual(ui.trecho(), "int resultado = 10 + 5 * 2;");
    assert.strictEqual(ui.secao.querySelectorAll(".no-ast.selecionado").length, 1);
    assert.strictEqual(ui.app.sintatica().selecionado().tipo, "Declaracao");
  });

  test("um nó de várias linhas é destacado em todas elas", async () => {
    const ui = await analisar("int main() {\n    while (i < 3) {\n        i = i + 1;\n    }\n    return 0;\n}");
    ui.clicar(ui.no("Enquanto (while)"));
    const marcas = [...ui.secao.querySelectorAll("mark.trecho")].map((m) => m.textContent);
    assert.deepStrictEqual(marcas, ["while (i < 3) {", "        i = i + 1;", "    }"]);
  });

  test("os filhos de if, while e operações têm o papel indicado", async () => {
    const ui = await analisar("int main() {\n    if (a > 0) { a = 1; } else { a = 2; }\n    return 0;\n}");
    ui.clicar(ui.botao("Expandir tudo"));
    const papeis = [...ui.secao.querySelectorAll(".no-papel")].map((e) => e.textContent.trim());
    assert.deepStrictEqual(papeis.slice(0, 5), ["condição:", "esquerda:", "direita:", "então:", "senão:"]);
  });

  test("a categoria do nó aparece escrita, não só pela cor", async () => {
    const ui = await analisar(PROGRAMA);
    const categorias = [...ui.secao.querySelectorAll(".no-categoria")].map((e) => e.textContent.trim());
    assert.deepStrictEqual([...new Set(categorias)], ["[estrutura]", "[declaração]", "[expressão]", "[comando]"]);
  });

  test("o filtro destaca os nós do tipo escolhido e abre o caminho até eles", async () => {
    const ui = await analisar(PROGRAMA);
    const filtro = ui.documento.getElementById("filtro-ast");
    assert.ok([...filtro.options].some((o) => o.textContent === "Literal (4)"));
    filtro.value = "Literal";
    filtro.dispatchEvent(new ui.dom.window.Event("change"));
    assert.strictEqual(ui.secao.querySelectorAll(".no-ast.filtrado").length, 4);
    assert.strictEqual(ui.visiveis().length, 10);
  });

  test("exportar mostra a AST em JSON, igual à devolvida pelo backend", async () => {
    const ui = await analisar(PROGRAMA);
    const area = ui.secao.querySelector(".json-ast");
    assert.strictEqual(area.hidden, true);
    ui.clicar(ui.botao("Exportar AST (JSON)"));
    assert.strictEqual(area.hidden, false);
    assert.deepStrictEqual(JSON.parse(area.value), processarCodigo(PROGRAMA).sintatico.ast);
  });

  test("a árvore também é oferecida como texto", async () => {
    const ui = await analisar(PROGRAMA);
    assert.match(ui.secao.querySelector(".arvore-texto").textContent, /└── Operação: \* \(multiplicação\)/);
  });

  test("consistência: toda folha da árvore corresponde a um token da tabela, na mesma posição", async () => {
    const ui = await analisar(PROGRAMA);
    const linhasDaTabela = [...ui.documento.querySelectorAll("#analise-lexica table tbody tr")].map((tr) => [...tr.cells].map((c) => c.textContent));
    ui.clicar(ui.botao("Expandir tudo"));
    for (const texto of ["Literal int: 10", "Literal int: 5", "Literal int: 2", "Literal int: 0"]) {
      ui.clicar(ui.no(texto));
      const no = ui.app.sintatica().selecionado();
      assert.strictEqual(ui.trecho(), no.atributos.valor);
      assert.ok(linhasDaTabela.some((c) => c.includes(no.atributos.valor) && c.includes(String(no.linha)) && c.includes(String(no.coluna))), texto);
    }
  });
});

describe("erros sintáticos na tela", () => {
  const COM_ERRO = "int main() {\n    int x;\n    if (x > ) {\n        x = x + 1\n    }\n    return 0;\n}";

  test("erros aparecem num painel próprio, com encontrado, esperado, regra e dica", async () => {
    const ui = await analisar(COM_ERRO);
    assert.strictEqual(ui.secao.dataset.sintatico, "erros");
    assert.strictEqual(ui.secao.querySelector(".aviso-titulo").textContent, "Erros sintáticos encontrados");
    assert.strictEqual(ui.secao.querySelector(".erros-sintaticos h3").textContent, "Erros sintáticos (2)");
    const itens = [...ui.secao.querySelectorAll(".erros-sintaticos li")];
    assert.strictEqual(itens.length, 2);
    assert.match(itens[0].querySelector(".erro-mensagem").textContent, /^Erro sintático na linha 3, coluna 13: .*esperava identificador, constante ou '\('/);
    assert.deepStrictEqual([...itens[0].querySelectorAll("dt")].map((d) => d.textContent), ["Encontrado", "Esperado", "Regra da gramática"]);
    assert.match(itens[0].querySelector(".erro-dica").textContent, /^Dica: Falta um operando/);
    assert.strictEqual(ui.secao.querySelector(".arvore-ast"), null, "sem AST quando há erro");
  });

  test("“Ver no código” destaca o token do erro", async () => {
    const ui = await analisar(COM_ERRO);
    const [primeiro, segundo] = [...ui.secao.querySelectorAll(".erros-sintaticos button.link")];
    ui.clicar(primeiro);
    assert.strictEqual(ui.trecho(), ")");
    ui.clicar(segundo);
    assert.strictEqual(ui.trecho(), "}");
    assert.strictEqual(ui.secao.querySelector("mark.trecho").closest(".linha-codigo").querySelector(".numero-linha").textContent, "5");
  });

  test("erro no fim do código também é localizado", async () => {
    const ui = await analisar("int main() { return 0;");
    assert.match(ui.secao.querySelector(".erro-mensagem").textContent, /encontrou o fim do código/);
    ui.clicar(ui.secao.querySelector(".erros-sintaticos button.link"));
    assert.notStrictEqual(ui.secao.querySelector("mark.trecho"), null);
  });

  test("o resultado distingue o erro sintático do léxico", async () => {
    const ui = await analisar(COM_ERRO);
    assert.strictEqual(ui.resultado.dataset.lexico, "ok");
    assert.strictEqual(ui.resultado.dataset.sintatico, "erros");
    const titulos = [...ui.resultado.querySelectorAll(".aviso-titulo")].map((e) => e.textContent);
    // Etapa 5: a terceira caixa informa que a semântica não rodou por causa do erro sintático
    assert.deepStrictEqual(titulos, ["Análise léxica concluída", "Erros sintáticos encontrados", "Análise semântica não executada"]);
    assert.strictEqual(ui.resultado.querySelector(".erros-lexicos"), null);
    assert.strictEqual(ui.resultado.querySelector("a.link").getAttribute("href"), "#analise-sintatica");
  });

  test("com erro léxico, a tela avisa que o parser não foi executado e mantém os erros léxicos", async () => {
    const ui = await analisar(EXEMPLOS.find((e) => e.id === "com-erros").codigo);
    assert.strictEqual(ui.resultado.dataset.lexico, "erros");
    assert.strictEqual(ui.resultado.dataset.sintatico, "nao-executada");
    assert.notStrictEqual(ui.resultado.querySelector(".erros-lexicos"), null);
    assert.strictEqual(ui.secao.dataset.sintatico, "nao-executada");
    assert.match(ui.secao.textContent, /não foi executada: corrija o erro léxico primeiro/);
    assert.strictEqual(ui.secao.querySelector(".erros-sintaticos"), null);
    assert.strictEqual(ui.secao.querySelector(".arvore-ast"), null);
    assert.ok(ui.documento.querySelectorAll("#analise-lexica table tbody tr").length > 0, "a tabela de tokens continua na tela");
  });

  test("o texto vindo do código nunca vira HTML", async () => {
    const ui = await analisar("int main() { int <b>x</b>; }");
    assert.strictEqual(ui.secao.querySelector("b"), null);
    assert.strictEqual(ui.secao.querySelector(".codigo-sintatico b"), null);
  });

  test("uma nova análise substitui a anterior; entrada inválida esconde a seção", async () => {
    const ui = await analisar(COM_ERRO);
    const campo = ui.documento.getElementById("codigo");
    campo.value = PROGRAMA;
    ui.documento.getElementById("analisar").click();
    await aguardar();
    assert.strictEqual(ui.secao.dataset.sintatico, "ok");
    assert.strictEqual(ui.secao.querySelectorAll("h2").length, 1);
    campo.value = "";
    ui.documento.getElementById("analisar").click();
    await aguardar();
    assert.strictEqual(ui.secao.hidden, true);
    assert.strictEqual(ui.secao.children.length, 0);
  });
});

describe("passo a passo e tabelas", () => {
  test("mostra os passos da LL(1) e troca para a SLR(1)", async () => {
    const ui = await analisar("int main() { return 0; }");
    const linhas = () => [...ui.secao.querySelectorAll(".sintatico-passos tbody tr")].map((tr) => [...tr.cells].map((c) => c.textContent));
    assert.deepStrictEqual(linhas()[0], ["1", "Programa $", "int main ( ) { return …", "Expande Programa → int main ( ) Bloco"]);
    assert.strictEqual(linhas().at(-1)[3], "Aceita: a entrada pertence à linguagem");
    const total = linhas().length;
    const tecnica = ui.documento.getElementById("tecnica-sintatica");
    tecnica.value = "slr1";
    tecnica.dispatchEvent(new ui.dom.window.Event("change"));
    assert.match(linhas()[0][3], /^Empilha 'int'/);
    assert.notStrictEqual(linhas().length, total);
    assert.match(ui.secao.querySelector(".sintatico-passos .descricao").textContent, /ascendente/);
    assert.match(ui.secao.querySelector(".contagem-passos").textContent, /^\d+ passos$/);
  });

  test("com erro, o passo do erro fica marcado", async () => {
    const ui = await analisar("int main() { x = ; }");
    const erros = [...ui.secao.querySelectorAll("tr.passo-erro td:last-child")].map((c) => c.textContent);
    assert.ok(erros.length >= 1);
    assert.match(erros[0], /^Erro: Expressao não aceita ';'/);
  });

  test("programa grande: a árvore aparece, e o passo a passo é substituído por um aviso", async () => {
    const ui = await analisar(`int main() {\n${"    x = x + 1;\n".repeat(120)}    return 0;\n}`);
    assert.strictEqual(ui.secao.dataset.sintatico, "ok");
    assert.strictEqual(ui.secao.querySelector(".sintatico-passos table"), null);
    assert.match(ui.secao.querySelector(".sintatico-passos .aviso-nota").textContent, /até 400 tokens/);
  });

  test("a gramática e as tabelas são carregadas só quando o quadro é aberto", async () => {
    let chamadas = 0;
    const ui = await analisar(PROGRAMA, { gramatica: async () => (chamadas += 1, descreverGramatica()) });
    const quadro = ui.secao.querySelector("details.gramatica");
    assert.strictEqual(chamadas, 0);
    quadro.open = true;
    quadro.dispatchEvent(new ui.dom.window.Event("toggle"));
    await aguardar();
    assert.strictEqual(chamadas, 1);
    assert.match(quadro.textContent, /programa = "int" "main" "\(" "\)" bloco ;/);
    assert.deepStrictEqual([...quadro.querySelectorAll("h4")].map((h) => h.textContent).slice(0, 3), ["Gramática (EBNF)", "Conjuntos FIRST e FOLLOW (gramática LL(1))", "Tabela LL(1)"]);
    assert.strictEqual(quadro.querySelectorAll("table").length, 3);
    quadro.dispatchEvent(new ui.dom.window.Event("toggle"));
    await aguardar();
    assert.strictEqual(chamadas, 1);
  });

  test("falha ao carregar a gramática mostra aviso e permite tentar de novo", async () => {
    const ui = await analisar(PROGRAMA, { gramatica: async () => null });
    const quadro = ui.secao.querySelector("details.gramatica");
    quadro.open = true;
    quadro.dispatchEvent(new ui.dom.window.Event("toggle"));
    await aguardar();
    assert.match(quadro.textContent, /Não foi possível carregar a gramática/);
  });
});

describe("controles do passo a passo e árvore de derivação", () => {
  const MINIMO = "int main() { return 0; }";
  const AVANCAR = "Avançar um passo na análise sintática";
  const RECUAR = "Recuar um passo na análise sintática";
  const COMECO = "Voltar ao começo da análise sintática";
  const FIM = "Ir ao fim da análise sintática";
  const REPRODUZIR = "Avanço automático da análise sintática";

  test("começa no fim, com a árvore de derivação completa e todos os tokens como folhas", async () => {
    const ui = await analisar(MINIMO);
    const total = ui.secao.querySelectorAll(".sintatico-passos tbody tr").length;
    assert.strictEqual(ui.posicao(), `Passo ${total} de ${total}`);
    assert.strictEqual(ui.controle(AVANCAR).disabled, true);
    assert.strictEqual(ui.controle(RECUAR).disabled, false);
    const folhas = [...ui.secao.querySelectorAll(".arvore-derivacao .simbolo.terminal")].map((e) => e.textContent);
    assert.deepStrictEqual(folhas, ["int", "main", "(", ")", "{", "return", "inteiro", ";", "}"]);
    assert.strictEqual(ui.secao.querySelector(".arvore-derivacao .pendente-derivacao"), null);
    assert.match(ui.derivacao().join("\n"), /inteiro “0”/);
    assert.match(ui.secao.querySelector(".passo-atual").textContent, /Aceita: a entrada pertence à linguagem/);
  });

  test("LL(1): a árvore cresce da raiz para as folhas, um passo de cada vez", async () => {
    const ui = await analisar(MINIMO);
    ui.clicar(ui.controle(COMECO));
    assert.match(ui.posicao(), /^Passo 0 de /);
    assert.deepStrictEqual(ui.derivacao(), ["Programa (a expandir)"]);
    assert.strictEqual(ui.controle(RECUAR).disabled, true);
    assert.match(ui.secao.querySelector(".passo-atual").textContent, /Nenhum passo foi aplicado.*Pilha agoraPrograma \$/);

    ui.clicar(ui.controle(AVANCAR)); // Expande Programa → int main ( ) Bloco
    assert.deepStrictEqual(ui.derivacao(), [
      "Programa ← neste passo",
      "  int (aguardando o token) ← neste passo",
      "  main (aguardando o token) ← neste passo",
      "  ( (aguardando o token) ← neste passo",
      "  ) (aguardando o token) ← neste passo",
      "  Bloco (a expandir) ← neste passo",
    ]);
    assert.match(ui.secao.querySelector(".acao-atual").textContent, /^Expande Programa → int main \( \) Bloco$/);

    ui.clicar(ui.controle(AVANCAR)); // Casa 'int'
    assert.strictEqual(ui.derivacao()[1], "  int ← neste passo");
    assert.strictEqual(ui.derivacao()[2], "  main (aguardando o token)");
    assert.strictEqual(ui.secao.querySelectorAll(".no-derivacao.recente").length, 1);
    const atual = ui.secao.querySelector("tr.passo-atual-linha");
    assert.deepStrictEqual([atual.cells[0].textContent, atual.getAttribute("aria-current")], ["2", "step"]);
    assert.strictEqual(ui.secao.querySelectorAll("tr.passo-futuro").length, ui.secao.querySelectorAll(".sintatico-passos tbody tr").length - 2);
  });

  test("LL(1): um não terminal que some aparece como ε", async () => {
    const ui = await analisar(MINIMO);
    assert.ok(ui.derivacao().some((l) => l.trim() === "ε (vazio)"));
    assert.ok(ui.derivacao().some((l) => l.trim() === "Termo'"), "a árvore concreta mostra os não terminais auxiliares");
  });

  test("SLR(1): a árvore cresce das folhas para a raiz; antes da redução os pedaços ficam soltos", async () => {
    const ui = await analisar(MINIMO);
    ui.trocarTecnica("slr1");
    ui.clicar(ui.controle(COMECO));
    assert.deepStrictEqual(ui.derivacao(), ["(nada reconhecido ainda)"]);
    ui.clicar(ui.controle(AVANCAR));
    assert.deepStrictEqual(ui.derivacao(), ["int ← neste passo"]);
    for (let k = 0; k < 4; k += 1) ui.clicar(ui.controle(AVANCAR));
    assert.deepStrictEqual(ui.derivacao().map((l) => l.replace(" ← neste passo", "")), ["int", "main", "(", ")", "{"]);
    ui.clicar(ui.controle(FIM));
    assert.strictEqual(ui.derivacao()[0], "Programa");
    assert.ok(ui.derivacao().includes("  Bloco"));
    assert.strictEqual(ui.secao.querySelector(".arvore-derivacao .pendente-derivacao"), null);
    assert.match(ui.secao.querySelector(".visor-sintatico .descricao").textContent, /gramática SLR\(1\)/);
  });

  test("teclado: setas, Home e End movem o passo", async () => {
    const ui = await analisar(MINIMO);
    ui.tecla("Home");
    assert.match(ui.posicao(), /^Passo 0 de /);
    ui.tecla("ArrowRight");
    ui.tecla("ArrowRight");
    assert.match(ui.posicao(), /^Passo 2 de /);
    ui.tecla("ArrowLeft");
    assert.match(ui.posicao(), /^Passo 1 de /);
    ui.tecla("End");
    assert.strictEqual(ui.controle(AVANCAR).disabled, true);
  });

  test("clicar numa linha da tabela leva àquele passo", async () => {
    const ui = await analisar(MINIMO);
    ui.clicar(ui.secao.querySelectorAll(".sintatico-passos tbody tr")[4]);
    assert.match(ui.posicao(), /^Passo 5 de /);
  });

  test("reprodução automática: recomeça do início, avança sozinha, pausa no fim e com ação manual", async () => {
    const ui = await analisar(MINIMO);
    const total = ui.secao.querySelectorAll(".sintatico-passos tbody tr").length;
    const reproduzir = ui.controle(REPRODUZIR);
    ui.clicar(reproduzir);
    assert.deepStrictEqual([reproduzir.textContent, reproduzir.getAttribute("aria-pressed"), ui.relogio.periodo], ["⏸ Pausar", "true", 900]);
    assert.match(ui.posicao(), /^Passo 0 de /);
    ui.relogio.avancar(3);
    assert.match(ui.posicao(), /^Passo 3 de /);
    ui.clicar(ui.controle(RECUAR)); // ação manual pausa
    assert.strictEqual(reproduzir.textContent, "▶ Reproduzir");
    assert.strictEqual(ui.relogio.tarefa, null);
    assert.match(ui.posicao(), /^Passo 2 de /);
    ui.clicar(reproduzir);
    ui.relogio.avancar(total + 5);
    assert.strictEqual(ui.posicao(), `Passo ${total} de ${total}`);
    assert.strictEqual(reproduzir.getAttribute("aria-pressed"), "false");
  });

  test("trocar de técnica ou analisar de novo interrompe a reprodução", async () => {
    const ui = await analisar(MINIMO);
    ui.clicar(ui.controle(REPRODUZIR));
    ui.trocarTecnica("slr1");
    assert.strictEqual(ui.relogio.tarefa, null);
    ui.clicar(ui.controle(REPRODUZIR));
    assert.notStrictEqual(ui.relogio.tarefa, null);
    ui.documento.getElementById("analisar").click();
    await aguardar();
    assert.strictEqual(ui.relogio.tarefa, null);
  });

  test("com erro sintático, os controles funcionam e a árvore de derivação é substituída por um aviso", async () => {
    const ui = await analisar("int main() { x = ; }");
    assert.strictEqual(ui.secao.querySelector(".arvore-derivacao > ul"), null);
    assert.match(ui.secao.querySelector(".visor-sintatico .descricao").textContent, /só é mostrada para programas sem erro sintático/);
    ui.clicar(ui.controle(COMECO));
    ui.clicar(ui.controle(AVANCAR));
    assert.match(ui.posicao(), /^Passo 1 de /);
  });

  test("os controles sintáticos têm nomes diferentes dos do scanner", async () => {
    const ui = await analisar(MINIMO);
    const nomes = [...ui.documento.querySelectorAll("button[aria-label]")].map((b) => b.getAttribute("aria-label"));
    assert.strictEqual(new Set(nomes).size, nomes.length);
  });
});

describe("buscarGramatica", () => {
  test("devolve o corpo quando a resposta é válida e null nos demais casos", async () => {
    const g = descreverGramatica();
    assert.deepStrictEqual(await buscarGramatica({ fetch: async () => ({ ok: true, json: async () => g }) }), g);
    assert.strictEqual(await buscarGramatica({ fetch: async () => ({ ok: false, json: async () => ({}) }) }), null);
    assert.strictEqual(await buscarGramatica({ fetch: async () => ({ ok: true, json: async () => ({ ebnf: "x" }) }) }), null);
    assert.strictEqual(await buscarGramatica({ fetch: async () => { throw new Error("rede"); } }), null);
  });
});

describe("exemplos da interface", () => {
  test("os cinco exemplos válidos passam pela análise sintática e geram AST igual nas duas técnicas", () => {
    for (const exemplo of EXEMPLOS.filter((e) => !e.comErros)) {
      const { sintatico } = processarCodigo(exemplo.codigo);
      assert.strictEqual(sintatico.sucesso, true, exemplo.titulo);
      assert.strictEqual(sintatico.slr1.mesmaAst, true, exemplo.titulo);
    }
  });

  test("CT-V12: o exemplo do laço tem as construções esperadas na AST", () => {
    const { ast } = processarCodigo(EXEMPLOS.find((e) => e.id === "laco").codigo).sintatico;
    const tipos = ast.filhos[0].filhos.map((no) => no.tipo);
    assert.deepStrictEqual(tipos, ["Declaracao", "Declaracao", "Declaracao", "Atribuicao", "Atribuicao", "Atribuicao", "Enquanto", "Se", "Retorno"]);
    assert.strictEqual(ast.filhos[0].filhos[7].atributos.temSenao, true);
  });

  test("CT-B09: em cada exemplo válido, toda folha da AST está na posição de um token de mesmo lexema", () => {
    for (const exemplo of EXEMPLOS.filter((e) => !e.comErros)) {
      const { tokens, sintatico } = processarCodigo(exemplo.codigo);
      let folhas = 0;
      (function percorrer(no) {
        if (no.tipo === "Identificador" || no.tipo === "Literal") {
          folhas += 1;
          const token = tokens.find((t) => t.linha === no.linha && t.coluna === no.coluna);
          assert.strictEqual(token?.lexema, no.atributos.nome ?? no.atributos.valor, exemplo.titulo);
        }
        no.filhos.forEach(percorrer);
      })(sintatico.ast);
      assert.ok(folhas > 0, exemplo.titulo);
    }
  });

  test("os dois exemplos com erros param na análise léxica", () => {
    for (const exemplo of EXEMPLOS.filter((e) => e.comErros)) assert.strictEqual(processarCodigo(exemplo.codigo).sintatico.executado, false, exemplo.titulo);
  });
});
