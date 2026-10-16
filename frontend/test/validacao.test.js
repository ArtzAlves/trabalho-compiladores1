// Testes unitários da validação feita no navegador.
import { test } from "node:test";
import assert from "node:assert";
import { validarCodigo, contarTexto, MENSAGENS_ENTRADA } from "../public/js/validacao.js";

test("aceita programa válido e programa com erros intencionais", () => {
  assert.deepStrictEqual(validarCodigo("int main() { return 0; }"), { valido: true });
  assert.deepStrictEqual(validarCodigo("int main( { x = = @ }"), { valido: true });
});

test("aceita caracteres especiais", () => {
  assert.deepStrictEqual(validarCodigo('printf("%d\\n", x); // ç → 🚀 <script>'), { valido: true });
});

test("texto vazio gera CODIGO_VAZIO com a mensagem orientadora", () => {
  assert.deepStrictEqual(validarCodigo(""), {
    valido: false,
    codigo: "CODIGO_VAZIO",
    mensagem: "Informe um código-fonte antes de solicitar a análise.",
  });
});

test("valor que não é texto é tratado como vazio", () => {
  for (const valor of [undefined, null, 10]) {
    assert.strictEqual(validarCodigo(valor).codigo, "CODIGO_VAZIO");
  }
});

test("texto só com espaços, tabulações ou quebras gera CODIGO_EM_BRANCO", () => {
  for (const texto of [" ", "   \t ", "\n\n", "\r\n \t", " "]) {
    const r = validarCodigo(texto);
    assert.strictEqual(r.valido, false, JSON.stringify(texto));
    assert.strictEqual(r.codigo, "CODIGO_EM_BRANCO");
    assert.strictEqual(r.mensagem, MENSAGENS_ENTRADA.CODIGO_EM_BRANCO);
  }
});

test("contarTexto segue as mesmas regras do backend", () => {
  assert.deepStrictEqual(contarTexto(""), { linhas: 0, caracteres: 0 });
  assert.deepStrictEqual(contarTexto("int x;"), { linhas: 1, caracteres: 6 });
  assert.deepStrictEqual(contarTexto("a\r\nb\nc"), { linhas: 3, caracteres: 6 });
  assert.deepStrictEqual(contarTexto("ç🚀"), { linhas: 1, caracteres: 2 });
});
