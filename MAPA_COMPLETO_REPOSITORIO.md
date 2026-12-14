# Mapa Completo do Repositório — Caminhões à Venda

Inventário técnico integral, atualizado a partir dos arquivos reais em disco, cobrindo todas as rotas SPA, páginas, componentes, motores criativos, utilitários, endpoints Express, integrações externas, testes automatizados e limites operacionais do projeto **Caminhões à Venda**.

---

## 1. Visão Geral Quantitativa (Verificada em Disco — 13/12/2026)

| Métrica | Contagem Atual | Detalhamento |
| :--- | :---: | :--- |
| **Total de arquivos no projeto** | **705** | Excluindo `node_modules`, `dist`, `dev-dist`, `.git`, `.aistudio`, `.playwright-cli` |
| **Páginas React (`src/pages/`)** | **31** | Públicas, Painel do Usuário/Revenda, Estúdio IA, Comercial Google Flow, Frete e Admin |
| **Componentes (`src/components/`)** | **70** | Inclui `src/components/*.tsx` (com `CommercialValueShowcase` e `RejectListingModal`), `AiStudio/*` e `creative/*` |
| **Serviços cliente (`src/services/`)** | **13** | 12 clientes HTTP/locais + `localDepthService.test.ts` |
| **Motores criativos (`src/creative/`)** | **12** (+ 6 testes) | Feirão 2×2, layouts minimalistas, visibilidade, showroom FX, formatos sociais e unificação |
| **Módulos utilitários (`src/utils/`)** | **134** (+ 112 testes) | Regras de negócio, dados comerciais/ROI, PDFs, vídeo/FFmpeg, frete, SEO, segurança, métricas, IA e 6 handlers Express |
| **Rotas Express no Backend** | **130** | `server.ts` (81) + `multichannel` (23) + `adminPersistence` (8) + `inspection` (7) + `documentFill` (6) + `partnerLeads` (3) + `listingMetrics` (2) |
| **Arquivos de teste (`*.test.ts`)** | **123** | 118 em `npm test` (**647/647 passando**, 0 falhas) + 5 complementares (**18/18 passando**) |
| **Schemas SQL (`supabase/`)** | **5** | `schema_profiles_rls.sql`, `schema_anuncios.sql`, `schema_site_appearance_storage.sql`, `schema_laudos_inspecao.sql` e `control_plane_extensions.sql` |
| **Documentação raiz (`*.md`)** | **12** | Manuais funcionais, auditorias técnicas e guias operacionais |

---

## 2. Mapa Completo de Rotas SPA (`src/App.tsx`)

### 2.1 Rotas Públicas
| Rota | Componente | Finalidade |
| :--- | :--- | :--- |
| `/` | `Home` | Página inicial, Hero editável, busca, categorias, destaques VIP, revendas e AdSense |
| `/caminhoes`, `/carretas`, `/implementos`, `/onibus`, `/utilitarios`, `/maquinas`, `/agricola`, `/pecas` | `ListingsPage` | Catálogo filtrado nas 8 categorias (inclui 8 acessórios em `/pecas` com `Valor a consultar`) |
| `/caminhoes/:id` | `DetailModalOrPage` | Ficha completa do veículo, galeria/lightbox, FIPE, financiamento, seguro/laudo LGPD, PDF, comparador, chat e WhatsApp |
| `/mapa` | `MapPage` | Distribuição regional de ofertas pelos 27 estados |
| `/frete`, `/calculadora-frete` | `FreightCalculatorPage` | Calculadora de frete com Google Maps, Places Autocomplete e Routes API v2 (pedágio real por eixos, diesel e lucro) |
| `/video-comercial`, `/comercial` | `CommercialVideoPage` | Vídeo comercial com 2 roteiros (6 cenas cada, MP4 16:9 e 9:16), kit multicanal de 5 canais, narração Gemini TTS e aba **Produção Google Flow + Montador FFmpeg** |
| `/parcerias/revendas` | `PartnerDirectoryPage` | Diretório público de revendas parceiras, selo de cadastro conferido e vitrine filtrada por loja |
| `/planos` | `PlanosPage` | Planos dinâmicos (`GET /api/plans`), comparativo e gerador local de PIX EMV/CRC16 (demonstrativo) |
| `/login` | `LoginPage` | Autenticação real + proteção por rate-limit (e atalhos dev somente quando permitidos fora de prod) |
| `/cadastro` | `RegisterPage` | Criação de conta de comprador/vendedor/revenda |
| `/preencher-documento/:token` | `PublicDocumentFillPage` | Formulário público remoto enviado por link no WhatsApp para o cliente preencher dados de documento/contrato |
| `/institucional/:sub` | `InstitutionalPage` | Páginas `sobre`, `ajuda`, `seguranca`, `termos`, `privacidade` (LGPD) e `contato` |

