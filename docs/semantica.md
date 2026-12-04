# Análise semântica do MiniC (etapa 5)

O scanner reconhece as palavras, o parser verifica se elas formam frases da gramática, e a **análise semântica** verifica se as frases **fazem sentido**. Em

```c
int x = 10;
total = x + 5;
```

os tokens estão certos e a gramática aceita a atribuição, mas `total` nunca foi declarada: é um **erro semântico**, diferente de um erro léxico (caractere inválido) e de um erro sintático (estrutura gramatical inválida).

Este documento registra o escopo da análise (o que foi e o que não foi implementado), a tabela de símbolos, a estratégia, o contrato da resposta, as decisões de projeto, exemplos e limitações. O código está em [`backend/src/semantico.js`](../backend/src/semantico.js) e a interface em [`frontend/public/js/semantico.js`](../frontend/public/js/semantico.js).

## 1. Escopo

### 1.1 Decisão central: seguir o C

O MiniC é um subconjunto **estrito** de C: todo programa MiniC válido é um programa C válido ([`minic.md`](minic.md)). Para a análise semântica isso foi levado até o fim: o AnalisaC só **recusa** (erro) o que um compilador C também recusaria, ou o que não tem significado. O que o C aceita, mas provavelmente não é o que o estudante queria, vira **alerta**: o programa é aceito, e a interface explica o risco.

Essa decisão já estava registrada antes da implementação, no caso **CT-M04** de [`casos-de-teste.md`](casos-de-teste.md) e no artigo (Tarefa 4): `int x; x = 1.5;` deve gerar **aviso, não erro**, porque em C a conversão é implícita. Uma primeira versão desta etapa tratava esses casos como erro, seguindo o exemplo do enunciado ("a linguagem não permite atribuir float a int"); ao conferir com o CT-M04, a decisão anterior foi mantida e aplicada a todas as conversões que o C aceita.

| Gravidade | Quando | Efeito |
| --- | --- | --- |
| **Erro** (`ERRO_SEMANTICO`) | o C recusaria o programa, ou ele não tem significado | `semantico.sucesso = false` |
| **Alerta** (`ALERTA_SEMANTICO`) | o C aceita, mas há perda de valor ou um provável engano | o programa é aceito; o alerta aparece com selo próprio |

### 1.2 Regras implementadas

| Código da regra | Gravidade | O que verifica | Exemplo |
| --- | --- | --- | --- |
| `IDENTIFICADOR_NAO_DECLARADO` | erro | todo nome usado (lido ou como destino de atribuição) foi declarado antes, no escopo atual ou num escopo que o envolve | `total = x + 5;` |
| `REDECLARACAO` | erro | o mesmo nome não é declarado duas vezes no **mesmo** escopo | `int x; float x;` |
| `USO_INVALIDO_DE_FUNCAO` | erro | `main` não é usada como variável (nem lida, nem atribuída) | `main = 2;` |
| `DIVISAO_POR_ZERO` | erro | divisão inteira cujo divisor é a constante `0` | `a = a / 0;` |
| `CONVERSAO_COM_PERDA` | alerta | `float` guardado em `int` ou `char` (descarta a fração); `int` guardado em `char` (pode não caber), exceto constante de 0 a 127 | `int x = 1.5;` |
| `COMPARACAO_COMO_NUMERO` | alerta | resultado de comparação guardado em variável, usado numa conta ou devolvido no `return` (em C vale 1 ou 0) | `int b = a < 2;` |
| `COMPARACAO_SUSPEITA` | alerta | comparação entre um número e um resultado de comparação, ou entre dois resultados com `<`, `<=`, `>`, `>=` | `(1 < x) < 5` |
| `CONDICAO_NAO_LOGICA` | alerta | a condição de `if`/`while` não é uma comparação (em C, zero é falso) | `if (x) { ... }` |
| `RETORNO_COM_CONVERSAO` | alerta | `return` de `float` em `main`, que devolve `int` | `return 1.5;` |
| `VARIAVEL_NAO_INICIALIZADA` | alerta | leitura de uma variável antes de qualquer atribuição, na ordem do texto (uma vez por variável) | `int a; int b = a;` |
| `VARIAVEL_NAO_USADA` | alerta | variável declarada e nunca lida (atribuir não conta como uso) | `int a; a = 2;` |
| `CODIGO_INALCANCAVEL` | alerta | comando depois de um `return` no mesmo bloco (uma vez por bloco) | `return 0; x = 1;` |

