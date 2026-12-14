# Próximas correções com IA — Caminhões à Venda

**Data original da auditoria:** 26 de novembro de 2026
**Última atualização verificada em código:** 13 de dezembro de 2026
**Escopo:** tradução dos achados da análise funcional existente em uma orientação de implementação incremental, priorizada por risco operacional e dependências.
**Limite da revisão:** o backlog original de 26/11/2026 é mantido abaixo como referência histórica. Em **13/12/2026** foram aplicados os **Lotes 1, 2 e 3** e executada a suíte completa (`npm test`: **647/647** + 18/18 nos testes complementares; `tsc --noEmit` e `vite build` com 0 erros), sem execução contra credenciais reais de Supabase/produção.

> ### Delta verificado em 13/12/2026 (Lotes 1, 2 e 3 concluídos vs. bloqueios externos remanescentes)
> - **Concluído em código até 13/12/2026:** autenticação com sessão revogável `sid` + `reserveSlot` + rate-limit; CRUD `/api/listings*` com ownership e `revenda_id` server-side; `GET /api/listings` ocultando pendentes/reprovados do público; `PlanosPage.tsx` travando simulação PIX apenas em `DEV`; `ListingsPage.tsx` com texto honesto em Buscas Salvas; `DetailModalOrPage.tsx` com 404 limpo e `relatedTrucks` filtrando `aprovado && !vendido`; `CommercialVideoPage.tsx` corrigido para `/login`; 40/40 imagens WebP otimizadas (incluindo Roteiro 02); isolamento multi-revenda + validação de ownership e elegibilidade de estoque em `multichannelServerHandler.ts`; provisionamento automático de loja `rev-${uid}` no cadastro/promoção `revenda` + distinção `Cadastrada` vs `Demonstração` em `PartnerDirectoryPage.tsx`; moderação real com `RejectListingModal.tsx` (motivo >= 5 chars no servidor, fila por idade e reenvio `resubmit_for_review`); trilha de auditoria real no servidor (`GET /api/admin/audit-logs`, `data/admin-state.json`) em `AdminSeguranca` e `AdminDashboard`; ledger deduplicado de métricas server-side (`POST /api/metrics/listing-event` + `GET /api/metrics/summary`, `data/listing-metrics.json`) com funil transparente em `AdminMetricas` e `AdminDashboard`.
> - **Bloqueios externos / decisões de operação mantidos abertos:** implantação/validação real no Supabase + RLS em produção (A3, substituindo `data/*.json` por banco compartilhado), store multi-réplica de sessões como Redis/DB (A1), decisão e credenciais de gateway PIX real com webhook assinado (A10) e credenciais/opt-out em banco para disparos externos reais (A8/A9).

## Prompt para abrir a conversa com a IA

> Quero que você melhore cada função existente deste produto, começando por entender o que já está implementado, o que é parcial, o que é demonstrativo e o que depende de configuração. Revise o código e o `README.md` antes de propor mudanças. Não reescreva nem remova capacidades existentes só porque estão incompletas: complete-as de forma compatível com o produto, preserve fluxos, interfaces e dados válidos, e explique qualquer mudança incompatível antes de executá-la.
>
> Trabalhe por etapas pequenas e verificáveis. Comece pela segurança no servidor, persistência real e vínculo consistente entre conta de revenda, loja e anúncios; depois trate captura e acompanhamento de leads; em seguida instrumentação/métricas; por último campanhas e monetização. Para cada etapa, inspecione os arquivos pertinentes, descreva o plano, implemente a menor mudança coerente, acrescente ou atualize testes, rode os testes e verificações disponíveis e registre o resultado e eventuais limitações. Não declare concluído um fluxo só porque existe uma tela ou uma chamada de API.
>
> Não invente integrações, dados, credenciais, rotas ou caminhos. Não exponha segredos, não use dados reais para testes sem autorização e não conceda permissões, benefícios pagos ou dispare campanhas com base apenas no estado do navegador. Distinga sempre preparação, simulação, aceitação pelo provedor, entrega, lead e venda. Nunca afirme integração, pagamento, entrega, verificação ou resultado comercial que não tenha sido comprovado. Se algo depender de credenciais, provedor, decisão de produto ou operação, pare nesse limite, documente a dependência e proponha como validar sem fingir que foi resolvida.