### 2.2 Rotas do Painel do Usuário / Vendedor / Revenda (Autenticadas)
| Rota | Componente | Finalidade |
| :--- | :--- | :--- |
| `/painel` | `PanelPage` | Dashboard pessoal (`inicio`, `ultimos`, `notificacoes`, `perfil`), onboarding de vendedor e modais de fechamento |
| `/painel/anuncios` | `PanelAnunciosPage` | Estoque próprio, edição, status (Disponível/Negociação/Reservado/Vendido), compressor de fotos e `CoverPhotoQualityPreview` |
| `/anunciar` | `PublishPage` | Publicação com IA descrição, extrator Facebook/texto, FIPE, desfoque de placa e compressor |
| `/painel/estudio-ia` *(aliases: `/laboratorio-ia`, `/painel/artes`, `/estudio-artes`, `/artes-reels`, `/animar-video`)* | `PanelAiImageLabPage` | Laboratório IA em 3 modos: Realce Profissional (`enhance`), Foto Limpa (`clean-ai`) e Arte Editorial (`editorial`) |
| `/painel/divulgacao` | `AdminDivulgacao (mode="panel")` | Central Multicanal (23 destinos), Tráfego Pago, WhatsApp, E-mail e Materiais isolados ao estoque próprio |
| `/painel/mensagens` | `PanelMensagensPage` | Chat interno sincronizado + Fila isolada de Leads de Parceiros LGPD (`PartnerLeadsPanel`) |
| `/painel/favoritos` | `PanelFavoritosPage` | Favoritos, buscas salvas e alertas de queda de preço |

### 2.3 Rotas Administrativas (`/admin/*` — Guarda RBAC `admin`)
| Grupo | Rota | Componente | Finalidade |
| :--- | :--- | :--- | :--- |
| **Operação** | `/admin` | `AdminDashboard` | Visão geral em 4 grupos, modo ocultar técnicos e checklist White-Label |
| **Operação** | `/admin/pendentes` | `AdminPendentes` | Moderação de anúncios pendentes em 1 clique |
| **Operação** | `/admin/anuncios` | `AdminAnuncios` (`AdminToolsPages.tsx`) | Gestão completa do catálogo, destaques VIP e status |
| **Comercial** | `/admin/planos` | `AdminPlanosPage` | Edição persistida de preços, limites de anúncios e selos VIP |
| **Comercial** | `/admin/proposta-revendas` | `AdminPropostaRevendas` | Proposta Comercial B2B PDF (2 págs visual / 3 págs dossiê) com logo da loja |
| **Comercial** | `/admin/revendas` | `PartnerDirectoryPage` | Diretório e conferência de revendas (compartilha componente público com ações admin) |
| **Comercial** | `/admin/usuarios` | `AdminUsuarios` (`AdminToolsPages.tsx`) | Gestão de contas, cargos, bloqueio e selo VIP |
| **Marketing** | `/admin/publicidade` | `AdminPublicidade` | Slots Google AdSense, `ads.txt`, patrocinadores diretos e blindagem VIP |
| **Marketing** | `/admin/divulgacao` | `AdminDivulgacao (mode="admin")` | Central 23 canais, Tráfego Pago, Feeds AIA, XML DMS, Telegram, WhatsApp, E-mail, Banner Global |
| **Marketing** | `/admin/pdfs` | `AdminPdfsPage` | Central com **11 geradores de PDF/Artes** + caixa de entrada de preenchimento via WhatsApp |
| **Marketing** | `/admin/carta-avaliacao` | `AdminCartaAvaliacao` | Emissor e histórico de Carta de Avaliação Bancária A4 |
| **Marketing** | `/admin/aparencia` | `AdminAparencia` (`AdminToolsPages.tsx`) | Identidade visual, Hero, Tipografia, Ícones e Kit White-Label exportável |
| **Marketing** | `/admin/seo` | `AdminSeoPage` | Configuração OpenGraph, templates de títulos/descrições e preview do `sitemap.xml` |
| **Sistema** | `/admin/metricas` | `AdminMetricas` (`AdminToolsPages.tsx`) | Views, cliques WhatsApp e gráficos Recharts |
| **Sistema** | `/admin/assistente` | `AdminAssistente` | Chat Executivo IA, Criador de PDFs IA e Estúdio de Ícones SVG |
| **Sistema** | `/admin/seguranca` | `AdminSeguranca` (`AdminToolsPages.tsx`) | Logs de auditoria administrativa e sessões |
| **Sistema (Téc.)** | `/admin/desenvolvedor` | `AdminDesenvolvedor` | Go-Live readiness, teste de pool Gemini, diagnóstico/pull Supabase e mapa de rotas |
| **Sistema (Téc.)** | `/admin/guia-video` | `AdminGuiaVideoPage` | Especificação técnica do pipeline local Canvas/FFmpeg (`/api/video/*`) |

