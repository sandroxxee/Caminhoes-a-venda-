# Análise funcional e melhorias comerciais

## Síntese executiva

O produto já oferece uma experiência navegável de marketplace de caminhões, ferramentas de gestão de estoque para revendas, painéis administrativos e um conjunto amplo de recursos de divulgação. O principal limite não é a falta de telas: é a distância entre a experiência visível e uma operação comercial confiável em produção. Estado local, dados de demonstração, integrações opcionais e fluxos explicitamente simulados podem levar a divergências de estoque, perda de leads, campanhas sem comprovação de entrega e benefícios pagos sem pagamento confirmado.

Para aumentar leads qualificados e conversão de revendas, a sequência recomendada é: **(1) proteger e tornar persistentes os fluxos críticos; (2) conectar conta, loja e anúncios; (3) estruturar e atribuir leads; (4) só então escalar marketing e monetização**. Isso reduz atrito e risco antes de ampliar aquisição. As recomendações são hipóteses priorizadas a validar; não há garantia de resultado comercial.

## 1. Mapa funcional por área

| Área | Funcionalidades visíveis/implementadas | Limites, configuração pendente ou simulação |
|---|---|---|
| **Marketplace e jornada do comprador** | Busca e filtros de caminhões, paginação, ordenação, comparação, cards e detalhes, favoritos, busca salva, chat interno, contato por WhatsApp, compartilhamento e publicação de anúncios com moderação. | Grande parte das mutações é estado React/localStorage. Leitura do catálogo Supabase é opcional. Favoritos, buscas e mensagens não têm persistência compartilhada comprovada. Busca salva não dispara alertas apesar da mensagem de sucesso. WhatsApp pode falhar por telefone inválido; ID inexistente pode cair em outro anúncio. Há risco de foto de demonstração permanecer no anúncio. |
| **Jornada de revendas** | Cadastro com perfil Revenda/Loja, painel de anúncios por usuário, edição e estados de estoque, documentos comerciais, ferramentas de arte/copy, feeds e compartilhamento. Diretório permite busca/filtros e CTA de WhatsApp. | Diretório usa três parceiros estáticos de demonstração e não provisiona automaticamente uma loja a partir da conta. Anúncios criados não recebem necessariamente `revenda_id`; por isso estoque da loja, contagem e catálogo filtrado podem não se conectar. A persistência local não garante sincronização entre dispositivos. |
| **Administração e operações** | Módulos de moderação, catálogo, usuários, aparência, métricas, divulgação e publicidade; aprovar/reprovar, editar e exportar; registros de ação locais. | Rotas administrativas são protegidas principalmente no cliente. Dados iniciais e várias operações são locais/mock. Não há comprovação de persistência remota para ações administrativas. Endpoints sensíveis de broadcast e AdSense não demonstram autorização de servidor. Métricas agregadas não têm período/funil robusto. |
| **Marketing e divulgação** | Preparação de newsletter, textos, CSV/HTML, banners, artes/Reels, QR, feeds, UTMs e playbook de mídia paga; geração local ou IA conforme configuração. Envio pode usar Resend e WhatsApp Cloud/webhook. | Sem credenciais, o fluxo é assistido/manual. Mídia paga não é veiculada pelas plataformas. Alcance/histórico pode ser estimado por heurísticas, não entrega comprovada. Não há evidência de consentimento/opt-out central, fila durável, retries ou status de entrega por destinatário. |
| **Autenticação, autorização e persistência** | Cadastro/login com hash scrypt e token HMAC; tentativa de integração Supabase; controle de acesso de interface e validação de perfil em algumas rotas. | Contas locais podem existir apenas em memória; token não sobrevive a reload e segredo pode ser aleatório se não configurado. Estado demo/admin inicial aparece no contexto. Endpoints de sincronização/importação/campanhas não demonstram validação consistente de sessão, papel e propriedade. SQL RLS é uma proposta presente no repositório, não prova de aplicação. |
| **Planos, pagamentos e métricas** | Página de planos, cálculo mensal/anual, QR e payload PIX local, ativação VIP local, contadores de views/cliques WhatsApp e dashboard agregado. | Checkout PIX é simulado, sem gateway/webhook/persistência de assinatura comprovados. O botão de simulação pode ativar destaque localmente. Limites e benefícios não são aplicados por backend. Cliques não provam conversa nem venda; analytics não é um ledger independente. |

