// Liga os elementos da página: seletor de exemplos, área de código, botões e resultado.
// Recebe o documento e as funções de comunicação por parâmetro, para que os testes
// possam usar um DOM simulado (jsdom) e um backend falso.
import { EXEMPLOS } from "./exemplos.js";
import { validarCodigo, contarTexto } from "./validacao.js";
import { enviarCodigo, verificarServidor, MENSAGEM_INESPERADA } from "./api.js";

const TITULOS = {
  sucesso: "Código recebido",
  entrada: "Problema na entrada",
  requisicao: "Requisição inválida",
  comunicacao: "Falha de comunicação",
  inesperado: "Erro inesperado",
};

const TEXTO_BOTAO = "Analisar código";
const TEXTO_BOTAO_ENVIANDO = "Enviando…";

export function iniciar({
  documento,
  enviar = enviarCodigo,
  verificar = verificarServidor,
  exemplos = EXEMPLOS,
  exemploInicial = exemplos[0]?.id,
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

  let enviando = false;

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

  // Sempre usa textContent: nada vindo do servidor é interpretado como HTML
  function mostrar({ tipo, mensagem, resultado: dados }) {
    const tipoConhecido = TITULOS[tipo] ? tipo : "inesperado";
    resultado.replaceChildren();
    resultado.dataset.tipo = tipoConhecido;

    const caixa = criar("div", `aviso aviso-${tipoConhecido}`);
    caixa.append(criar("p", "aviso-titulo", TITULOS[tipoConhecido]));
    caixa.append(criar("p", "aviso-mensagem", mensagem || MENSAGEM_INESPERADA));

    if (tipoConhecido === "sucesso" && dados) {
      const lista = criar("dl", "medidas");
      for (const [rotulo, valor] of [
        ["Linhas", dados.linhas],
        ["Caracteres", dados.caracteres],
      ]) {
        if (valor === undefined) continue;
        lista.append(criar("dt", null, rotulo), criar("dd", null, String(valor)));
      }
      caixa.append(lista);
      if (dados.analises) caixa.append(criar("p", "aviso-nota", dados.analises));
    }
    resultado.append(caixa);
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
      campo.setAttribute("aria-invalid", "true");
      mostrar({ tipo: "entrada", mensagem: validacao.mensagem });
      campo.focus();
      return;
    }
    campo.removeAttribute("aria-invalid");

    definirEnviando(true);
    try {
      mostrar(await enviar(codigo));
    } catch {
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

  return { analisar, carregarExemplo, verificacao };
}