---

## 3. Inventário Completo das 31 Páginas (`src/pages/`)

1. `AdminAssistente.tsx` — Chat executivo Gemini, criador editorial de PDFs IA e estúdio de ícones SVG.
2. `AdminCartaAvaliacao.tsx` — Carta de Avaliação Bancária A4 (presets de bancos, vistoria 7 sistemas, FIPE, liquidação forçada).
3. `AdminDashboard.tsx` — Central administrativa em 4 grupos com métricas e checklist White-Label.
4. `AdminDesenvolvedor.tsx` — Painel técnico: Go-Live readiness, diagnóstico Gemini multi-conta e Supabase.
5. `AdminDivulgacao.tsx` — Workspace de 7 abas: Multicanal 23 destinos, WhatsApp, E-mail, Redes/XML/Telegram, Tráfego Pago, Portal/Banner e Histórico.
6. `AdminGuiaVideoPage.tsx` — Documentação técnica in-app do pipeline local Canvas + FFmpeg (`/api/video/*`).
7. `AdminPdfsPage.tsx` — Central unificada com os **11 geradores de PDF/peças** e integração com preenchimento remoto via WhatsApp.
8. `AdminPendentes.tsx` — Fila de conferência editorial para aprovar ou reprovar anúncios.
9. `AdminPlanosPage.tsx` — Gestão persistida de planos, cotas de anúncios e contas VIP.
10. `AdminPropostaRevendas.tsx` — Gerador de Proposta Comercial B2B em PDF + script de envio WhatsApp.
11. `AdminPublicidade.tsx` — Painel de Google AdSense, `ads.txt`, slots por tela e patrocinadores diretos.
12. `AdminSeoPage.tsx` — Gerenciador de SEO dinâmico, OpenGraph e `sitemap.xml`.
13. `AdminToolsPages.tsx` — Concentra `AdminAnuncios`, `AdminUsuarios`, `AdminAparencia`, `AdminMetricas` e `AdminSeguranca`.
14. `CommercialVideoPage.tsx` — Estúdio do vídeo comercial institucional (Player, Personalização e Produção Google Flow + FFmpeg).
15. `DetailModalOrPage.tsx` — Página de detalhes do veículo com galeria, FIPE, simuladores, leads LGPD, PDF, comparador e chat.
16. `FreightCalculatorPage.tsx` — Calculadora de frete rodoviário com Google Maps, Places e Routes API v2 (pedágio real por eixos).
17. `Home.tsx` — Vitrine inicial do portal.
18. `InstitutionalPage.tsx` — Páginas institucionais, termos, segurança e LGPD.
19. `ListingsPage.tsx` — Listagem e filtros avançados para as 8 categorias (incl. acessórios em `/pecas`).
20. `LoginPage.tsx` — Login com autenticação de sessão segura.
21. `MapPage.tsx` — Mapa interativo de estoque por estado.
22. `PanelAiImageLabPage.tsx` — Laboratório IA em 3 modos (`enhance`, `clean-ai`, `editorial`).
23. `PanelAnunciosPage.tsx` — Gestão de anúncios do vendedor com `CoverPhotoQualityPreview` e compressor de fotos.
24. `PanelFavoritosPage.tsx` — Favoritos, buscas salvas e monitoramento de preço.
25. `PanelMensagensPage.tsx` — Chat interno + fila isolada de Leads de Parceiros LGPD.
26. `PanelPage.tsx` — Hub principal do comprador/vendedor/revenda.
27. `PartnerDirectoryPage.tsx` — Diretório de revendas parceiras (usado em `/parcerias/revendas` e `/admin/revendas`).
28. `PlanosPage.tsx` — Vitrine de planos e checkout PIX EMV local (demonstrativo).
29. `PublicDocumentFillPage.tsx` — Página pública de preenchimento remoto de documento via link WhatsApp (`/preencher-documento/:token`).
30. `PublishPage.tsx` — Cadastro completo de anúncios com IA, extrator Facebook, FIPE e desfoque de placa.
31. `RegisterPage.tsx` — Cadastro de novas contas.

