# Registro de testes do AnalisaC

Este arquivo registra as execuções relevantes dos testes automatizados durante o desenvolvimento, incluindo as falhas encontradas e como foram corrigidas. Os números vêm da saída das próprias ferramentas.

## Suítes existentes

| Suíte | Local | Ferramenta | Tipo | Comando |
| --- | --- | --- | --- | --- |
| Backend — scanner (etapa 3) | `backend/test/scanner.test.js` | `node --test` | Unitário | `cd backend && npm test` |
| Backend — parser, tabelas e AST (etapa 4) | `backend/test/parser.test.js` | `node --test` | Unitário | `cd backend && npm test` |
| Backend — assistente de IA, com Ollama simulado (opcional) | `backend/test/ia.test.js` | `node --test` | Unitário e endpoint | `cd backend && npm test` |
| Backend — rotas da etapa 1 | `backend/test/api.test.js` | `node --test` | Endpoints / regressão | `cd backend && npm test` |
| Backend — validação | `backend/test/validacao.test.js` | `node --test` | Unitário | `cd backend && npm test` |
| Backend — processamento | `backend/test/processamento.test.js` | `node --test` | Unitário | `cd backend && npm test` |
| Backend — `POST /api/analisar` | `backend/test/analisar.test.js` | `node --test` | Endpoints | `cd backend && npm test` |
| Backend — analisador semântico (etapa 5) | `backend/test/semantico.test.js` | `node --test` | Unitário | `cd backend && npm test` |
| Frontend — validação | `frontend/test/validacao.test.js` | `node --test` | Unitário | `cd frontend && npm test` |
| Frontend — comunicação | `frontend/test/api.test.js` | `node --test` | Unitário (fetch simulado) | `cd frontend && npm test` |
| Frontend — exemplos | `frontend/test/exemplos.test.js` | `node --test` | Unitário | `cd frontend && npm test` |
| Frontend — lógica do passo a passo (etapa 3) | `frontend/test/passos.test.js` | `node --test` | Unitário | `cd frontend && npm test` |
| Frontend — seção de análise léxica (etapa 3) | `frontend/test/lexico.test.js` | `node --test` + jsdom | Interface | `cd frontend && npm test` |
| Frontend — seção de análise sintática (etapa 4) | `frontend/test/sintatico.test.js` | `node --test` + jsdom | Interface | `cd frontend && npm test` |
| Frontend — seção de análise semântica (etapa 5) | `frontend/test/semantico.test.js` | `node --test` + jsdom | Interface | `cd frontend && npm test` |
| Frontend — interface | `frontend/test/interface.test.js` | `node --test` + jsdom | Interface | `cd frontend && npm test` |
| Frontend ↔ backend | `frontend/test/integracao.test.js` | `node --test` | Integração (sem Docker) | `cd frontend && npm test` |
| Navegador → nginx → backend | `e2e/testes/fluxo.spec.js` | Playwright (Chromium) | Ponta a ponta / regressão | `cd e2e && npm test` |
| Análise léxica no navegador (etapa 3) | `e2e/testes/lexico.spec.js` | Playwright (Chromium, desktop e celular com toque) | Ponta a ponta | `cd e2e && npm test` |
| Análise sintática no navegador (etapa 4) | `e2e/testes/sintatico.spec.js` | Playwright (Chromium, desktop e celular com toque) | Ponta a ponta | `cd e2e && npm test` |
| Análise semântica no navegador (etapa 5) | `e2e/testes/semantico.spec.js` | Playwright (Chromium, desktop e celular) | Ponta a ponta | `cd e2e && npm test` |
| Assistente de IA no navegador (opcional; fora da suíte padrão) | `e2e/testes/ia.spec.js` | Playwright (Chromium) | Ponta a ponta, com o modelo real e com o Ollama parado | `cd e2e && npm run test:ia` e `npm run test:ia-parada` |
| Backend fora do ar | `e2e/testes/backend-parado.spec.js` | Playwright (Chromium) | Ponta a ponta / falha real | `cd e2e && npm run test:backend-parado` |
| Instalação limpa | `scripts/validar.sh`, `scripts/validar.ps1` | curl / PowerShell | Implantação e ambiente | `sh scripts/validar.sh` |
| Tudo em sequência | `scripts/testar.sh` | — | Regressão completa | `sh scripts/testar.sh` |

## Execuções — etapa 5: análise semântica e tabela de símbolos (03/12/2026)

Ambiente: Linux (Arch), Node.js 26, Docker Compose, Chromium do Playwright 1.63.0. Os casos de cada regra foram escritos a partir de [`semantica.md`](semantica.md) e dos casos CT-M01 a CT-M05 de [`casos-de-teste.md`](casos-de-teste.md), definidos na etapa 4; as posições esperadas (linha, coluna, nó da AST) foram conferidas à mão no código de cada caso.

### 1. Analisador semântico (unitário)