## 2. O que está implementado versus o que não deve ser vendido como operação pronta

### Implementado/visível

- Interface de ponta a ponta para explorar anúncios, consultar detalhes, comparar, favoritar, iniciar chat e chamar o WhatsApp do anunciante.
- Cadastro de revenda, painel de estoque e formulário de publicação com campos técnicos, fotos, recursos auxiliares de preenchimento e fila de moderação.
- Telas administrativas para catálogo, contas, moderação, divulgação, publicidade e métricas.
- Geração de peças, copies, feeds, exports e planos de mídia; alguns provedores externos podem ser chamados quando suas credenciais estão configuradas.
- Código de integração opcional com Supabase, Resend, WhatsApp Cloud/webhook e Gemini, além de testes unitários de diversos utilitários.

### Configuração pendente, mock, modo assistido ou não comprovado

- **Persistência operacional compartilhada:** anúncios, status, mensagens, favoritos, buscas e ações administrativas não têm sincronização de produção demonstrada em todos os fluxos. LocalStorage e stores locais não equivalem a uma fonte de verdade multiusuário.
- **Identidade da loja:** conta Revenda e registro do diretório não estão ligados automaticamente; falta garantir identificador de revenda em cada anúncio.
- **Autorização no servidor:** proteção de rota no navegador não impede chamadas diretas a APIs. As rotas administrativas e de sincronização precisam validar sessão, papel, propriedade e escopo no backend.
- **Mensagens e campanhas:** despacho automático depende de credenciais válidas. Sem elas, é assistido/manual; aceitação por webhook ou lote não comprova entrega, leitura ou publicação.
- **Mídia paga e alcance:** ferramentas geram recomendações e materiais; não há integração que veicule anúncios em Meta/Google/TikTok/YouTube. Alcance estimado não é resultado observado.
- **Planos e pagamentos:** PIX é demonstração, não liquidação. Não há evidência de assinatura persistida, renovação, cobrança real ou reconciliação.
- **Dados de confiança:** parceiros, avaliações e parte do catálogo são mockados. Selos, métricas e claims comerciais precisam de fonte/validação antes de serem apresentados como verificados.

## 3. Fluxo comercial atual para revenda e pontos de atrito

1. **Aquisição e cadastro:** a pessoa escolhe Revenda/Loja, informa dados comerciais e cria conta. A conta pode entrar no painel, mas não há provisionamento confiável de uma loja pública correspondente. Sessão em memória e ausência de persistência durável podem interromper a jornada.
2. **Publicação de estoque:** a revenda preenche anúncio, fotos e especificações; o anúncio fica pendente de moderação. O contexto associa `user_id`, mas não necessariamente `revenda_id`; a mutação pode permanecer local. Há risco de foto de amostra, preço/telefone desatualizado e falta de confirmação de gravação.
3. **Moderação e exposição:** a equipe aprova/reprova em interface administrativa. A decisão pode não estar sincronizada no servidor nem acompanhada de SLA, responsável, motivo padronizado e notificação à loja. Vitrine/diretório podem não exibir estoque da revenda recém-cadastrada.
4. **Contato do comprador:** o comprador navega, abre detalhe e inicia WhatsApp externo ou chat interno. Cliques são proxies, não leads capturados; não há atribuição clara por campanha/anúncio, status de atendimento, follow-up ou venda. Persistência local pode impedir acesso entre dispositivos.
5. **Divulgação:** revenda/admin prepara mensagens e peças; parte é exportada ou compartilhada manualmente. Envio automático depende de provedores/segredos, e a lista pode conter dados mockados, sem prova visível de consentimento/opt-out. Estoque pendente/reservado pode ser promovido em certos fluxos.
6. **Monetização:** o plano é escolhido e o PIX pode ser simulado; benefícios são aplicados localmente. Não é um checkout comercial confiável e pode conceder destaque sem pagamento confirmado.