---

## 4. Mapa Completo dos 127 Endpoints Backend

### 4.1 `server.ts` (81 rotas)
- **Saúde & Prontidão (2)**: `GET /api/health`, `GET /api/system/readiness`
- **IA Gemini & Pool Multi-Conta (24)**:
  - Texto/Extração/Copy: `POST /api/gemini/description`, `POST /api/gemini/extract-listing`, `POST /api/facebook/extract`, `POST /api/gemini/assistant`, `POST /api/gemini/pdf-blueprint`, `POST /api/gemini/svg-icons`, `POST /api/gemini/social-copy`, `POST /api/gemini/creative-studio`, `POST /api/gemini/promo-kit`, `POST /api/gemini/paid-ads`, `POST /api/gemini/sticker-3d-prompt`
  - Visão & Imagem: `POST /api/gemini/generate-image`, `POST /api/gemini/analyze-vehicle-image`, `POST /api/gemini/refine-vehicle-art`, `GET /api/media/image-proxy`
  - Vídeo & Produção Comercial: `POST /api/gemini/commercial-voiceover` (`gemini-3.8-flash-lite-tts`), `POST /api/gemini/flow-scene-prompt` (`gemini-3.5-flash-lite`), `POST /api/gemini/animate-video`, `POST /api/gemini/direct-video-4k`
  - Gestão/Diagnóstico do Pool: `GET /api/gemini/video-accounts`, `POST /api/gemini/video-accounts/strategy`, `POST /api/gemini/video-accounts/reset-cooldowns`, `GET /api/gemini/diagnostics`, `GET /api/gemini/video-diagnostics`, `GET /api/gemini/video-accounts/check`, `POST /api/gemini/video-accounts/check`
- **Pipeline Local FFmpeg (3)**:
  - `POST /api/video/finalize-mp4` (WebM → MP4 H.264/AAC `+faststart`)
  - `POST /api/video/assemble-commercial` (montagem master dos 6 clipes Google Flow + fallback + overlays + voz + trilha)
  - `POST /api/video/export-facebook` (otimização 4:5 e 1:1 com `ffprobe`)
- **Autenticação, Perfil & Google Profile OAuth (12)**:
  - `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`, `POST /api/auth/dev-session`
  - `PUT /api/profile/me`, `POST /api/profile/avatar`, `GET /api/media/avatars/:filename`
  - `GET /api/profile/google/status`, `GET /api/profile/google/oauth/url`, `GET /auth/profile-google/callback`, `POST /api/profile/google/unlink`
