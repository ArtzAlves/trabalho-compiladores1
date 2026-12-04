// Testes de interface: carregam o index.html real num DOM simulado (jsdom)
// e trocam o backend por funções falsas.
import { test, describe } from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { JSDOM } from "jsdom";
import { iniciar } from "../public/js/interface.js";
import { EXEMPLOS } from "../public/js/exemplos.js";
import { MENSAGEM_COMUNICACAO, MENSAGEM_INESPERADA } from "../public/js/api.js";

const HTML = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");

// As respostas de sucesso são geradas pelo mesmo processamento do backend
// (backend/src/processamento.js, que não depende do Express), para que tokens e
// posições correspondam ao código enviado em cada teste.
const { processarCodigo } = createRequire(import.meta.url)("../../backend/src/processamento.js");
function respostaPara(codigo) {
  const { mensagem, ...resultado } = processarCodigo(codigo);
  return { tipo: "sucesso", mensagem, resultado };
}

// Deixa as promessas pendentes (envio, verificação do servidor) terminarem
const aguardar = () => new Promise((ok) => setTimeout(ok, 0));

function montar({ resposta, enviar, verificar = async () => true, exemploInicial } = {}) {
  const dom = new JSDOM(HTML);
  const documento = dom.window.document;
  const enviados = [];
  const enviarPadrao = async (codigo) => {
    enviados.push(codigo);
    return resposta ?? respostaPara(codigo);
  };
  const opcoes = { documento, enviar: enviar ?? enviarPadrao, verificar };
  if (exemploInicial !== undefined) opcoes.exemploInicial = exemploInicial;
  const app = iniciar(opcoes);

  const $ = (id) => documento.getElementById(id);
  const ui = {
    dom,
    documento,
    app,
    enviados,
    campo: $("codigo"),
    seletor: $("exemplos"),
    botao: $("analisar"),
    limpar: $("limpar"),
    resultado: $("resultado"),
    descricao: $("descricao-exemplo"),
    contagem: $("contagem"),
    selo: $("selo-servidor"),
    digitar(texto) {
      ui.campo.value = texto;
      ui.campo.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    },
    escolher(id) {
      ui.seletor.value = id;
      ui.seletor.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    },
    async clicarAnalisar() {
      ui.botao.click();
      await aguardar();
    },
    analise: $("analise-lexica"),
    titulo: () => ui.resultado.querySelector(".aviso-titulo")?.textContent,
    mensagem: () => ui.resultado.querySelector(".aviso-mensagem")?.textContent,
  };
  return ui;
}

describe("tela principal", () => {
  test("identifica o sistema e a linguagem analisada", () => {
    const { documento } = montar();
    assert.match(documento.title, /AnalisaC/);
    assert.match(documento.querySelector("h1").textContent, /AnalisaC/);
    const linguagem = documento.getElementById("linguagem").textContent;
    assert.match(linguagem, /MiniC/);
    assert.match(linguagem, /subconjunto de C/);
  });

  test("tem área de código, botão de análise, seletor de exemplos e área de resultados", () => {
    const ui = montar();
    assert.strictEqual(ui.campo.tagName, "TEXTAREA");
    assert.strictEqual(ui.documento.querySelector('label[for="codigo"]') !== null, true);
    assert.strictEqual(ui.botao.type, "submit");
    assert.strictEqual(ui.botao.textContent, "Analisar código");
    assert.strictEqual(ui.seletor.tagName, "SELECT");
    assert.strictEqual(ui.resultado.getAttribute("aria-live"), "polite");
  });

  test("a área de resultados começa com uma orientação", () => {
    const ui = montar();
    assert.match(ui.resultado.textContent, /Analisar código/);
  });

  test("a página carrega o script como módulo e a folha de estilos", () => {
    const { documento } = montar();
    const script = documento.querySelector("script[src]");
    assert.strictEqual(script.getAttribute("src"), "js/main.js");
    assert.strictEqual(script.type, "module");
    assert.ok(documento.querySelector('link[rel="stylesheet"][href="estilo.css"]'));
  });

  test("o selo mostra se o servidor está conectado ou indisponível", async () => {
    const ok = montar({ verificar: async () => true });
    await ok.app.verificacao;
    assert.strictEqual(ok.selo.textContent, "conectado");

    const fora = montar({ verificar: async () => false });
    await fora.app.verificacao;
    assert.strictEqual(fora.selo.textContent, "indisponível");

    const quebrado = montar({ verificar: async () => { throw new Error("x"); } });
    await quebrado.app.verificacao;
    assert.strictEqual(quebrado.selo.textContent, "indisponível");
  });
});