**Atritos de maior impacto na conversão:** promessa de vitrine sem vínculo conta-loja-anúncio; incerteza sobre publicação/sincronização; contato sem captura e acompanhamento de lead; ausência de evidência de ROI; configuração técnica pouco visível; e plano pago sem cobrança/benefícios efetivos. Melhorar tráfego antes de resolver esses pontos pode aumentar volume sem aumentar conversão e elevar custo de suporte.

## 4. Melhorias priorizadas por impacto e esforço

Escala: **Impacto** e **esforço** são avaliações qualitativas (alto/médio/baixo), não estimativas de prazo ou garantia de retorno.

| Prioridade | Melhoria | Impacto | Esforço | Por que priorizar |
|---|---|---:|---:|---|
| **P0** | Autorização server-side em toda mutação/admin: sessão, papel, ownership/tenant, rate limit, CSRF quando aplicável, logs e testes negativos. Remover login/admin demo em produção. | Muito alto | Médio | Reduz risco de abuso, alteração indevida e disparos/custos não autorizados; pré-requisito para operar dados reais. |
| **P0** | Fonte de verdade durável para anúncios, imagens, estados, perfis e moderação; API autenticada, RLS validada, confirmação somente após gravação, estados de sincronização/retry. | Muito alto | Médio/alto | Evita estoque divergente, anúncio perdido e promessa de publicação sem confirmação. |
| **P0** | Vincular cada conta Revenda a perfil de loja estável e cada anúncio a `revenda_id`; corrigir diretório, filtro, feeds e métricas com teste ponta a ponta. | Muito alto | Médio | Entrega o benefício central da revenda: sua loja e estoque visíveis e compartilháveis. |
| **P0** | Remover/identificar claramente checkout simulado em produção; se monetização for prioridade, integrar gateway PIX com cobrança, webhook assinado/idempotente, assinatura persistida e ativação server-side. | Alto | Alto | Evita concessão de benefício sem pagamento e desalinhamento entre plano e serviço. |
| **P0** | Higienizar promoção: excluir por padrão pendentes, reprovados, vendidos e reservados; checar disponibilidade/preço imediatamente antes de divulgar. | Alto | Baixo/médio | Reduz contato desperdiçado e risco reputacional. |
| **P1** | CRM leve de leads: registrar anúncio, loja, origem/UTM, consentimento, etapa, responsável, última resposta, lembrete e resultado; manter WhatsApp como canal rápido. | Muito alto | Médio/alto | Transforma clique em oportunidade acompanhável e fornece sinal comercial para revendas. |
| **P1** | Onboarding de loja guiado: telefone/e-mail confirmados, perfil público, logo, endereço/horário, categorias, checklist e teste de integração; distinguir recursos ativos de manuais/demo. | Alto | Médio | Reduz abandono e melhora confiança antes de pedir upgrade. |
| **P1** | Moderação com fila por idade/SLA, responsável, motivos acionáveis, reenvio de correção e notificação ao anunciante. | Alto | Médio | Acelera entrada de oferta e dá previsibilidade ao vendedor. |
| **P1** | Campanhas com consentimento e supressão, prévia, confirmação de estoque, fila durável, idempotência, retries, status por destinatário e descadastro. | Alto | Médio/alto | Melhora confiabilidade e reduz risco de bloqueio, duplicidade e reclamação. |
| **P1** | Instrumentação server-side de eventos deduplicados: impressão/detalhe, clique, lead, resposta e venda; período, origem, exportação e definição de cada métrica. | Alto | Médio | Permite demonstrar valor sem confundir cliques com vendas ou estimativas com resultados. |
| **P2** | Alertas de busca realmente funcionais (com consentimento e frequência) ou corrigir a mensagem que promete notificações. | Médio/alto | Médio | Retém compradores com intenção declarada e evita expectativa enganosa. |
| **P2** | Ferramentas de produtividade da loja: importação/edição em lote, expiração/atualização de estoque, alertas de anúncio desatualizado e multiusuário com permissões. | Médio/alto | Médio/alto | Reduz trabalho de operação e melhora qualidade do catálogo em revendas com estoque maior. |
| **P2** | Vitrines indexáveis por slug, filtros úteis, avaliação pós-transação verificável e feeds recorrentes validados para poucos destinos prioritários. | Médio | Médio/alto | Pode ampliar descoberta orgânica e credibilidade após a fonte de dados estar confiável. |