- **Supabase Sync & Diagnóstico (5)**:
  - `GET /api/supabase/status`, `GET /api/supabase/diagnostic`, `GET /api/supabase/profiles`, `POST /api/supabase/pull-profile`, `GET /api/supabase/schema-sql`
- **Catálogo, FIPE & Feeds Automotivos (8)**:
  - `GET /api/fipe/estimate`
  - `GET /api/listings`, `POST /api/listings`, `PATCH /api/listings/:id`, `DELETE /api/listings/:id`, `POST /api/listings/sync`
  - `GET /api/feeds/meta-aia.xml`, `GET /api/feeds/meta-aia.csv`
- **SEO, OpenGraph & Sitemap (5)**:
  - `GET /api/seo/config`, `PUT /api/admin/seo/config`, `GET /api/admin/seo/sitemap-preview`, `GET /robots.txt`, `GET /sitemap.xml`
- **Broadcast, E-mail, WhatsApp & Banner Global (10)**:
  - `GET /api/broadcast/providers`, `GET /api/broadcast/state`, `POST /api/broadcast/campaigns`, `DELETE /api/broadcast/campaigns/:id`, `GET /api/broadcast/banner`, `PUT /api/broadcast/banner`, `GET /api/broadcast/recipients`, `POST /api/broadcast/send-email`, `POST /api/broadcast/send-whatsapp`, `POST /api/broadcast/bulk-update-trucks`
- **Publicidade, AdSense & Patrocinadores (4)**:
  - `GET /api/adsense/config`, `PUT /api/adsense/config`, `POST /api/adsense/sponsors/:id/event`, `GET /ads.txt`
- **Aparência & White-Label Assets (4)**:
  - `GET /api/site-settings`, `PUT /api/site-settings`, `POST /api/site-settings/upload-asset`, `GET /api/site-assets/:folder/:filename`
- **SPA / Dev / Fallback (2)**: `GET /@vite/client` (proteção), `GET *` (injeção dinâmica de OpenGraph em produção)

### 4.2 `src/utils/multichannelServerHandler.ts` (23 rotas)
- Estado e OAuth: `GET /api/multichannel/state`, `GET /api/multichannel/oauth/:provider/url`, `GET /api/multichannel/oauth/:provider/callback`, `POST /api/multichannel/accounts/:provider/disconnect`, `POST /api/multichannel/accounts/:provider/test`, `POST /api/multichannel/accounts/:provider/renew`, `POST /api/multichannel/meta/select-page`, `POST /api/multichannel/meta/whatsapp-config`, `POST /api/multichannel/accounts/telegram/configure`
- Distribuições, Pagas & Webhooks: `POST /api/multichannel/distributions`, `POST /api/multichannel/distributions/:id/action`, `POST /api/multichannel/paid-campaigns`, `POST /api/multichannel/paid-campaigns/:id/status`, `POST /api/multichannel/webhooks/:provider`
- Feeds XML DMS & Agendador: `GET /api/multichannel/xml-feeds`, `POST /api/multichannel/xml-feeds`, `DELETE /api/multichannel/xml-feeds/:id`, `POST /api/multichannel/xml-feeds/preview`, `POST /api/multichannel/xml-feeds/apply`, `POST /api/multichannel/xml-feeds/scheduler`, `POST /api/multichannel/xml-feeds/sync-all`
- Atribuição UTM: `POST /api/multichannel/attribution/visit`, `GET /api/multichannel/attribution/summary`

### 4.3 `src/utils/adminPersistenceHandler.ts` (7 rotas)
- `GET /api/partners`, `GET /api/plans`, `PUT /api/admin/plans/:id`, `PATCH /api/admin/vip-users/:id`, `PATCH /api/admin/partners/:id/verify`, `GET /api/admin/users`, `PATCH /api/admin/users/:id`

### 4.4 `src/utils/commercialInspectionServerHandler.ts` (7 rotas)
- `GET /api/inspection-reports`, `GET /api/inspection-reports/:id`, `POST /api/inspection-reports`, `PUT /api/inspection-reports/:id`, `POST /api/inspection-reports/:id/emit`, `DELETE /api/inspection-reports/:id`, `POST /api/inspection-reports/ai-assist`