## Resumo executivo

A base já contém marketplace navegável, ferramentas de revenda, áreas administrativas e recursos de criação/divulgação. O risco central apontado não é falta geral de telas, e sim a diferença entre interface visível e operação confiável: estado local e dados demonstrativos, vínculo incompleto conta–loja–estoque, autorização server-side não demonstrada, ações sem persistência compartilhada comprovada e fluxos de lead, campanha e pagamento que podem ser apenas auxiliares ou simulados.

A ordem recomendada é: **P0 — segurança, persistência e vínculo loja–estoque, além da contenção de efeitos não autorizados; P1 — captura e acompanhamento de leads e moderação/onboarding; P1/P2 — métricas confiáveis; depois campanhas; por fim monetização real**. Não expandir aquisição paga antes de proteger a operação e medir o funil. O backlog abaixo contém **15 ações aproximadas**, agrupadas por prioridade; a quantidade final depende da inspeção e decomposição pelo agente implementador.

## Inventário por área

Os status são relativos aos achados estáticos disponíveis, não uma certificação de produção: **Pronto** significa que há funcionalidade visível/utilitário identificado; não significa operação remota comprovada. **Parcial** indica função presente com lacunas; **Demonstrativo** identifica simulação/mock ou estimativa; **Pendente** indica capacidade operacional não demonstrada, não necessariamente ausência de UI.

| Área | Estado nos achados | Situação e ação de completude |
|---|---|---|
| Marketplace e navegação do comprador | **Parcial** | Busca, filtros, comparação, detalhes, favoritos, busca salva, chat, WhatsApp, compartilhamento e publicação existem. Completar persistência compartilhada; corrigir expectativa de alertas da busca salva, validação de telefone/ID e risco de imagem de amostra. Arquivos confirmados incluem `src/pages/ListingsPage.tsx`, `src/pages/DetailModalOrPage.tsx`, `src/components/TruckCard.tsx`, `src/context/AppContext.tsx` e utilitários de busca/chat. |
| Jornada e estoque de revenda | **Parcial** | Cadastro, painel, edição/publicação, moderação e diretório existem. Falta comprovação de provisionamento de loja, associação estável `revenda_id` em anúncios e sincronização multi-dispositivo. Completar, não substituir. Caminhos: `src/pages/RegisterPage.tsx`, `src/pages/PanelAnunciosPage.tsx`, `src/pages/PublishPage.tsx`, `src/pages/PartnerDirectoryPage.tsx`, `src/components/EditTruckModal.tsx`, `src/types.ts`. |
| Administração e operações | **Parcial** | Existem módulos para moderação, catálogo, usuários, aparência, métricas, divulgação e publicidade. Achados indicam proteção principalmente no cliente, dados/ações locais ou mock em parte dos fluxos e persistência remota não demonstrada. Caminhos: `src/pages/AdminDashboard.tsx`, `src/pages/AdminPendentes.tsx`, `src/pages/AdminToolsPages.tsx`, `src/pages/AdminDivulgacao.tsx`, `src/pages/AdminPublicidade.tsx`, `src/pages/AdminDesenvolvedor.tsx`, `src/utils/accessControl.ts`, `server.ts`. |
| Autenticação, autorização e persistência | **Parcial / pendente de validação** | Login com hash/token, integração Supabase opcional e proposta de RLS existem; contas podem ser voláteis, token não sobreviver a reload e rotas sensíveis não têm validação consistente comprovada. RLS no repositório não prova aplicação. Caminhos: `src/services/authService.ts`, `src/services/supabaseSyncService.ts`, `src/utils/supabaseProfileMapper.ts`, `src/utils/supabaseCatalogCache.ts`, `supabase/schema_profiles_rls.sql`, `server.ts`, `.env.example`. |
| Leads, chat e contato | **Parcial** | Há chat/WhatsApp e métricas de cliques, mas clique não é lead acompanhado; não há comprovação de persistência compartilhada, origem/funil e acompanhamento até resposta/desfecho. Caminhos confirmados: `src/pages/PanelMensagensPage.tsx`, `src/utils/savedSearchAndChat.ts`, `src/utils/adminMetrics.ts`, `src/context/AppContext.tsx`. |
| Marketing e divulgação | **Parcial / demonstrativo** | Ferramentas produzem peças, textos, feeds, exports, UTMs e planos; provedores podem exigir credenciais e envio pode ser manual/assistido. Mídia paga não é veiculada pelas ferramentas descritas; estimativas não comprovam alcance. Caminhos: `src/pages/AdminDivulgacao.tsx`, `src/components/AdvertisingCenterSection.tsx`, `src/components/PromoKitPanel.tsx`, `src/components/PaidAdsIntelligencePanel.tsx`, `src/services/broadcastService.ts`, `src/utils/broadcastEngine.ts`, `src/utils/massBroadcast.ts`, `server.ts`. |
| Planos, PIX e monetização | **Demonstrativo** | Página de planos e cálculo/QR/payload PIX existem; ativação é local/simulada e não há liquidação, webhook ou assinatura persistida comprovados. Não vender nem conceder benefícios como operação real. Caminhos: `src/pages/PlanosPage.tsx`, `src/utils/pixCheckout.ts`, `src/utils/accessControl.ts`, `server.ts`. |
| Métricas e publicidade | **Parcial / demonstrativo** | Dashboard/contadores e slots existem, mas período/funil e fonte independente não são robustos; clique não equivale a conversa/venda e configuração de slot não equivale a receita. Caminhos: `src/pages/AdminDashboard.tsx`, `src/utils/adminMetrics.ts`, `src/components/AdSenseSlotManager.tsx`, `src/components/AdSenseBannerSlot.tsx`, `src/utils/adSenseSlots.ts`, `src/utils/adSenseLoader.ts`. |
| Testes e documentação | **Parcial** | Há testes unitários em utilitários; cobertura de integração, isolamento entre lojas, fluxos autenticados e runtime com credenciais precisa ser verificada. O README deve descrever o estado efetivo, setup e limites. Caminhos: `README.md`, `package.json`, testes existentes nos diretórios `src/utils` e `src/services`. |

