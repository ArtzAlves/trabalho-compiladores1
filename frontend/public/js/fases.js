// Selo que identifica a fase do compilador que produziu um diagnóstico (etapa 5).
// A distinção não depende só da cor: o selo traz um símbolo e o nome da fase
// escritos, e a cor é apenas um reforço.

export const FASES = {
  lexico: { nome: "léxico", icone: "Aa", explicacao: "caractere ou palavra que não pertence ao MiniC" },
  sintatico: { nome: "sintático", icone: "{ }", explicacao: "tokens válidos numa ordem que a gramática não aceita" },
  semantico: { nome: "semântico", icone: "x:T", explicacao: "frase correta pela gramática, mas sem sentido (nomes, escopos ou tipos)" },
};

export function textoDoSelo(fase, gravidade = "erro") {
  return `${gravidade === "alerta" ? "Alerta" : "Erro"} ${FASES[fase].nome}`;
}

export function seloDaFase(documento, fase, gravidade = "erro") {
  const selo = documento.createElement("span");
  selo.className = `selo-fase fase-${fase} gravidade-${gravidade}`;
  selo.title = `Fase: análise ${FASES[fase].nome} — ${FASES[fase].explicacao}`;
  const icone = documento.createElement("span");
  icone.className = "selo-fase-icone";
  icone.setAttribute("aria-hidden", "true");
  icone.textContent = gravidade === "alerta" ? "⚠" : FASES[fase].icone;
  selo.append(icone, ` ${textoDoSelo(fase, gravidade)}`);
  return selo;
}