### 4.5 `src/utils/documentFillServerHandler.ts` (6 rotas)
- `GET /api/document-requests`, `POST /api/document-requests`, `POST /api/document-requests/:id/finalize`, `DELETE /api/document-requests/:id`, `GET /api/document-requests/public/:token`, `POST /api/document-requests/public/:token`

### 4.6 `src/utils/partnerLeadsServerHandler.ts` (3 rotas)
- `POST /api/partner-leads`, `GET /api/partner-leads`, `PATCH /api/partner-leads/:id`

---

## 5. Mapa dos Principais Componentes, Serviços e Motores

### 5.1 Serviços Frontend (`src/services/` — 12 módulos + 1 teste)
- `adminPersistenceService.ts` — Planos, VIPs, usuários e verificação de revendas
- `authService.ts` — Login, cadastro, sessão, perfil, avatar e Google Profile OAuth
- `broadcastService.ts` — Provedores, destinatários, e-mail, WhatsApp, campanhas e banner global
- `commercialInspectionService.ts` — Dossiê Visual / Laudo Comercial IA
- `documentFillService.ts` — Solicitações de preenchimento remoto via WhatsApp
- `facebookExtractorService.ts` — Extração assistida de anúncios do Facebook
- `geminiService.ts` — Chamadas de IA (descrição, assistente, PDFs, SVGs, copy, tráfego pago, Flow prompts, narração TTS, imagem)
- `localDepthService.ts` (+ `localDepthService.test.ts`) — Estimativa local de profundidade 2.5D
- `multichannelService.ts` — 23 posicionamentos, OAuth, XML DMS, Telegram e atribuição UTM
- `partnerLeadsService.ts` — Captação e gestão de leads LGPD (crédito, seguro, laudo)
- `siteAppearanceService.ts` — Identidade visual White-Label e upload de assets
- `supabaseSyncService.ts` — Status, diagnóstico e importação de perfis do Supabase

### 5.2 Grupos de Componentes (`src/components/` — 73 arquivos)
- **Layout, Identidade & Valor Comercial**: `Header`, `Navbar`, `Footer`, `PageSkeleton`, `Icons3D`, `HeroCoverComposition`, `CommercialValueShowcase`, `AdminAppearanceEditor`, `AdminTypographyStudio`, `AdminWhiteLabelKitCard`, `OfflineStatusBanner`, `BrowserCacheCleanupModal`
- **Catálogo, Mídia & Compra**: `TruckCard`, `ListingImageGallery`, `ListingImageLightbox`, `TruckCompareModal`, `EditTruckModal`, `PhotoBlurEditor`, `TruckPhotoCompressorModal`, `CoverPhotoQualityPreview`, `OptimizedImage`, `FinancingSimulatorModal`, `InsuranceQuoteModal`, `VehicleInspectionModal`, `PartnerLeadsPanel`, `FacebookAdExtractor`
- **PDFs & Documentos**: `TruckDatasheetModal`, `CommercialInspectionModal`, `IntermediationAuthModal`, `SalesReceiptModal`, `SalesContractModal`, `DocumentWhatsappFillPanel`
- **Divulgação, Tráfego Pago & AdSense**: `MultichannelDistributionHub`, `PaidAdsIntelligencePanel`, `ExtraMassSharePanel`, `DealerXmlAndTelegramPanel`, `ManualQueueRunner`, `BroadcastHistoryPanel`, `ChannelAttributionPanel`, `SmartShareModal`, `AdSenseSlotManager`, `AdSenseBanner`
- **Laboratório IA & Vídeo**: `GoogleFlowProductionPanel`, `AiStudio/` (`AiEnhancePanel`, `StudioCleanPhotoPanel`, `AiLabChatPanel`, etc.) e `creative/` (`FeiraoCarrosselPanel`, `SupremoVitrineShowcase`, `TruckVisibilityControls`, etc.)
- **Conta & Integrações**: `UserProfilePanel`, `SellerOnboardingForm`, `PanelNotificationsTab`, `PanelRecentListingsTab`, `SupabaseProfileImporter`

