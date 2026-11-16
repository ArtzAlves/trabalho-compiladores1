// Liga os elementos da página: seletor de exemplos, área de código, botões e resultado.
// Recebe o documento e as funções de comunicação por parâmetro, para que os testes
// possam usar um DOM simulado (jsdom) e um backend falso.
import { EXEMPLOS } from "./exemplos.js";
import { validarCodigo, contarTexto } from "./validacao.js";
import { enviarCodigo, verificarServidor, buscarGramatica, explicarComIA, MENSAGEM_INESPERADA } from "./api.js";
import { mostrarLexico } from "./lexico.js";
import { mostrarSintatico } from "./sintatico.js";

const TITULOS = {
  sucesso: "Análise léxica concluída",
  entrada: "Problema na entrada",
  requisicao: "Requisição inválida",
  comunicacao: "Falha de comunicação",
  inesperado: "Erro inesperado",
};

const TEXTO_BOTAO = "Analisar código";
const TEXTO_BOTAO_ENVIANDO = "Enviando…";
const TITULO_ERROS_LEXICOS = "Erros léxicos encontrados";

export function iniciar({
  documento,
  enviar = enviarCodigo,
  verificar = verificarServidor,
  gramatica = buscarGramatica,
  explicar = explicarComIA,
  exemplos = EXEMPLOS,
  exemploInicial = exemplos[0]?.id,
  relogio = globalThis,
} = {}) {
  const $ = (id) => documento.getElementById(id);
  const formulario = $("formulario");
  const seletor = $("exemplos");
  const descricao = $("descricao-exemplo");
  const campo = $("codigo");
  const contagem = $("contagem");
  const botao = $("analisar");
  const limpar = $("limpar");
  const resultado = $("resultado");
  const selo = $("selo-servidor");
  const secaoAnalise = $("analise-lexica");
  const secaoSintatica = $("analise-sintatica");

  let enviando = false;
  let analise = null; // controle da seção de análise léxica em exibição
  let sintatica = null; // controle da seção de análise sintática em exibição

  function criar(tag, classe, texto) {
    const elemento = documento.createElement(tag);
    if (classe) elemento.className = classe;
    if (texto !== undefined) elemento.textContent = texto;
    return elemento;
  }

  function atualizarContagem() {
    const { linhas, caracteres } = contarTexto(campo.value);
    contagem.textContent = `${linhas} ${linhas === 1 ? "linha" : "linhas"} · ${caracteres} ${
      caracteres === 1 ? "caractere" : "caracteres"
    }`;
  }

  function carregarExemplo(id) {
    const exemplo = exemplos.find((e) => e.id === id);
    if (!exemplo) return;
    seletor.value = exemplo.id;
    campo.value = exemplo.codigo;
    descricao.textContent = exemplo.demonstra;
    campo.removeAttribute("aria-invalid");
    atualizarContagem();
  }

  // Lista dos erros léxicos no painel de resultado, com um botão que leva ao trecho no código
  function listarErros(dados) {
    const erros = dados.erros ?? [];
    const secao = criar("div", "erros-lexicos");
    secao.append(criar("p", "erros-titulo", `Erros léxicos (${dados.resumo?.erros ?? erros.length})`));
    const lista = criar("ol");
    erros.forEach((erro, k) => {
      const item = criar("li");
      item.append(criar("p", "erro-mensagem", erro.mensagem));
      if (erro.dica) item.append(criar("p", "erro-dica", `Dica: ${erro.dica}`));
      const ver = criar("button", "link", "Ver no código");
      ver.type = "button";
      ver.setAttribute("aria-label", `Ver no código o erro da linha ${erro.linha}, coluna ${erro.coluna}`);
      ver.addEventListener("click", () => {
        const numero = analise?.passos.findIndex((p) => p.origem === "erro" && p.indice === k);
        if (numero >= 0) analise.mostrarPasso(numero + 1);
      });
      item.append(ver);
      lista.append(item);
    });
    secao.append(lista);
    if (dados.resumo?.errosOmitidos > 0) {
      secao.append(
        criar(
          "p",
          "aviso-nota",
          `Mais ${dados.resumo.errosOmitidos} erros não foram listados. Corrija os primeiros e analise de novo.`,
        ),
      );
    }
    return secao;
  }

  // Sempre usa textContent: nada vindo do servidor é interpretado como HTML
  function mostrar({ tipo, mensagem, resultado: dados }) {
    const tipoConhecido = TITULOS[tipo] ? tipo : "inesperado";
    const comErros = tipoConhecido === "sucesso" && dados?.sucesso === false;
    resultado.replaceChildren();
    resultado.dataset.tipo = tipoConhecido;
    if (tipoConhecido === "sucesso") resultado.dataset.lexico = comErros ? "erros" : "ok";
    else delete resultado.dataset.lexico;
    delete resultado.dataset.sintatico;

    const caixa = criar("div", `aviso aviso-${comErros ? "lexico" : tipoConhecido}`);
    caixa.append(criar("p", "aviso-titulo", comErros ? TITULO_ERROS_LEXICOS : TITULOS[tipoConhecido]));
    caixa.append(criar("p", "aviso-mensagem", mensagem || MENSAGEM_INESPERADA));

    if (tipoConhecido === "sucesso" && dados) {
      const resumo = dados.resumo ?? {};
      const lista = criar("dl", "medidas");
      for (const [rotulo, valor] of [
        ["Linhas", resumo.linhas],
        ["Caracteres", resumo.caracteres],
        ["Tokens", resumo.tokens],
        ["Comentários ignorados", resumo.comentarios],
        ["Erros léxicos", resumo.erros],
      ]) {
        if (valor === undefined) continue;
        lista.append(criar("dt", null, rotulo), criar("dd", null, String(valor)));
      }
      caixa.append(lista);
      if ((dados.erros ?? []).length > 0) caixa.append(listarErros(dados));
      if (dados.proximaEtapa) caixa.append(criar("p", "aviso-nota", dados.proximaEtapa));
    }
    resultado.append(caixa);
    if (tipoConhecido === "sucesso" && dados?.sintatico) resultado.append(resumoSintatico(dados.sintatico));
  }

  // Segunda caixa do resultado: situação da análise sintática (etapa 4), separada da léxica
  function resumoSintatico(sintatico) {
    const total = (sintatico.erros?.length ?? 0) + (sintatico.errosOmitidos ?? 0);
    const situacao = !sintatico.executado ? "nao-executada" : sintatico.sucesso ? "ok" : "erros";
    resultado.dataset.sintatico = situacao;
    const caixa = criar("div", `aviso aviso-sintatico-${situacao}`);
    const textos = {
      "nao-executada": ["Análise sintática não executada", sintatico.motivo],
      ok: ["Análise sintática concluída", "O programa segue a gramática do MiniC: a árvore sintática abstrata (AST) foi construída."],
      erros: ["Erros sintáticos encontrados", `${total} ${total === 1 ? "erro sintático" : "erros sintáticos"}. O primeiro: ${sintatico.erros?.[0]?.mensagem ?? ""}`],
    };
    caixa.append(criar("p", "aviso-titulo", textos[situacao][0]), criar("p", "aviso-mensagem", textos[situacao][1]));
    if (situacao !== "nao-executada" && secaoSintatica) {
      const link = criar("a", "link", situacao === "ok" ? "Ver a árvore" : "Ver os erros sintáticos");
      link.href = "#analise-sintatica";
      caixa.append(link);
    }
    return caixa;
  }

  // Mostra (ou esconde) a seção com o passo a passo, a tabela e a contagem de tokens
  function mostrarAnalise(resposta, codigo) {
    analise?.encerrar();
    analise = null;
    if (resposta.tipo === "sucesso" && resposta.resultado && secaoAnalise) {
      analise = mostrarLexico({ documento, destino: secaoAnalise, dados: resposta.resultado, codigo, relogio, explicar });
    }
    sintatica?.encerrar();
    sintatica = null;
    if (!secaoSintatica) return;
    if (resposta.tipo === "sucesso" && resposta.resultado?.sintatico) {
      sintatica = mostrarSintatico({ documento, destino: secaoSintatica, dados: resposta.resultado, codigo, buscarGramatica: gramatica, explicar, relogio });
    } else {
      secaoSintatica.hidden = true;
      secaoSintatica.replaceChildren();
    }
  }

  function definirEnviando(valor) {
    enviando = valor;
    botao.disabled = valor;
    botao.textContent = valor ? TEXTO_BOTAO_ENVIANDO : TEXTO_BOTAO;
    resultado.setAttribute("aria-busy", String(valor));
  }

  async function analisar() {
    if (enviando) return;
    const codigo = campo.value;

    const validacao = validarCodigo(codigo);
    if (!validacao.valido) {
      mostrarAnalise({ tipo: "entrada" }, codigo);
      campo.setAttribute("aria-invalid", "true");
      mostrar({ tipo: "entrada", mensagem: validacao.mensagem });
      campo.focus();
      return;
    }
    campo.removeAttribute("aria-invalid");

    definirEnviando(true);
    try {
      const resposta = await enviar(codigo);
      mostrarAnalise(resposta, codigo);
      mostrar(resposta);
    } catch {
      mostrarAnalise({ tipo: "inesperado" }, codigo);
      mostrar({ tipo: "inesperado", mensagem: MENSAGEM_INESPERADA });
    } finally {
      definirEnviando(false);
    }
  }

  // Preenche o seletor
  for (const exemplo of exemplos) {
    const opcao = criar("option", null, exemplo.titulo);
    opcao.value = exemplo.id;
    seletor.append(opcao);
  }

  seletor.addEventListener("change", () => {
    if (seletor.value) carregarExemplo(seletor.value);
  });

  campo.addEventListener("input", () => {
    atualizarContagem();
    if (campo.value.trim()) campo.removeAttribute("aria-invalid");
    // Ao editar um exemplo, o seletor volta para "Escolha um exemplo" para que
    // escolher o mesmo exemplo de novo restaure o código original
    const selecionado = exemplos.find((e) => e.id === seletor.value);
    if (selecionado && campo.value !== selecionado.codigo) {
      seletor.value = "";
      descricao.textContent = `Código modificado a partir do exemplo “${selecionado.titulo}”.`;
    }
  });

  // Ctrl + Enter (ou Cmd + Enter) envia sem tirar as mãos do teclado
  campo.addEventListener("keydown", (evento) => {
    if (evento.key === "Enter" && (evento.ctrlKey || evento.metaKey)) {
      evento.preventDefault();
      analisar();
    }
  });

  formulario.addEventListener("submit", (evento) => {
    evento.preventDefault();
    analisar();
  });

  limpar.addEventListener("click", () => {
    campo.value = "";
    seletor.value = "";
    descricao.textContent = "Área de código limpa. Escreva um programa MiniC ou escolha um exemplo.";
    atualizarContagem();
    campo.focus();
  });

  if (exemploInicial) carregarExemplo(exemploInicial);
  else atualizarContagem();

  // Situação do servidor no rodapé (não bloqueia o uso da página)
  const verificacao = Promise.resolve()
    .then(() => verificar())
    .catch(() => false)
    .then((ok) => {
      selo.textContent = ok ? "conectado" : "indisponível";
      selo.className = `selo ${ok ? "ok" : "erro"}`;
    });

  return { analisar, carregarExemplo, verificacao, analise: () => analise, sintatica: () => sintatica };
}
