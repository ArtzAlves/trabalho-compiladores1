// Comunicação com o backend. O nginx repassa /api/* para o serviço "backend"
// do Docker Compose, então o navegador usa sempre caminhos relativos.
//
// enviarCodigo nunca lança exceção: devolve um objeto com "tipo", que é um de
//   "sucesso"     → o backend recebeu e analisou o código. Em "resultado" vêm
//                   sucesso, tokens, erros, comentarios, resumo, sintatico e proximaEtapa;
//                   erros léxicos também chegam aqui (resultado.sucesso = false);
//   "entrada"     → o backend recusou o código informado (vazio, em branco, grande demais);
//   "requisicao"  → o pedido não seguiu o contrato da API;
//   "comunicacao" → não houve resposta utilizável do servidor;
//   "inesperado"  → o servidor respondeu com erro interno ou em formato desconhecido.

export const MENSAGEM_COMUNICACAO =
  "Não foi possível comunicar com o servidor. Verifique a conexão e tente novamente.";
export const MENSAGEM_INESPERADA = "Ocorreu um erro inesperado. Tente novamente em instantes.";

const TEMPO_LIMITE_MS = 10000;

// Status que o nginx devolve quando o backend está fora do ar ou não responde
const STATUS_SEM_BACKEND = [502, 503, 504];

export async function enviarCodigo(
  codigo,
  { url = "/api/analisar", fetch: buscar = globalThis.fetch, tempoLimiteMs = TEMPO_LIMITE_MS } = {},
) {
  const controle = new AbortController();
  const cronometro = setTimeout(() => controle.abort(), tempoLimiteMs);

  let resposta;
  let corpo = null;
  try {
    resposta = await buscar(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ codigo }),
      signal: controle.signal,
    });
    try {
      corpo = await resposta.json();
    } catch {
      corpo = null; // resposta sem JSON, como a página de erro do nginx
    }
  } catch {
    return { tipo: "comunicacao", mensagem: MENSAGEM_COMUNICACAO };
  } finally {
    clearTimeout(cronometro);
  }

  // A resposta de sucesso precisa trazer as listas da análise léxica; sem elas,
  // a interface não teria o que mostrar e trata a resposta como inesperada.
  if (resposta.ok && corpo?.recebido === true && Array.isArray(corpo.tokens) && Array.isArray(corpo.erros)) {
    const { recebido, mensagem, ...resultado } = corpo;
    return { tipo: "sucesso", mensagem, resultado };
  }
  const erro = corpo?.erro;
  if (erro && typeof erro.mensagem === "string" && ["entrada", "requisicao"].includes(erro.tipo)) {
    return { tipo: erro.tipo, codigo: erro.codigo, mensagem: erro.mensagem };
  }
  if (STATUS_SEM_BACKEND.includes(resposta.status)) {
    return { tipo: "comunicacao", mensagem: MENSAGEM_COMUNICACAO };
  }
  return { tipo: "inesperado", mensagem: MENSAGEM_INESPERADA };
}

// Consulta o healthcheck para o selo de situação do servidor
export async function verificarServidor({ url = "/api/saude", fetch: buscar = globalThis.fetch } = {}) {
  try {
    const resposta = await buscar(url);
    return resposta.ok && (await resposta.json()).status === "ok";
  } catch {
    return false;
  }
}

// Gramática e tabelas de análise (etapa 4). Devolve null se não conseguir carregar.
export async function buscarGramatica({ url = "/api/gramatica", fetch: buscar = globalThis.fetch } = {}) {
  try {
    const resposta = await buscar(url);
    if (!resposta.ok) return null;
    const g = await resposta.json();
    return Array.isArray(g?.ebnf) && g.ll1 && g.slr1 ? g : null;
  } catch {
    return null;
  }
}

// Explicação gerada por IA (diferencial opcional). Nunca lança exceção: devolve
// { ok: true, explicacao, modelo } ou { ok: false, mensagem }.
export const MENSAGEM_IA_INDISPONIVEL =
  "O assistente de IA não está disponível no momento. As análises léxica e sintática continuam funcionando normalmente.";

export async function explicarComIA(pedido, { url = "/api/ia/explicar", fetch: buscar = globalThis.fetch, tempoLimiteMs = 170000 } = {}) {
  const controle = new AbortController();
  const cronometro = setTimeout(() => controle.abort(), tempoLimiteMs);
  try {
    const resposta = await buscar(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(pedido),
      signal: controle.signal,
    });
    let corpo = null;
    try {
      corpo = await resposta.json();
    } catch {
      corpo = null;
    }
    if (resposta.ok && typeof corpo?.explicacao === "string" && corpo.explicacao.trim()) {
      return { ok: true, explicacao: corpo.explicacao, modelo: corpo.modelo ?? "modelo não informado", pergunta: corpo.pergunta };
    }
    return { ok: false, mensagem: typeof corpo?.erro?.mensagem === "string" ? corpo.erro.mensagem : MENSAGEM_IA_INDISPONIVEL };
  } catch {
    return { ok: false, mensagem: MENSAGEM_IA_INDISPONIVEL };
  } finally {
    clearTimeout(cronometro);
  }
}