Também fazem parte da análise, sem gerar diagnóstico próprio:

- **escopos aninhados**: o programa (global), a função `main` e cada bloco `{ }` — inclusive os de `if`, `else` e `while` — têm escopo próprio;
- **sombreamento**: declarar num bloco interno um nome que já existe fora é permitido (como em C); a tabela registra qual símbolo foi sombreado;
- **tipos de expressão**: cada expressão da AST recebe um tipo (`int`, `float`, `char` ou `lógico`), devolvido em `anotacoes`.

### 1.3 Regras não implementadas, e por quê

| Verificação | Por que ficou de fora |
| --- | --- |
| Chamada de função: número e tipos dos argumentos, função declarada antes do uso | O MiniC não tem funções além de `main` nem chamadas de função (decisão da etapa 1, mantida na gramática da etapa 4). Não há o que verificar. |
| Tipo do retorno de outras funções | Pelo mesmo motivo: só existe `main`, cujo retorno (`int`) **é** verificado. |
| Fluxo de controle: variável **possivelmente** não inicializada em algum caminho, `return` ausente em algum caminho | Exige análise de fluxo de dados (grafo de fluxo de controle), assunto de otimização. A verificação de inicialização segue a ordem do texto (ver limitações). Em C, `main` sem `return` devolve 0. |
| Conversões explícitas (cast), sobrecarga de operadores, tipos genéricos, ponteiros, vetores, `struct` | Não existem no MiniC. |
| Overflow de constantes (por exemplo, `int x = 99999999999;`) | Depende do tamanho do `int` na máquina-alvo; fica para uma etapa de geração de código. |
| Divisão por zero que só aparece com valores calculados (`a / (b - b)`) | Exige avaliar expressões em tempo de compilação (propagação de constantes). Só a constante literal `0` é apontada. |
| Divisão real por `0.0` | Em ponto flutuante, `1.0 / 0.0` resulta em infinito; não é acusada. |

## 2. Tabela de símbolos

### 2.1 Estrutura

Durante o percurso, o analisador mantém uma **pilha de escopos abertos**. Cada escopo da pilha tem um `Map` de nome → símbolo:

```
topo →  bloco (linha 3)   { y, x }
        main              { x }
base →  global            { main }
```

- **Abrir escopo**: ao entrar em `main` e em cada bloco `{ }`, um escopo novo é empilhado.
- **Fechar escopo**: ao sair do bloco, ele é desempilhado e seus nomes deixam de ser visíveis (nesse momento são gerados os alertas de variável não usada).
- **Busca**: do topo (escopo mais interno) para a base. A primeira ocorrência encontrada vence: é isso que implementa o sombreamento.
- **Declaração**: verifica só o escopo do topo (redeclaração); se o nome existir num escopo de baixo, o símbolo novo é registrado como **sombreando** o antigo.

Além da pilha, o analisador guarda a lista de **todos** os escopos (com o pai de cada um, formando uma árvore) e de **todos** os símbolos, inclusive os de escopos já fechados. Essas duas listas são a tabela de símbolos da resposta.

### 2.2 Atributos de cada símbolo (`tabelaSimbolos[]`)

