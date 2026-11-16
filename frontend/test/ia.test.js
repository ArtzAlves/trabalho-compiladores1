// Testes de interface do assistente de IA (diferencial opcional), com a IA
// trocada por funções falsas: resposta, carregamento, falhas e dados enviados.
import { test, describe } from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { JSDOM } from "jsdom";
import { iniciar } from "../public/js/interface.js";
import { explicarComIA, MENSAGEM_IA_INDISPONIVEL } from "../public/js/api.js";

const HTML = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const { processarCodigo } = createRequire(import.meta.url)("../../backend/src/processamento.js");
const aguardar = () => new Promise((ok) => setTimeout(ok, 0));

const PROGRAMA = "int main() {\n    int resultado = 10 + 5 * 2;\n    return 0;\n}";
const COM_ERRO = "int main() {\n    int x = 1\n    return 0;\n}";

async function montar(codigo, explicar) {
  const dom = new JSDOM(HTML);
  const documento = dom.window.document;
  const pedidos = [];
  const enviar = async (texto) => {
    const { mensagem, ...resultado } = processarCodigo(texto);
    return { tipo: "sucesso", mensagem, resultado };
  };
  const padrao = async (pedido) => {
    pedidos.push(pedido);
    return { ok: true, explicacao: "A multiplicação é calculada antes da adição.", modelo: "llama3.2" };
  };
  iniciar({ documento, enviar, verificar: async () => true, gramatica: async () => null, exemploInicial: "", explicar: explicar ?? padrao });
  documento.getElementById("codigo").value = codigo;
  documento.getElementById("analisar").click();
  await aguardar();
  const clicar = (e) => e.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  const botao = (raiz, texto) => [...raiz.querySelectorAll("button")].find((b) => b.textContent === texto);
  return { dom, documento, pedidos, clicar, botao, secao: documento.getElementById("analise-sintatica"), lexica: documento.getElementById("analise-lexica") };
}

describe("explicar com IA na interface", () => {
  test("nó da AST: envia o código e a identificação do nó, e mostra a resposta marcada como IA", async () => {
    const ui = await montar(PROGRAMA);
    ui.clicar(ui.botao(ui.secao, "Expandir tudo"));
    ui.clicar([...ui.secao.querySelectorAll(".no-rotulo")].find((b) => b.textContent.includes("multiplicação")));
    const quadro = ui.secao.querySelector(".detalhe-no .quadro-ia");
    ui.clicar(ui.botao(quadro, "Explicar com IA"));
    assert.match(quadro.querySelector(".ia-carregando").textContent, /Consultando o assistente de IA/);
    assert.strictEqual(ui.botao(quadro, "Explicar com IA").disabled, true);
    await aguardar();
    assert.deepStrictEqual(ui.pedidos, [{ codigo: PROGRAMA, tipo: "no", no: { tipo: "OperacaoBinaria", linha: 2, coluna: 26, linhaFim: 2, colunaFim: 30 } }]);
    assert.strictEqual(quadro.querySelector(".ia-texto").textContent, "A multiplicação é calculada antes da adição.");
    assert.match(quadro.querySelector(".ia-selo").textContent, /^Explicação gerada por IA \(llama3\.2\)\. Pode conter erros: o resultado oficial é o do analisador\.$/);
    assert.strictEqual(ui.botao(quadro, "Explicar com IA").disabled, false);
    assert.strictEqual(quadro.querySelector(".ia-carregando"), null);
  });

  test("erro sintático: envia o índice do erro; o diagnóstico do parser continua na tela", async () => {
    const ui = await montar(COM_ERRO);
    const item = ui.secao.querySelector(".erros-sintaticos li");
    ui.clicar(ui.botao(item, "Entender erro com IA"));
    await aguardar();
    assert.deepStrictEqual(ui.pedidos, [{ codigo: COM_ERRO, tipo: "erro", indice: 0 }]);
    assert.match(item.querySelector(".erro-mensagem").textContent, /esperava ';'/);
    assert.notStrictEqual(item.querySelector(".ia-texto"), null);
  });

  test("token: o botão aparece no passo de um token e envia o índice dele", async () => {
    const ui = await montar(PROGRAMA);
    assert.strictEqual(ui.lexica.querySelector(".quadro-ia"), null, "no fim da leitura não há token selecionado");
    ui.clicar(ui.lexica.querySelectorAll("tbody tr")[6]);
    const quadro = ui.lexica.querySelector(".quadro-ia");
    ui.clicar(ui.botao(quadro, "Explicar token com IA"));
    await aguardar();
    assert.deepStrictEqual(ui.pedidos, [{ codigo: PROGRAMA, tipo: "token", indice: 6 }]);
    assert.match(quadro.querySelector(".ia-selo").textContent, /gerada por IA/);
  });

  test("professor virtual: envia a pergunta; pergunta vazia não é enviada", async () => {
    const ui = await montar(PROGRAMA);
    const secao = ui.secao.querySelector(".sintatico-ia");
    const campo = ui.documento.getElementById("pergunta-ia");
    assert.strictEqual(campo.maxLength, 500);
    ui.clicar(ui.botao(secao, "Perguntar"));
    await aguardar();
    assert.deepStrictEqual(ui.pedidos, []);
    campo.value = "  O que é um símbolo terminal?  ";
    ui.clicar(ui.botao(secao, "Perguntar"));
    await aguardar();
    assert.deepStrictEqual(ui.pedidos, [{ codigo: PROGRAMA, tipo: "pergunta", pergunta: "O que é um símbolo terminal?" }]);
  });

  test("IA indisponível: mostra a mensagem, sem texto de explicação, e o resto da tela segue igual", async () => {
    const ui = await montar(PROGRAMA, async () => ({ ok: false, mensagem: MENSAGEM_IA_INDISPONIVEL }));
    const secao = ui.secao.querySelector(".sintatico-ia");
    ui.documento.getElementById("pergunta-ia").value = "O que é um token?";
    ui.clicar(ui.botao(secao, "Perguntar"));
    await aguardar();
    assert.match(secao.querySelector(".ia-erro").textContent, /não está disponível.*continuam funcionando normalmente/);
    assert.strictEqual(secao.querySelector(".ia-texto"), null);
    assert.strictEqual(ui.botao(secao, "Perguntar").disabled, false);
    assert.strictEqual(ui.secao.querySelectorAll(".no-rotulo").length, 10);
  });

  test("exceção ao consultar a IA também vira mensagem", async () => {
    const ui = await montar(COM_ERRO, async () => { throw new Error("falha"); });
    const item = ui.secao.querySelector(".erros-sintaticos li");
    ui.clicar(ui.botao(item, "Entender erro com IA"));
    await aguardar();
    assert.match(item.querySelector(".ia-erro").textContent, /não está disponível/);
  });

  test("a resposta da IA entra como texto, nunca como HTML", async () => {
    const ui = await montar(PROGRAMA, async () => ({ ok: true, explicacao: "<img src=x onerror=alert(1)> <b>negrito</b>", modelo: "llama3.2" }));
    const secao = ui.secao.querySelector(".sintatico-ia");
    ui.documento.getElementById("pergunta-ia").value = "x";
    ui.clicar(ui.botao(secao, "Perguntar"));
    await aguardar();
    assert.strictEqual(secao.querySelector("img, b"), null);
    assert.match(secao.querySelector(".ia-texto").textContent, /<b>negrito<\/b>/);
  });

  test("com erro léxico, não há botão de IA para a análise sintática", async () => {
    const ui = await montar("int main() { x = 1 @ 2; }");
    assert.strictEqual(ui.secao.querySelector(".quadro-ia"), null);
  });
});

