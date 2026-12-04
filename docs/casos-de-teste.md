# Casos de teste do AnalisaC

Este documento define os casos de teste usados na avaliação técnica do AnalisaC. Eles foram **definidos em 15/11/2026, antes da implementação do parser**, para que os critérios não sejam ajustados aos resultados. Qualquer mudança posterior deve ser registrada na seção [Alterações](#alterações), com a justificativa.

- Os casos léxicos (CT-L) e os de validação de entrada já são cobertos pelos testes automatizados da etapa 3 (`backend/test/scanner.test.js`, `backend/test/analisar.test.js`) e funcionam como regressão.
- Os casos sintáticos (CT-V, CT-S e parte dos CT-B) foram implementados na etapa 4 e estão **aprovados** desde 16/11/2026 (`backend/test/parser.test.js`, `frontend/test/sintatico.test.js` e `e2e/testes/sintatico.spec.js`).
- Os casos semânticos (CT-M) dependiam da etapa 5. Estado em 03/12/2026: **os 5 foram automatizados e aprovados** (`backend/test/semantico.test.js`, bloco "casos CT-M"); registro em [`testes.md`](testes.md).

O registro das execuções (entrada, esperado, observado, status, defeito e correção) é feito em [`testes.md`](testes.md).

## Convenções

Salvo indicação em contrário, o trecho da coluna **Entrada** fica dentro de:

```c
int main() {
    <trecho>
    return 0;
}
```

Linha e coluna contam a partir de 1 e se referem ao programa completo (o trecho começa na linha 2, coluna 5).

**Critério de aprovação de um caso:** todos os itens da coluna *Resultado esperado* são observados na resposta de `POST /api/analisar` e, nos casos marcados com 🖥, também na interface. Um caso só recebe *aprovado*, *reprovado* ou *pendente*.

Decisões de projeto que os casos verificam:

1. **Erro léxico bloqueia o parser.** Se o scanner encontra algum erro, a análise sintática não é executada (`sintatico.executado = false`), porque a lista de tokens está incompleta e geraria erros sintáticos falsos.
2. **Erros léxicos e sintáticos ficam em listas separadas** (`erros` e `sintatico.erros`).
3. **A AST só é devolvida quando não há erro sintático.**
4. **Recuperação em modo pânico:** depois de um erro sintático, o parser descarta tokens até `;` ou `}` e continua, para relatar mais de um erro por análise.

## 1. Casos válidos

Resultado esperado em todos: nenhum erro léxico, `sintatico.executado = true`, nenhum erro sintático, AST com raiz `Programa`. A coluna *AST esperada* traz o que deve ser conferido na árvore.

| ID | Objetivo | Entrada (trecho) | Tokens | AST esperada (resumo) |
| --- | --- | --- | --- | --- |
| CT-V01 | Declaração sem inicialização | `int x;` | 12 | `Declaracao(int, x)` sem filho de valor |
| CT-V02 | Declaração com inicialização, nos três tipos | `int x = 10;` `float y = 1.5;` `char c = 'a';` | 24 | três `Declaracao`, cada uma com um `Literal` do tipo correspondente |
| CT-V03 | Atribuição simples | `int x;` `x = 5;` | 16 | `Atribuicao(x, Literal 5)` |
| CT-V04 | Precedência de `*` sobre `+` | `r = a + b * 2;` (com `int a; int b; int r;`) | 26 | `Atribuicao(r, +(a, *(b, 2)))` |
| CT-V05 | Parênteses alteram a precedência | `r = (a + b) * 2;` | 28 | `Atribuicao(r, *(+(a, b), 2))`; os parênteses não viram nó |
| CT-V06 | Associatividade à esquerda | `r = a - b - c;` | 29 | `-( -(a, b), c )`, e não `-(a, -(b, c))` |
| CT-V07 | Expressão relacional | `if (a <= b) { a = b; }` | — | `Se` com condição `<=(a, b)` |
| CT-V08 | `if` sem `else` | `int x;` `x = 1;` `if (x > 0) { x = 2; }` | 28 | `Se` com 2 filhos (condição e bloco) |
| CT-V09 | `if` com `else` | exemplo **Estrutura condicional** da interface 🖥 | — | `Se` com 3 filhos (condição, bloco e bloco do `else`) |
| CT-V10 | `while` | `while (i <= n) { i = i + 1; }` | — | `Enquanto(<=(i, n), Bloco)` |
| CT-V11 | Blocos aninhados (`while` › `while` › `if`/`else`) | ver [Entradas longas](#entradas-longas) | 68 | profundidade de blocos 3; `Se` dentro de `Enquanto` dentro de `Enquanto` |
| CT-V12 | Programa com várias construções | exemplo **Laço de repetição** 🖥 | 69 | 3 `Declaracao`, 3 `Atribuicao`, `Enquanto`, `Se` com `else`, `Retorno` |
| CT-V13 | Comentários não afetam a árvore | exemplo **Comentários e constantes** 🖥 | — | mesma AST do programa sem os comentários |
| CT-V14 | As duas técnicas concordam | todos os casos CT-V01 a CT-V13 | — | a AST obtida pela análise LL(1) é igual à obtida pela SLR(1) |

Fora do escopo do MiniC e, por isso, sem caso válido: expressões lógicas (`&&`, `||`, `!`), `for` e funções com parâmetros. Essas construções aparecem como casos **inválidos** (CT-L06 e CT-S11).

## 2. Erros léxicos

Resultado esperado em todos: HTTP 200, `sucesso = false`, erro em `erros` com o código, a linha e a coluna indicados, mensagem e dica; os demais tokens continuam na lista; `sintatico.executado = false`.

| ID | Objetivo | Entrada (trecho) | Erro esperado | Posição |
| --- | --- | --- | --- | --- |
| CT-L01 | Caractere não reconhecido | `int x;` `x = 10 @ 2;` | `CARACTERE_INVALIDO` (`@`) | 3:12 |
| CT-L02 | Literal real malformado | `float nota;` `nota = 7.;` | `NUMERO_MALFORMADO` (`7.`) | 3:12 |
| CT-L03 | Inteiro com zero à esquerda | `int idade;` `idade = 018;` | `NUMERO_COM_ZERO_A_ESQUERDA` (`018`) | 3:13 |
| CT-L04 | Constante de caractere longa | `char c;` `c = 'ab';` | `CARACTERE_LONGO` (`'ab'`) | 3:9 |
| CT-L05 | Comentário não fechado | `int x; /* fim` | `COMENTARIO_NAO_FECHADO` | 2:12 |
| CT-L06 | Símbolo de C fora do MiniC | `int x;` `x++;` | `SIMBOLO_FORA_DO_MINIC` (`++`), com dica de reescrita | 3:6 |
| CT-L07 | String fora do MiniC | `int x;` `x = "oi";` | `STRING_FORA_DO_MINIC` | 3:9 |
| CT-L08 | Vários erros numa análise | exemplo **Erros léxicos: C fora do MiniC** 🖥 | 7 erros, cada um com dica | — |

## 3. Erros sintáticos

Resultado esperado em todos: HTTP 200, nenhum erro léxico, `sintatico.executado = true`, `sintatico.sucesso = false`, `sintatico.ast = null` e um erro em `sintatico.erros` com `tipo = "ERRO_SINTATICO"`, o token **encontrado**, a lista **esperado**, linha e coluna do token encontrado, a regra da gramática, mensagem no formato *"Erro sintático na linha L, coluna C: ao analisar Z, esperava X, mas encontrou Y."* e dica.

| ID | Objetivo | Entrada | Encontrado | Esperados devem incluir | Posição |
| --- | --- | --- | --- | --- | --- |
| CT-S01 | Falta de `;` | `int x;` `x = 1` (sem `;`) | `return` | `;` | 4:5 |
| CT-S02 | Falta de `)` | `int x;` `if (x > 0 { x = 1; }` | `{` | `)` | 3:15 |
| CT-S03 | Falta de `}` no fim | programa `int main() { return 0;` | fim do código | `}` | fim |
| CT-S04 | Expressão sem operando | `int x;` `if (x > ) { x = 1; }` | `)` | identificador, literal, `(` | 3:13 |
| CT-S05 | `else` sem `if` | `int x;` `else { x = 1; }` | `else` | início de comando ou `}` | 3:5 |
| CT-S06 | Operadores consecutivos | `int x;` `x = 1 + * 2;` | `*` | identificador, literal, `(` | 3:13 |
| CT-S07 | Palavra reservada no lugar de identificador | `int while;` | `while` | identificador | 2:9 |
| CT-S08 | Fim inesperado no meio de uma construção | programa `int main() { int x; x =` | fim do código | identificador, literal, `(` | fim |
| CT-S09 | Código depois do fim do programa | programa `int main() { return 0; } int x;` | `int` | fim do código | 1:26 |
| CT-S10 | Dois erros na mesma análise (recuperação) | exemplo **Programa com erros intencionais** sem o `@` (ver [Entradas longas](#entradas-longas)) | `)` e `}` | — | 4:13 e 6:5 |
| CT-S11 | C válido fora do MiniC: `if` sem chaves | `int x;` `if (x > 0) x = 1;` | `x` | `{`, com dica "no MiniC, o bloco entre chaves é obrigatório" | 3:16 |

Em CT-S10, o resultado esperado são **exatamente dois** erros sintáticos, nessa ordem, sem erros em cascata.

## 4. Erros semânticos (etapa 5, implementada em 03/12/2026)

Lista prevista. Será confirmada ou reduzida quando o escopo da etapa 5 for fechado. Todos os casos passam sem erro pelas análises léxica e sintática.

| ID | Objetivo | Entrada (trecho) | Resultado esperado |
| --- | --- | --- | --- |
| CT-M01 | Variável não declarada | `x = 1;` | erro semântico: identificador `x` não declarado, linha 2 |
| CT-M02 | Redeclaração no mesmo escopo | `int x;` `float x;` | erro semântico: `x` já declarado na linha 2 |
| CT-M03 | Uso fora do escopo | `if (1 > 0) { int y; }` `y = 2;` | erro semântico: `y` não declarado neste escopo |
| CT-M04 | Tipos diferentes na atribuição (se suportado) | `int x;` `x = 1.5;` | **aviso**, não erro: em C a conversão é implícita, e todo programa MiniC deve continuar sendo C válido |
| CT-M05 | Tabela de símbolos | exemplo **Declaração e atribuição** 🖥 | tabela com `idade` (int), `altura` (float) e `inicial` (char), cada uma com a linha da declaração |

## 5. Casos de borda

| ID | Objetivo | Entrada | Resultado esperado | Estado |
| --- | --- | --- | --- | --- |
| CT-B01 | Código vazio 🖥 | campo vazio | a interface mostra *Informe um código-fonte antes de solicitar a análise.* sem enviar; direto na API: HTTP 400, `CODIGO_VAZIO` | coberto (etapa 2) |
| CT-B02 | Só espaços 🖥 | espaços, tabulações e quebras de linha | HTTP 400, `CODIGO_EM_BRANCO` | coberto (etapa 2) |
| CT-B03 | Só comentários | `// apenas um comentário` e `/* e outro */` | 0 tokens, 2 comentários, nenhum erro léxico; **um erro sintático**: esperava `int`, encontrou o fim do código | aprovado |
| CT-B04 | Programa com um único comando | `int main() { return 0; }` | 9 tokens; AST `Programa(Bloco(Retorno(Literal 0)))` | aprovado |
| CT-B05 | Aninhamento profundo | 20 `if (1 > 0) {` aninhados, um `x = 1;` no centro | AST com 20 nós `Se` em cadeia; resposta em menos de 1 s; a interface permite recolher subárvores 🖥 | aprovado |
| CT-B06 | Entrada acima do limite | 20 001 caracteres | HTTP 413, `CODIGO_MUITO_GRANDE`; nenhuma análise é feita | coberto (etapa 2) |
| CT-B07 | Entrada no limite | exatamente 20 000 caracteres de programa válido | HTTP 200, análise completa | aprovado |
| CT-B08 | Erro léxico seguido de código sintaticamente válido | ver [Entradas longas](#entradas-longas) | 23 tokens, 1 erro léxico (`CARACTERE_INVALIDO`, `$`, 3:11), `sintatico.executado = false` e `sintatico.motivo` explicando que é preciso corrigir os erros léxicos; **nenhum** erro sintático | aprovado |
| CT-B09 | Exemplo pronto, fluxo completo 🖥 | cada um dos cinco exemplos válidos da interface | tokens, passo a passo e AST exibidos; os lexemas da tabela, as posições no código e as folhas da AST correspondem entre si | aprovado |

## Entradas longas

**CT-V11**

```c
int main() {
    int i;
    int j;
    i = 0;
    while (i < 3) {
        j = 0;
        while (j < 3) {
            if (i == j) {
                j = j + 2;
            } else {
                j = j + 1;
            }
        }
        i = i + 1;
    }
    return 0;
}
```

**CT-S10**

```c
int main() {
    int x;
    x = 10;
    if (x > ) {
        x = x + 1
    }
    return 0;
}
```

**CT-B08**

```c
int main() {
    int x;
    x = 1 $ 2;
    x = x + 1;
    return 0;
}
```

## Resumo

| Categoria | Casos | Aprovados em 16/11/2026 | Pendentes |
| --- | --- | --- | --- |
| Válidos (CT-V) | 14 | 14 | 0 |
| Erros léxicos (CT-L) | 8 | 8 | 0 |
| Erros sintáticos (CT-S) | 11 | 11 | 0 |
| Erros semânticos (CT-M) | 5 | 5 | 0 |
| Borda (CT-B) | 9 | 9 | 0 |
| **Total** | **47** | **47** | **0** |

A métrica de cobertura usada no artigo é a **proporção de casos aprovados sobre os 47 definidos**, por categoria.

## Alterações

| Data | Caso | Mudança | Justificativa |
| --- | --- | --- | --- |
| 15/11/2026 | todos | versão inicial | — |
| 16/11/2026 | todos os CT-S | o campo do erro chama-se `esperado` (e não `esperados`), e `encontrado` é o lexema em texto | alinhamento com o formato pedido no enunciado da etapa 4; as entradas, posições e quantidades de erros não mudaram |
| 16/11/2026 | critério geral | `sucesso` (no topo da resposta) continua valendo só para a análise léxica; o resultado sintático está em `sintatico.sucesso` | preservar o significado dos campos da etapa 3 |
| 16/11/2026 | CT-V (formato da AST) | os dados próprios de cada nó ficam em `atributos`, e todo nó tem também `linhaFim`, `colunaFim` e `regra`; em `OperacaoBinaria`, a posição cobre a expressão inteira, e a do operador fica em `atributos` | formato sugerido no enunciado da etapa 4; as árvores esperadas não mudaram |
| 16/11/2026 | CT-B07 | o passo a passo não é devolvido para programas com mais de 400 tokens | limite acrescentado para a resposta não ficar grande demais; a AST continua completa |