| Campo | Significado |
| --- | --- |
| `id` | índice do símbolo na tabela |
| `nome` | o identificador |
| `categoria` | `"variável"` ou `"função"` (só `main`) |
| `tipo` | `int`, `float` ou `char` (para `main`, o tipo devolvido: `int`) |
| `escopo`, `escopoId`, `nivel` | nome e índice do escopo da declaração; nível de aninhamento (global = 0, main = 1, blocos = 2, 3...) |
| `linha`, `coluna`, `linhaFim`, `colunaFim` | posição do **identificador** na declaração (a mesma do token na tabela de tokens) |
| `inicializado` | se recebeu valor em algum ponto do percurso |
| `inicializadoNaDeclaracao` | se a declaração tem `= expressão` |
| `usado`, `usos[]` | se foi lido, e as posições de cada leitura |
| `atribuicoes[]` | posições onde recebe valor (o valor inicial e o destino de cada atribuição) |
| `sombreia` | `null` ou `{ escopo, simbolo, linha, coluna }` do símbolo de fora que ele esconde |
| `no` | o nó da AST que criou o símbolo (`{ tipo, rotulo, linha, coluna, linhaFim, colunaFim }`) |

### 2.3 Escopos (`escopos[]`)

`{ id, nome, tipo, pai, nivel, linha, coluna, linhaFim, colunaFim }`, com `tipo` em `global`, `função`, `bloco`, `if`, `else` ou `while`. Os nomes são legíveis: `global`, `main`, `bloco (linha 4)`, `bloco do if (linha 9)`, `bloco do else (linha 11)`, `bloco do while (linha 13)`.

### 2.4 Formato de apresentação

Na interface, a tabela é organizada **por escopo**, em árvore (cada escopo recuado dentro do pai), com uma tabela por escopo e as colunas Nome, Categoria, Tipo, Linha, Coluna, Inicializado, Usos e Observação (sombreamento, nunca lida). Clicar num símbolo destaca no código a **declaração** (azul), as **leituras** (verde, pontilhado) e os pontos onde **recebe valor** (âmbar, tracejado), e mostra o detalhe ao lado, com o nó da AST de origem.

O botão **Ver em texto** mostra o mesmo conteúdo no formato do enunciado. Para

```c
int main() {
    int x = 10;
    {
        float y = 2.5;
        int x = 20;
        y = y + x;
    }
    return x;
}
```

o texto é:

```
Escopo global:
  main: função que devolve int, linha 1, coluna 5

  Escopo da função main (linha 1):
    x: int, linha 2, coluna 9, inicializado, usado 1x

    Escopo bloco (linha 3):
      y: float, linha 4, coluna 15, inicializado, usado 1x
      x: int, linha 5, coluna 13, inicializado, usado 1x, sombreia x de main
```

**Exportar tabela (JSON)** mostra `escopos` e `tabelaSimbolos` exatamente como vieram do backend.

## 3. Estratégia

**Percurso da AST (tree walk) em passada única**, com a pilha de escopos como estado, escrito à mão em JavaScript, no backend, sem dependências novas.

- **Por que percorrer a AST**: a AST da etapa 4 já tem exatamente o que a semântica precisa (declarações com tipo e nome, atribuições, expressões com operador, posição de cada nó) e nada do que atrapalha (parênteses, chaves, ponto e vírgula). Cada tipo de nó tem uma função de visita com as suas regras; é a abordagem mais fácil de explicar ao estudante e a que o modo guiado da interface mostra passo a passo.
- **Por que uma passada só**: o MiniC, como o C para variáveis locais, exige declarar antes de usar, e não tem funções que se chamem mutuamente. Ao chegar num uso, tudo o que pode ser visível já foi declarado. Há só uma pré-coleta leve das declarações, usada **apenas** para enriquecer a mensagem de "não declarado" (por exemplo, "existe uma declaração de x na linha 7, mas ela vem depois deste uso").
- **Por que no backend e em JavaScript**: o scanner e o parser já estão lá; a semântica recebe a AST na mesma chamada, sem serialização extra, e os testes reutilizam a infraestrutura (`node --test`). Não existe biblioteca pronta para a semântica de um subconjunto próprio de C, e escrevê-la à mão deixa cada regra visível no código.
- **Ordem do percurso**: pré-ordem, na ordem do texto. Numa declaração com valor inicial, o símbolo é registrado **antes** de avaliar o valor, como em C (o escopo de um nome começa logo depois do declarador): em `int x = x + 1;` dentro de um bloco, o `x` da direita já é o novo `x`, ainda sem valor, e o analisador explica isso.

