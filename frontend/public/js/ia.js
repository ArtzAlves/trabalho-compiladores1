// Quadro "explicar com IA" (diferencial opcional da etapa 4), usado na análise
// léxica e na sintática. A explicação vem do modelo Llama 3.2, executado pelo
// Ollama e consultado pelo backend. Ela é um apoio: o resultado oficial continua
// sendo o do scanner e do parser, e o quadro diz isso junto de cada resposta.
//
// "pedido" é uma função que devolve o que enviar (ou null para não enviar nada).
// O texto recebido é inserido com textContent, nunca como HTML.

const INDISPONIVEL = "O assistente de IA não está disponível no momento.";

export function criarQuadroDeIA({ documento, explicar, codigo, textoDoBotao, pedido }) {
  const criar = (tag, classe, texto) => {
    const elemento = documento.createElement(tag);
    if (classe) elemento.className = classe;
    if (texto !== undefined) elemento.textContent = texto;
    return elemento;
  };
  const quadro = criar("div", "quadro-ia");
  const acionar = criar("button", "secundario botao-ia", textoDoBotao);
  acionar.type = "button";
  const saida = criar("div", "saida-ia");
  saida.setAttribute("aria-live", "polite");
  quadro.append(acionar, saida);

  acionar.addEventListener("click", async () => {
    const dadosDoPedido = pedido();
    if (!dadosDoPedido) return;
    acionar.disabled = true;
    saida.setAttribute("aria-busy", "true");
    saida.replaceChildren(criar("p", "ia-carregando", "Consultando o assistente de IA… isso pode levar até um ou dois minutos."));
    let resposta;
    try {
      resposta = await explicar({ codigo, ...dadosDoPedido });
    } catch {
      resposta = { ok: false, mensagem: INDISPONIVEL };
    }
    saida.setAttribute("aria-busy", "false");
    acionar.disabled = false;
    saida.replaceChildren();
    if (!resposta?.ok) {
      saida.append(criar("p", "aviso-nota ia-erro", resposta?.mensagem ?? INDISPONIVEL));
      return;
    }
    saida.append(
      criar("p", "ia-selo", `Explicação gerada por IA (${resposta.modelo}). Pode conter erros: o resultado oficial é o do analisador.`),
      criar("p", "ia-texto", resposta.explicacao),
    );
  });
  return quadro;
}