## Backlog priorizado

Os caminhos são os arquivos confirmados no repositório. São pontos de inspeção/edição prováveis a partir dos achados; o agente deve confirmar responsabilidades no código antes de alterar. Não criar caminhos presumidos nem alterar arquivo adicional sem primeiro encontrá-lo e justificar.

### P0 — Segurança, persistência e consistência do estoque

#### P0.1 — Fechar autorização server-side em mutações e operações administrativas

**Inspecionar/editar:** `server.ts`, `src/services/authService.ts`, `src/utils/accessControl.ts`, `src/pages/AdminDashboard.tsx`, `src/pages/AdminPendentes.tsx`, `src/utils/accessControl.test.ts`, `.env.example`.

**Passos:** mapear cada endpoint de escrita/importação/sincronização/broadcast e cada verificação administrativa; exigir sessão verificada no servidor, papel obtido de fonte confiável e autorização de propriedade/escopo; rejeitar identidade/role recebidos como autoridade do cliente; proteger operações contra abuso (limites e proteções aplicáveis); configurar segredo estável forte para produção e remover atalhos/admin demo de builds produtivos. Registrar eventos administrativos com identidade e timestamp confiáveis, sem dados de demonstração apresentados como auditoria real.

**Aceite/testes:** chamadas anônimas, papel insuficiente, tentativa de escalar papel e tentativa de operar sobre recurso de outra loja são negadas no servidor; chamadas válidas continuam funcionando; segredos não aparecem no cliente nem em logs. Testes negativos automatizados e regressão dos testes disponíveis passam. Se o mecanismo de sessão ou infraestrutura necessário não puder ser validado sem configuração, documentar a dependência em vez de aprovar como pronto.

#### P0.2 — Definir fonte de verdade e persistir anúncios, perfis, mídia e moderação

**Inspecionar/editar:** `server.ts`, `src/context/AppContext.tsx`, `src/services/supabaseSyncService.ts`, `src/utils/supabaseCatalogCache.ts`, `src/utils/supabaseProfileMapper.ts`, `src/types.ts`, `supabase/schema_profiles_rls.sql`, `.env.example`.

**Passos:** rastrear leitura e gravação de anúncios, imagens, perfil e estado de moderação; definir fonte autoritativa e contrato de sincronização; versionar/aplicar o esquema somente após validar o estado real do Supabase; configurar RLS e storage conforme o provedor efetivamente escolhido; só exibir sucesso depois de confirmação de gravação; representar erro, pendência e retry idempotente; impedir fallback silencioso para dados locais como se fossem dados compartilhados.