describe("exemplos", () => {
  test("o seletor lista todos os exemplos, além da opção vazia", () => {
    const ui = montar();
    const opcoes = [...ui.seletor.options];
    assert.strictEqual(opcoes[0].value, "");
    assert.deepStrictEqual(opcoes.slice(1).map((o) => o.value), EXEMPLOS.map((e) => e.id));
    assert.deepStrictEqual(opcoes.slice(1).map((o) => o.textContent), EXEMPLOS.map((e) => e.titulo));
  });

  test("a página abre com o primeiro exemplo carregado", () => {
    const ui = montar();
    assert.strictEqual(ui.seletor.value, EXEMPLOS[0].id);
    assert.strictEqual(ui.campo.value, EXEMPLOS[0].codigo);
    assert.strictEqual(ui.descricao.textContent, EXEMPLOS[0].demonstra);
  });

  test("sem exemplo inicial, a área de código começa vazia", () => {
    const ui = montar({ exemploInicial: null });
    assert.strictEqual(ui.campo.value, "");
    assert.strictEqual(ui.contagem.textContent, "0 linhas · 0 caracteres");
  });

  for (const exemplo of EXEMPLOS) {
    test(`selecionar "${exemplo.titulo}" carrega o código e a descrição`, () => {
      const ui = montar({ exemploInicial: null });
      ui.escolher(exemplo.id);
      assert.strictEqual(ui.campo.value, exemplo.codigo);
      assert.strictEqual(ui.descricao.textContent, exemplo.demonstra);
      const linhas = exemplo.codigo.split("\n").length;
      assert.match(ui.contagem.textContent, new RegExp(`^${linhas} linhas`));
    });
  }

  test("escolher outro exemplo substitui o conteúdo anterior, inclusive o editado", () => {
    const ui = montar();
    ui.digitar("int main() { meu código; }");
    ui.escolher(EXEMPLOS[2].id);
    assert.strictEqual(ui.campo.value, EXEMPLOS[2].codigo);
  });

  test("editar um exemplo volta o seletor para a opção vazia e avisa a origem", () => {
    const ui = montar();
    ui.digitar(EXEMPLOS[0].codigo + "\n// alterado");
    assert.strictEqual(ui.seletor.value, "");
    assert.match(ui.descricao.textContent, new RegExp(EXEMPLOS[0].titulo));
  });

  test("após editar, escolher o mesmo exemplo restaura o código original", () => {
    const ui = montar();
    ui.digitar("alterado");
    ui.escolher(EXEMPLOS[0].id);
    assert.strictEqual(ui.campo.value, EXEMPLOS[0].codigo);
  });

  test("escolher a opção vazia não apaga o código", () => {
    const ui = montar();
    ui.escolher("");
    assert.strictEqual(ui.campo.value, EXEMPLOS[0].codigo);
  });

  test("escolher um exemplo não envia nada nem altera o resultado", () => {
    const ui = montar();
    const antes = ui.resultado.innerHTML;
    ui.escolher(EXEMPLOS[1].id);
    assert.strictEqual(ui.enviados.length, 0);
    assert.strictEqual(ui.resultado.innerHTML, antes);
  });
});

