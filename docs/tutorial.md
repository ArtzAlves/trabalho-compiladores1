# Tutorial: primeiros passos com a análise léxica no AnalisaC

Este tutorial é para estudantes de Compiladores. Em cerca de 15 minutos, você vai ver como o analisador léxico (*scanner*) lê um programa, reconhecer as categorias de token e entender as mensagens de erro. Não é preciso instalar nada além do que está no [README](../README.md#6-subindo-acessando-e-derrubando-o-projeto): com a aplicação no ar, abra **http://localhost:8090**.

## 1. Três palavras antes de começar

- **Lexema** é um trecho do código com significado, como `soma`, `=` ou `10`.
- **Token** é o lexema com a sua categoria: `soma` é um *identificador*, `=` um *operador*, `10` um *literal inteiro*.
- **Padrão** é a regra que diz quais lexemas pertencem a uma categoria. Por exemplo: um identificador é uma letra ou `_`, seguida de letras, dígitos ou `_`.

O scanner lê o código caractere a caractere, monta os lexemas e entrega ao analisador sintático uma **sequência de tokens**. Espaços e comentários só separam lexemas: não viram tokens.

O mesmo resumo está na tela, em **O que o analisador léxico faz?**, abaixo do resultado.

## 2. Sua primeira análise

1. No seletor **Exemplo**, escolha **Declaração e atribuição**.
2. Clique em **Analisar código** (ou use <kbd>Ctrl</kbd> + <kbd>Enter</kbd> dentro da área de código).
3. No painel **Resultado**, confira a mensagem *Análise léxica concluída* e as medidas: linhas, caracteres, tokens, comentários e erros.
4. Desça até **Análise léxica do código enviado**. O código aparece colorido por categoria, e a cor de cada uma está em **Tokens por categoria**.

## 3. Acompanhe o scanner passo a passo

1. Em **Passo a passo do scanner**, clique em **⏮ Início**. Todo o código fica apagado: nada foi lido ainda.
2. Clique em **Próximo ▶** algumas vezes. A cada passo:
   - o lexema atual fica destacado no código e na **Tabela de tokens**;
   - o painel de explicação mostra a categoria, a linha e a coluna, os caracteres lidos e **por que o scanner parou ali**.
3. Experimente também:
   - **▶ Reproduzir**, que avança sozinho (a velocidade pode ser ajustada);
   - clicar no código analisado e usar as setas <kbd>←</kbd> <kbd>→</kbd>, <kbd>Home</kbd> e <kbd>End</kbd>;
   - clicar numa linha da tabela ou num token do código para ir direto até ele.

**Observe:** no exemplo **Laço de repetição**, vá até o `<=` de `while (i <= n)`. A explicação diz que o scanner leu `<`, olhou o caractere seguinte e, como era `=`, formou o operador composto `<=`. É a regra do **maior lexema possível**.

## 4. Provoque erros

Escolha **Erros léxicos: C fora do MiniC** e analise. Cada erro aparece no **Resultado** com linha, coluna e uma **dica**. O botão **Ver no código** leva o passo a passo até o trecho.

Repare em três coisas:

- O scanner **não para no primeiro erro**: ele registra o problema, pula o trecho e continua. Por isso você vê os 7 erros de uma vez.
- Os tokens válidos continuam na tabela.
- `printf` não é erro léxico: para o scanner, é só um identificador. Se a chamada está certa ou não é uma pergunta para a análise sintática (etapa 4).

## 5. Exercícios

Escreva cada trecho na área de código, analise e tente prever o resultado **antes** de clicar. Depois, use o passo a passo para conferir.

| # | Código | Pergunta | Resposta |
| --- | --- | --- | --- |
| 1 | `int2 = 3;` | `int2` é palavra reservada? | Não. O scanner lê o maior lexema possível (`int2`) e só depois o compara com a lista de palavras reservadas: é um identificador. |
| 2 | `a<=b` e `a < = b` | Quantos tokens há em cada um? | 3 e 4. Com espaço, `<` e `=` viram dois operadores. |
| 3 | `x = x+++1;` | O que acontece com `+++`? | O scanner forma `++` (maior lexema) e depois `+`. `++` não existe no MiniC e gera erro com dica. |
| 4 | `nota = 7.;` | Por que é erro? | Um real precisa de dígitos depois do ponto: escreva `7.0`. |
| 5 | `idade = 018;` | Por que é erro, se `18` é válido? | Em C, um inteiro que começa com 0 é lido em base 8 (octal), e `8` nem é dígito octal. |
| 6 | `c = 'ab';` | Por que é erro? | Uma constante `char` guarda um único caractere. |
| 7 | `int x; /* fim` | Onde o erro é apontado? | Na posição do `/*`: o comentário nunca fecha, e todo o resto do código foi lido como comentário. |
| 8 | `int main( { x = = 3 }` | Há erro léxico? | Não: todos os tokens são válidos. Os problemas são de estrutura, papel do analisador sintático. |

## 6. Para ir além

- A especificação completa das categorias, erros e posições está em [`docs/lexico.md`](lexico.md).
- O código do scanner é curto e comentado: [`backend/src/scanner.js`](../backend/src/scanner.js). Procure o ramo que trata identificadores e compare com o padrão da seção 1 deste tutorial.
- A **Sequência de tokens**, no fim da página, é exatamente o que o analisador sintático vai receber na etapa 4.