**Aceite/testes:** criar/editar/moderar, recarregar e consultar em outra sessão autorizada mantém os dados; falha de rede aparece como falha/pendência e retry não duplica; usuário de outra loja não lê/escreve dados privados; mídia e estado apontam para o registro correto. Testes unitários e validação integrada com ambiente de teste configurado.

#### P0.3 — Fechar vínculo conta → loja → anúncios e corrigir vitrine/diretório

**Inspecionar/editar:** `src/pages/RegisterPage.tsx`, `src/pages/PartnerDirectoryPage.tsx`, `src/pages/PanelAnunciosPage.tsx`, `src/pages/PublishPage.tsx`, `src/components/EditTruckModal.tsx`, `src/context/AppContext.tsx`, `src/types.ts`, `src/utils/supabaseProfileMapper.ts`, `server.ts`.

**Passos:** identificar modelo real de conta e anúncio; provisionar ou associar perfil de loja estável no fluxo de cadastro autenticado; atribuir e validar `revenda_id` no servidor em criação/edição; derivar o estoque da loja por essa relação em diretório, vitrine, contagem e feeds; tratar contas antigas sem loja com migração/recuperação segura, sem associar por heurística ambígua. Remover/rotular parceiros estáticos de demonstração em contextos públicos.

**Aceite/testes:** conta nova de revenda cria loja e anúncio com vínculo persistente; diretório exibe a loja e somente anúncios pertinentes; outra revenda não pode forjar ID de loja; conta antiga sem associação recebe fluxo claro de reparo. Cobrir com teste ponta a ponta no ambiente configurado e teste de isolamento por revenda.

#### P0.4 — Evitar divulgação de estoque inválido e confirmar estado antes da promoção

**Inspecionar/editar:** `src/pages/AdminDivulgacao.tsx`, `src/components/AdvertisingCenterSection.tsx`, `src/components/PromoKitPanel.tsx`, `src/services/broadcastService.ts`, `src/utils/broadcastEngine.ts`, `src/utils/massBroadcast.ts`, `src/context/AppContext.tsx`, `server.ts`.

**Passos:** conferir elegibilidade no servidor imediatamente antes de exportar/enfileirar: excluir por padrão pendente, reprovado, vendido e reservado; confirmar preço/contato/atualização; identificar explicitamente conteúdo manual/demo; registrar a lista elegível e bloquear contatos sem autorização aplicável. Não enviar campanhas reais nesta etapa sem credenciais e autorização do operador.

**Aceite/testes:** itens inelegíveis não entram em payload/lista; mudanças de status entre prévia e disparo são revalidadas; telefone ausente/inválido e contato inelegível geram bloqueio explicável; testes cobrem cada status e corrida de atualização.

#### P0.5 — Impedir que simulação PIX conceda benefício real

**Inspecionar/editar:** `src/pages/PlanosPage.tsx`, `src/utils/pixCheckout.ts`, `src/utils/accessControl.ts`, `server.ts`, `src/utils/pixCheckout.test.ts`.

**Passos:** identificar e rotular claramente o fluxo de demonstração em desenvolvimento/teste; desativar em produção qualquer ativação a partir de ação do cliente; não integrar cobrança sem decisão do operador, gateway escolhido, credenciais e requisitos definidos. Se autorizada etapa posterior, implementar cobrança real, verificação server-side de webhook autenticado/assinado, idempotência, estado persistido e reconciliação antes de ativar benefício.

**Aceite/testes:** manipular botão, payload ou storage não libera plano/benefício; ambiente sem gateway informa que pagamento não está ativo; benefícios só decorrem de confirmação server-side verificável. Cobrir evento duplicado, inválido, atrasado e falha de conciliação quando houver integração.

### P1 — Leads, onboarding, moderação e métricas

#### P1.1 — Capturar e acompanhar leads sem confundir clique com oportunidade

**Inspecionar/editar:** `src/pages/PanelMensagensPage.tsx`, `src/pages/DetailModalOrPage.tsx`, `src/context/AppContext.tsx`, `src/utils/savedSearchAndChat.ts`, `src/utils/adminMetrics.ts`, `src/types.ts`, `server.ts`.