### 5.3 Motores Criativos (`src/creative/` — 12 módulos + 6 testes)
- `creativeRegistry.ts`, `minimalistLayoutEngine.ts`, `unifiedArtEngine.ts`, `socialExportFormats.ts`, `truckVisibilityEnhance.ts`, `showroomVisualFx.ts`, `feiraoGridRenderer.ts`, `feiraoVideoRenderer.ts`, `feiraoIntelligence.ts`, `canvasThemePrimitives.ts`, `creativeRenderCache.ts`, `creativeSmartDefaults.ts` (mais `src/utils/themes/minimalistPremiumRenderer.ts`).

---

## 6. Documentação Auxiliar no Repositório

| Arquivo | Papel |
| :--- | :--- |
| `README.md` | Guia principal de funcionalidades, stack, rotas, testes e matriz de verdade operacional |
| `MAPA_COMPLETO_REPOSITORIO.md` | Este inventário completo verificado em disco |
| `CENTRAL-DE-DIVULGACAO.md` | Especificação detalhada dos 23 posicionamentos, fila auditável, mídia paga e OAuth |
| `AUDITORIA_ESTUDIOS_VIDEO_E_ARTES_IA.md` | Histórico técnico dos estúdios anteriores + mapa da arquitetura criativa atual |
| `GUIA-CONTAS-EMAILS-APIS-E-LANCAMENTO.md` | Checklist prático de contas, domínios, APIs e lançamento |
| `ANALISE-FUNCIONAL-E-MELHORIAS-COMERCIAIS.md` | Análise de prioridades comerciais e operacionais |
| `PROXIMAS-CORRECOES-IA.md` / `PROGRESSO-IMPLEMENTACAO-NEON.md` / `PROMPT-*` / `COORDENACAO-*` / `GOOGLE-AI-STUDIO-SYSTEM-INSTRUCTIONS.md` | Registros históricos de planejamento e coordenação do projeto |

---

## 7. Resumo de Verdade Operacional e Pontos de Atenção

1. **PIX em `/planos`**: gera payload EMV/CRC16 e QR Code localmente para demonstração/recebimento manual; não há webhook bancário nem liberação automática de plano por pagamento.
2. **Integrações externas opcionais**: Supabase, Resend, WhatsApp Cloud, Telegram, Meta/Instagram, Google Ads e Mercado Livre executam chamadas reais **somente** com suas respectivas credenciais configuradas no ambiente; sem credenciais, o sistema degrada com transparência para modo local/manual assistido.
3. **Google Flow**: o Flow não expõe API pública de renderização; o painel prepara prompts (`gemini-3.5-flash-lite`) e ingredientes reais e o **FFmpeg no servidor (`/api/video/assemble-commercial`)** realiza a montagem master real do MP4 com clipes enviados pelo usuário.
4. **Google Maps / Pedágio (`/frete`)**: usa Google Maps JS, Places e Routes API v2 com `VITE_GOOGLE_MAPS_API_KEY`.
5. **Rota `/admin/revendas`**: compartilha `PartnerDirectoryPage.tsx` com `/parcerias/revendas` (com ações administrativas condicionadas ao papel `admin`).
6. **Testes (13/12/2026)**: `npm test` executa 117 arquivos (`src/utils/*.test.ts` e `src/creative/*.test.ts` — **640/641 passando**, com 1 falha aberta em `staticWebpAudit.test.ts` devido às 5 novas imagens `.jpg` do Roteiro 02 sem `.webp`). Os outros 5 arquivos `*.test.ts` em `scripts/`, `src/components/AiStudio/`, `src/services/` e `src/workers/` passam **18/18**.
7. **Defeitos abertos registrados em 13/12/2026**: veja lista completa em [`PROGRESSO-IMPLEMENTACAO-NEON.md`](./PROGRESSO-IMPLEMENTACAO-NEON.md) (inclui rota `/entrar` → `/login` em `CommercialVideoPage.tsx`, isolamento multi-revenda e elegibilidade de estoque em `multichannelServerHandler.ts`, provisionamento de revenda em `GET /api/partners`, motivo hardcoded na reprovação e logs de auditoria apenas em `localStorage`).
