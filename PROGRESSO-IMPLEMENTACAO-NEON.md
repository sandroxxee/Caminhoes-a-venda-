# Progresso de implementação — Caminhões à Venda

Este rastreador acompanha as correções solicitadas, usando as auditorias já fornecidas como mapa inicial. Atualize cada item apenas com evidência do trabalho e dos testes realmente executados.

**Ambiente deste trabalho:** clone local em `/home/ubuntu/caminhoes-a-venda`, branch `main`, remoto GitHub autenticado. Não há acesso ao saldo nem à sessão do Google AI Studio/Neon. Portanto não é possível monitorar o marco “10 créditos restantes”; nenhum push será acionado com base numa cota não observável.

## Baseline confirmado

- [x] Relatórios de auditoria e prompt mestre presentes na cópia local.
- [x] Branch `main`, remoto `origin` para `sandroxxee/Caminhoes-a-venda-`; sessão GitHub está autenticada.
- [x] `package.json` não declara script `test`; existem 50 arquivos `*.test.ts` sob `src`.
- [x] Dependências instaladas temporariamente sem salvar manifesto/lockfile; lint, build e suíte completa (278 testes após a nova cobertura) executados.
- [x] Primeira rodada enviada ao GitHub no commit `e0f787c`; nova proteção de login e documentação em andamento apenas na cópia local, sem commit ou push.

## Backlog sequencial

| ID | Etapa | Estado | Evidência / próxima ação |
|---|---|---|---|
| 0 | Inventário mínimo e baseline de execução | CONCLUÍDO | Auditorias reutilizadas; framework `node:test` identificado. Dependências instaladas temporariamente com `--no-save --no-package-lock --legacy-peer-deps`; nenhuma alteração de manifesto/lockfile. |
| 1 | Remover autenticação/admin demo em produção; exigir segredo de sessão estável | PARCIAL | Sessão inicia como visitante; troca de perfil e login rápido demo restritos a DEV; produção exige `SESSION_SECRET` estável com pelo menos 32 caracteres. Login agora limita a 5 tentativas por combinação IP/e-mail em 15 min e retorna 429 + `Retry-After`; autenticações válidas limpam o limite da identidade. Lint/build/278 testes e smoke HTTP concorrente passaram. Limite fica em memória por processo e não é distribuído; configuração de IP atrás de proxy ainda precisa ser confirmada. Fluxo legítimo de admin requer conta provisionada via Supabase Auth + perfil admin; não há bootstrap local admin persistente e seguro. |
| 2 | Autorização server-side para endpoints privilegiados e sensíveis | PARCIAL | Adicionado middleware de token assinado/roles. Protegidos status/diagnóstico/perfis/import/schema Supabase; readiness; controles de pool Gemini; rotas de broadcast/campanhas/recipients/envios/config; APIs de geração Gemini/Facebook e processamento de vídeo (usuário autenticado); sync exige vendedor/revenda/admin e confere `truck.user_id` (exceto admin). Bearer token segue em memória para serviços do navegador. O proxy de imagem foi auditado: exige HTTPS, host exato do Supabase configurado e caminho público de storage. Smoke HTTP anônimo/usuário/admin sintético, ownership e rate limit passaram. Permanecem revogação de sessão, bloqueio de conta inativa nos fluxos Supabase, limite compartilhado entre processos e revisão completa da matriz de autorização. |
| 3 | Persistência autoritativa, RLS/storage e tratamento de falha | PENDENTE | Validar os fluxos de escrita e integração efetivamente usados antes de aplicar migrações ou alegar persistência. |
| 4 | Vínculo revenda → loja → anúncio; separar `/admin/revendas` do diretório público | PENDENTE | Manter IDs/ownership íntegros; cobrir onboarding, publicação, diretório, filtros e escopo multi-revenda. |
| 5 | Completar experiência do admin: moderação, anúncios, usuários, métricas, auditoria, aparência | PENDENTE | Melhorar UX de telas existentes, persistência, feedback, confirmações, estados vazios/erro e rótulos fiéis. |
| 6 | Corrigir chat e entregar CRM leve de leads com controle de acesso | PENDENTE | Verificar destinatário por participante; diferenciar clique, lead, resposta e venda reportada. |
| 7 | Instrumentação e métricas confiáveis | PENDENTE | Eventos server-side deduplicados, período, origem e definições; não rotular clique como lead. |
| 8 | Divulgação/campanhas seguras | PENDENTE | Elegibilidade de estoque, consentimento/opt-out, fila/idempotência, estados por destinatário e autorização; não enviar campanhas reais sem consentimento. |
| 9 | Busca salva/alertas e produtividade de estoque | PENDENTE | Implementar alertas somente com consentimento e canal, senão corrigir promessa; lote/expiração após segurança e persistência. |
| 10 | Monetização/PIX real (condicionada a decisão e credenciais) | PENDENTE | Sem gateway, decisão e sandbox não ativar benefícios pagos; preservar claramente modo de demonstração. |
| 11 | README, scripts de testes e acabamento/accessibility | PENDENTE | Alinhar documentação ao comportamento validado e à configuração real; não alegar 100% sem evidência.