Cada expressão devolve o seu tipo. Comparações devolvem `lógico`, que em C vale 1 ou 0; em contas, `char` e `lógico` entram como `int`, e se houver um `float` o resultado é `float`. Uma expressão com identificador não declarado devolve o tipo interno `erro`, que nenhuma verificação seguinte acusa: é assim que se evitam **erros em cascata**.

### 3.1 Tratamento de erros semânticos

- **A análise nunca para no primeiro erro**: o percurso vai até o fim e relata todos os diagnósticos independentes, ordenados por posição.
- **Sem cascata**: um nome não declarado é apontado **uma vez**; as outras ocorrências ficam em `outrasOcorrencias` do mesmo diagnóstico. Expressões que dependem dele não geram erros de tipo. Uma redeclaração não substitui o símbolo original (vale a primeira declaração).
- **Mensagens didáticas**: cada diagnóstico traz a posição ("Erro semântico na linha 3, coluna 5: ..."), a **regra violada** em linguagem acessível (`explicacao`), uma **sugestão de correção** calculada para o caso (`sugestao`), o **nó da AST** que o originou (`no`) e, quando existe, um trecho **relacionado** (a primeira declaração, numa redeclaração; a declaração fora do escopo, num uso fora do bloco).
- **Sugestões contextuais** para nome não declarado: se a declaração existe mas vem depois, sugere movê-la; se existe num bloco já fechado, explica o escopo; se há um nome visível parecido (distância de edição até 2), pergunta "Você quis dizer 'soma'?".
- **Nada interno vaza**: as mensagens são montadas a partir da AST e da tabela; não há rastreamento de pilha nem caminhos de arquivo.

## 4. Fluxo e decisão sobre erros léxicos e sintáticos

```
código → scanner → tokens ─┬─ erro léxico? → sintática e semântica NÃO executadas
                           └─ parser → erro sintático? → semântica NÃO executada
                                     └─ AST → análise semântica → tabela de símbolos + diagnósticos
```

**Decisão: a análise semântica só roda sobre uma AST completa.** Com erro léxico, o parser já não é executado (decisão da etapa 4); com erro sintático, a AST não é construída. Uma AST parcial produziria diagnósticos sem sentido: por exemplo, se a declaração `int x = 1` (sem `;`) fosse descartada pela recuperação de erros, todo uso posterior de `x` seria acusado como "não declarado". Os erros léxicos e sintáticos continuam sendo apresentados normalmente.

Quando não executa, o campo `semantico` vem com `executado: false` e um `motivo` em linguagem acessível ("A análise semântica não foi executada porque há erro sintático..."), que a interface mostra na caixa de resultado e na seção semântica. Isso é testado no backend, no endpoint, na interface (jsdom) e no navegador.

## 5. Contrato: campo `semantico` de `POST /api/analisar`

Os campos das etapas 3 e 4 continuam iguais (`sucesso`, `erros`, `tokens`, `resumo`... referem-se à análise léxica; `sintatico` à sintática). A etapa 5 acrescenta o campo `semantico`:

