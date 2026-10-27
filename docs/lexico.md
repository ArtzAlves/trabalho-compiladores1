# Análise léxica do MiniC

Este documento define o que o analisador léxico (scanner) do AnalisaC reconhece e como ele se comporta diante de erros. As tabelas abaixo são as mesmas que o código usa: [`backend/src/minic.js`](../backend/src/minic.js). Os testes em [`backend/test/scanner.test.js`](../backend/test/scanner.test.js) percorrem cada uma delas.

O MiniC é um subconjunto de C: **todo programa MiniC válido também é um programa C válido**. Por isso, construções que existem em C mas ficaram fora do MiniC (como `for`, `++` e `#include`) não são tratadas como texto qualquer. O scanner as reconhece e explica o que fazer no lugar.

## 1. Categorias de token

| Categoria (`tipo` no JSON) | Padrão | Exemplos |
| --- | --- | --- |
| `PALAVRA_RESERVADA` | uma das 7 palavras da seção 2 | `int`, `if`, `while` |
| `IDENTIFICADOR` | letra (sem acento) ou `_`, seguida de letras, dígitos ou `_`; não pode ser palavra reservada | `numero`, `resultado`, `_x1`, `main` |
| `LITERAL_INTEIRO` | um ou mais dígitos, sem zero à esquerda | `0`, `10`, `42` |
| `LITERAL_REAL` | dígitos, ponto, dígitos | `3.14`, `0.5`, `10.0` |
| `LITERAL_CARACTERE` | um caractere ASCII ou uma sequência de escape, entre aspas simples | `'a'`, `' '`, `'\n'` |
| `OPERADOR` | aritméticos, relacionais e de atribuição (seção 4) | `+`, `=`, `==`, `<=` |
| `DELIMITADOR` | parênteses, chaves e ponto e vírgula | `(`, `{`, `;` |

O que **não** vira token:

| Elemento | Tratamento |
| --- | --- |
| Espaço, tabulação, quebra de linha (LF, CRLF ou CR), `\f`, `\v` | Ignorados. Só separam lexemas. |
| Comentário de linha `// ...` | Ignorado até o fim da linha. Aparece em `comentarios`, não em `tokens`. |
| Comentário de bloco `/* ... */` | Ignorado até o primeiro `*/`, mesmo em outra linha. Comentários de bloco não se aninham, como em C. |

Como em C, maiúsculas e minúsculas são diferentes: `Int` e `WHILE` são identificadores.

## 2. Palavras reservadas

| Palavra | Uso |
| --- | --- |
| `int` | tipo inteiro |
| `float` | tipo real |
| `char` | tipo caractere |
| `if` | início do comando condicional |
| `else` | alternativa do comando condicional |
| `while` | início do laço de repetição |
| `return` | retorno de valor |

`main` não é palavra reservada, nem em C: é um identificador.

**Palavras reservadas de C fora do MiniC.** Elas não podem ser usadas como nomes, porque o programa deixaria de ser C válido. Geram o erro `PALAVRA_RESERVADA_FORA_DO_MINIC`, com uma dica: `for` (use `while`), `do`, `switch`, `case`, `default`, `break`, `continue`, `goto`, `void`, `double`, `long`, `short`, `signed`, `unsigned`, `_Bool`, `_Complex`, `_Imaginary`, `struct`, `union`, `enum`, `typedef`, `const`, `static`, `extern`, `register`, `volatile`, `auto`, `inline`, `restrict` e `sizeof`.

## 3. Literais

| Forma | Resultado | Motivo |
| --- | --- | --- |
| `42`, `0` | `LITERAL_INTEIRO` | |
| `3.14`, `0.25`, `007.5` | `LITERAL_REAL` | Em C, zeros à esquerda num real não mudam o valor. |
| `'a'`, `'\n'`, `'\t'`, `'\r'`, `'\0'`, `'\\'`, `'\''`, `'\"'` | `LITERAL_CARACTERE` | Sequências de escape aceitas. |
| `007` | erro `NUMERO_COM_ZERO_A_ESQUERDA` | Em C, um inteiro que começa com 0 é octal. |
| `1.` | erro `NUMERO_MALFORMADO` | Falta a parte fracionária (escreva `1.0`). |
| `.5` | erro `NUMERO_MALFORMADO` | Falta a parte inteira (escreva `0.5`). |
| `1.2.3` | erro `NUMERO_MALFORMADO` | Mais de um ponto. |
| `12abc` | erro `NUMERO_MALFORMADO` | Nomes não começam com dígito. |
| `1e5`, `2.5E-3` | erro `NUMERO_MALFORMADO` | Notação científica fora do MiniC. |
| `''` | erro `CARACTERE_VAZIO` | |
| `'ab'` | erro `CARACTERE_LONGO` | Um `char` guarda um caractere. |
| `'\q'` | erro `ESCAPE_INVALIDO` | Escape inexistente. |
| `'ç'` | erro `CARACTERE_FORA_DO_ASCII` | Em C, `ç` ocupa mais de um byte. |
| `'a` (sem fechar) | erro `CARACTERE_NAO_FECHADO` | A constante vai até o fim da linha. |
| `"texto"` | erro `STRING_FORA_DO_MINIC` | O MiniC não tem strings nem saída. |