**Passos:** especificar evento e campos mínimos: anúncio, loja, origem/UTM quando existente, data, canal, consentimento/base aplicável, etapa, responsável, última resposta, lembrete e desfecho. Persistir no servidor com controle de acesso por loja; manter WhatsApp como canal rápido e registrar separadamente clique e lead efetivamente capturado. Permitir atualização do estado até desfecho sem afirmar venda não verificada; limitar exibição/exportação de dados pessoais.

**Aceite/testes:** lead permanece após reload e pode ser acessado por membro autorizado da loja em outra sessão; loja alheia não o acessa; clique sem captura é contabilizado como clique, nunca como lead; origem e anúncio permanecem relacionados; testes de autorização, consentimento/eligibilidade e transições de etapa.

#### P1.2 — Tornar onboarding da loja verificável e explicar capacidades disponíveis

**Inspecionar/editar:** `src/pages/RegisterPage.tsx`, `src/pages/PanelPage.tsx`, `src/pages/PartnerDirectoryPage.tsx`, `src/services/authService.ts`, `src/context/AppContext.tsx`, `README.md`.

**Passos:** após P0.3, desenhar checklist de perfil e vínculo; indicar contato confirmado ou pendente, dados ausentes e estado de integração; separar ação disponível, manual, demo e dependente de configuração. Evitar selos ou claims de verificação sem evidência.

**Aceite/testes:** revenda entende o próximo passo e não é apresentada como verificada antes da confirmação; checklist corresponde aos dados persistidos; retomar após login/reload preserva o progresso. Validar fluxos de perfil incompleto e completo.

#### P1.3 — Melhorar fila de moderação e comunicar decisão com persistência

**Inspecionar/editar:** `src/pages/AdminPendentes.tsx`, `src/pages/AdminDashboard.tsx`, `src/pages/PanelAnunciosPage.tsx`, `src/context/AppContext.tsx`, `src/types.ts`, `server.ts`.

**Passos:** incluir ordenação por idade/estado conforme dados disponíveis, responsável, motivos acionáveis, pedido de correção e histórico persistente; notificar o anunciante somente por canal configurado e consentido; registrar decisão no backend, não apenas na UI.

**Aceite/testes:** aprovação/reprovação persiste, tem responsável e motivo, aparece no painel do dono correto após reload; acesso indevido é negado; fila diferencia pendentes e resolvidos e não afirma envio de notificação não realizado.

#### P1.4 — Medir funil com definições, atribuição e eventos deduplicados

**Inspecionar/editar:** `src/utils/adminMetrics.ts`, `src/pages/AdminDashboard.tsx`, `src/pages/DetailModalOrPage.tsx`, `src/components/TruckCard.tsx`, `src/pages/PanelMensagensPage.tsx`, `src/types.ts`, `server.ts`.

**Passos:** estabelecer definições distintas para visualização, detalhe, clique WhatsApp/chat, lead capturado, resposta e venda reportada; registrar eventos duráveis server-side com deduplicação, período, origem e escopo; separar amostras, dados simulados e dados de produção; apresentar limites e exportação sem expor dados além das permissões.

**Aceite/testes:** eventos repetidos não inflacionam contagens por erro de retry; filtros de período e loja são consistentes; venda reportada aparece como reportada, não como comprovada; UI não chama alcance estimado de impressão nem clique de lead. Comparar agregados com eventos de teste conhecidos.

### P2 — Alertas, produtividade, campanhas maduras e monetização

#### P2.1 — Corrigir busca salva e só prometer alertas quando funcionais

**Inspecionar/editar:** `src/utils/savedSearchAndChat.ts`, `src/pages/ListingsPage.tsx`, `src/context/AppContext.tsx`, `src/types.ts`.

**Passos:** se houver consentimento e infraestrutura definida, completar persistência da busca, preferências/frequência e envio; enquanto não existir notificação efetiva, ajustar a mensagem de sucesso para confirmar apenas o salvamento. Deduplicar alertas e oferecer desligamento.

**Aceite/testes:** salvar busca não afirma que alertas foram enviados quando apenas armazenada; preferências persistem; um anúncio compatível não gera notificações duplicadas fora da frequência acordada.