describe("edição e envio do código", () => {
  test("o código editado é preservado e enviado exatamente como digitado", async () => {
    const ui = montar();
    const codigo = '  int main() {\n\tchar c; c = \'ç\'; // → 🚀 <b>"x"</b> \\\n}  ';
    ui.digitar(codigo);
    assert.strictEqual(ui.campo.value, codigo);
    await ui.clicarAnalisar();
    assert.deepStrictEqual(ui.enviados, [codigo]);
    assert.strictEqual(ui.campo.value, codigo); // continua na tela após o envio
  });

  test("quebras de linha CRLF coladas viram LF, como define o HTML para <textarea>", async () => {
    const ui = montar();
    ui.digitar("int x;\r\nint y;");
    assert.strictEqual(ui.campo.value, "int x;\nint y;");
    await ui.clicarAnalisar();
    assert.deepStrictEqual(ui.enviados, ["int x;\nint y;"]);
  });

  test("o exemplo carregado é enviado ao clicar em Analisar", async () => {
    const ui = montar();
    ui.escolher("laco");
    await ui.clicarAnalisar();
    assert.deepStrictEqual(ui.enviados, [EXEMPLOS.find((e) => e.id === "laco").codigo]);
  });

  test("código com erros intencionais também é enviado", async () => {
    const ui = montar();
    ui.escolher("com-erros");
    await ui.clicarAnalisar();
    assert.strictEqual(ui.enviados.length, 1);
  });

  test("sucesso mostra título, mensagem e medidas devolvidas pelo backend", async () => {
    const ui = montar({ exemploInicial: "" });
    ui.digitar("int x;\n// fim");
    await ui.clicarAnalisar();
    assert.strictEqual(ui.resultado.dataset.tipo, "sucesso");
    assert.strictEqual(ui.resultado.dataset.lexico, "ok");
    assert.strictEqual(ui.titulo(), "Análise léxica concluída");
    assert.strictEqual(ui.mensagem(), "Análise léxica concluída: 3 tokens reconhecidos, nenhum erro léxico.");
    const medidas = [...ui.resultado.querySelectorAll(".medidas dt, .medidas dd")].map((e) => e.textContent);
    assert.deepStrictEqual(medidas, [
      "Linhas", "2", "Caracteres", "13", "Tokens", "3", "Comentários ignorados", "1", "Erros léxicos", "0",
    ]);
    assert.strictEqual(ui.resultado.querySelector(".erros-lexicos"), null);
    assert.match(ui.resultado.textContent, /semântica.*etapa 5/); // etapa 4: o aviso passou a falar da etapa 5
  });

  test("Ctrl+Enter na área de código envia", async () => {
    const ui = montar();
    ui.campo.dispatchEvent(new ui.dom.window.KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true }));
    await aguardar();
    assert.strictEqual(ui.enviados.length, 1);
  });

  test("Enter sem Ctrl não envia (quebra linha normalmente)", async () => {
    const ui = montar();
    ui.campo.dispatchEvent(new ui.dom.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await aguardar();
    assert.strictEqual(ui.enviados.length, 0);
  });

  test("o botão fica desabilitado durante o envio e cliques repetidos não duplicam o pedido", async () => {
    let liberar;
    const enviados = [];
    const ui = montar({
      enviar: (codigo) => {
        enviados.push(codigo);
        return new Promise((ok) => (liberar = () => ok(respostaPara(codigo))));
      },
    });
    ui.botao.click();
    await aguardar();
    assert.strictEqual(ui.botao.disabled, true);
    assert.strictEqual(ui.botao.textContent, "Enviando…");
    assert.strictEqual(ui.resultado.getAttribute("aria-busy"), "true");

    ui.campo.dispatchEvent(new ui.dom.window.KeyboardEvent("keydown", { key: "Enter", ctrlKey: true }));
    ui.documento.getElementById("formulario").dispatchEvent(new ui.dom.window.Event("submit", { cancelable: true }));
    await aguardar();
    assert.strictEqual(enviados.length, 1);

    liberar();
    await aguardar();
    assert.strictEqual(ui.botao.disabled, false);
    assert.strictEqual(ui.botao.textContent, "Analisar código");
    assert.strictEqual(ui.resultado.getAttribute("aria-busy"), "false");
  });

  test("Limpar esvazia o código e o seletor sem enviar nada", () => {
    const ui = montar();
    ui.limpar.click();
    assert.strictEqual(ui.campo.value, "");
    assert.strictEqual(ui.seletor.value, "");
    assert.strictEqual(ui.contagem.textContent, "0 linhas · 0 caracteres");
    assert.strictEqual(ui.enviados.length, 0);
  });

  test("a contagem acompanha a digitação", () => {
    const ui = montar();
    ui.digitar("a\nb");
    assert.strictEqual(ui.contagem.textContent, "2 linhas · 3 caracteres");
    ui.digitar("x");
    assert.strictEqual(ui.contagem.textContent, "1 linha · 1 caractere");
  });
});

