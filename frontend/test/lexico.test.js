// Testes da seção de análise léxica (lexico.js) num DOM simulado (jsdom), com
// respostas geradas pelo mesmo processamento do backend e um relógio falso.
import { test, describe } from "node:test";
import assert from "node:assert";
import { createRequire } from "node:module";
import { JSDOM } from "jsdom";
import { mostrarLexico, VELOCIDADES } from "../public/js/lexico.js";

const { processarCodigo } = createRequire(import.meta.url)("../../backend/src/processamento.js");

// Relógio falso: guarda o intervalo agendado e deixa o teste avançar o tempo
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
    tique(vezes = 1) {
      for (let k = 0; k < vezes && relogio.tarefa; k += 1) relogio.tarefa();
    },
  };
  return relogio;
}

function montar(codigo) {
  const dom = new JSDOM('<!doctype html><section id="destino" hidden></section>');
  const documento = dom.window.document;
  const destino = documento.getElementById("destino");
  const relogio = relogioFalso();
  const dados = processarCodigo(codigo);
  const controle = mostrarLexico({ documento, destino, dados, codigo, relogio });
  const botao = (inicio) => [...destino.querySelectorAll(".controles button")].find((b) => b.textContent.includes(inicio));
  const tecla = (alvo, key) => alvo.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key, bubbles: true }));
  return {
    dom,
    destino,
    relogio,
    dados,
    controle,
    tecla,
    visor: destino.querySelector(".visor"),
    atual: () => destino.querySelector(".fonte .tk.atual")?.textContent,
    contador: () => destino.querySelector(".contador").textContent,
    explicacao: () => destino.querySelector(".explicacao").textContent,
    linhaAtual: () => destino.querySelector("tbody tr.atual"),
    inicio: botao("Início"),
    anterior: botao("Anterior"),
    reproduzir: botao("Reproduzir"),
    proximo: botao("Próximo"),
    fim: botao("Fim"),
    velocidade: destino.querySelector(".controles select"),
  };
}

const PROGRAMA = "int x; // nota\nx = 10 @ 2;";