## Registro de alterações

| Data | Alteração | Arquivos | Verificações e resultado | Estado |
|---|---|---|---|---|
| 2026-11-26 | Sessão inicial como visitante, troca de perfil/login demo restritos a DEV, segredo de sessão obrigatório em produção; middleware de autorização por roles para endpoints sensíveis; token bearer mantido somente em memória e enviado pelos serviços; sync vinculado ao proprietário. | `src/context/AppContext.tsx`, `src/components/Header.tsx`, `src/pages/LoginPage.tsx`, `src/services/authService.ts`, `src/services/broadcastService.ts`, `src/services/geminiService.ts`, `src/services/facebookExtractorService.ts`, `src/services/supabaseSyncService.ts`, `src/utils/localVideoRenderer.ts`, `src/components/FacebookVideoExportPanel.tsx`, `server.ts`, `.env.example`, tracker | Lint passou; build passou com aviso de chunks >500 kB; 274/274 testes passaram. Teste de produção confirma ausência do seletor e botões demo no bundle; startup sem `SESSION_SECRET` falha como esperado. Smoke HTTP: endpoints protegidos anônimos 401, vendedor em rotas admin 403, token admin HMAC sintético 200, Gemini autenticado 200, sync próprio 200 e sync de outro usuário 403, catálogo público 200, cadastro público admin 403. Nenhum Supabase real, envio real ou browser E2E testado. Instalação temporária sem salvar manifestos/lockfile; `npm install` exigiu `--legacy-peer-deps` por incompatibilidade Vite 8 (peer requer esbuild >=0.27; declarado ^0.25). | ETAPA 1 PARCIAL; ETAPA 2 PARCIAL |
| 2026-11-26 | Rate limit de login por janela móvel: cinco tentativas por combinação de IP/e-mail a cada 15 min, retorno 429 + `Retry-After`, tentativa reservada antes de operações assíncronas e contador da identidade limpo após autenticação válida. README atualizado com requisitos/limitações. | `server.ts`, `src/utils/authRateLimit.ts`, `src/utils/authRateLimit.test.ts`, `README.md`, tracker | `npm run lint` passou; suíte completa 278/278 passou; `npm run build` passou com aviso já existente de chunks >500 kB. Smoke HTTP de produção local, sem credenciais Supabase: cinco requisições concorrentes retornaram 401 e a sexta 429 com `Retry-After: 900`. Sem validação em proxy real, múltiplas réplicas, Supabase real ou browser E2E; limitador é em memória por processo e identificação de IP precisa ser confirmada na hospedagem. | ETAPA 1 PARCIAL |

## Condições para envio ao GitHub

O usuário pediu envio ao GitHub quando faltarem 10 créditos no Google AI Studio. Esta sessão não possui leitura do contador de créditos nem da sessão Neon, logo não pode detectar esse momento. Não inventar saldo. Preparar e testar mudanças na cópia local; antes de push, registrar o diff e pedir ao usuário que confirme o ponto/autorize o envio, ou que forneça um sinal manual quando chegar ao limite desejado. Não fazer push silencioso de alterações de escopo amplo.