#### P2.2 — Completar gestão de estoque em lote e atualização operacional

**Inspecionar/editar:** `src/pages/PanelAnunciosPage.tsx`, `src/pages/PublishPage.tsx`, `src/components/EditTruckModal.tsx`, `src/context/AppContext.tsx`, `src/types.ts`, `server.ts`.

**Passos:** somente depois da fonte de verdade e ownership estarem seguros, especificar importação/edição em lote, validade e alertas de anúncio desatualizado; validar cada linha e permitir prévia, erros individuais e confirmação transacional. Multiusuário requer decisão de papéis por loja.

**Aceite/testes:** falha em uma linha não corrompe todo o catálogo sem aviso; toda alteração verifica propriedade, estado e conflito; anúncio desatualizado é identificado por regra explícita, não inferência apresentada como fato.

#### P2.3 — Implementar campanhas confiáveis após consentimento, autorização e fila

**Inspecionar/editar:** `src/pages/AdminDivulgacao.tsx`, `src/pages/AdminPublicidade.tsx`, `src/services/broadcastService.ts`, `src/utils/broadcastEngine.ts`, `src/utils/massBroadcast.ts`, `src/components/AdvertisingCenterSection.tsx`, `server.ts`, `.env.example`.

**Passos:** aguardar P0.1 e P0.4; escolher canais/provedores e obter credenciais com o operador; implementar elegibilidade, consentimento e supressão, prévia e confirmação, fila durável, chave de idempotência, retries controlados e estado por destinatário; disponibilizar descadastro/preferências e logs seguros. Distinguir preparo, aceitação, entrega e falha conforme evidência do provedor.

**Aceite/testes:** sem credencial, nada é disparado e a UI diz modo manual; reprocessamento não duplica envio; opt-out impede novos envios; falhas e aceite são apresentados com precisão. Testar em sandbox/homologação do provedor antes de produção.

#### P2.4 — Monetização verdadeira e benefícios reconciliáveis, somente após decisão

**Inspecionar/editar:** `src/pages/PlanosPage.tsx`, `src/utils/pixCheckout.ts`, `src/utils/accessControl.ts`, `server.ts`, `.env.example`.

**Passos:** requer decisão do operador sobre provedor, planos, termos, cancelamento, estorno e suporte. Não reutilizar a simulação como integração. Persistir cobrança/assinatura e histórico; conceder benefícios somente após confirmação autenticada e reconciliação; remover claims comerciais que não correspondam à operação.

**Aceite/testes:** pagamento, renovação, cancelamento, atraso e estorno têm estados reconciliáveis; cliente não pode conceder benefício; sem credenciais e homologação o produto permanece explicitamente não transacional. Validar webhooks em ambiente de teste e idempotência.

#### P2.5 — Evoluir indexação, avaliações e feeds sem alegações não verificadas

**Inspecionar/editar:** `src/pages/PartnerDirectoryPage.tsx`, `src/pages/DetailModalOrPage.tsx`, `src/utils/dynamicSeo.ts`, `src/utils/seoServerMeta.ts`, `src/utils/seoServerMeta.test.ts`, `src/pages/AdminDivulgacao.tsx`.

**Passos:** após consistência do catálogo, avaliar slugs/vitrines indexáveis e feeds para destinos prioritários; especificar como avaliações se vinculam a transações verificáveis. Não publicar avaliação, selo ou feed como verificado sem fonte correspondente.

**Aceite/testes:** metadados refletem entidade real e páginas válidas; dados mock não são indexados/publicados como loja verificada; feed é validado contra catálogo e elegibilidade.

## Lacunas do painel admin e telas/controles recomendados

**Telas que já existem — completar os controles dentro delas, sem duplicá-las:**

- `src/pages/AdminDashboard.tsx`: já é o dashboard; completar definições de métricas, período/funil, fonte e distinção entre observados, estimados e demonstrativos.
- `src/pages/AdminPendentes.tsx`: já existe moderação; completar SLA/idade da fila, responsável, motivo, reenvio para correção e confirmação persistida.
- `src/pages/AdminDivulgacao.tsx` e `src/pages/AdminPublicidade.tsx`: já existem áreas de divulgação/publicidade; completar elegibilidade de estoque, consentimento, prévia, estado operacional e limites de integração. Não apresentar plano/alcance de mídia como campanha veiculada.
- `src/pages/AdminToolsPages.tsx` e `src/pages/AdminDesenvolvedor.tsx`: já existem páginas de ferramentas/operação; inspecionar escopo atual antes de acrescentar controles e não presumir que já sejam um console seguro de credenciais.
- `src/pages/PanelMensagensPage.tsx`: já existe área de mensagens; completar captura e acompanhamento como CRM leve, não substituir o chat sem necessidade.