| Campo | Tipo | Conteúdo |
| --- | --- | --- |
| `executado` | booleano | `false` quando há erro léxico ou sintático |
| `motivo` | texto ou `null` | por que não foi executada |
| `sucesso` | booleano | `true` se não há **erro** semântico (alertas não contam) |
| `estrategia` | texto ou `null` | descrição da estratégia usada |
| `tabelaSimbolos` | lista | símbolos (seção 2.2); parcial quando há erros |
| `escopos` | lista | escopos (seção 2.3) |
| `erros` | lista | diagnósticos com `gravidade: "erro"` |
| `alertas` | lista | diagnósticos com `gravidade: "alerta"` |
| `anotacoes` | lista | `{ tipoNo, linha, coluna, linhaFim, colunaFim, tipo }` de cada expressão da AST |
| `resumo` | objeto | `{ simbolos, escopos, erros, alertas }` |
| `passos` | lista ou `null` | passo a passo do percurso (programas de até 400 tokens) |
| `passosOmitidos` | booleano | `true` se o passo a passo passou de 3 000 passos e foi cortado |

Cada diagnóstico:

```json
{
  "tipo": "ERRO_SEMANTICO",
  "gravidade": "erro",
  "regra": "IDENTIFICADOR_NAO_DECLARADO",
  "titulo": "Identificador não declarado",
  "linha": 3, "coluna": 5, "linhaFim": 3, "colunaFim": 9,
  "mensagem": "Erro semântico na linha 3, coluna 5: o identificador 'total' foi usado como destino de uma atribuição, mas não foi declarado neste escopo nem em escopos externos.",
  "explicacao": "A regra da linguagem exige que todo identificador seja declarado (com int, float ou char) antes de ser usado, no mesmo escopo ou num escopo que envolva o uso.",
  "sugestao": "Declare a variável antes de usá-la, por exemplo: int total;",
  "no": { "tipo": "Atribuicao", "rotulo": "Atribuição: total =", "linha": 3, "coluna": 5, "linhaFim": 3, "colunaFim": 18 },
  "relacionado": null,
  "outrasOcorrencias": []
}
```

Um alerta tem o mesmo formato, com `"tipo": "ALERTA_SEMANTICO"` e `"gravidade": "alerta"`.

Cada passo do modo guiado: `{ acao, descricao, trecho, pilha, simbolo?, diagnostico? }`, em que `acao` é `abrir-escopo`, `fechar-escopo`, `declarar`, `consultar`, `verificar-tipo`, `verificar-operacao`, `verificar-condicao`, `retorno`, `diagnostico` ou `fim`, e `pilha` é a foto da pilha de escopos naquele momento (`[{ escopo, id, simbolos: [{ nome, tipo, inicializado }] }]`, da base para o topo).

Como na etapa 4, erros de análise não são erros da requisição: a resposta é **HTTP 200** com `semantico.sucesso: false`. Requisição vazia, JSON inválido e código grande demais continuam com 400, 413 e 415, como na etapa 2.

## 6. Exemplos de entrada e saída

**Válido** (`int resultado = 10 + 5 * 2;` dentro de `main`, seguido de `return resultado;`):

```json
"semantico": {
  "executado": true, "sucesso": true,
  "tabelaSimbolos": [
    { "nome": "main", "categoria": "função", "tipo": "int", "escopo": "global", "linha": 1, "coluna": 5, ... },
    { "nome": "resultado", "categoria": "variável", "tipo": "int", "escopo": "main", "linha": 2, "coluna": 9, "inicializado": true, "usado": true, ... }
  ],
  "erros": [], "alertas": [], ...
}
```

**Com erro e alerta** (exemplo "Erros semânticos intencionais" da interface, resumido):

| Linha | Código | Diagnóstico |
| --- | --- | --- |
| 3 | `total = x + 5;` | erro `IDENTIFICADOR_NAO_DECLARADO` — sugestão: `int total;` |
| 8 | `y = 2;` | erro `IDENTIFICADOR_NAO_DECLARADO` — "havia uma variável y declarada na linha 5, mas dentro de “bloco (linha 4)”, que termina na linha 7" |
| 9 | `int x = 3;` | erro `REDECLARACAO` — relacionado: primeira declaração na linha 2 |
| 11 | `x = media / 2;` | alerta `CONVERSAO_COM_PERDA` — float em int descarta a fração |
| 12 | `if (x) {` | alerta `CONDICAO_NAO_LOGICA` — sugestão: `if (x != 0)` |
| 13 | `return media;` | alerta `RETORNO_COM_CONVERSAO` |