## 5. Sequência sugerida em fases

### Fase 0 — Segurança e verdade operacional

- Bloquear endpoints sensíveis sem sessão/role/ownership; remover identidades e atalhos demo do build de produção.
- Definir banco e storage como fonte de verdade; aplicar migrações versionadas, RLS e testes de isolamento por revenda.
- Fazer operações de publicar, editar, vender/reservar e moderar confirmarem gravação real; exibir falha e permitir retry seguro.
- Suspender checkout real e alegações de plano/alcance que não correspondam à operação; deixar simulações identificadas apenas em ambiente de teste.

**Critério de saída:** um anúncio criado por uma conta autorizada aparece para a revenda certa, após reload/dispositivo distinto, e não pode ser alterado por outra conta; moderação é persistente e auditável.

### Fase 1 — Entregar o benefício de revenda

- Provisionar perfil público da loja e vinculá-lo à conta; ligar anúncios, catálogo filtrado, diretório e feeds ao mesmo identificador.
- Completar onboarding e verificação básica de contato; remover perfis demo e imagens de amostra de ambientes públicos.
- Implementar estados/avisos de moderação e disponibilidade, contatos válidos e atualização de estoque.

**Critério de saída:** revenda nova conclui cadastro, publica, acompanha aprovação e vê o próprio estoque na vitrine pública sem depender do navegador de criação.

### Fase 2 — Converter interesse em lead acompanhado

- Implementar captura opcional de lead com consentimento e fallback ao WhatsApp; identificar campanha, anúncio e loja.
- Criar CRM leve com estados, responsável, lembrete de retorno e exportação; registrar eventos e tempos de resposta.
- Tornar chat/alertas persistentes ou ajustar promessas de interface até que estejam ativos.

**Critério de saída:** cada lead pode ser associado à origem e anúncio, acessado pela equipe autorizada e acompanhado até desfecho, sem afirmar que clique equivale a venda.

### Fase 3 — Escalar aquisição e monetização com evidência

- Ativar campanhas automatizadas somente após autorização, consentimento, opt-out, fila e observabilidade por destinatário.
- Integrar gateway e aplicar benefícios de assinatura no backend; oferecer preços/termos claros.
- Testar mídia e SEO com coortes e atribuição; expandir feeds e ferramentas conforme uso/ROI observado.

**Critério de saída:** relatórios distinguem preparação, envio/aceitação, entrega, lead e venda; receita e benefícios têm eventos persistidos e reconciliáveis.

## 6. Métricas de sucesso

Instrumentar definições e baseline antes de definir metas numéricas. Segmentar por revenda, coorte de cadastro, canal, categoria e período; deduplicar eventos e excluir dados de teste.

### Aquisição e ativação de revenda

- Conversão de visita à página comercial para cadastro iniciado e cadastro concluído.
- Percentual de contas Revenda que completam perfil público e confirmam telefone/e-mail.
- Tempo entre cadastro, primeiro anúncio válido e primeira publicação aprovada.
- Percentual de novas revendas com estoque público conectado corretamente (conta → loja → anúncio).

### Qualidade e velocidade de oferta

- Taxa de aprovação na primeira submissão e principais motivos de reprovação.
- Mediana e percentis de tempo até moderação; idade da fila e anúncios sem atualização.
- Percentual de anúncios com fotos reais, contato válido, preço/disponibilidade confirmados e status atualizado.
- Contatos desperdiçados por item vendido, reservado, telefone inválido ou anúncio desatualizado.

### Funil comprador → revenda

- Sessões de catálogo → detalhe → clique WhatsApp/chat → lead capturado → primeira resposta → proposta/visita → venda reportada.
- Taxa de resposta e tempo até primeira resposta; lead qualificado por critérios definidos pelo produto.
- Conversão por anúncio, loja, fonte/campanha e categoria; registrar que venda reportada precisa de definição/verificação apropriada.
- Abandono de cadastro/login em ações que exigem autenticação e falhas de contato externo.

### Campanhas e retenção

