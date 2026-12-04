# Tutorial: primeiros passos com o AnalisaC

Este tutorial é para estudantes de Compiladores. Em cerca de 30 minutos, você vai ver como o analisador léxico (*scanner*) lê um programa e como o analisador sintático (*parser*) organiza os tokens numa árvore. As seções 1 a 5 tratam da análise léxica, as seções 6 a 9, da sintática, e as seções 10 a 12, da semântica. Não é preciso instalar nada além do que está no [README](../README.md#6-subindo-acessando-e-derrubando-o-projeto): com a aplicação no ar, abra **http://localhost:8090**.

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
- `printf` não é erro léxico: para o scanner, é só um identificador. Se a chamada está certa ou não é uma pergunta para a análise sintática.
- Abaixo, a seção da análise sintática avisa que **não foi executada**: com tokens faltando, o parser apontaria erros que não existem.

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

## 6. Sua primeira árvore

1. Apague o código, escreva o programa abaixo e clique em **Analisar código**.

   ```c
   int main() {
       int resultado = 10 + 5 * 2;
       return 0;
   }
   ```

2. Desça até **Análise sintática do código enviado**. A mensagem *Análise sintática concluída* diz que a ordem dos tokens segue a gramática do MiniC.
3. Em **Árvore sintática abstrata (AST)**, clique em **Expandir tudo**.
4. Clique no nó **Operação: \* (multiplicação)**. À direita, o trecho `5 * 2` fica destacado no código, e o quadro mostra a regra da gramática que o nó representa.

**Observe:** a multiplicação está *abaixo* da adição. Numa AST, o que está mais abaixo é calculado primeiro: é assim que a árvore guarda a precedência, sem precisar de parênteses.

Três coisas diferentes para não confundir:

- a **sequência de tokens** (fim da seção da análise léxica) é uma lista plana;
- a **árvore de derivação** registra cada regra da gramática aplicada, com todos os tokens. Você a vê sendo construída no passo a passo (seção 8);
- a **AST** é a versão enxuta: `;`, `(`, `)`, `{` e `}` não aparecem, porque a forma da árvore já diz o que eles diziam.

## 7. Provoque erros sintáticos

Escolha o exemplo **Programa com erros intencionais** e analise. Há um erro léxico (`@`), e a análise sintática **não é executada**. Troque `x = 10 @ 2;` por `x = 10;` e analise de novo. Agora aparecem dois erros sintáticos.

Em cada erro, repare em quatro informações:

- **Encontrado:** o token que o analisador leu;
- **Esperado:** o que a gramática aceitaria naquele ponto;
- **Regra da gramática:** a construção que estava sendo analisada;
- **Dica:** uma sugestão de correção.

O segundo erro é apontado na linha 6, no `}`, mas a dica fala da linha 5. É assim com todo compilador: a falta de um `;` só é percebida quando chega o token seguinte.

## 8. Duas técnicas, a mesma árvore

Em **Passo a passo do analisador sintático**, clique em **⏮ Início** e depois em **Próximo ▶** (ou clique no quadro e use a seta <kbd>→</kbd>). A cada passo você vê a ação, a pilha, a entrada que falta ler e a **árvore de derivação em construção**. **▶ Reproduzir** avança sozinho.

- Em **LL(1) — descendente**, o analisador começa pelo símbolo inicial (`Programa`) e vai *expandindo* não terminais até chegar aos tokens. A árvore cresce da raiz para as folhas: os nós marcados *a expandir* e *aguardando o token* são os que ainda estão na pilha.
- Troque para **SLR(1) — ascendente**: agora ele *empilha* tokens e, quando reconhece o lado direito de uma regra, *reduz* para o não terminal. A árvore cresce das folhas para a raiz: os pedaços já reconhecidos ficam soltos até uma redução juntá-los sob um pai. O programa só é aceito quando sobra o símbolo inicial.

**Observe:** a árvore de derivação é bem maior que a AST. Ela tem `;`, `(`, `{` e não terminais como `Termo'` e `Itens`, que a AST descarta.

As duas técnicas leem os mesmos tokens e chegam à mesma AST. Para ver de onde vêm as decisões, abra **Gramática do MiniC, FIRST, FOLLOW e tabelas de análise**.

## 9. Exercícios de análise sintática

Escreva cada trecho dentro de `int main() { ... return 0; }`, tente prever o resultado e confira.

| # | Código | Pergunta | Resposta |
| --- | --- | --- | --- |
| 1 | `r = 20 - 5 - 3;` | Qual subtração fica mais abaixo na árvore? | A primeira (`20 - 5`): operadores iguais associam à esquerda, e o resultado é 12, não 18. |
| 2 | `r = (10 + 5) * 2;` | Onde estão os parênteses na AST? | Em lugar nenhum. A adição passou a ficar abaixo da multiplicação, e isso basta. |
| 3 | `r = 2 * 3 + 4;` e `r = 2 + 3 * 4;` | As árvores têm a mesma raiz? | Sim, a adição nos dois casos. Muda o lado em que a multiplicação fica. |
| 4 | `if (x > 0) x = 1;` | É C válido. Por que é erro aqui? | No MiniC, o corpo de `if` precisa estar entre chaves. A dica do erro diz isso. |
| 5 | `x = 1 + * 2;` | O que o analisador esperava no lugar do `*`? | Um identificador, uma constante ou `(`: depois de `+` vem um operando. |
| 6 | `int while;` | Por que o scanner não reclamou? | Para o scanner, `int` e `while` são tokens válidos. Quem sabe que depois do tipo vem um nome é a gramática. |
| 7 | `y = 1;` sem declarar `y` | Há erro? | Não, nem léxico nem sintático: a estrutura está certa. Variável não declarada é erro **semântico**: veja a seção *Análise semântica*, que aponta *Identificador não declarado* com a sugestão `int y;`. |
| 8 | `if (a < b < c) { }` | Onde é o erro? | No segundo `<`: a gramática aceita no máximo um operador relacional por expressão. |

## 10. Quando a frase não faz sentido

Escolha o exemplo **Escopos e sombreamento** e clique em **Analisar código**. Role até **Análise semântica do código enviado**.

1. Na **Tabela de símbolos**, há uma tabela por escopo: o global (só com `main`), o da função `main` e um para cada bloco `{ }`. Clique no `x` do *bloco (linha 4)*: no código, a declaração fica em azul e a leitura (`media = y * x;`) em verde. A observação diz que ele **sombreia** o `x` de `main`.
2. Clique agora no `x` de `main`: as leituras marcadas são outras. Dentro do bloco, o nome `x` se refere à variável de dentro; fora, à de fora.
3. No **Passo a passo da análise semântica**, clique em **Próximo ▶** várias vezes. Veja a **pilha de escopos** crescer ao entrar num bloco e diminuir ao sair, e cada nome ser procurado do topo para a base.

## 11. Provoque erros semânticos

Escolha **Erros semânticos intencionais** e analise. Note que não há erro léxico nem sintático: as três caixas do **Resultado** dizem isso com selos diferentes (**Aa**, **{ }**, **x:T**).

| Linha | O que tem de errado | Erro ou alerta? |
| --- | --- | --- |
| 3 | `total` nunca foi declarada | erro: o C recusaria |
| 8 | `y` foi declarada dentro de um bloco que já terminou | erro |
| 9 | `x` declarada duas vezes no mesmo escopo | erro |
| 11 | um `float` guardado num `int` | alerta: o C aceita, mas descarta a fração |
| 12 | `if (x)` sem comparação | alerta: o C aceita (zero é falso) |
| 13 | `return` de um `float` em `main`, que devolve `int` | alerta |

Em cada cartão, leia a **Regra violada** e o **Como corrigir**, e use **Ver nó na AST** para ver de qual nó da árvore o problema veio.

## 12. Exercícios de análise semântica

| # | Escreva (dentro de `main`) | Pergunta | Resposta esperada |
| --- | --- | --- | --- |
| 1 | `int soma = 0;` `somma = 1;` | Que sugestão aparece? | *Você quis dizer 'soma'?* |
| 2 | `x = 1;` `int x;` | O que a mensagem diz da declaração? | Que ela existe, mas vem **depois** do uso, e sugere movê-la. |
| 3 | `int x = 1;` `{ int x = x + 1; }` | Qual `x` está à direita do `=`? | O **novo** `x`, que ainda não tem valor (regra do C): alerta de variável sem valor. |
| 4 | `int a = 7;` `int b = a / 0;` | Erro ou alerta? | Erro: divisão inteira pela constante 0. |
| 5 | `int a;` `a = 2;` | Por que há um alerta se `a` recebeu valor? | Porque `a` nunca é **lida**: atribuir não conta como uso. |

## 13. Para ir além

- A especificação completa das categorias, erros e posições está em [`docs/lexico.md`](lexico.md).
- O analisador semântico também é comentado: [`backend/src/semantico.js`](../backend/src/semantico.js); as regras estão em [`semantica.md`](semantica.md).
- O código do scanner é curto e comentado: [`backend/src/scanner.js`](../backend/src/scanner.js). Procure o ramo que trata identificadores e compare com o padrão da seção 1 deste tutorial.
- A gramática completa, o formato da AST e a recuperação de erros estão em [`docs/gramatica.md`](gramatica.md).
- Os analisadores estão em [`backend/src/parser.js`](../backend/src/parser.js), e o cálculo de FIRST, FOLLOW e das tabelas, em [`backend/src/tabelas.js`](../backend/src/tabelas.js).