**Com erro sintático**: `semantico` vem com `executado: false`, `tabelaSimbolos: []`, `erros: []` e `motivo` explicando que a semântica depende da AST.

## 7. Interface

A seção **Análise semântica do código enviado** aparece abaixo da sintática:

- **Situação**: concluída, concluída com alertas, com erros ou não executada (com o motivo).
- **Diagnósticos**: um cartão por erro ou alerta, com o **selo da fase**, título, mensagem com linha e coluna, **Regra violada**, **Como corrigir**, **Nó da AST** e trecho relacionado. Botões: **Ver no código** (destaca o trecho, as outras ocorrências e o trecho relacionado), **Ver nó na AST** (seleciona e abre o nó na árvore sintática, que passa a mostrar os diagnósticos daquele nó) e, com o assistente de IA ligado, **Entender erro/alerta com IA**.
- **Código analisado**: fica fixo ao lado enquanto se rola a seção. Os trechos com diagnóstico vêm sublinhados desde o início (ondulado para erro, pontilhado para alerta), com ✖ ou ⚠ na margem da linha.
- **Passo a passo da análise semântica** (modo guiado): botões Início, Anterior, Próximo, Fim e Reproduzir. Cada passo diz o que o analisador fez (abriu escopo, declarou, procurou um nome, conferiu tipos...), destaca o trecho no código e mostra a **pilha de escopos** com o topo em cima.
- **Tabela de símbolos** por escopo, interativa (seção 2.4), com **Ver em texto** e **Exportar tabela (JSON)**.

**Relação com a AST**: no detalhe de um nó da árvore sintática aparecem, quando existem, o **tipo calculado** pela análise semântica, o **símbolo criado** (para declarações) e os **diagnósticos semânticos** daquele nó.

**Distinção entre as fases**: todo erro, nas três análises, tem um selo com símbolo e nome escritos — **Aa Erro léxico**, **{ } Erro sintático**, **x:T Erro semântico** e **⚠ Alerta semântico** — além da cor (âmbar, vinho, azul). A distinção não depende só da cor. A caixa de resultado mostra uma caixa por fase.

## 8. Logs visíveis

Para apoiar a depuração (e para colar num pedido de ajuda a uma IA, como sugere o enunciado):

- **Backend**: com `ANALISAC_LOG=1` (ligado no `compose.yaml`), cada análise gera uma linha no log do contêiner, sem copiar o código do estudante:

  ```
  [analisar] 5 linha(s), 20 token(s) | léxico: ok | sintático: ok | semântico: 1 erro(s), 0 alerta(s), 2 símbolo(s) [IDENTIFICADOR_NAO_DECLARADO@3:5] | 1 ms
  ```

  Ver com `docker compose logs -f backend`.
- **Navegador**: cada resposta gera um `console.info` com o resumo das três fases, a lista de diagnósticos e a tabela de símbolos (abra com F12 → Console).

## 9. Novidade do trabalho nesta etapa

O que o AnalisaC passa a oferecer na análise semântica, combinado na mesma tela das análises léxica e sintática:

1. **Explicação da regra violada**, separada da mensagem, em linguagem acessível, para cada diagnóstico.
2. **Sugestão automática de correção calculada para o caso**: declarar a variável; mover a declaração que vem depois do uso; explicar o escopo do bloco já fechado; "você quis dizer 'soma'?"; trocar a declaração repetida por atribuição; escrever `if (x != 0)`.
3. **Erro × alerta seguindo o C**: o estudante vê a diferença entre o que o compilador recusa e o que ele aceita, mas é suspeito (conversões com perda, comparação usada como número, condição sem comparação).
4. **Tabela de símbolos interativa por escopo**, ligada ao código (declaração, leituras e atribuições destacadas com estilos diferentes) e à AST (cada símbolo aponta o nó que o criou).
5. **Ligação nos dois sentidos entre diagnóstico e AST**: do diagnóstico se vai ao nó; do nó se veem o tipo calculado, o símbolo criado e os diagnósticos.
6. **Modo guiado** do percurso da AST com a pilha de escopos visível a cada passo.
7. **Assistente de IA** (opcional, Ollama + Llama 3.2) que explica um diagnóstico semântico ou um símbolo a partir dos fatos calculados pelo analisador.

