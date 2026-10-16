// Validação feita no navegador antes do envio. O backend repete as mesmas
// verificações (backend/src/validacao.js), pois não pode confiar só na interface.
export const MENSAGENS_ENTRADA = {
  CODIGO_VAZIO: "Informe um código-fonte antes de solicitar a análise.",
  CODIGO_EM_BRANCO:
    "O código informado contém apenas espaços em branco. Escreva um programa ou escolha um exemplo.",
};

export function validarCodigo(texto) {
  if (typeof texto !== "string" || texto.length === 0) {
    return { valido: false, codigo: "CODIGO_VAZIO", mensagem: MENSAGENS_ENTRADA.CODIGO_VAZIO };
  }
  if (texto.trim().length === 0) {
    return { valido: false, codigo: "CODIGO_EM_BRANCO", mensagem: MENSAGENS_ENTRADA.CODIGO_EM_BRANCO };
  }
  return { valido: true };
}

// Mesmas regras de contagem do backend: CRLF conta uma quebra; "ç" e emoji contam um caractere
export function contarTexto(texto) {
  return {
    linhas: texto.length === 0 ? 0 : texto.split(/\r\n|\r|\n/).length,
    caracteres: [...texto].length,
  };
}