**Telas realmente novas recomendadas, não confirmadas como existentes nos achados:**

1. **CRM/Fila de leads da loja:** visão dedicada para novos/contatados/aguardando/resolvidos, responsável, lembrete, origem e anúncio; controles de acesso por `revenda_id`, exportação limitada e trilha de atualização. A tela de mensagens existente pode ser evoluída primeiro; criar tela nova apenas se a separação de UX/volume justificar.
2. **Configuração e saúde de integrações:** estado configurado/não configurado/teste recente para Supabase, provedor de mensagens e outros conectores efetivamente usados; sem mostrar ou registrar segredos. Ações de teste restritas a administrador, sem disparo real involuntário. A necessidade é controle operacional recomendado, não evidência de que integração inexiste.
3. **Auditoria de operações:** consulta restrita a eventos administrativos persistentes com ator, ação, recurso e instante. Os achados indicam registros locais em algumas áreas, não um painel de auditoria central comprovado. Não tratar log local como trilha auditável.
4. **Operação de cobrança/assinaturas:** adicionar apenas se o operador decidir lançar pagamento real e após integrar o provedor; estados de cobrança, assinatura, falha, estorno e reconciliação. Até lá manter simulação claramente identificada, sem painel que sugira liquidação.

## Sequência de implementação em PRs/fases

1. **PR 0 — Mapa de operações e baseline:** revisar `README.md`, `server.ts`, contexto, serviços e rotas; listar mutações, atores, fonte atual de cada entidade e testes existentes. Não alterar fluxos antes de mapear. Registrar itens que exigem credencial ou decisão.
2. **PR 1 — Autorização server-side:** realizar P0.1 com testes negativos; bloquear ou sinalizar caminhos inseguros antes de habilitar operações reais. Não misturar mudança de UI ampla.
3. **PR 2 — Persistência e RLS:** realizar P0.2, migração/versionamento e confirmação de gravação; validar ambiente Supabase de teste e isolamento. Não declarar RLS ativo sem comprovação de aplicação/configuração.
4. **PR 3 — Conta, loja e estoque:** realizar P0.3 e P0.4; cobrir cadastro novo, legado, publicação, moderação e diretório ponta a ponta. Manter fluxo de recuperação explícito para perfis não vinculados.
5. **PR 4 — Segurança de pagamento demonstrativo:** realizar P0.5 antes de quaisquer recursos pagos em produção. Gate por ambiente e teste de tentativa de ativação por cliente.
6. **PR 5 — Lead e onboarding/moderação:** realizar P1.1–P1.3 com persistência e testes de autorização. Entregar utilidade ao vendedor sem exigir campanhas automáticas.
7. **PR 6 — Métricas:** realizar P1.4 após a definição dos eventos e estados de lead; migrar rótulos e relatórios com semântica clara.
8. **PR 7 — Alertas e campanhas:** P2.1 e P2.3, somente com consentimento, credenciais autorizadas, sandbox, fila e opt-out. Ativação em produção exige aprovação operacional explícita.
9. **PR 8 — Monetização e expansão:** P2.4 e P2.5 somente após decisão e evidência de operação; ferramentas de produtividade podem seguir em trilha separada após P0.

## Checklist de validação