- `cd backend && node --test test/semantico.test.js` → primeira execução: **54 aprovados, 0 reprovados**.
- Cobertura: programa do enunciado; exemplos válidos sem erro; `main` no escopo global; alargamentos permitidos; positivo e negativo de cada regra; sem cascata (um nome não declarado apontado uma vez, com as outras ocorrências anotadas); declaração depois do uso; uso fora do bloco; nome parecido; redeclaração; sombreamento (exemplo do enunciado); escopos de `if`/`else`/`while`; casos de borda (corpo vazio, só declarações, só constantes, 30 blocos aninhados, fim no meio de uma construção, erro léxico); campos e mensagens de todos os diagnósticos; consistência com a AST e com os tokens (cada símbolo é um nó `Declaracao` e está na posição do token identificador; cada diagnóstico aponta um nó existente; cada expressão tem anotação de tipo; a AST não é modificada); passo a passo e limite de tamanho.

### 2. Mudança de decisão: erro × alerta nas conversões de tipo

- **Achado:** ao preparar o registro dos casos CT-M, o CT-M04 (definido antes, na etapa 4, e citado no artigo) esperava `int x; x = 1.5;` como **aviso, não erro**, porque em C a conversão é implícita. A primeira versão do analisador dava **erro** (`TIPO_INCOMPATIVEL`), seguindo o exemplo do enunciado.
- **Decisão (do autor):** seguir o C em todas as conversões. Erro fica para o que o C recusa (nome não declarado, redeclaração, `main` como variável) e para a divisão inteira pela constante 0; `float → int`, condição sem comparação, comparação usada como número e `return` de `float` passaram a **alertas**. Justificativa em [`semantica.md`](semantica.md#11-decisão-central-seguir-o-c).
- **Testes afetados:** os testes das regras de tipo foram reescritos para o comportamento decidido (não para "passar"): os valores esperados mudaram de gravidade e de código de regra, e a posição, o nó e o texto da mensagem continuam conferidos. Foram acrescentados os testes CT-M01 a CT-M05 e um teste que fixa quais regras são erro.
- **Defeito encontrado no caminho:** o teste de `1 < x < 5` falhou porque essa expressão é **erro sintático** no MiniC (a gramática só aceita uma comparação por expressão). O caso passou a usar `(1 < x) < 5`, e a explicação da regra passou a dizer isso.
- **Resultado:** 62 testes no arquivo, todos aprovados.

### 3. Endpoint, IA e logs (backend)

- `analisar.test.js`: contrato com o campo novo `semantico`; erro semântico com HTTP 200 e tabela parcial; erro sintático e erro léxico não executam a semântica; campos das etapas 3 e 4 com o mesmo formato; entrada vazia; nenhum detalhe interno exposto; log de uma linha por análise, sem copiar o código; falha no log não derruba a análise.
- **Regressão:** um teste da etapa 4 conferia a lista exata de campos da resposta e foi atualizado para incluir `semantico` (mudança de contrato documentada); o teste do texto de `proximaEtapa` ganhou a conferência de que ele agora fala da etapa 6.
- `ia.test.js`: contexto enviado ao modelo para diagnóstico semântico e para símbolo; índice inexistente; instrução de sistema atualizada.
- **Total do backend:** `cd backend && npm test` → **343 aprovados, 0 reprovados**.

### 4. Interface (jsdom)

- `frontend/test/semantico.test.js` (23 testes): tabela por escopo com os atributos; seleção de símbolo com destaque de declaração, leituras e atribuições; formato em texto igual ao do enunciado; JSON; diagnósticos com selo, regra violada, correção e nó da AST; sublinhados e marcas na margem; *Ver no código*; *Ver nó na AST*; tipo calculado e símbolo criado no detalhe do nó da AST; alertas; botões da IA; selos das três fases; erro léxico e sintático sem semântica; modo guiado (pilha, botões, reprodução automática com relógio falso); exemplos; programa de 150 declarações; texto do servidor nunca vira HTML; tokens e AST preservados; nova análise substitui a anterior.
- **Falhas na primeira execução e correções:** (a) dois testes de regressão das etapas 3/4 contavam **duas** caixas no painel de resultado, que agora tem três (léxica, sintática e semântica) — valores esperados atualizados, mudança documentada; (b) o teste de destaque de símbolo não encontrava o uso de `y`, porque a atribuição inteira era marcada por cima — defeito do código: o destaque de "recebe valor" passou a marcar só o nome de destino; (c) o primeiro *Próximo* do modo guiado pulava o passo 1 — defeito corrigido (nenhum passo é exibido até o primeiro clique); (d) o resultado de erro sintático não tinha o selo da fase — acrescentado; (e) os dois exemplos novos não terminavam em `return 0;`, como exige o teste de exemplos da etapa 2 — os exemplos foram ajustados, o teste não.
- **Total do frontend:** `cd frontend && npm test` → **233 aprovados, 0 reprovados**.

### 5. Ponta a ponta (Playwright)

- `e2e/testes/semantico.spec.js` (8 testes): fluxo completo até a tabela de símbolos; seleção de símbolo; erro semântico com mensagem, regra, correção e destaque; ir do diagnóstico ao nó da AST; selos das três fases; exemplo de erros semânticos (3 erros e 3 alertas); modo guiado com a pilha de escopos; celular em 375 px sem rolagem horizontal.
- **Primeira execução:** 4 reprovados por seletor ambíguo (a legenda de cores do código também usa `mark`); os seletores passaram a mirar o código analisado. Nenhum defeito da aplicação.
- **Defeito visto na inspeção visual no navegador:** a pilha de escopos mostrava o nome do escopo do topo e os símbolos em pontas opostas, porque a classe `topo` colidia com a do cabeçalho da página; renomeada para `no-topo`. Também: o passo a passo ficava longe do código destacado e passou para a coluna da esquerda, ao lado do código fixo.
- **Assistente de IA:** `npm run test:ia` → 3 aprovados; teste novo da semântica com o modelo real (explica um erro semântico e um símbolo) → aprovado (1,3 min); `npm run test:ia-parada` → 1 aprovado.
- **Qualidade da resposta (leitura, sem medida):** na primeira tentativa de explicar o `x` interno sombreado, o modelo disse que ele também era visível em `main`. O contexto ganhou um fato calculado pelo analisador ("região onde ESTE símbolo é visível... fora dela, o nome x se refere a OUTRA variável"), e a resposta seguinte ficou correta.

### 6. Bateria completa e instalação limpa

- `sh scripts/validar.sh` → **OK: instalação limpa validada** (21 verificações, 3 novas da etapa 5: tabela de símbolos, erro semântico localizado e semântica não executada com erro sintático). O `validar.ps1` recebeu as mesmas 3 verificações, mas não foi executado no Windows nesta etapa.
- `sh scripts/testar.sh` → **343 + 233 + 57 + 1 = 634 aprovados, 0 reprovados**.
- Fora da suíte padrão: 4 testes de IA com o modelo real e 1 com o Ollama parado, todos aprovados.

### Situação dos casos CT-M

| Caso | Esperado (definido na etapa 4) | Observado | Status |
| --- | --- | --- | --- |
| CT-M01 | erro: `x` não declarado, linha 2 | `IDENTIFICADOR_NAO_DECLARADO`, linha 2 | ✅ |
| CT-M02 | erro: `x` já declarado na linha 2 | `REDECLARACAO`, relacionado: linha 2 | ✅ |
| CT-M03 | erro: `y` não declarado neste escopo | `IDENTIFICADOR_NAO_DECLARADO`, com a explicação do bloco do `if` | ✅ |
| CT-M04 | **aviso**, não erro | alerta `CONVERSAO_COM_PERDA`, `sucesso: true` | ✅ |
| CT-M05 | tabela com `idade` (int), `altura` (float), `inicial` (char) e as linhas | idem, linhas 2, 3 e 4 | ✅ |

### Não executado

- Teste em Windows e em aparelhos reais (só emulação de celular no Chromium).
- Avaliação com estudantes (etapa 7).

## Execuções — etapa 4, recursos opcionais da interface: controles do passo a passo e árvore de derivação (16/11/2026)

O passo a passo sintático, que era uma tabela com todos os passos, ganhou controles (início, anterior, próximo, fim, reprodução automática, teclado e clique na linha) e a **árvore de derivação desenhada até o passo atual**, para as duas técnicas. O backend passou a devolver a árvore de derivação e, em cada passo, o tipo da ação e o nó afetado.

- **Backend:** `cd backend && npm test` → 267 aprovados (2 novos: cada nó da árvore de derivação surge no passo certo, nas duas técnicas; sem árvore quando há erro ou o programa é grande). Um teste existente comparava o objeto exato de um passo e foi atualizado para os campos novos `tipo` e `no`.
- **Frontend:** `cd frontend && npm test` → 202 aprovados (10 novos: construção de cima para baixo na LL(1) e de baixo para cima na SLR(1), ε, teclado, clique na tabela, reprodução automática com relógio falso, pausa ao trocar de técnica ou analisar de novo, erro sintático).
- **Ponta a ponta, primeira execução:** 46 aprovados e **1 reprovado**: o teste da etapa 3 "reprodução automática avança sozinha e para no fim" procurava o botão pelo nome *Reproduzir* e passou a encontrar dois (o do scanner e o novo).
- **Análise:** defeito de acessibilidade do código novo, não do teste: dois botões com o mesmo nome na mesma página são ambíguos também para quem usa leitor de tela.
- **Correção:** os controles sintáticos receberam nomes próprios (por exemplo, *Avanço automático da análise sintática*), e um teste novo garante que não há dois botões com o mesmo nome acessível. O teste da etapa 3 não foi alterado.
- **Defeito visto no print:** o nó do passo atual ficava fora da área visível do quadro da árvore. O quadro passou a rolar até ele, com teste no navegador.
- **Resultado final:** `sh scripts/testar.sh` → 267 + 202 + 47 + 1 = **517 aprovados, 0 reprovados**.

## Execuções — etapa 4, diferencial opcional: assistente de IA com Ollama e Llama 3.2 (16/11/2026)

Ambiente: o mesmo da etapa 4, mais a imagem `ollama/ollama:latest` e o modelo `llama3.2:latest` (2,0 GB), executado só em CPU (12 núcleos, 32 GB de memória).

### 1. Infraestrutura (testes manuais, com os comandos e as saídas observadas)

| Verificação | Comando | Esperado | Observado |
| --- | --- | --- | --- |
| O contêiner do Ollama inicia | `docker compose up -d --build --wait` | três serviços `healthy` | `analisac-ollama-1 Healthy`, `analisac-backend-1 Healthy`, `analisac-frontend-1 Healthy` |
| O modelo é instalado | `docker compose exec ollama ollama pull llama3.2` | `success` | `success` |
| O modelo está disponível | `docker compose exec ollama ollama list` | `llama3.2:latest` | `llama3.2:latest  a80c4f17acd5  2.0 GB` |
| O backend alcança `http://ollama:11434` | `POST /api/ia/explicar` através do nginx | HTTP 200 com `explicacao` | HTTP 200 em 19 s |
| O volume persiste ao recriar os contêineres | `sh scripts/validar.sh` (derruba, reconstrói sem cache e sobe) e depois `ollama list` | o modelo continua listado | continuou listado, sem novo download |
| A aplicação funciona após reiniciar os serviços | `docker compose stop ollama`, `docker compose start ollama` e novo pedido | explicação devolvida | devolvida |

**Defeito encontrado e corrigido antes desse teste:** `scripts/validar.sh` e `validar.ps1` usavam `docker compose down --volumes`, o que apagaria o modelo a cada validação. O `--volumes` foi retirado dos dois scripts.

### 2. Comunicação e falhas (automatizados, com Ollama simulado)

- **Comando:** `cd backend && node --test test/ia.test.js`
- **Resultado:** 17 aprovados, 0 reprovados. Cobrem: contexto montado com os dados reais do scanner e do parser, envio de `model`, `messages` e `stream: false`, extração de `message.content`, serviço fora do ar, modelo ausente (404), erro interno, tempo limite, resposta vazia, sem `message.content` ou que não é JSON, pedidos inválidos e a rota respondendo 503 enquanto `POST /api/analisar` continua funcionando.

### 3. Funcionais com o modelo real

- **Comando:** `cd e2e && npm run test:ia` (navegador → nginx → backend → Ollama)
- **Resultado:** 3 aprovados em 1,3 min: explicação do nó da multiplicação (20,9 s), do erro sintático (16,6 s) e de um token mais uma pergunta conceitual (38,6 s).
- Esses testes conferem que a explicação chega e vem identificada como gerada por IA. **Não conferem se o texto está certo**: isso foi avaliado por leitura, abaixo.

### 4. Qualidade das respostas (leitura das respostas, sem medida)

| Pedido | Primeira resposta | Problema | Correção no contexto enviado | Resposta depois |
| --- | --- | --- | --- | --- |
| Nó `*` de `10 + 5 * 2` | "a operação de adição é realizada antes da operação de multiplicação […] resultando em 100" | **errada**: ordem invertida e conta inventada | o backend passou a enviar a ordem de avaliação (pós-ordem da AST) e os valores das subexpressões constantes, como "fatos estabelecidos pelo analisador"; temperatura 0 | ordem correta (multiplicação primeiro) e valores corretos (10 e 20), com uma frase final mal redigida |
| Pergunta "diferença entre árvore de derivação e AST" | chamou a árvore de derivação de "abstrata" e a AST de "concreta" | **invertida** | glossário com as definições do projeto | correta |
| Erro de falta de `;` | propôs acrescentar um operador aritmético | **correção errada**: leu a lista de esperados como exigência conjunta | aviso de que a lista é de alternativas e a correção indicada pelo parser | correção certa (acrescentar `;` na linha 2), com uma frase intermediária ainda confusa |
| Token `resultado` | explicou a categoria e a função do identificador | nenhum observado | — | — |

Conclusão registrada no README: as respostas melhoraram com os fatos calculados pelo analisador, mas o modelo continua sujeito a erro; por isso cada resposta traz o aviso de que foi gerada por IA.

### 5. Indisponibilidade

- **Comando:** `docker compose stop ollama && cd e2e && npm run test:ia-parada; docker compose start ollama`
- **Resultado:** 1 aprovado. Com o Ollama parado, o botão mostra *O assistente de IA não está disponível…*, a árvore continua respondendo e uma nova análise devolve os 18 tokens.

### 6. Regressão

- **Comando:** `sh scripts/testar.sh` e `sh scripts/validar.sh`
- **Resultado:** 265 (backend) + 192 (frontend) + 45 (ponta a ponta) + 1 (backend parado) = **503 aprovados, 0 reprovados**; instalação limpa validada com 18 verificações. O scanner, o parser e a AST não foram alterados pela integração.

### Não executado

- Uso de GPU; outros modelos; avaliação das explicações com estudantes.
- No Windows, a integração com o Ollama não foi testada.

## Execuções — etapa 4: análise sintática e AST (15 e 16/11/2026)

Ambiente: Arch Linux, Node.js 26.10 fora do Docker, imagens `node:22-alpine` e `nginx:1.27-alpine`, Docker 29.8.1 com Compose 5.5.1, Chromium do Playwright 1.63.0.

Os casos de teste foram definidos em 15/11/2026, **antes** de o parser existir, em [`casos-de-teste.md`](casos-de-teste.md): entradas, erro esperado e posição (linha e coluna) de cada caso. As suítes abaixo implementam esses casos. A ordem de trabalho foi: gramática e tabelas, analisadores, AST, endpoint, interface e, por fim, o navegador; a cada parte, as suítes anteriores foram executadas de novo.

Suítes novas: `backend/test/parser.test.js` (47 testes), 6 testes novos em `backend/test/analisar.test.js`, `frontend/test/sintatico.test.js` (29) e `e2e/testes/sintatico.spec.js` (12).

### 1. Gramática e tabelas

- **Verificação:** construção das tabelas LL(1) e SLR(1) a partir das duas formas da gramática.
- **Resultado:** 0 conflitos nas duas (LL(1): 45 produções e 21 não terminais; SLR(1): 72 estados). FIRST e FOLLOW de oito não terminais conferidos com o cálculo feito à mão.

### 2. Casos definidos de antemão, antes de escrever os testes

- **Comando:** script avulso que passou as entradas de CT-V, CT-S e CT-B pelo backend.
- **Primeira execução:** as posições e a quantidade de erros de todos os casos CT-S01 a CT-S11 coincidiram com o que estava documentado (inclusive CT-S10: exatamente dois erros, em 4:13 e 6:5).
- **Falha encontrada fora dos casos documentados:** `if (a < b < c) { }` gerava **dois** erros: o correto, no segundo `<`, e um em cascata (*"ao analisar uma atribuição, esperava '='"*).
- **Análise:** depois do primeiro erro, o parser voltava a relatar erros assim que um único token era aceito, e o `c` solto era aceito como início de uma atribuição.
- **Correção:** o parser só volta a relatar erros depois de aceitar **dois** tokens seguidos. O caso entrou na suíte ("outras construções de C fora da gramática geram um único erro").
- **Ajuste de redação:** as mensagens diziam "em o programa"; passaram a dizer "ao analisar o programa". A lista de esperados de um bloco, com nove itens, foi resumida para "um comando, uma declaração ou '}'".

### 3. Parser (unitário)

- **Comando:** `cd backend && node --test test/parser.test.js`
- **Resultado:** 47 aprovados, 0 reprovados.
- Inclui um teste com 300 sequências aleatórias de tokens: nenhuma lança exceção, as técnicas LL(1) e SLR(1) sempre concordam (aceitam ou rejeitam juntas), a AST é igual quando aceitam e a posição do primeiro erro é a mesma quando rejeitam.

### 4. Regressão do backend

- **Comando:** `cd backend && npm test`
- **Primeira execução depois de ligar o parser:** 195 testes das etapas 1 a 3, **2 reprovados**: (a) o teste do contrato comparava a lista exata de campos da resposta, que ganhou `sintatico`; (b) dois testes esperavam que `proximaEtapa` falasse da "etapa 4".
- **Análise:** as duas diferenças são mudanças intencionais e documentadas da etapa 4. Nenhum campo da etapa 3 mudou de significado: para isso, `sucesso` e `mensagem` continuaram se referindo só à análise léxica, em vez de passarem a incluir o resultado sintático, como estava na proposta inicial.
- **Correção:** valores esperados atualizados nesses testes, com comentário. Nenhum teste do scanner foi alterado, e o scanner não mudou.
- **Resultado:** 248 aprovados (195 + 53 novos), 0 reprovados.

### 5. Frontend

- **Comando:** `cd frontend && npm test`
- **Primeira execução:** 152 testes das etapas 2 e 3, **2 reprovados**: o texto de `proximaEtapa` e um teste que contava exatamente uma caixa de aviso no resultado (agora são duas: léxica e sintática).
- **Correção:** valores esperados atualizados, com comentário; o segundo teste passou a verificar também que a caixa de erro de entrada anterior some.
- **Resultado:** 181 aprovados (152 + 29 novos), 0 reprovados.

### 6. Ponta a ponta

- **Comando:** `docker compose up -d --build --wait && cd e2e && npm test`
- **Primeira execução:** 44 aprovados (33 + 11 novos).
- **Falha encontrada na inspeção visual dos prints, não pelos testes:** a área de texto do JSON da AST aparecia aberta e vazia, ocupando boa parte da seção, embora tivesse o atributo `hidden`.
- **Análise:** a folha de estilos define `display` para áreas de texto, o que anula o `hidden`. O teste em jsdom só conferia o atributo, e por isso passava.
- **Correção:** regra `#analise-sintatica [hidden] { display: none !important; }` e um teste novo no navegador que confere que a área está de fato invisível antes do clique, visível depois e invisível ao ocultar.
- **Resultado:** 45 aprovados, 0 reprovados.

### 7. Bateria completa e instalação limpa

- **Comando:** `sh scripts/testar.sh` e `sh scripts/validar.sh` (16/11/2026)
- **Resultado:** 248 + 181 + 45 + 1 (backend parado) = **475 aprovados, 0 reprovados**; instalação limpa validada com 18 verificações (4 novas: AST de programa válido, erro sintático localizado, erro léxico sem parser e tabelas sem conflitos).

### Situação dos casos de `casos-de-teste.md`

| Categoria | Casos | Aprovados | Pendentes |
| --- | --- | --- | --- |
| Válidos (CT-V) | 14 | 14 | 0 |
| Erros léxicos (CT-L) | 8 | 8 | 0 |
| Erros sintáticos (CT-S) | 11 | 11 | 0 |
| Erros semânticos (CT-M) | 5 | 0 | 5 (etapa 5) |
| Borda (CT-B) | 9 | 9 | 0 |
| **Total** | **47** | **42** | **5** |

### Não executado

- **Windows:** em 16/11/2026, o autor executou e testou a aplicação no Windows, e ela funcionou. Esse teste foi manual, feito fora do ambiente de desenvolvimento; as suítes automatizadas (`npm test` e Playwright) têm execução registrada só em Linux. Isso atualiza a pendência "não testado no Windows" registrada nas etapas 2 e 3.
- Firefox e WebKit não foram testados; os testes de ponta a ponta rodam só no Chromium.
- O uso em celular foi testado por emulação (375 px, toque), não em aparelhos reais.
- Não houve teste com estudantes.

## Execuções — etapa 3: análise léxica (27/10/2026)

Ambiente: o mesmo da etapa 2 (Arch Linux, Node.js 26.10 fora do Docker, imagens `node:22-alpine` e `nginx:1.27-alpine`, Docker 29.8.1 com Compose 5.5.1, Chromium do Playwright 1.63.0).

Os testes foram escritos junto com cada parte: primeiro o scanner, depois o processamento e o endpoint, depois a lógica do passo a passo, a interface e, por fim, o navegador. A cada parte, as suítes anteriores foram executadas de novo.

### 1. Scanner (unitário)

- **Comando:** `cd backend && node --test test/scanner.test.js`
- **Primeira execução:** 143 testes, 142 aprovados, **1 reprovado**: "o exemplo do laço é tokenizado sem erros, com as categorias esperadas" esperava 15 delimitadores e 3 literais inteiros, e recebeu 16 e 4.
- **Análise:** contagem refeita à mão, linha a linha. O programa tem os literais `10`, `0` (em `n >= 0`), `1` (em `n - 1`) e `0` (em `return 0`), ou seja, 4, e 16 delimitadores. O scanner estava certo; o valor esperado no teste tinha sido contado errado.
- **Correção:** valores esperados ajustados para 16 e 4.
- **Resultado:** 143 aprovados, 0 reprovados.

### 2. Backend completo: scanner, processamento, `POST /api/analisar` e regressão

- **Contexto:** o contrato de `POST /api/analisar` mudou: o objeto `resultado` da etapa 2 deu lugar a `sucesso`, `tokens`, `erros`, `comentarios`, `resumo` e `proximaEtapa`. Os testes de processamento e do endpoint foram reescritos para o novo contrato. Foram acrescentados testes do exemplo de resposta do enunciado, de erro léxico com HTTP 200 e `sucesso: false`, de vários erros na mesma entrada e de código no limite de tamanho. Os testes de validação, de erro interno e das rotas da etapa 1 **não foram alterados** e funcionaram como regressão.
- **Comando:** `cd backend && npm test`
- **Resultado:** 194 aprovados, 0 reprovados.

### 3. Mensagens com aspas duplicadas (achado na inspeção visual)

- **Como foi encontrado:** numa captura de tela da interface com o exemplo de erros léxicos, a mensagem de string aparecia como `o texto “"fim"” entre aspas…`, com aspas duplicadas. Nenhum teste verificava esse formato.
- **Correção:** lexemas que já começam com aspas (strings e constantes de caractere) passaram a ser citados sem aspas extras. Foi criado o teste "lexemas que já têm aspas não ganham aspas extras na mensagem".
- **Resultado:** 195 aprovados, 0 reprovados.

### 4. Frontend: regressão depois da mudança de contrato

- **Comando:** `cd frontend && npm test`, antes de atualizar os testes antigos.
- **Resultado:** 81 testes, 70 aprovados, **11 reprovados**, todos esperados: o teste de `api.js` que conferia o objeto `resultado` da etapa 2, os 8 testes de integração que liam `resultado.linhas` e `resultado.caracteres` (agora em `resumo`), o teste de interface que esperava o título "Código recebido" e o teste de exemplos, que ainda não conhecia o novo exemplo com erros.
- **Correção:** testes atualizados para o novo contrato. O teste de exemplos passou a usar a marcação `comErros`. A integração ganhou um teste novo e importante: para cada exemplo e para um texto com CRLF, acentos e emoji, o trecho que a interface destaca em cada (linha, coluna) devolvida pelo backend tem de ser **exatamente** o lexema. Isso garante que os dois lados contam posições do mesmo jeito.

### 5. Frontend: interface, passo a passo e seção de análise

- **Comando:** `cd frontend && npm test`
- **Primeira execução de `interface.test.js` atualizado:** 51 testes, **3 reprovados**.
  - "sucesso mostra título, mensagem e medidas" esperava 14 caracteres em `int x;\n// fim`. São 13 (6 + 1 + 6): o erro estava no valor esperado.
  - Dois testes antigos ainda usavam o objeto de resposta fixo `SUCESSO`, que tinha sido removido (`ReferenceError`). As respostas de teste passaram a ser geradas pelo próprio `processamento.js` do backend, para que tokens e posições correspondam ao código enviado em cada teste.
- **Correção:** valor esperado ajustado para 13, e os dois testes passaram a usar a resposta gerada.
- **Ajuste de usabilidade (com teste novo):** na captura em 390 px, os comentários apareciam em "Caracteres lidos" como uma fileira longa de quadradinhos. Lexemas com mais de 12 caracteres passaram a ser mostrados inteiros, num bloco só.
- **Decisão tomada na revisão do código, antes dos testes:** a linha atual da tabela era mantida visível com `scrollIntoView`, o que faria a página inteira pular até a tabela a cada passo, um problema sério no celular. Foi trocado por rolagem só dentro do quadro da tabela.
- **Resultado final:** 152 aprovados, 0 reprovados.

### 6. Ponta a ponta (Playwright)

- **Comando:** `docker compose up -d --build --wait && cd e2e && npm test`
- **Mudanças:** os testes por exemplo passaram a esperar "Análise léxica concluída" ou "Erros léxicos encontrados", e a tabela de tokens. O teste de caracteres especiais usa `c = 'ç';`, que agora é, corretamente, um erro léxico (`ç` não cabe num `char` de C). Ele passou a esperar o título de erro e a conferir que o texto chegou intacto ao código analisado. A suíte nova `lexico.spec.js` cobre a tabela do exemplo do enunciado, erros com dica, *Ver no código*, passo a passo por botões, teclado, clique e reprodução automática, um programa de ~4 000 tokens e o celular em 375 px com toque, incluindo o tamanho dos alvos de toque.
- **Resultado:** 33 aprovados, 0 reprovados, na primeira execução.

### 7. Validação final da entrega

Executada depois de todas as correções, nesta ordem:

| Comando | Resultado |
| --- | --- |
| `sh scripts/validar.sh` (com 3 verificações novas da análise léxica pelo nginx) | `OK: instalação limpa validada.` (14 verificações) |
| `sh scripts/testar.sh` → backend | 195 aprovados, 0 reprovados |
| `sh scripts/testar.sh` → frontend | 152 aprovados, 0 reprovados |
| `sh scripts/testar.sh` → ponta a ponta | 33 aprovados, 0 reprovados |
| `sh scripts/testar.sh` → backend parado | 1 aprovado, 0 reprovados |
| `sh scripts/testar.sh` numa cópia do projeto **sem `node_modules`** (simulando um clone novo; dependências instaladas por `npm ci`) | 195 + 152 + 33 + 1 aprovados, 0 reprovados |

**Total: 381 testes automatizados aprovados, além das 14 verificações do script de instalação limpa.** O fluxo completo (inserir código → analisar → ver tokens e erros) foi conferido também nas capturas de tela em `docs/interface*.png`, geradas por `npm run capturar`.

## Execuções — etapa 2 (16/10/2026)

Ambiente: Arch Linux, Node.js 26.10 (fora do Docker), imagens `node:22-alpine` e `nginx:1.27-alpine`, Docker 29.8 com Compose 5.5, Chromium 153 (Playwright 1.63.0).

### 1. Regressão das rotas da etapa 1

- **Contexto:** `app.js` passou a exportar `criarApp()` (para os testes poderem injetar um processamento que falha). A única mudança em `api.test.js` foi a linha de importação; nenhuma verificação foi alterada.
- **Comando:** `node --test test/api.test.js`
- **Resultado:** 3 aprovados, 0 reprovados.

### 2. Backend — validação, processamento e `POST /api/analisar`

- **Comando:** `cd backend && npm test`
- **Primeira execução:** 42 testes, 41 aprovados, **1 reprovado**: "aceita caracteres especiais e conta acentos corretamente" esperava 29 caracteres e recebeu 28.
- **Análise:** contagem refeita à mão e com `[...texto].length`: `char c; c = 'ç'; /* → ✓ 🚀 */` tem 28 caracteres. O código estava certo; o valor esperado no teste tinha sido calculado errado.
- **Correção:** valor esperado ajustado para 28.
- **Resultado final:** 42 aprovados, 0 reprovados.

### 3. Frontend — unitários, interface (jsdom) e integração com o backend

- **Comando:** `cd frontend && npm test`
- **Primeira execução:** 74 testes, 73 aprovados, **1 reprovado**: "o código editado é preservado e enviado exatamente como digitado" usava quebras `\r\n` e recebeu `\n`.
- **Análise:** a especificação do HTML manda o `<textarea>` normalizar quebras de linha CRLF para LF ao atribuir o valor; navegadores reais fazem o mesmo. Não é defeito da aplicação, e sim uma suposição errada do teste.
- **Correção:** o teste passou a usar `\n`, e foi criado um teste novo que documenta a normalização ("quebras de linha CRLF coladas viram LF…"). Os finais CRLF continuam testados no backend, que pode recebê-los de outros clientes.
- **Resultado final:** 75 aprovados, 0 reprovados.

### 4. Instalação limpa (Docker)

- **Comando:** `sh scripts/validar.sh`
- **Verificações:** build sem cache, serviços `healthy`, página com "AnalisaC" e "MiniC", `js/main.js` servido como `application/javascript`, `/api/saude`, `/api/ola` e cinco casos de `POST /api/analisar` pelo nginx (200 válido; 400 vazio, em branco, campo ausente e JSON malformado).
- **Resultado:** `OK: instalação limpa validada.` (≈ 22 s).

### 5. Ponta a ponta (Playwright)

- **Comando:** `docker compose up -d --wait && cd e2e && npm test`
- **Resultado:** 18 aprovados, 0 reprovados.

### 6. Falha de comunicação real (backend parado)

- **Comando:** `docker compose stop backend && cd e2e && npm run test:backend-parado`
- **Primeira execução: reprovado.** O selo do servidor ficou em "consultando…" por mais de 5 s. O trace mostrou `GET /api/saude` respondendo **504 após 5006 ms**.
- **Análise:** o nginx resolvia o nome `backend` uma única vez, na inicialização. Com o contêiner parado, ele tentava o IP antigo, que ninguém recusa, e esperava todo o `proxy_connect_timeout`. O mesmo defeito faria o nginx perder o backend caso ele fosse recriado com outro IP.
- **Correção 1:** `resolver 127.0.0.11` (DNS interno do Docker) com o endereço numa variável, para resolver o nome a cada pedido. A execução isolada passou (502 em 0,02 s).
- **Segunda reprovação**, ao rodar dentro de `scripts/testar.sh`: o mesmo 504 em 5 s. A medição repetida (parar o backend e consultar logo em seguida) deu 504 em 5,0 s em 2 de 3 rodadas. A causa era o cache de DNS do próprio nginx (`valid=5s`), que ainda guardava o IP antigo.
- **Correção 2:** `valid=2s` e `proxy_connect_timeout 2s`, o que é suficiente numa rede local do Docker. Nova medição em 6 rodadas: 4 × 502 em ~0,02 s e 2 × 504 em 2,0 s. O pior caso ficou limitado a 2 s, e o frontend trata 502 e 504 como falha de comunicação.
- **Resultado final:** 1 aprovado (3,0 s). Os 18 testes de ponta a ponta foram executados de novo depois da mudança no nginx: 18 aprovados.

### 7. Validação final da entrega

Executada depois de todas as correções, nesta ordem:

| Comando | Resultado |
| --- | --- |
| `sh scripts/validar.sh` | `OK: instalação limpa validada.` |
| `sh scripts/testar.sh` → backend | 42 aprovados, 0 reprovados |
| `sh scripts/testar.sh` → frontend | 75 aprovados, 0 reprovados |
| `sh scripts/testar.sh` → ponta a ponta | 18 aprovados, 0 reprovados |
| `sh scripts/testar.sh` → backend parado | 1 aprovado, 0 reprovados |
| `sh scripts/testar.sh` numa cópia do projeto **sem `node_modules`** (simulando um clone novo; dependências instaladas por `npm ci`) | 42 + 75 + 18 + 1 aprovados, 0 reprovados |

**Total: 136 testes automatizados aprovados, além das 11 verificações do script de instalação limpa (4 da interface, 2 das rotas da etapa 1 e 5 de `POST /api/analisar`).**

## Limitações e pendências

### Verificações que não puderam ser feitas

| Verificação | Situação | Motivo |
| --- | --- | --- |
| `scripts/validar.ps1` (instalação limpa no Windows) | **Não executada** nas etapas 2 e 3. O script foi atualizado junto com o `validar.sh`, com as mesmas verificações de `POST /api/analisar`, inclusive as três da análise léxica. | O desenvolvimento e os testes foram feitos em Linux (Arch Linux), sem Windows nem PowerShell disponíveis. As etapas 2 e 3 foram entregues sem essa verificação. |
| Testes no Windows em geral (`npm test`, Playwright, Docker Desktop) | **Não executados.** | Mesmo motivo: não havia máquina Windows no ambiente de desenvolvimento. |
| nginx reencontrar o backend **recriado com outro IP** | **Não comprovada.** A configuração foi feita para isso (`resolver` + variável em `default.conf`), e o backend religado com o mesmo IP voltou a responder sem reiniciar o frontend. | No teste (`docker compose up -d --force-recreate backend`), o Docker devolveu ao contêiner o mesmo IP (172.21.0.2), então o cenário de IP diferente não aconteceu. |
| Navegadores Firefox e WebKit | **Não testados.** | Os testes de ponta a ponta foram configurados só para o Chromium, o navegador que o Playwright 1.63.0 já tinha baixado no ambiente. |

| Uso em celular de verdade | **Não testado.** Os testes em 375 px usam a emulação de celular do Chromium (viewport, toque), não um aparelho. | Não houve aparelho conectado ao ambiente de testes. |

### Outras limitações

- Não há medição de cobertura de código.
- O teste com backend parado depende de parar o contêiner. Por isso fica separado (`@backend-parado`) e é chamado pelo `scripts/testar.sh`.