describe("estrutura", () => {
  test("a seção aparece com título, visor, explicação, tabela, contagem e sequência", () => {
    const ui = montar(PROGRAMA);
    assert.strictEqual(ui.destino.hidden, false);
    assert.strictEqual(ui.destino.querySelector("h2").textContent, "Análise léxica do código enviado");
    for (const seletor of [".controles", ".visor .numeros", ".visor .fonte", ".explicacao", "table", ".legenda-categorias", ".fluxo-tokens"]) {
      assert.ok(ui.destino.querySelector(seletor), seletor);
    }
  });

  test("o visor reproduz o código enviado, com um span por token, erro e comentário", () => {
    const ui = montar(PROGRAMA);
    assert.strictEqual(ui.destino.querySelector(".fonte").textContent, PROGRAMA);
    const spans = [...ui.destino.querySelectorAll(".fonte .tk")];
    assert.deepStrictEqual(spans.map((s) => s.textContent), ["int", "x", ";", "// nota", "x", "=", "10", "@", "2", ";"]);
    assert.ok(spans[0].classList.contains("tk-reservada"));
    assert.ok(spans[3].classList.contains("tk-comentario"));
    assert.ok(spans[7].classList.contains("tk-erro"));
    assert.match(spans[1].title, /Identificador · linha 1, coluna 5/);
  });

  test("os números de linha acompanham o código", () => {
    assert.strictEqual(montar("a\nb\nc").destino.querySelector(".numeros").textContent, "1\n2\n3");
  });

  test("a tabela tem uma linha por token, com número, lexema, categoria, linha, coluna e descrição", () => {
    const ui = montar(PROGRAMA);
    const linhas = [...ui.destino.querySelectorAll("tbody tr")];
    assert.strictEqual(linhas.length, ui.dados.tokens.length);
    assert.deepStrictEqual(
      [...linhas[1].children].map((td) => td.textContent),
      ["2", "x", "Identificador", "1", "5", "identificador (nome escolhido pelo programador)"],
    );
    const cabecalho = [...ui.destino.querySelectorAll("thead th")].map((th) => th.textContent);
    assert.deepStrictEqual(cabecalho, ["#", "Lexema", "Categoria", "Linha", "Coluna", "Descrição"]);
    assert.match(ui.destino.querySelector(".tabela-tokens h3").textContent, /\(8\)/);
  });

  test("a contagem por categoria mostra todas as categorias, comentários e erros", () => {
    const ui = montar(PROGRAMA);
    const contagem = Object.fromEntries(
      [...ui.destino.querySelectorAll(".legenda-categorias li")].map((li) => [li.dataset.categoria, li.querySelector(".quantidade").textContent]),
    );
    assert.deepStrictEqual(contagem, {
      PALAVRA_RESERVADA: "1",
      IDENTIFICADOR: "2",
      LITERAL_INTEIRO: "2",
      LITERAL_REAL: "0",
      LITERAL_CARACTERE: "0",
      OPERADOR: "1",
      DELIMITADOR: "2",
      COMENTARIO: "1",
      ERRO_LEXICO: "1",
    });
  });

  test("a sequência de tokens usa a notação ⟨categoria, lexema⟩ e deixa de fora comentários e erros", () => {
    const ui = montar(PROGRAMA);
    const fluxo = [...ui.destino.querySelectorAll(".fluxo-tokens code")].map((c) => c.textContent);
    assert.deepStrictEqual(fluxo, ["⟨int⟩", "⟨id, x⟩", "⟨;⟩", "⟨id, x⟩", "⟨=⟩", "⟨num, 10⟩", "⟨num, 2⟩", "⟨;⟩"]);
  });

  test("a explicação e os controles têm rótulos acessíveis", () => {
    const ui = montar(PROGRAMA);
    assert.strictEqual(ui.destino.querySelector(".explicacao").getAttribute("aria-live"), "polite");
    assert.strictEqual(ui.destino.querySelector(".controles").getAttribute("role"), "group");
    assert.strictEqual(ui.visor.tabIndex, 0);
    assert.match(ui.visor.getAttribute("aria-label"), /setas/);
    assert.strictEqual(ui.reproduzir.getAttribute("aria-pressed"), "false");
    for (const tr of ui.destino.querySelectorAll("tbody tr")) assert.strictEqual(tr.tabIndex, 0);
  });
});