describe("validações e mensagens de erro", () => {
  test("entrada vazia mostra a orientação e não chama o backend", async () => {
    const ui = montar();
    ui.digitar("");
    await ui.clicarAnalisar();
    assert.strictEqual(ui.enviados.length, 0);
    assert.strictEqual(ui.resultado.dataset.tipo, "entrada");
    assert.strictEqual(ui.titulo(), "Problema na entrada");
    assert.strictEqual(ui.mensagem(), "Informe um código-fonte antes de solicitar a análise.");
    assert.strictEqual(ui.campo.getAttribute("aria-invalid"), "true");
    assert.strictEqual(ui.documento.activeElement, ui.campo);
  });

  test("entrada só com espaços mostra orientação própria e não chama o backend", async () => {
    const ui = montar();
    ui.digitar("   \n\t  \n");
    await ui.clicarAnalisar();
    assert.strictEqual(ui.enviados.length, 0);
    assert.strictEqual(ui.resultado.dataset.tipo, "entrada");
    assert.match(ui.mensagem(), /apenas espaços em branco/);
  });

  test("depois de corrigir a entrada vazia, o envio volta a funcionar", async () => {
    const ui = montar();
    ui.digitar("");
    await ui.clicarAnalisar();
    ui.digitar("int x;");
    assert.strictEqual(ui.campo.hasAttribute("aria-invalid"), false);
    await ui.clicarAnalisar();
    assert.deepStrictEqual(ui.enviados, ["int x;"]);
    assert.strictEqual(ui.resultado.dataset.tipo, "sucesso");
  });

  test("erro de entrada vindo do backend é exibido como problema na entrada", async () => {
    const ui = montar({ resposta: { tipo: "entrada", codigo: "CODIGO_MUITO_GRANDE", mensagem: "Grande demais." } });
    await ui.clicarAnalisar();
    assert.strictEqual(ui.titulo(), "Problema na entrada");
    assert.strictEqual(ui.mensagem(), "Grande demais.");
  });

  test("requisição recusada pelo backend é exibida como requisição inválida", async () => {
    const ui = montar({ resposta: { tipo: "requisicao", codigo: "CAMPO_AUSENTE", mensagem: "Faltou o campo." } });
    await ui.clicarAnalisar();
    assert.strictEqual(ui.titulo(), "Requisição inválida");
  });

  test("falha de comunicação mostra mensagem própria e reabilita o botão", async () => {
    const ui = montar({ resposta: { tipo: "comunicacao", mensagem: MENSAGEM_COMUNICACAO } });
    await ui.clicarAnalisar();
    assert.strictEqual(ui.resultado.dataset.tipo, "comunicacao");
    assert.strictEqual(ui.titulo(), "Falha de comunicação");
    assert.strictEqual(ui.mensagem(), MENSAGEM_COMUNICACAO);
    assert.strictEqual(ui.botao.disabled, false);
    assert.strictEqual(ui.campo.value, EXEMPLOS[0].codigo); // o código não se perde
  });

  test("é possível tentar de novo depois de uma falha de comunicação", async () => {
    const respostas = [{ tipo: "comunicacao", mensagem: MENSAGEM_COMUNICACAO }, respostaPara("int x;")];
    const ui = montar({ enviar: async () => respostas.shift() });
    await ui.clicarAnalisar();
    assert.strictEqual(ui.resultado.dataset.tipo, "comunicacao");
    await ui.clicarAnalisar();
    assert.strictEqual(ui.resultado.dataset.tipo, "sucesso");
  });

  test("exceção inesperada no envio mostra mensagem genérica e reabilita o botão", async () => {
    const ui = montar({ enviar: async () => { throw new Error("detalhe interno /app/x.js"); } });
    await ui.clicarAnalisar();
    assert.strictEqual(ui.titulo(), "Erro inesperado");
    assert.strictEqual(ui.mensagem(), MENSAGEM_INESPERADA);
    assert.doesNotMatch(ui.resultado.textContent, /detalhe interno|\/app\//);
    assert.strictEqual(ui.botao.disabled, false);
  });

  test("resposta com tipo desconhecido é tratada como erro inesperado", async () => {
    const ui = montar({ resposta: { tipo: "???", mensagem: "" } });
    await ui.clicarAnalisar();
    assert.strictEqual(ui.titulo(), "Erro inesperado");
    assert.strictEqual(ui.mensagem(), MENSAGEM_INESPERADA);
  });

  test("mensagens do servidor são exibidas como texto, nunca como HTML", async () => {
    const ui = montar({ resposta: { tipo: "entrada", mensagem: '<img src=x onerror="alert(1)">' } });
    await ui.clicarAnalisar();
    assert.strictEqual(ui.resultado.querySelector("img"), null);
    assert.strictEqual(ui.mensagem(), '<img src=x onerror="alert(1)">');
  });

  test("uma resposta sem sucesso esconde a análise léxica anterior", async () => {
    let falhar = false;
    const ui = montar({
      enviar: async (codigo) => (falhar ? { tipo: "comunicacao", mensagem: MENSAGEM_COMUNICACAO } : respostaPara(codigo)),
    });
    await ui.clicarAnalisar();
    assert.strictEqual(ui.analise.hidden, false);
    falhar = true;
    await ui.clicarAnalisar();
    assert.strictEqual(ui.analise.hidden, true);
    assert.strictEqual(ui.analise.children.length, 0);
  });

  test("entrada vazia também esconde a análise anterior", async () => {
    const ui = montar();
    await ui.clicarAnalisar();
    assert.strictEqual(ui.analise.hidden, false);
    ui.digitar("");
    await ui.clicarAnalisar();
    assert.strictEqual(ui.analise.hidden, true);
  });

  test("uma nova resposta substitui a anterior na área de resultados", async () => {
    const ui = montar();
    ui.digitar("");
    await ui.clicarAnalisar();
    ui.digitar("int x;");
    await ui.clicarAnalisar();
    // Etapa 4: duas caixas (léxica e sintática); etapa 5: mais a da análise semântica
    assert.strictEqual(ui.resultado.querySelectorAll(".aviso").length, 3);
    assert.strictEqual(ui.resultado.querySelectorAll(".aviso-entrada").length, 0);
    assert.strictEqual(ui.resultado.dataset.tipo, "sucesso");
  });
});

describe("análise léxica na tela", () => {
  test("antes de analisar, a seção de análise fica escondida e o tutorial está disponível", () => {
    const ui = montar();
    assert.strictEqual(ui.analise.hidden, true);
    const ajuda = ui.documento.getElementById("ajuda");
    assert.strictEqual(ajuda.tagName, "DETAILS");
    assert.match(ajuda.textContent, /lexema/);
    assert.match(ajuda.textContent, /token/);
    assert.match(ajuda.textContent, /padrão/);
  });

  test("depois de analisar, a seção mostra o passo a passo, a tabela, a contagem e a sequência", async () => {
    const ui = montar({ exemploInicial: "laco" });
    await ui.clicarAnalisar();
    assert.strictEqual(ui.analise.hidden, false);
    for (const seletor of [".passo-a-passo", ".visor", ".tabela-tokens table", ".legenda-categorias", ".fluxo-tokens"]) {
      assert.ok(ui.analise.querySelector(seletor), seletor);
    }
    assert.strictEqual(ui.analise.querySelectorAll("tbody tr").length, 69);
  });

  test("erros léxicos: título próprio, mensagens com dica e localização", async () => {
    const ui = montar({ exemploInicial: "" });
    ui.digitar("int x;\nx = 10 @ 2;");
    await ui.clicarAnalisar();
    assert.strictEqual(ui.resultado.dataset.tipo, "sucesso");
    assert.strictEqual(ui.resultado.dataset.lexico, "erros");
    assert.strictEqual(ui.titulo(), "Erros léxicos encontrados");
    assert.ok(ui.resultado.querySelector(".aviso-lexico"));
    const itens = [...ui.resultado.querySelectorAll(".erros-lexicos li")];
    assert.strictEqual(itens.length, 1);
    assert.strictEqual(
      itens[0].querySelector(".erro-mensagem").textContent,
      "Erro léxico na linha 2, coluna 8: caractere não reconhecido '@'.",
    );
    assert.match(itens[0].querySelector(".erro-dica").textContent, /^Dica: /);
  });

  test("todos os erros do exemplo de erros léxicos aparecem na lista", async () => {
    const ui = montar({ exemploInicial: "erros-lexicos" });
    await ui.clicarAnalisar();
    assert.strictEqual(ui.resultado.querySelectorAll(".erros-lexicos li").length, 7);
    assert.match(ui.resultado.querySelector(".erros-titulo").textContent, /\(7\)/);
  });

  test("“Ver no código” leva o passo a passo até o erro", async () => {
    const ui = montar({ exemploInicial: "" });
    ui.digitar("a @ b");
    await ui.clicarAnalisar();
    ui.resultado.querySelector(".erros-lexicos button").click();
    const atual = ui.analise.querySelector(".fonte .tk.atual");
    assert.strictEqual(atual.textContent, "@");
    assert.ok(atual.classList.contains("tk-erro"));
    assert.match(ui.analise.querySelector(".explicacao").textContent, /caractere não reconhecido/);
  });

  test("erros omitidos pelo limite são avisados", async () => {
    const ui = montar({ exemploInicial: "" });
    ui.digitar("@".repeat(105));
    await ui.clicarAnalisar();
    assert.strictEqual(ui.resultado.querySelectorAll(".erros-lexicos li").length, 100);
    assert.match(ui.resultado.textContent, /Mais 5 erros não foram listados/);
  });

  test("mensagens de erro do servidor entram como texto, nunca como HTML", async () => {
    const ui = montar({ exemploInicial: "" });
    ui.digitar("<img src=x onerror=alert(1)>");
    await ui.clicarAnalisar();
    assert.strictEqual(ui.documento.querySelector("img"), null);
    assert.match(ui.analise.querySelector(".fonte").textContent, /<img src=x/);
  });

  test("a análise mostra o código enviado, mesmo que ele seja editado depois", async () => {
    const ui = montar({ exemploInicial: "" });
    ui.digitar("int enviado;");
    await ui.clicarAnalisar();
    ui.digitar("int editado;");
    assert.strictEqual(ui.analise.querySelector(".fonte").textContent, "int enviado;");
  });
});