- [ ] Revisar código real e `README.md` antes de cada PR; confirmar que caminho e responsabilidade continuam corretos.
- [ ] Testar chamadas anônimas, papel incorreto, ID de loja forjado e acesso cruzado entre revendas no servidor.
- [ ] Confirmar persistência após recarga, nova sessão/dispositivo e falha/retry; nenhuma gravação não confirmada aparece como concluída.
- [ ] Confirmar cadeia conta → loja → anúncio → diretório/feed e recuperação de contas legadas sem vínculo.
- [ ] Confirmar que pendente/reprovado/vendido/reservado não é promovido; verificar novamente estado no momento da divulgação.
- [ ] Confirmar que pagamento simulado não ativa benefício nem altera autorização.
- [ ] Verificar que clique, lead, resposta e venda reportada têm definições separadas, deduplicação e atribuição conhecida.
- [ ] Validar consentimento, supressão e opt-out antes de qualquer campanha; sem credenciais, comprovar modo manual sem disparo.
- [ ] Executar testes unitários já disponíveis (`package.json` e testes existentes), build/verificações documentados no `README.md` e testes de integração no ambiente configurado. Não presumir comandos ou serviços: confirmar scripts e configurações primeiro.
- [ ] Verificar que logs, exports, UI e documentação não expõem segredos ou dados pessoais indevidos.
- [ ] Atualizar README para refletir o que foi efetivamente testado, o que permanece simulado e o que depende de configuração.

## Segurança, dados e dependências do operador

- Controles de rota no navegador não substituem autorização server-side. Identidade, papel e ownership devem ser decididos no backend a partir de sessão/fonte confiável.
- `localStorage` e stores em memória são editáveis/voláteis e não são fonte autoritativa para estoque compartilhado, autorização, lead, campanha ou pagamento.
- O SQL `supabase/schema_profiles_rls.sql` é uma proposta presente no repositório, não evidência de que esquema e políticas estejam implantados. Confirmar projeto, ambiente, migrações e RLS antes de manipular dados reais.
- Segredos de sessão, Supabase e provedores devem ser fornecidos/configurados pelo operador em ambiente seguro; não colar em código, resposta, browser/client bundle ou logs. Não gerar segredos aleatórios por processo em produção.
- Uso real de Resend, WhatsApp Cloud/webhook, Gemini, gateway PIX e plataformas de anúncios depende de escolha, credenciais, configuração e autorização do operador. Os achados não comprovam veiculação de mídia paga nem pagamento liquidado.
- Antes de campanhas, confirmar base legal/consentimento aplicável, opt-out, lista de supressão, limites do provedor e elegibilidade dos destinatários. Não enviar para contatos mockados ou sem comprovação de elegibilidade.
- Definir operador e política para migrar contas/anúncios locais, registros antigos sem `revenda_id`, limpeza de imagens demo e eventual compatibilidade/retensão. Não associar dados ambíguos automaticamente.
- Métricas de clique não provam conversa; métricas de alcance heurísticas não provam impressão; mensagem aceita não prova entrega; venda reportada não equivale a venda verificada. Nenhuma alteração garante venda.
- Esta revisão é estática: executar em homologação com credenciais apropriadas, dados de teste e validação de runtime antes de afirmar prontidão de produção.

## Alinhamentos necessários no README

Após cada fase concluída, atualizar `README.md` para documentar com precisão:

1. Funcionalidades existentes e status: operacionais, parciais, demonstrativas, manuais ou dependentes de configuração, evitando tratar interface como prova de integração.
2. Requisitos e configuração por variável/serviço a partir de `.env.example`, sem valores secretos; diferença entre desenvolvimento, homologação e produção.
3. Modelo de autenticação/sessão, fonte de verdade, persistência, vínculo entre conta/loja/anúncio, aplicação de migrações e políticas RLS — apenas depois de confirmar o que está realmente ativo.
4. Fluxos de cadastro, publicação, moderação, estados de estoque e recuperação de registros antigos; comportamento esperado em erro, sincronização e retry.
5. Definição das entidades/eventos de lead e métricas, escopo de acesso, consentimento, exportação e limites de interpretação.
6. Para campanhas: provedores suportados e configuração, modo manual quando não configurado, consentimento/opt-out, fila/retry e distinção entre preparado, aceito e entregue.
7. Para planos/pagamentos: informar claramente que PIX é demonstrativo enquanto não houver cobrança, webhook, assinatura e conciliação comprovados; descrever o processo real somente após homologação.
8. Comandos de teste/build existentes em `package.json`, testes executados por fase e lacunas conhecidas; não declarar integração ou cobertura que não foi validada.
9. Dados demonstrativos, parceiros/avaliações mockados e imagens de amostra; procedimento para mantê-los fora de ambiente público.
10. Limitações explícitas: auditoria estática, dependências de credenciais e validação runtime, sem garantia de resultado comercial.