describe("passo a passo", () => {
  test("abre no fim, com todo o código lido e um resumo", () => {
    const ui = montar(PROGRAMA);
    assert.strictEqual(ui.controle.posicao(), ui.controle.total + 1);
    assert.strictEqual(ui.atual(), undefined);
    assert.strictEqual(ui.destino.querySelectorAll(".fonte .tk.lido").length, 10);
    assert.match(ui.contador(), /^Fim · 10 passos$/);
    assert.match(ui.explicacao(), /8 tokens, 1 erro léxico e 1 comentário ignorado/);
    assert.strictEqual(ui.proximo.disabled, true);
    assert.strictEqual(ui.fim.disabled, true);
  });

  test("Início volta para antes do primeiro caractere, com tudo pendente", () => {
    const ui = montar(PROGRAMA);
    ui.inicio.click();
    assert.strictEqual(ui.controle.posicao(), 0);
    assert.strictEqual(ui.contador(), "Início");
    assert.strictEqual(ui.destino.querySelectorAll(".fonte .tk.pendente").length, 10);
    assert.strictEqual(ui.inicio.disabled, true);
    assert.strictEqual(ui.anterior.disabled, true);
  });

  test("Próximo percorre os lexemas na ordem, marcando lidos, atual e pendentes", () => {
    const ui = montar(PROGRAMA);
    ui.inicio.click();
    const vistos = [];
    for (let k = 0; k < 10; k += 1) {
      ui.proximo.click();
      vistos.push(ui.atual());
    }
    assert.deepStrictEqual(vistos, ["int", "x", ";", "// nota", "x", "=", "10", "@", "2", ";"]);
    ui.inicio.click();
    ui.proximo.click();
    ui.proximo.click();
    assert.strictEqual(ui.contador(), "Passo 2 de 10");
    assert.strictEqual(ui.destino.querySelectorAll(".fonte .tk.lido").length, 1);
    assert.strictEqual(ui.destino.querySelectorAll(".fonte .tk.pendente").length, 8);
  });

  test("a explicação do passo traz categoria, posição, caracteres lidos e o motivo da parada", () => {
    const ui = montar(PROGRAMA);
    ui.controle.irPara(2);
    const texto = ui.explicacao();
    assert.match(texto, /Identificador/);
    assert.match(texto, /Linha 1, coluna 5/);
    assert.match(texto, /parou antes de ';'/);
    assert.deepStrictEqual([...ui.destino.querySelectorAll(".leitura kbd")].map((k) => k.textContent), ["x"]);
  });

  test("passo de erro mostra a mensagem e a dica do backend", () => {
    const ui = montar(PROGRAMA);
    ui.controle.irPara(8);
    assert.strictEqual(ui.atual(), "@");
    assert.match(ui.explicacao(), /caractere não reconhecido '@'/);
    assert.match(ui.explicacao(), /Dica:/);
  });

  test("Anterior volta e Fim retorna ao resumo", () => {
    const ui = montar(PROGRAMA);
    ui.controle.irPara(3);
    ui.anterior.click();
    assert.strictEqual(ui.atual(), "x");
    ui.fim.click();
    assert.strictEqual(ui.controle.posicao(), 11);
  });

  test("a posição nunca sai dos limites", () => {
    const ui = montar(PROGRAMA);
    ui.controle.irPara(-5);
    assert.strictEqual(ui.controle.posicao(), 0);
    ui.controle.irPara(999);
    assert.strictEqual(ui.controle.posicao(), 11);
  });

  test("o passo atual destaca a linha correspondente da tabela, e vice-versa", () => {
    const ui = montar(PROGRAMA);
    ui.controle.irPara(5); // segundo "x", token de número 4
    assert.strictEqual(ui.linhaAtual().firstChild.textContent, "4");
    assert.strictEqual(ui.linhaAtual().getAttribute("aria-current"), "true");
    const linhaDoDez = [...ui.destino.querySelectorAll("tbody tr")].find((tr) => tr.children[1].textContent === "10");
    linhaDoDez.click();
    assert.strictEqual(ui.atual(), "10");
  });

  test("passos de erro e de comentário não destacam nenhuma linha da tabela", () => {
    const ui = montar(PROGRAMA);
    ui.controle.irPara(4); // comentário
    assert.strictEqual(ui.linhaAtual(), null);
  });

  test("clicar num token do código leva até ele", () => {
    const ui = montar(PROGRAMA);
    ui.destino.querySelectorAll(".fonte .tk")[6].click();
    assert.strictEqual(ui.atual(), "10");
    assert.strictEqual(ui.controle.posicao(), 7);
  });

  test("teclado no visor: setas, Home e End", () => {
    const ui = montar(PROGRAMA);
    ui.tecla(ui.visor, "Home");
    assert.strictEqual(ui.controle.posicao(), 0);
    ui.tecla(ui.visor, "ArrowRight");
    ui.tecla(ui.visor, "ArrowRight");
    assert.strictEqual(ui.atual(), "x");
    ui.tecla(ui.visor, "ArrowLeft");
    assert.strictEqual(ui.atual(), "int");
    ui.tecla(ui.visor, "End");
    assert.strictEqual(ui.controle.posicao(), 11);
  });

  test("Enter numa linha da tabela leva até o token", () => {
    const ui = montar(PROGRAMA);
    ui.tecla(ui.destino.querySelectorAll("tbody tr")[2], "Enter");
    assert.strictEqual(ui.atual(), ";");
  });

  test("mostrarPasso (usado por “Ver no código”) vai ao passo indicado", () => {
    const ui = montar(PROGRAMA);
    ui.controle.mostrarPasso(8);
    assert.strictEqual(ui.atual(), "@");
  });
});