describe("explicarComIA (comunicação)", () => {
  const com = (resposta) => ({ fetch: async () => resposta });

  test("sucesso devolve a explicação e o modelo", async () => {
    const r = await explicarComIA({ tipo: "pergunta" }, com({ ok: true, json: async () => ({ explicacao: "texto", modelo: "llama3.2", pergunta: "p" }) }));
    assert.deepStrictEqual(r, { ok: true, explicacao: "texto", modelo: "llama3.2", pergunta: "p" });
  });

  test("envia o pedido em JSON por POST", async () => {
    let visto;
    await explicarComIA({ tipo: "erro", indice: 0, codigo: "x" }, { fetch: async (url, opcoes) => { visto = { url, ...opcoes }; return { ok: true, json: async () => ({ explicacao: "t" }) }; } });
    assert.deepStrictEqual([visto.url, visto.method, visto.headers["Content-Type"], JSON.parse(visto.body)], ["/api/ia/explicar", "POST", "application/json", { tipo: "erro", indice: 0, codigo: "x" }]);
  });

  test("erro do backend devolve a mensagem dele; demais falhas, a mensagem padrão", async () => {
    assert.deepStrictEqual(await explicarComIA({}, com({ ok: false, json: async () => ({ erro: { mensagem: "modelo ausente" } }) })), { ok: false, mensagem: "modelo ausente" });
    assert.deepStrictEqual(await explicarComIA({}, com({ ok: false, json: async () => { throw new Error("html"); } })), { ok: false, mensagem: MENSAGEM_IA_INDISPONIVEL });
    assert.deepStrictEqual(await explicarComIA({}, com({ ok: true, json: async () => ({ explicacao: "   " }) })), { ok: false, mensagem: MENSAGEM_IA_INDISPONIVEL });
    assert.deepStrictEqual(await explicarComIA({}, { fetch: async () => { throw new Error("rede"); } }), { ok: false, mensagem: MENSAGEM_IA_INDISPONIVEL });
  });
});