- Campanhas preparadas, enviadas/aceitas, entregues, falhas, descadastros e reclamações, por canal e destinatário quando o provedor suportar.
- Cliques/visitas/leads atribuídos por UTM; custo por lead apenas quando custo e atribuição forem observados, não estimados.
- Retorno de revendas ao painel, anúncios ativos por loja, uso de ferramentas e retenção por coorte.

### Monetização

- Checkout iniciado, cobrança criada, pagamento confirmado, abandono, estorno e receita recorrente — somente após integração real.
- Conversão por plano e renovação/cancelamento; adesão a benefícios versus uso efetivo.
- Separar receita AdSense/patrocínio confirmada pelo provedor de estimativas ou configuração de slot.

## 7. Segurança, privacidade e comunicação responsável

- **Autorização:** controle visual de rota não é controle de API. Exigir validação server-side em cada escrita, impor papel e ownership a partir da sessão/banco, ignorar identificadores/roles confiados ao cliente e testar acesso anônimo, escalada de papel e isolamento entre lojas.
- **Credenciais e sessões:** configurar segredo de sessão forte e compartilhado em produção; não permitir segredo aleatório por processo. Projetar expiração, renovação e revogação; proteger credenciais de Supabase/provedores e não as expor ao navegador.
- **Persistência e auditoria:** localStorage é editável, específico do dispositivo e sujeito a perda. Não usá-lo como registro autoritativo de pagamentos, permissões, estoque, campanhas ou leads. Auditoria deve ser central, com identidade e timestamp reais — não IP fixo de demonstração.
- **Dados pessoais e marketing:** minimizar acesso a contatos, registrar base legal/consentimento e origem quando aplicável, oferecer descadastro, supressão e preferências por canal; limitar exportações e acesso por função. Não disparar a contatos mockados ou sem elegibilidade comprovada.
- **Campanhas:** proteger endpoints e limitar frequência/tamanho; diferenciar lote aceito de mensagem entregue. Implementar fila, idempotência, retries e logs; seguir exigências do canal/provedor e validar templates/janelas pertinentes.
- **Transparência:** rotular dados mockados, métricas estimadas, recursos manuais, integrações pendentes e pagamento simulado. Não chamar clique de lead, estimativa de alcance de impressão ou geração de peça de campanha veiculada.
- **Confiança do anúncio:** retirar mídia de amostra, verificar telefone, validar informações e data de atualização, distinguir selo configurável de verificação efetiva e evitar alegações como “procedência verificada” sem evidência.
- **Pagamentos:** nunca conceder benefício com base em botão de confirmação do cliente. Validar evento de pagamento assinado no backend, com idempotência, estado persistido e trilha de reconciliação.

## Conclusão

Há base de produto relevante em interface e ferramentas, mas a proposta comercial para revendas depende de quatro garantias ainda não demonstradas: estoque visível e persistente, autorização segura, lead rastreável e benefício pago realmente aplicado. Priorizar essas fundações antes de ampliar divulgação tende a produzir sinais de conversão mais confiáveis e uma experiência mais defensável. O efeito comercial deve ser medido por coortes e testes controlados; nenhuma melhoria, isoladamente, garante aumento de leads ou receita.

---

## Atualização de progresso (04/12/2026)

Desde a auditoria estática acima, os seguintes avanços foram implementados no código em ambiente de desenvolvimento (sem alterar o diagnóstico sobre dependências externas ainda pendentes):

- **Autenticação, sessão e rate limit**: visitante como padrão em produção, login demo restrito a DEV, `SESSION_SECRET` obrigatório em produção, sessões revogáveis com `sid` e limite de tentativas no login (`5` tentativas por IP/e-mail em 15 minutos).
- **Leads de parceiros com consentimento LGPD explícito**: adicionada captação estruturada diretamente no anúncio para **Pré-Análise de Financiamento**, **Cotação de Seguro/Proteção/Rastreador** e **Laudo Cautelar/Procedência**, gravada no servidor (`POST /api/partner-leads`) com derivação de dono/revenda pelo catálogo, validação de consentimento LGPD (`lgpdConsent === true`), rate limit por IP e fila protegida por papel e propriedade (`GET`/`PATCH /api/partner-leads`) dentro de `/painel/mensagens` -> **Leads de Parceiros**.
- **Desempenho e Central de Divulgação**: build migrado para `oxc`, `requestTimeout` ampliado para `180 s`, cache SWR do catálogo preservado na carga inicial, sincronização entre abas no chat interno e motor multicanal alinhado para 23 posicionamentos.
- **Pendências mantidas em aberto (sem simulação de produção)**: implantação e testes reais no Supabase/PostgreSQL com RLS para migrar stores locais (`data/*.json`), integração real com parceiros externos (bancos/correspondentes, seguradoras, bureaus de consulta veicular e vistoriadoras) e integração de cobrança/PIX real — mantida deliberadamente em modo demonstrativo durante o desenvolvimento.

