# Evolução Operacional — Central de Inteligência, Metas Diárias e Automação de Divulgação

## 1. Arquitetura e Serviços Reaproveitados
Esta evolução foi integrada diretamente sobre os módulos existentes do projeto, sem criar sistemas paralelos:
- **Fila Multicanal, OAuth e Publicação Oficial (`src/utils/multichannelServerHandler.ts`, `multichannelEngine.ts`, `multichannelQueueHelpers.ts`)**: reaproveitada para armazenamento criptografado de credenciais, idempotência, publicação oficial (Facebook Pages API, Instagram Graph API, WhatsApp Cloud API, Telegram Bot API) e fila manual assistida (`data/multichannel-store.json`).
- **Métricas Reais & Atribuição UTM (`src/utils/listingMetricsStore.ts`, `src/utils/channelAttribution.ts`)**: reaproveitadas como fonte única para visualizações deduplicadas, cliques no WhatsApp, visitas UTM e leads confirmados.
- **Inteligência de Catálogo (`src/utils/intelligenceCenter.ts`, `intelligenceCenterHandler.ts`)**: reaproveitada para pontuação de qualidade (`0-100`), preços competitivos/FIPE e notificações operacionais.

## 2. Novos Módulos Integrados
1. **Orquestrador de IA Multiprovedor (`src/utils/aiOrchestrator.ts`)**:
   - Roteia tarefas por tipo (`ad_copy`, `photo_vision`, `video_script`, `performance_analysis`, `daily_plan`).
   - Verifica credenciais reais em `process.env` (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GROQ_API_KEY`) sem nunca declarar um provedor desconectado como ativo.
   - Aplica cache TTL (15 min) e `SlidingWindowRateLimiter`, com fallback determinístico local rotulado como `motor_deterministico_local`.
2. **Motor Comercial de Metas, Horários, Seleção e Aprendizado (`src/utils/commercialGrowthEngine.ts`)**:
   - **Metas Diárias Dinâmicas**: calcula metas para o Admin (portal inteiro) e para cada Vendedor/Revenda (restritas ao próprio estoque e plano), separando métricas reais e alertando sobre métricas que dependem de APIs sociais externas (`parcial_sem_api`).
   - **Melhores Horários & Calendário Inteligente 7 dias**: analisa eventos reais por rede, formato (`feed`, `video`, `reel`, `story`, `mensagem`), dia da semana e hora BRT; separa explicitamente `Dado observado` de `Estimativa inicial` e sugere testes A/B controlados.
   - **Seleção Comercial**: ranqueia apenas anúncios elegíveis (bloqueando `vendido`, `reservado`, `suspenso`, `pausado_denuncias` e `status_publicacao !== 'aprovado'`), aplicando janela anti-repetição (`cooldownHours`).
3. **Núcleo Persistente de Automação, Diagnóstico e Comando (`src/utils/growthOperationsStore.ts`)**:
   - Persistência atômica em `data/growth-operations.json` + esquema SQL complementar em `supabase/growth_operations.sql`.
   - Scheduler em segundo plano protegido por mutex (execução a cada 5 minutos em `server.ts`) + gatilho imediato no `PATCH /api/listings/:id` e moderação admin para **cancelar publicações futuras automaticamente quando um veículo for vendido, suspenso ou reprovado**.
   - Modos de operação explícitos: `manual`, `assistido` (padrão seguro) e `automatico`, com limites diários, janela horária BRT e trilha de auditoria (`authorizedBy`).
   - Painel unificado em `src/components/OperationalCommandCenter.tsx`, conectado a `/admin/inteligencia`, `/admin/divulgacao` e `/painel/divulgacao`.

## 3. Classificação de Verdade dos Dados
- **Dado observado (`observado`)**: eventos reais gravados no servidor (`listing-metrics.json`, `multichannel-store.json`).
- **Resultado confirmado (`resultado_confirmado`)**: publicações concluídas via API oficial com `externalId` real ou confirmação explícita do operador na fila assistida.
- **Estimativa inicial (`estimativa`)**: janelas B2B iniciais exibidas apenas quando ainda não há histórico suficiente, acompanhadas de sugestão de teste controlado.
- **Recomendação (`recomendacao_ia`)**: priorizações e planos gerados pelo orquestrador com base exclusiva nos dados reais disponíveis.