Cuidado com a afirmação de novidade: os itens acima são o que o AnalisaC faz e foi testado. Se cada um deles é uma **lacuna** na literatura precisa ser verificado no quadro comparativo do artigo, artigo por artigo, antes de ser afirmado; a etapa 7 (avaliação) mede se ajudam de fato.

**Pergunta de avaliação ligada à novidade** (escala de 1 a 5, para o formulário da etapa 7):

- "A explicação da regra violada e a sugestão de correção ajudaram você a entender e corrigir o erro semântico."
- "Ver a tabela de símbolos ligada ao código e à árvore ajudou você a entender o que é escopo e sombreamento."

## 10. Testes

| Suíte | Arquivo | O que cobre |
| --- | --- | --- |
| Unitários do analisador | `backend/test/semantico.test.js` | positivo e negativo de cada regra; escopos e sombreamento; casos de borda (corpo vazio, só declarações, só constantes, 30 blocos aninhados, fim no meio de uma construção, erro léxico); campos e mensagens; consistência com a AST e os tokens; passo a passo; casos CT-M01 a CT-M05 |
| Endpoint | `backend/test/analisar.test.js` | contrato com `semantico`; erro semântico com tabela parcial; erro sintático e léxico não executam a semântica; campos das etapas 3 e 4 preservados; entrada vazia; nada interno exposto; log por análise |
| IA | `backend/test/ia.test.js` | contexto enviado ao modelo para diagnóstico semântico e símbolo |
| Interface (jsdom) | `frontend/test/semantico.test.js` | tabela por escopo, seleção de símbolo, formato em texto, JSON; diagnósticos com selo, regra, correção e nó; destaque; ir ao nó da AST; tipo no detalhe do nó; alertas; selos das três fases; modo guiado; exemplos; entrada grande; texto do servidor nunca vira HTML |
| Ponta a ponta | `e2e/testes/semantico.spec.js` | o mesmo, no navegador real contra o Docker Compose |

Comandos e resultados em [`testes.md`](testes.md).

## 11. Limitações conhecidas

- **Inicialização segue a ordem do texto**: `int x; if (c > 0) { x = 1; } y = x;` não gera alerta (x recebeu valor no texto antes do uso, mesmo que só num caminho). Num laço, `while (...) { y = x; x = 1; }` gera alerta, mesmo que a primeira volta não leia `x` (não há como saber sem análise de fluxo).
- **Só o primeiro uso sem valor** de cada variável é apontado.
- **Código inalcançável** só é detectado depois de um `return` no mesmo bloco; um `return` nos dois ramos de um `if` não marca o que vem depois.
- **Divisão por zero** só com a constante literal `0`.
- **Não há funções**, então não há verificação de chamadas.
- **O passo a passo** só é registrado para programas de até 400 tokens (a tabela e os diagnósticos são completos para qualquer tamanho).

## 12. Relação com a etapa 6

A etapa 6 trata da **representação semântica** e da experiência didática ampliada. Esta etapa já deixa prontos os dados para isso:

- `anotacoes` traz o tipo de cada expressão da AST: é a base da **árvore anotada** (AST com o tipo em cada nó), que hoje aparece só no detalhe do nó selecionado;
- cada símbolo aponta o nó da AST que o criou, e cada uso (`usos`) aponta a posição do identificador: são as **relações entre identificadores e declarações** que a etapa 6 pode desenhar;
- o passo a passo com a pilha de escopos pode ser estendido para mostrar a árvore anotada sendo construída.