---

## Atualização de auditoria (13/12/2026 — Delta 04/12 → 13/12/2026)

### O que evoluiu até 13/12/2026
- **Catálogo e isolamento no servidor**: `GET/POST/PATCH/DELETE /api/listings` e `/api/listings/sync` agora validam sessão, propriedade (`user_id`) e vinculam `revenda_id` automaticamente para contas `revenda`, ocultando anúncios `pendente`/`reprovado` de visitantes públicos; `DetailModalOrPage.tsx` exibe estado `"Anúncio não encontrado"` limpo para IDs inexistentes.
- **Proteção do PIX demonstrativo e planos**: botão `[DEV] Simular Pagamento` em `PlanosPage.tsx` passou a exigir `import.meta.env.DEV` (bloqueado em produção); gestão de planos, VIPs, usuários e verificação de revendas ganhou persistência server-side em `adminPersistenceHandler.ts`.
- **Expansão operacional do produto**: Calculadora de Frete e Pedágio Real (`/frete`), Central de 11 PDFs + Preenchimento Remoto via WhatsApp (`/preencher-documento/:token`), Dossiê Visual IA (`/api/inspection-reports`), SEO/Sitemap dinâmico (`/admin/seo`), Laboratório IA unificado (`/painel/estudio-ia`), Feeds XML DMS + Telegram e **Roteiro Comercial 02 (`revendas-estoque-gira`)** com MP4s 16:9/9:16 e kit de 5 canais em `/video-comercial`.

### Defeitos e itens ainda incompletos detectados em 13/12/2026
1. **Teste oficial falhando (`npm test`: 640/641)**: `src/utils/staticWebpAudit.test.ts` falha (`40 !== 35`) porque as 5 novas imagens `.jpg` do Roteiro 02 (`src/assets/images/roteiro2_*.jpg`) ainda não têm versões `.webp` otimizadas geradas.
2. **Rota quebrada no Estúdio de Vídeo**: `CommercialVideoPage.tsx:772` usa `navigate('/entrar')` ao pedir login na aba Google Flow, mas a rota real é `/login` (acaba redirecionando para a Home).
3. **Isolamento multi-revenda e elegibilidade ausentes em `multichannelServerHandler.ts`**: `GET /api/multichannel/state` e `GET /api/multichannel/attribution/summary` expõem fila, campanhas pagas, logs, XML feeds e eventos UTM globais a qualquer `vendedor`/`revenda`, e `POST /api/multichannel/distributions` não valida ownership do `truckId` nem bloqueia anúncios `pendente`, `reprovado`, `vendido` ou `reservado`.
4. **Provisionamento de loja ao cadastrar revenda incompleto**: `POST /api/auth/register` cria o perfil `revenda`, mas `GET /api/partners` ainda lista apenas os 3 parceiros estáticos de `INITIAL_PARTNERS` + overrides de verificação (nova revenda cadastrada não aparece no diretório).
5. **Moderação com motivo hardcoded e auditoria local**: `AdminPendentes.tsx:173` e `AdminToolsPages.tsx:615` reprovam com texto fixo sem campo de justificativa real; `AdminSegurancaPage` exibe `auditLogs` apenas do `localStorage` com o selo `"API Server-Side Protegida"`.
6. **Relacionados sem filtro de status**: `DetailModalOrPage.tsx:151` monta `relatedTrucks` sem filtrar `status_publicacao === 'aprovado' && !t.vendido`.