Números negativos não são literais: `-5` é o operador `-` seguido do literal `5`, como em C.

## 4. Operadores e delimitadores

| Lexema | Categoria | Descrição |
| --- | --- | --- |
| `+` `-` `*` `/` | `OPERADOR` | aritméticos |
| `=` | `OPERADOR` | atribuição |
| `==` `!=` `<` `<=` `>` `>=` | `OPERADOR` | relacionais |
| `(` `)` | `DELIMITADOR` | parênteses |
| `{` `}` | `DELIMITADOR` | bloco |
| `;` | `DELIMITADOR` | fim de comando |

**Maior lexema possível.** O scanner sempre forma o lexema mais longo: `<=` é um token, e não `<` seguido de `=`. Já `= =`, separado por espaço, são duas atribuições, e `===` é `==` seguido de `=`.

**Símbolos de C fora do MiniC.** São reconhecidos inteiros, para que a mensagem fale do que o aluno escreveu: `x++` dá um erro sobre `++`, e não dois `+`. Todos geram `SIMBOLO_FORA_DO_MINIC` com uma dica.

| Símbolos | Dica |
| --- | --- |
| `++` `--` | Escreva por extenso: `x = x + 1;` |
| `+=` `-=` `*=` `/=` `%=` | Escreva a atribuição por extenso. |
| `%` | O operador resto não faz parte do MiniC. |
| `&&` `\|\|` `!` | Operadores lógicos não fazem parte; use `if` aninhados. |
| `&` `\|` `^` `~` `<<` `>>` `&=` `\|=` `^=` `<<=` `>>=` | Operadores bit a bit não fazem parte. |
| `->` `.` | `struct` não faz parte. |
| `,` | Declare uma variável por comando. |
| `[` `]` | Vetores não fazem parte. |
| `?` `:` | Use `if` / `else`. |

## 5. Erros léxicos

Um erro não interrompe a análise. O scanner registra o erro, pula o trecho inválido e continua, para que o aluno veja todos os problemas de uma vez. Os tokens válidos continuam na resposta.

