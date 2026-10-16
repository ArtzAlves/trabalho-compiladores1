# Registro de testes do AnalisaC

Este arquivo registra as execuções relevantes dos testes automatizados durante o desenvolvimento, incluindo as falhas encontradas e como foram corrigidas. Os números vêm da saída das próprias ferramentas.

## Suítes existentes

| Suíte | Local | Ferramenta | Tipo | Comando |
| --- | --- | --- | --- | --- |
| Backend — rotas da etapa 1 | `backend/test/api.test.js` | `node --test` | Endpoints / regressão | `cd backend && npm test` |
| Backend — validação | `backend/test/validacao.test.js` | `node --test` | Unitário | `cd backend && npm test` |
| Backend — processamento | `backend/test/processamento.test.js` | `node --test` | Unitário | `cd backend && npm test` |
| Backend — `POST /api/analisar` | `backend/test/analisar.test.js` | `node --test` | Endpoints | `cd backend && npm test` |
| Frontend — validação | `frontend/test/validacao.test.js` | `node --test` | Unitário | `cd frontend && npm test` |
| Frontend — comunicação | `frontend/test/api.test.js` | `node --test` | Unitário (fetch simulado) | `cd frontend && npm test` |
| Frontend — exemplos | `frontend/test/exemplos.test.js` | `node --test` | Unitário | `cd frontend && npm test` |
| Frontend — interface | `frontend/test/interface.test.js` | `node --test` + jsdom | Interface | `cd frontend && npm test` |
| Frontend ↔ backend | `frontend/test/integracao.test.js` | `node --test` | Integração (sem Docker) | `cd frontend && npm test` |
| Navegador → nginx → backend | `e2e/testes/fluxo.spec.js` | Playwright (Chromium) | Ponta a ponta | `cd e2e && npm test` |
| Backend fora do ar | `e2e/testes/backend-parado.spec.js` | Playwright (Chromium) | Ponta a ponta / falha real | `cd e2e && npm run test:backend-parado` |
| Instalação limpa | `scripts/validar.sh`, `scripts/validar.ps1` | curl / PowerShell | Implantação e ambiente | `sh scripts/validar.sh` |
| Tudo em sequência | `scripts/testar.sh` | — | Regressão completa | `sh scripts/testar.sh` |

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
| `scripts/validar.ps1` (instalação limpa no Windows) | **Não executada.** O script foi atualizado junto com o `validar.sh`, com os mesmos testes de `POST /api/analisar`. | O desenvolvimento e os testes desta etapa foram feitos em Linux (Arch Linux), sem Windows nem PowerShell disponíveis. A execução no Windows fica a cargo do autor; o resultado será registrado aqui. |
| Testes no Windows em geral (`npm test`, Playwright, Docker Desktop) | **Não executados.** | Mesmo motivo: não havia máquina Windows no ambiente de desenvolvimento. |
| nginx reencontrar o backend **recriado com outro IP** | **Não comprovada.** A configuração foi feita para isso (`resolver` + variável em `default.conf`), e o backend religado com o mesmo IP voltou a responder sem reiniciar o frontend. | No teste (`docker compose up -d --force-recreate backend`), o Docker devolveu ao contêiner o mesmo IP (172.21.0.2), então o cenário de IP diferente não aconteceu. |
| Navegadores Firefox e WebKit | **Não testados.** | Os testes de ponta a ponta foram configurados só para o Chromium, o navegador que o Playwright 1.63.0 já tinha baixado no ambiente. |

### Outras limitações

- Não há medição de cobertura de código.
- O teste com backend parado depende de parar o contêiner. Por isso fica separado (`@backend-parado`) e é chamado pelo `scripts/testar.sh`.