describe("reprodução automática", () => {
  test("Reproduzir começa do início quando está no fim e avança a cada intervalo", () => {
    const ui = montar(PROGRAMA);
    ui.reproduzir.click();
    assert.strictEqual(ui.controle.reproduzindo(), true);
    assert.strictEqual(ui.controle.posicao(), 0);
    assert.strictEqual(ui.relogio.periodo, VELOCIDADES.normal);
    assert.match(ui.reproduzir.textContent, /Pausar/);
    assert.strictEqual(ui.reproduzir.getAttribute("aria-pressed"), "true");
    ui.relogio.tique(3);
    assert.strictEqual(ui.atual(), ";");
  });

  test("para sozinha no fim", () => {
    const ui = montar(PROGRAMA);
    ui.reproduzir.click();
    ui.relogio.tique(20);
    assert.strictEqual(ui.controle.posicao(), 11);
    assert.strictEqual(ui.controle.reproduzindo(), false);
    assert.match(ui.reproduzir.textContent, /Reproduzir/);
  });

  test("Pausar interrompe; qualquer ação manual também", () => {
    const ui = montar(PROGRAMA);
    ui.reproduzir.click();
    ui.relogio.tique(2);
    ui.reproduzir.click();
    assert.strictEqual(ui.controle.reproduzindo(), false);
    ui.reproduzir.click();
    ui.proximo.click();
    assert.strictEqual(ui.controle.reproduzindo(), false);
    ui.reproduzir.click();
    ui.tecla(ui.visor, "ArrowLeft");
    assert.strictEqual(ui.controle.reproduzindo(), false);
  });

  test("mudar a velocidade durante a reprodução troca o intervalo", () => {
    const ui = montar(PROGRAMA);
    ui.reproduzir.click();
    ui.velocidade.value = "rapida";
    ui.velocidade.dispatchEvent(new ui.dom.window.Event("change"));
    assert.strictEqual(ui.relogio.periodo, VELOCIDADES.rapida);
    assert.strictEqual(ui.controle.reproduzindo(), true);
  });

  test("encerrar para a reprodução e esconde a seção", () => {
    const ui = montar(PROGRAMA);
    ui.reproduzir.click();
    ui.controle.encerrar();
    assert.strictEqual(ui.relogio.tarefa, null);
    assert.strictEqual(ui.destino.hidden, true);
    assert.strictEqual(ui.destino.children.length, 0);
  });
});

describe("casos de borda", () => {
  test("código só com comentário: nenhum token, um passo", () => {
    const ui = montar("// só isto");
    assert.strictEqual(ui.controle.total, 1);
    assert.ok(ui.destino.querySelector(".tabela-tokens .vazio"));
    assert.strictEqual(ui.destino.querySelector(".fluxo-tokens").textContent, "");
  });

  test("comentário não fechado ocupa o resto do código no visor", () => {
    const ui = montar("x = 1;\n/* aberto\nint y;");
    const erro = ui.destino.querySelector(".fonte .tk-erro");
    assert.strictEqual(erro.textContent, "/* aberto\nint y;");
  });

  test("CRLF, tabulação, acentos e emoji ficam alinhados com as posições do backend", () => {
    const codigo = "int x;\r\n\tx = 'a'; /* ç 🚀 */ x = 1;";
    const ui = montar(codigo);
    assert.strictEqual(ui.destino.querySelector(".fonte").textContent, codigo);
    const spans = [...ui.destino.querySelectorAll(".fonte .tk")].map((s) => s.textContent);
    assert.deepStrictEqual(spans, ["int", "x", ";", "x", "=", "'a'", ";", "/* ç 🚀 */", "x", "=", "1", ";"]);
  });

  test("conteúdo vindo do servidor nunca é interpretado como HTML", () => {
    const ui = montar("<b>x</b> = '<';");
    assert.strictEqual(ui.destino.querySelector("b"), null);
    assert.match(ui.destino.querySelector(".fonte").textContent, /<b>x<\/b>/);
  });
});

describe("caracteres lidos", () => {
  test("lexema curto aparece caractere a caractere; trecho longo, inteiro", () => {
    const ui = montar("soma // um comentário bem longo");
    ui.controle.irPara(1);
    assert.deepStrictEqual([...ui.destino.querySelectorAll(".leitura kbd")].map((k) => k.textContent), ["s", "o", "m", "a"]);
    ui.controle.irPara(2);
    assert.strictEqual(ui.destino.querySelectorAll(".leitura kbd").length, 0);
    assert.strictEqual(ui.destino.querySelector(".leitura code").textContent, "// um comentário bem longo");
  });
});