| `codigo` | Quando ocorre | Trecho pulado |
| --- | --- | --- |
| `CARACTERE_INVALIDO` | caractere que não começa nenhum token (`@`, `$`, `` ` ``, `\`, `€`, caracteres invisíveis como o espaço não separável U+00A0) | o caractere |
| `SIMBOLO_FORA_DO_MINIC` | símbolo de C fora do MiniC (seção 4) | o símbolo |
| `PALAVRA_RESERVADA_FORA_DO_MINIC` | palavra reservada de C fora do MiniC (seção 2) | a palavra |
| `IDENTIFICADOR_INVALIDO` | nome com letras acentuadas ou de outros alfabetos (`ação`) | o nome inteiro |
| `NUMERO_MALFORMADO`, `NUMERO_COM_ZERO_A_ESQUERDA` | seção 3 | o número com o que estiver colado a ele |
| `CARACTERE_VAZIO`, `CARACTERE_LONGO`, `ESCAPE_INVALIDO`, `CARACTERE_FORA_DO_ASCII`, `CARACTERE_NAO_FECHADO` | seção 3 | a constante (ou até o fim da linha, se não fechar) |
| `STRING_FORA_DO_MINIC` | texto entre aspas duplas | até a aspa de fechamento ou o fim da linha |
| `DIRETIVA_FORA_DO_MINIC` | linha que começa com `#` (`#include`, `#define`) | a linha inteira |
| `COMENTARIO_NAO_FECHADO` | `/*` sem `*/` | todo o resto do código |

Formato de cada erro:

```json
{
  "tipo": "ERRO_LEXICO",
  "codigo": "CARACTERE_INVALIDO",
  "lexema": "@",
  "linha": 2,
  "coluna": 8,
  "mensagem": "Erro léxico na linha 2, coluna 8: caractere não reconhecido '@'.",
  "dica": "Verifique se ele faz parte do subconjunto suportado (veja a tabela de categorias do MiniC)."
}
```

São devolvidos no máximo **100 erros**. Os demais são contados em `resumo.errosOmitidos`, para que um arquivo cheio de caracteres inválidos não gere uma resposta enorme.

## 6. Posições

- Linhas e colunas começam em **1**.
- A coluna conta caracteres como o usuário os vê: `ç` ou um emoji contam um.
- A tabulação conta **uma** coluna.
- CRLF (Windows), LF (Linux) e CR contam como uma quebra de linha cada.
- A posição de um token é a do seu **primeiro** caractere.

A interface usa as mesmas regras para destacar cada lexema no código (`frontend/public/js/passos.js`). Um teste de integração confere, para todos os exemplos e para um texto com CRLF, acentos e emoji, que o trecho destacado é exatamente o lexema devolvido pelo backend.

## 7. Como o scanner funciona

O scanner está em [`backend/src/scanner.js`](../backend/src/scanner.js). Ele foi **escrito à mão em JavaScript**, no próprio backend (Node.js), sem gerador de analisadores nem dependências. A escolha tem quatro motivos:

1. **Transparência didática.** Cada regra está escrita de forma direta e corresponde a uma linha das tabelas acima. Um gerador como Flex esconderia o autômato.
2. **Mensagens sob medida.** É possível reconhecer `++`, `#include` ou `'ç'` e dizer ao aluno o que fazer, em vez de um genérico "caractere inválido".
3. **Posições exatas**, contadas como o usuário vê o texto, e recuperação de erros que continua a leitura.
4. **Nenhuma tecnologia nova** no projeto: o backend já é Node.js, e o Dockerfile não muda.

O algoritmo olha o caractere atual (e, quando precisa, o seguinte) e escolhe qual lexema começar:

| Caractere atual | O que o scanner faz |
| --- | --- |
| espaço, tabulação, quebra de linha | descarta e segue |
| `/` seguido de `/` | lê até o fim da linha → comentário |
| `/` seguido de `*` | lê até `*/` → comentário (ou erro, se não fechar) |
| letra ou `_` | lê letras, dígitos e `_` → consulta a lista de palavras reservadas → palavra reservada, palavra de C fora do MiniC ou identificador |
| dígito (ou `.` seguido de dígito) | lê dígitos; se vier `.` e dígito, lê a parte fracionária → literal inteiro ou real (ou erro) |
| `'` | lê até a próxima `'` na mesma linha → literal caractere (ou erro) |
| `"` | lê até a próxima `"` na mesma linha → erro de string |
| `#` | lê a linha inteira → erro de diretiva |
| outro | procura o símbolo mais longo que começa ali (3, 2 ou 1 caractere) → operador, delimitador ou símbolo de C fora do MiniC; se nenhum servir, caractere inválido |

Cada ramo é um pequeno autômato finito. O de identificadores, por exemplo, tem dois estados: o inicial, que passa ao estado de aceitação ao ler letra ou `_`, e o de aceitação, que permanece nele enquanto lê letra, dígito ou `_`. Ao encontrar qualquer outro caractere, o lexema termina. É essa decisão ("parou antes de X") que o passo a passo da interface explica a cada token.

## 8. Exemplos de entrada e saída

Entrada:

```c
int numero = 10;
```

Tokens (o campo `descricao` foi omitido):

| tipo | lexema | linha | coluna |
| --- | --- | --- | --- |
| `PALAVRA_RESERVADA` | `int` | 1 | 1 |
| `IDENTIFICADOR` | `numero` | 1 | 5 |
| `OPERADOR` | `=` | 1 | 12 |
| `LITERAL_INTEIRO` | `10` | 1 | 14 |
| `DELIMITADOR` | `;` | 1 | 16 |

Entrada com erros e um comentário:

```c
int x; // contador
x = 10 @ 2;
x++;
```

| Saída | Conteúdo |
| --- | --- |
| `tokens` | `int` `x` `;` `x` `=` `10` `2` `;` `x` `;` (10 tokens) |
| `comentarios` | `// contador` (linha 1, coluna 8) |
| `erros` | `@` na linha 2, coluna 8 (`CARACTERE_INVALIDO`); `++` na linha 3, coluna 2 (`SIMBOLO_FORA_DO_MINIC`, dica: *Escreva por extenso: x = x + 1;*) |
| `sucesso` | `false` |

Entrada sintaticamente errada, mas com tokens válidos:

```c
int main( { x = = 3 }
```

A análise léxica tem **sucesso**, com 9 tokens. O parêntese que não fecha e o `= =` são problemas de estrutura, que só o analisador sintático (etapa 4) vai apontar.
