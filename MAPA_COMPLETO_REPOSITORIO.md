# Mapa Completo do Repositório — Caminhões à Venda

> **Documento de Memória Técnica e Arquitetural**  
> **Última auditoria completa:** atualização com SDK `@google/genai` `^3.3.0` + sistema `cv-auto` de lazy loading nativo.  
> **Total inventariado:** **344 arquivos de projeto** (excluindo `node_modules`, `dist`, `dev-dist`, `.git`, `.aistudio` e 41 artefatos temporários de `.playwright-cli/`).  
> **Backend:** **84 endpoints HTTP/API** (`59` em `server.ts` + `22` em `multichannelServerHandler.ts` + `3` em `partnerLeadsServerHandler.ts`).  
> **Qualidade:** **93 arquivos de teste** (`*.test.ts`).

---

## 1. Visão Geral da Stack & Arquitetura

| Camada | Tecnologia / Versão | Papel no Sistema |
| --- | --- | --- |
| **Frontend** | React `19.0.1`, Vite `8.3.0`, Tailwind CSS v4 (`@tailwindcss/vite` `4.3.3`), `lucide-react`, `motion` | SPA roteada manualmente em `src/App.tsx` com code-splitting (`React.lazy`) e prefetch preditivo |
| **Backend** | Express `4.21.2` via `tsx server.ts` (porta `3000`) | Servidor único que serve API `/api/*`, SEO (`/robots.txt`, `/sitemap.xml`, `/ads.txt`), feeds Meta AIA e SPA |
| **SDK IA** | `@google/genai` `^3.3.0` | Integração server-side com Gemini (`gemini-4-hydrogen` gratuito + rotas opcionais de imagem/vídeo) |
| **Geração de PDF** | `jspdf` `^4.2.1`, `html2canvas` `^1.4.1`, `qrcode` `^1.5.4` | 7 fluxos de geração de PDF no navegador (vetoriais e híbridos com fontes TTF em `public/fonts/`) |
| **IA Local (Browser)** | `@huggingface/transformers` `^4.3.2`, Canvas 2D, Web Workers (`OffscreenCanvas`) | Mapa de profundidade heurístico/local, estúdio de vídeo no navegador e edição de imagem sem custo de API |
| **Persistência** | Supabase (`@supabase/supabase-js` `2.119.0`) **opcional** + JSON local (`data/*.json`) + IndexedDB (`offlineCatalogDb.ts`) | Funciona em modo local/híbrido e sincroniza com Supabase quando configurado |
| **PWA & Performance** | `src/sw.ts`, `public/manifest.webmanifest`, `scripts/viteWebpPreprocessPlugin.ts`, `cv-auto` | Offline-first, pré-processamento WebP responsivo, lazy loading nativo com placeholder SVG zero-CLS |

### Pontos de Atenção Operacionais (Verdade do Código)
- **`/admin/revendas` vs `/parcerias/revendas`**: ambos renderizam o mesmo componente `PartnerDirectoryPage.tsx` em `src/App.tsx` (não há console administrativo separado nessa rota).
- **PIX / Planos (`src/utils/pixCheckout.ts`, `src/pages/PlanosPage.tsx`)**: gera payload EMV/CRC16 Copia e Cola localmente, mas **não há gateway bancário nem webhook de confirmação real de pagamento**.
- **Chave `GEMINI_API_KEY`**: lida somente no servidor (`process.env.GEMINI_API_KEY`). Sem ela, rotas gratuitas com fallback local (`localSmartEngine.ts`) continuam operando em modo local/offline onde previsto.
- **Persistência local (`data/*.json`)**: `broadcast-store.json`, `listings-store.json` e `multichannel-store.json` guardam estado operacional no disco quando Supabase/provedores externos não estão ativos.

---

## 2. Mapa Completo dos Geradores e Módulos de PDF

Todos os arquivos envolvidos na criação, estilização, configuração, leitura multimodal ou exportação de PDFs:

### 2.1 Motores Centrais de Geração de PDF (`jsPDF`)
| Arquivo | Linhas | Principais Funções / Exports | O que faz |
| --- | ---: | --- | --- |
| `src/utils/pdfDocuments.ts` | 2.121 | `generateBankValuationPdf`, `buildTruckListingPdfDoc`, `generateTruckListingPdf`, `generateCatalogListingsPdf`, `generateSalesReceiptPdf`, `generateSalesContractPdf` | **Motor principal de PDFs vetoriais** em `jsPDF`: gera Carta de Avaliação Bancária, Ficha Técnica de Veículo, Catálogo em Lote, Recibo de Compra e Venda e Contrato de Compra e Venda de Pesados. |
| `src/utils/pdfDatasheetTheme.ts` | 657 | `getDatasheetPdfPalette`, `computePhotoShowcaseLayout`, `registerDatasheetFonts`, `drawSiteBrandLogo`, `drawSiteHorizonRule` | Tema compartilhado de PDFs: carrega fontes TTF (`Outfit-Bold`, `PlusJakartaSans`), paleta visual, marca do portal, réguas horizontais e cálculo de grade de fotos. |
| `src/utils/dealerCommercialProposalPdf.ts` | 1.231 | `DEALER_PLATFORM_CAPABILITY_MODULES`, `DEALER_PLAN_COMPARISON_ROWS`, `buildDealerCommercialProposalModel`, `buildDealerCommercialProposalPdfDoc`, `generateDealerCommercialProposalPdf` | Gerador vetorial do **Dossiê / Proposta Comercial B2B para Revendas** (comparativo de planos, módulos da plataforma e precificação comercial). |
| `src/utils/aiStudioFreeTools.ts` | 951 | `PDF_TEMPLATE_PRESETS`, `DEFAULT_MANUAL_PDF_BLUEPRINT`, `validateAttachmentPayload`, `sanitizeSvgMarkup`, `buildAiStudioPdfDoc`, `downloadAiStudioPdf`, `convertChatReplyToPdfBlueprint` | **Motor de PDFs da Central de Inteligência IA (100% gratuito)**: converte blueprints gerados pelo `gemini-4-hydrogen` (ou respostas do chat) em PDF local `jsPDF` nos formatos **A4 Executivo** e **Mobile Android Minimalista**. Também valida anexos PDF/imagem até 8 MB para leitura multimodal. |

### 2.2 Regras de Negócio & Modelos de Dados dos PDFs
| Arquivo | Linhas | Papel |
| --- | ---: | --- |
| `src/utils/truckDatasheet.ts` | 499 | Presets tipográficos, escalas de fonte, sanitização de texto PDF (`sanitizePdfText`), configuração de campos e marca d'água da Ficha Técnica. |
| `src/utils/bankValuation.ts` | 274 | Valor por extenso em BRL (`numeroParaExtensoBRL`), protocolo único (`generateValuationProtocol`), validade e formatação da Carta de Avaliação Bancária. |
| `src/utils/salesReceipt.ts` | 210 | Numeração de recibo, formatação CPF/CNPJ, meios de pagamento, quitação e dados padrão a partir de um anúncio. |
| `src/utils/salesContract.ts` | 454 | Cláusulas jurídicas configuráveis, alienação/gravame, garantia, formas de pagamento e histórico salvo de contratos. |
| `src/utils/dealerProposalPricing.ts` | 220 | Cálculo de descontos, períodos de teste (trial), validade e presets comerciais usados na Proposta B2B de Revendas. |

### 2.3 Modais e Páginas que Acionam / Geram PDFs
| Arquivo | Linhas | Tipo de PDF / Ação |
| --- | ---: | --- |
| `src/components/TruckDatasheetModal.tsx` | 1.167 | Modal interativo de personalização, pré-visualização e download da **Ficha Técnica em PDF** de um caminhão. |
| `src/components/SalesReceiptModal.tsx` | 508 | Modal de preenchimento e emissão do **Recibo de Compra e Venda (PDF)**. |
| `src/components/SalesContractModal.tsx` | 970 | Modal completo de edição de cláusulas e emissão do **Contrato de Compra e Venda (PDF)**. |
| `src/pages/AdminCartaAvaliacao.tsx` | 1.200 | Hub administrativo `/admin/carta-avaliacao`: gera **Carta de Avaliação Bancária**, **Catálogo em Lote** e **Ficha Técnica Individual** em PDF. |
| `src/pages/AdminPropostaRevendas.tsx` | 1.920 | Página `/admin/proposta-revendas` (`/admin/planos`): gera **Proposta Comercial para Revendas** em PDF visual (2 páginas via `html2canvas + jsPDF`) e Dossiê Vetorial (3 páginas via `dealerCommercialProposalPdf.ts`). |
| `src/pages/AdminAssistente.tsx` | 1.353 | Página `/admin/assistente`: aba **Criador de PDFs** (briefing → IA gratuita `/api/gemini/pdf-blueprint` → PDF A4 ou Mobile Android via `jsPDF`) + upload de **PDFs no chat** para auditoria/leitura pela IA. |
| `src/pages/AdminToolsPages.tsx` | 684 | Aciona geração de **Catálogo em Lote** e **Ficha Técnica PDF** a partir da gestão de anúncios (`/admin/anuncios`). |
| `src/pages/DetailModalOrPage.tsx` | 667 | Botão de **Ficha Técnica PDF** na página pública de detalhe do anúncio (`/caminhoes/:id`). |
| `src/pages/PanelPage.tsx` | 2.049 | Acesso do vendedor/revenda a Ficha Técnica, Recibo e Contrato em PDF. |
| `src/pages/PanelAnunciosPage.tsx` | 406 | Ações rápidas de PDF (Ficha, Recibo, Contrato) na lista de anúncios do vendedor (`/painel/anuncios`). |
| `src/pages/AdminDashboard.tsx` | 250 | Atalhos do painel administrativo para Carta de Avaliação, Proposta Revendas e Central IA. |

### 2.4 Arquivos PDF Estáticos e Fontes para PDF no Repositório
- `AUDITORIA_PRIVADA_SITE_E_ADMIN_MOBILE.pdf` (raiz — fora de `public/`, documento privado de auditoria mobile)
- `PROPOSTA_COMERCIAL_REVENDAS.pdf` (raiz — cópia estática da proposta comercial)
- `public/proposta-comercial-revendas.pdf` (versão pública servida pelo site)
- `public/fonts/Outfit-Bold.ttf`, `public/fonts/PlusJakartaSans-Bold.ttf`, `public/fonts/PlusJakartaSans-Regular.ttf` (fontes embutidas no `jsPDF`)

---

## 3. Mapa Completo de IA Gemini & SDK (`@google/genai` `^3.3.0`)

O SDK está atualizado para `@google/genai` `^3.3.0` com suporte a `ThinkingLevel` (`LOW`, `MEDIUM`, `HIGH`, `XHIGH`), **Google Search Grounding**, leitura multimodal (`inlineData` de PDF e imagens) e saída estruturada JSON (`Type`).

### 3.1 Rotas Gemini 100% Gratuitas (Free-Tier `gemini-4-hydrogen`)
| Endpoint (`server.ts`) | Permissão | Recursos Usados | Função |
| --- | --- | --- | --- |
| `POST /api/gemini/assistant` | Autenticado (`comprador`+) | `gemini-4-hydrogen`, `ThinkingLevel` configurável, histórico multi-turno, Google Search Grounding opcional, leitura multimodal (PDF/PNG/JPG/WebP) | **Consultor Executivo & Monetização** (`/admin/assistente`) com 6 modos especialistas. |
| `POST /api/gemini/pdf-blueprint` | Autenticado (`comprador`+) | `gemini-4-hydrogen`, `ThinkingLevel.HIGH/XHIGH`, JSON estruturado | Gera estrutura editorial completa de documento (capa, métricas, seções, bullets, CTAs) para renderização local em `jsPDF` (A4 ou Mobile Android). |
| `POST /api/gemini/svg-icons` | Autenticado (`comprador`+) | `gemini-4-hydrogen`, `ThinkingLevel.HIGH`, sanitização SVG | Gera 3 variações de **ícones vetoriais SVG** prontos para baixar em SVG ou PNG (via Canvas local, sem custo de API de imagem). |
| `POST /api/gemini/description` | Autenticado (`comprador`+) | `gemini-4-hydrogen` | Redige descrição comercial otimizada de anúncio de caminhão/veículo pesado. |
| `POST /api/gemini/extract-listing` | Autenticado (`comprador`+) | `gemini-4-hydrogen` | Extrai campos estruturados (marca, modelo, ano, km, tração, preço, UF) de texto livre ou screenshot de anúncio. |
| `POST /api/facebook/extract` | Autenticado (`comprador`+) | `gemini-4-hydrogen` + parser HTML/texto | Extrai dados de anúncios do Facebook (URL, texto colado ou print) para importar no formulário de publicação. |
| `POST /api/gemini/social-copy` | Autenticado (`comprador`+) | `gemini-4-hydrogen` | Gera legendas e chamadas comerciais para redes sociais (Instagram, WhatsApp, Facebook). |
| `POST /api/gemini/creative-studio` | Autenticado (`comprador`+) | `gemini-4-hydrogen` | Gera textos, badges e direção criativa para o Estúdio de Artes (`socialCreativeStudio.ts`). |
| `POST /api/gemini/promo-kit` | Autenticado (`comprador`+) | `gemini-4-hydrogen` | Gera pacote completo de legendas, hashtags e textos promocionais para um anúncio. |
| `POST /api/gemini/paid-ads` | Autenticado (`comprador`+) | `gemini-4-hydrogen` | Gera copies, públicos-alvo e estrutura de campanhas Meta Ads / Google Ads. |

### 3.2 Rotas Gemini de Mídia (Exigem Cota/Chave Paga na API Gemini)
| Endpoint (`server.ts`) | Modelo | Observação |
| --- | --- | --- |
| `POST /api/gemini/generate-image` | `gemini-3.1-flash-lite-image` (ou `gemini-nano-banana-2.1` / `gemini-3-pro-image`) | Geração de imagens raster por IA (requer plano pago na API; não usada pela nova Central IA Gratuita). |
| `POST /api/gemini/animate-video` | `gemini-omni-1.2-flash` (Interactions API) | Animação Imagem → Vídeo via pool de contas (`videoAccountPool.ts`). |
| `GET /api/gemini/video-accounts` | Admin | Consulta status/cooldown das contas configuradas no pool de vídeo. |
| `POST /api/gemini/video-accounts/strategy` | Admin | Altera estratégia de rotação do pool de contas de vídeo. |
| `POST /api/gemini/video-accounts/reset-cooldowns` | Admin | Reseta cooldowns do pool de vídeo. |

### 3.3 Módulos de Cliente e Diagnóstico de IA
- `src/services/geminiService.ts` (790L): cliente HTTP unificado para todas as rotas `/api/gemini/*` (incluindo `generatePdfBlueprintWithAi`, `generateSvgIconsWithAi`, `askGeminiAssistant`, `generateTruckDescription`, `generateSmartSocialCopyWithAi`, `animateImageToVideo`, `generateVehicleImage`) com fallback local onde aplicável.
- `src/utils/localSmartEngine.ts` (649L): motor 100% local (sem API) para gerar descrições, copies, kits promocionais e extração de campos quando sem chave Gemini ou offline.
- `src/utils/geminiPoolConnectivity.ts` (969L): lista canônica `GEMINI_POOL_ENDPOINTS`, diagnóstico pré-render e checagem de consistência entre cliente e servidor.
- `src/utils/geminiRetry.ts` (334L): backoff exponencial e classificação de erros transitórios da API Gemini.
- `src/utils/videoAccountPool.ts` (369L): pool multi-conta de chaves Gemini com cooldown e failover.
- `src/components/GeminiErrorDiagnosticPanel.tsx` (135L): painel visual de diagnóstico de falhas Gemini.
- `src/pages/AdminDesenvolvedor.tsx` (311L): console `/admin/desenvolvedor` para monitorar status do SDK, endpoints Gemini, Supabase, pronto para produção e pool de vídeo.

---

## 4. Mapa de Rotas Frontend (`src/App.tsx`)

| Rota | Página / Componente | Acesso / Escopo |
| --- | --- | --- |
| `/` | `Home` | Público (vitrine inicial, busca, destaques) |
| `/caminhoes`, `/carretas`, `/implementos`, `/maquinas`, `/pecas` | `ListingsPage` | Público (catálogo filtrado com `cv-auto` + lazy loading nativo) |
| `/caminhoes/:id` | `DetailPage` (`DetailModalOrPage.tsx`) | Público (detalhes, fotos, FIPE, financiamento, seguro, vistoria, PDF, WhatsApp) |
| `/anunciar` | `PublishPage` | Público/Autenticado (publicação + extrator Facebook + IA de descrição) |
| `/planos` | `PlanosPage` | Público (planos de destaque + PIX Copia e Cola simulado) |
| `/mapa` | `MapPage` | Público (mapa regional de estoque por UF/região) |
| `/parcerias/revendas` | `PartnerDirectoryPage` | Público (diretório de revendas parceiras) |
| `/institucional/:sub` | `InstitutionalPage` | Público (termos, privacidade, sobre, contato) |
| `/login` / `/cadastro` | `LoginPage` / `RegisterPage` | Público (autenticação e cadastro comprador/vendedor/revenda) |
| `/painel` | `PanelPage` | Autenticado (visão geral do vendedor/revenda, perfil, documentos PDF, leads) |
| `/painel/anuncios` | `PanelAnunciosPage` | Autenticado (gestão de anúncios próprios + ações de PDF/edição) |
| `/painel/estudio-ia`, `/laboratorio-ia` | `PanelAiImageLabPage` | Autenticado (Estúdio de Artes IA editorial + chat criativo) |
| `/painel/divulgacao` | `AdminDivulgacao` (`mode="panel"`) | Autenticado (divulgação, artes, vídeo local e compartilhamento da loja) |
| `/painel/mensagens` | `PanelMensagensPage` | Autenticado (inbox de conversas por anúncio) |
| `/painel/favoritos` | `PanelFavoritosPage` | Autenticado (favoritos, buscas salvas e alertas de queda de preço) |
| `/admin` | `AdminDashboard` | Admin (resumo executivo, atalhos e KPIs) |
| `/admin/pendentes` | `AdminPendentes` | Admin (fila de aprovação/moderação de anúncios) |
| `/admin/anuncios` | `AdminAnunciosPage` (`AdminToolsPages.tsx`) | Admin (gestão global de estoque + PDFs em lote) |
| `/admin/usuarios` | `AdminUsuariosPage` (`AdminToolsPages.tsx`) | Admin (gestão de usuários, papéis e importação Supabase) |
| `/admin/revendas` | `PartnerDirectoryPage` | **Compartilhado** com `/parcerias/revendas` |
| `/admin/metricas` | `AdminMetricasPage` (`AdminToolsPages.tsx`) | Admin (métricas da plataforma e ranking de desempenho) |
| `/admin/aparencia` | `AdminAparenciaPage` (`AdminToolsPages.tsx`) | Admin (capa hero, tipografia, ícones, cores e uploads) |
| `/admin/seguranca` | `AdminSegurancaPage` (`AdminToolsPages.tsx`) | Admin (auditoria, prontidão de produção e diagnóstico) |
| `/admin/assistente` | `AdminAssistente` | Admin (Central IA Gratuita: Consultor + Criador de PDFs + Estúdio SVG) |
| `/admin/desenvolvedor` | `AdminDesenvolvedor` | Admin (saúde da API, pool Gemini, Supabase e SQL) |
| `/admin/divulgacao` | `AdminDivulgacao` | Admin (Central Multicanal, Feirão, Estúdio de Vídeo/Artes, disparos) |
| `/admin/publicidade` | `AdminPublicidade` | Admin (AdSense, patrocinadores diretos, `ads.txt`, slots e inteligência) |
| `/admin/carta-avaliacao` | `AdminCartaAvaliacao` | Admin (Carta de Avaliação Bancária PDF + Catálogo PDF) |
| `/admin/proposta-revendas`, `/admin/planos` | `AdminPropostaRevendas` | Admin (Proposta Comercial B2B para Revendas em PDF) |

---

## 5. Mapa Completo das 84 Rotas de API do Backend

### 5.1 `server.ts` (5.948 linhas — 59 rotas)
- **Saúde & Diagnóstico**: `GET /api/health`, `GET /api/system/readiness`, `GET /api/fipe/estimate`
- **Gemini IA (14 rotas + Facebook)**:
  - `POST /api/gemini/description`, `POST /api/gemini/extract-listing`, `POST /api/facebook/extract`
  - `POST /api/gemini/assistant`, `POST /api/gemini/pdf-blueprint`, `POST /api/gemini/svg-icons`
  - `POST /api/gemini/social-copy`, `POST /api/gemini/creative-studio`, `POST /api/gemini/promo-kit`, `POST /api/gemini/paid-ads`
  - `POST /api/gemini/generate-image`, `POST /api/gemini/animate-video`
  - `GET /api/gemini/video-accounts`, `POST /api/gemini/video-accounts/strategy`, `POST /api/gemini/video-accounts/reset-cooldowns`
- **Mídia & Vídeo (FFmpeg)**: `GET /api/media/image-proxy`, `POST /api/video/finalize-mp4`, `POST /api/video/export-facebook`
- **Supabase (5 rotas)**: `GET /api/supabase/status`, `GET /api/supabase/diagnostic`, `GET /api/supabase/profiles`, `POST /api/supabase/pull-profile`, `GET /api/supabase/schema-sql`
- **Autenticação & Perfil (5 rotas)**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `POST /api/auth/dev-session`, `PUT /api/profile/me`
- **Anúncios / Estoque (5 rotas)**: `GET /api/listings`, `POST /api/listings`, `PATCH /api/listings/:id`, `DELETE /api/listings/:id`, `POST /api/listings/sync`
- **Divulgação, Campanhas & Banner (10 rotas)**: `GET /api/broadcast/providers`, `GET /api/broadcast/state`, `POST /api/broadcast/campaigns`, `DELETE /api/broadcast/campaigns/:id`, `GET /api/broadcast/banner`, `PUT /api/broadcast/banner`, `GET /api/broadcast/recipients`, `POST /api/broadcast/send-email`, `POST /api/broadcast/send-whatsapp`, `POST /api/broadcast/bulk-update-trucks`
- **Publicidade & AdSense (4 rotas)**: `GET /api/adsense/config`, `PUT /api/adsense/config`, `POST /api/adsense/sponsors/:id/event`, `GET /ads.txt`
- **Aparência & Assets do Site (4 rotas)**: `GET /api/site-settings`, `PUT /api/site-settings`, `POST /api/site-settings/upload-asset`, `GET /api/site-assets/:folder/:filename`
- **SEO, Feeds & SPA (5 rotas)**: `GET /robots.txt`, `GET /sitemap.xml`, `GET /api/feeds/meta-aia.xml`, `GET /api/feeds/meta-aia.csv`, `GET *` (injeção dinâmica de OpenGraph/SEO + SPA fallback)

### 5.2 `src/utils/multichannelServerHandler.ts` (2.974 linhas — 22 rotas)
- **Contas & OAuth**: `GET /api/multichannel/state`, `GET /api/multichannel/oauth/:provider/url`, `POST /api/multichannel/accounts/:provider/disconnect`, `POST /api/multichannel/accounts/:provider/test`, `POST /api/multichannel/accounts/:provider/renew`
- **Meta / WhatsApp / Telegram**: `POST /api/multichannel/meta/select-page`, `POST /api/multichannel/meta/whatsapp-config`, `POST /api/multichannel/accounts/telegram/configure`
- **Distribuições & Mídia Paga**: `POST /api/multichannel/distributions`, `POST /api/multichannel/distributions/:id/action`, `POST /api/multichannel/paid-campaigns`, `POST /api/multichannel/paid-campaigns/:id/status`, `POST /api/multichannel/webhooks/:provider`
- **Importador XML de Revendas (7 rotas)**: `GET /api/multichannel/xml-feeds`, `POST /api/multichannel/xml-feeds`, `DELETE /api/multichannel/xml-feeds/:id`, `POST /api/multichannel/xml-feeds/preview`, `POST /api/multichannel/xml-feeds/apply`, `POST /api/multichannel/xml-feeds/scheduler`, `POST /api/multichannel/xml-feeds/sync-all`
- **Atribuição UTM (2 rotas)**: `POST /api/multichannel/attribution/visit`, `GET /api/multichannel/attribution/summary`

### 5.3 `src/utils/partnerLeadsServerHandler.ts` (272 linhas — 3 rotas)
- `POST /api/partner-leads` (captura lead LGPD de financiamento/seguro/vistoria), `GET /api/partner-leads` (listagem protegida), `PATCH /api/partner-leads/:id` (atualização de status/atendimento).

---

## 6. Raiz, Configuração, Banco, Public, Scripts e Núcleo `src/`

### 6.1 Raiz do Repositório (`(root)` — 22 arquivos)
- **Configuração & Build**: `package.json` (53L), `vite.config.ts` (390L — chunks otimizados, PWA/SW, WebP preprocess), `tsconfig.json` (31L), `index.html` (79L), `metadata.json` (7L), `.env.example`, `.gitignore`, `bun.lock`.
- **Servidor**: `server.ts` (5.948L).
- **Documentação & Planejamento (`.md`)**: `README.md` (448L), `ANALISE-FUNCIONAL-E-MELHORIAS-COMERCIAIS.md` (169L), `AUDITORIA_ESTUDIOS_VIDEO_E_ARTES_IA.md` (318L), `CENTRAL-DE-DIVULGACAO.md` (165L), `COORDENACAO-AGENTES-IA.md` (374L), `GOOGLE-AI-STUDIO-SYSTEM-INSTRUCTIONS.md` (93L), `GUIA-CONTAS-EMAILS-APIS-E-LANCAMENTO.md` (320L), `PROGRESSO-IMPLEMENTACAO-NEON.md` (54L), `PROMPT-MANUS-APP-ANDROID-IOS.md` (91L), `PROMPT-MESTRE-EXECUCAO-NEON.md` (193L), `PROXIMAS-CORRECOES-IA.md` (228L).
- **PDFs na Raiz**: `AUDITORIA_PRIVADA_SITE_E_ADMIN_MOBILE.pdf`, `PROPOSTA_COMERCIAL_REVENDAS.pdf`.

### 6.2 Persistência Local (`data/` — 3 arquivos) e SQL (`supabase/` — 3 arquivos)
- `data/broadcast-store.json` (147L): campanhas, banner global, config AdSense e patrocinadores.
- `data/listings-store.json` (47L): snapshot/persistência local de anúncios.
- `data/multichannel-store.json` (219L): contas multicanal, distribuições, feeds XML e eventos UTM.
- `supabase/schema_anuncios.sql` (136L): tabela de anúncios, índices e políticas.
- `supabase/schema_profiles_rls.sql` (271L): perfis de usuários/revendas e Row-Level Security (RLS).
- `supabase/schema_site_appearance_storage.sql` (160L): tabela de configurações visuais e bucket de storage.

### 6.3 Assets Públicos (`public/` — 11 itens) e Scripts (`scripts/` — 1 arquivo)
- `public/`: `manifest.webmanifest`, `icon.svg`, `apple-touch-icon.png`, `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`, `proposta-comercial-revendas.pdf`, `fonts/` (`Outfit-Bold.ttf`, `PlusJakartaSans-Bold.ttf`, `PlusJakartaSans-Regular.ttf`), `assets/`.
- `scripts/viteWebpPreprocessPlugin.ts` (774L): plugin Vite que gera variantes `.webp` responsivas para hero e catálogo em tempo de build.

### 6.4 Núcleo de `src/` (5 arquivos + `src/assets/`)
- `src/main.tsx` (30L): bootstrap React 19, registro seguro de Service Worker e web fonts.
- `src/App.tsx` (473L): roteador completo, guarda de permissões, banner promocional, navbar condicional, prerender de detalhe e shell principal.
- `src/index.css` (544L): Tailwind v4, tokens visuais, utilitários de layout e classes de performance `.cv-auto-card`, `.cv-auto-row`, `.cv-auto-media`, `.cv-auto-img-placeholder`.
- `src/sw.ts` (342L): Service Worker PWA com estratégias de cache para shell, páginas, assets e imagens.
- `src/types.ts` (333L): contratos TypeScript centrais (`Truck`, `User`, `Partner`, `Plano`, `ChatMessage`, `BroadcastCampaign`, `SiteSettings`, etc.).

---

## 7. Páginas (`src/pages/` — 24 arquivos)

| Arquivo | Linhas | Responsabilidade |
| --- | ---: | --- |
| `Home.tsx` | 228 | Página inicial com hero customizável, categorias, busca rápida e grade de destaques (com `priority` acima da dobra + `cv-auto`). |
| `ListingsPage.tsx` | 893 | Catálogo público com filtros avançados, ordenação, comparação, busca salva, AdSense e cards otimizados (`cv-auto`). |
| `DetailModalOrPage.tsx` | 667 | Página de detalhe do veículo: galeria + lightbox, FIPE, financiamento, seguro, vistoria, compartilhamento, Ficha PDF e contato. |
| `PublishPage.tsx` | 1.319 | Publicação de anúncio passo a passo com extrator Facebook, IA de descrição, borrador de placa e upload/otimização de fotos. |
| `PlanosPage.tsx` | 394 | Vitrine de planos pagos/destaques com gerador local de PIX Copia e Cola (sem gateway real). |
| `MapPage.tsx` | 306 | Mapa/distribuição regional de caminhões por estado e região do Brasil. |
| `PartnerDirectoryPage.tsx` | 244 | Diretório de revendas parceiras (usado tanto em `/parcerias/revendas` quanto em `/admin/revendas`). |
| `InstitutionalPage.tsx` | 190 | Páginas institucionais (Sobre, Termos de Uso, LGPD/Privacidade, Contato). |
| `LoginPage.tsx` | 231 | Autenticação de usuários e sessão dev (apenas em ambiente permitido). |
| `RegisterPage.tsx` | 530 | Cadastro de comprador, vendedor particular ou revenda com onboarding de loja. |
| `PanelPage.tsx` | 2.049 | Painel central do vendedor/revenda: resumo, perfil da loja, notificações, leads, documentos PDF e anúncios recentes. |
| `PanelAnunciosPage.tsx` | 406 | Gestão dos anúncios do vendedor (editar, status de negociação, ficha/recibo/contrato PDF, `cv-auto`). |
| `PanelAiImageLabPage.tsx` | 977 | Laboratório criativo de artes editoriais de veículos com chat de refinamento (`AiLabChatPanel`). |
| `PanelMensagensPage.tsx` | 733 | Central de mensagens/chat entre compradores e vendedores por anúncio. |
| `PanelFavoritosPage.tsx` | 138 | Favoritos do usuário, buscas salvas e alertas de redução de preço. |
| `AdminDashboard.tsx` | 250 | Painel principal do administrador com KPIs, moderação e atalhos operacionais. |
| `AdminPendentes.tsx` | 85 | Fila de aprovação/rejeição de anúncios pendentes (com `cv-auto`). |
| `AdminToolsPages.tsx` | 684 | Agrupa 5 telas admin: `AdminAnunciosPage`, `AdminUsuariosPage`, `AdminMetricasPage`, `AdminAparenciaPage`, `AdminSegurancaPage`. |
| `AdminDivulgacao.tsx` | 2.780 | Central de Divulgação completa (também usada no painel em `mode="panel"`): Estúdio de Artes, Estúdio de Vídeo, Feirão, Multicanal, XML, Telegram, WhatsApp/E-mail. |
| `AdminPublicidade.tsx` | 217 | Central de monetização por publicidade (Google AdSense, patrocinadores diretos, slots). |
| `AdminAssistente.tsx` | 1.353 | **Central de Inteligência IA (100% Gratuita)**: 3 abas — *Consultor & Monetização*, *Criador de PDFs* (A4/Mobile) e *Estúdio de Ícones SVG*. |
| `AdminCartaAvaliacao.tsx` | 1.200 | Emissor de Carta de Avaliação Bancária em PDF, Catálogo em Lote e Ficha Técnica. |
| `AdminPropostaRevendas.tsx` | 1.920 | Construtor de Proposta Comercial B2B para Revendas com exportação PDF (visual + dossiê vetorial). |
| `AdminDesenvolvedor.tsx` | 311 | Painel técnico/Dev: diagnóstico de API, pool Gemini, status Supabase, SQL e prontidão de produção. |

---

## 8. Componentes (`src/components/` — 55 arquivos)

### 8.1 Navegação, Layout, Shell & Performance
- `Header.tsx` (661L): cabeçalho principal, marca `BrandTruckGraphic`, busca, tema claro/escuro e menu do usuário.
- `Navbar.tsx` (81L) & `CategoryRow.tsx` (61L): barra de categorias de veículos pesados.
- `NavigationBackBar.tsx` (209L): barra contextual de retorno e alternância de categorias.
- `Footer.tsx` (162L): rodapé institucional e consentimento de cookies (LGPD/AdSense).
- `GestureNavigationLayer.tsx` (223L): navegação por gesto swipe em dispositivos touch.
- `OfflineIndicator.tsx` (50L), `PWAInstallButton.tsx` (114L), `ToastContainer.tsx` (49L): status offline, instalação PWA e notificações toast.
- `PageSkeleton.tsx` (252L): esqueletos de carregamento por rota (`TruckCardSkeleton`, `ListingsGridSkeleton`, `DetailPageSkeleton`, etc.).
- `OptimizedImage.tsx` (283L): **componente de imagem de alta performance** com lazy loading nativo (`loading="lazy"`), placeholder SVG inline zero-CLS, dimensões intrínsecas, `cv-auto` opcional e suporte a WebP/Supabase transform.
- `Icons3D.tsx` (489L): biblioteca de ícones 3D/dinâmicos configuráveis pelo pacote de ícones do site.

### 8.2 Catálogo, Detalhe do Veículo & Conversão
- `TruckCard.tsx` (215L): card de anúncio na listagem com `cv-auto-card`, `OptimizedImage`, badge FIPE/destaque, favoritos e comparação.
- `DetailCriticalSections.tsx` (432L) & `DetailPrerenderBoundary.tsx` (102L): renderização prioritária e pré-renderização da página de detalhe.
- `ListingImageGallery.tsx` (169L) & `ListingImageLightbox.tsx` (343L): galeria de fotos e lightbox com zoom/swipe.
- `TruckCompareModal.tsx` (311L): comparador lado a lado de até N caminhões.
- `FinancingSimulatorModal.tsx` (731L): simulador de financiamento (CDC/Finame/Consórcio) + captura de lead.
- `InsuranceQuoteModal.tsx` (402L): cotação de seguro para veículos pesados + lead parceiro.
- `VehicleInspectionModal.tsx` (332L): solicitação de vistoria cautelar + lead parceiro.
- `EditTruckModal.tsx` (1.018L): edição completa de anúncio existente.
- `PhotoBlurEditor.tsx` (504L): editor em Canvas para borrar placas e rostos antes de publicar.
- `FacebookAdExtractor.tsx` (879L): importador de anúncio do Facebook por URL, texto ou screenshot.
- `SellerOnboardingForm.tsx` (437L): formulário de perfil/loja de revenda.

### 8.3 Documentos PDF & Compartilhamento
- `TruckDatasheetModal.tsx` (1.167L), `SalesReceiptModal.tsx` (508L), `SalesContractModal.tsx` (970L): modais de geração de PDFs (ver Seção 2).
- `SmartShareModal.tsx` (1.109L): criador de artes de compartilhamento rápido (Stories/Feed/WhatsApp) com cartões renderizados em Canvas.
- `TruckOpenGraphCardGenerator.tsx` (560L): gerador de card OpenGraph (`1200x630`) para prévia rica em links.

### 8.4 Divulgação, Multicanal, Publicidade & Painel
- `MultichannelDistributionHub.tsx` (3.140L): hub principal de distribuição orgânica e paga (Meta/Instagram/Facebook/WhatsApp/Telegram/Google).
- `PaidAdsIntelligencePanel.tsx` (1.492L): criador e planejador de campanhas de tráfego pago + exportação de feeds CSV/XML.
- `AdvertisingCenterSection.tsx` (907L): seção unificada de divulgação e kits promocionais.
- `ExtraMassSharePanel.tsx` (1.005L): disparo em massa estruturado e canais extras (Telegram, LinkedIn, vitrine).
- `DealerXmlAndTelegramPanel.tsx` (952L): importador de feeds XML de revendas (`DealerXmlImporterPanel`) e configuração do bot Telegram (`TelegramBotCard`).
- `ManualQueueRunner.tsx` (447L): fila assistida de publicação manual e faixa de feed Meta AIA.
- `BroadcastHistoryPanel.tsx` (230L) & `ChannelAttributionPanel.tsx` (235L): histórico de campanhas e atribuição de visitas UTM.
- `AdSenseBannerSlot.tsx` (448L), `AdSenseSlotManager.tsx` (2.204L), `SlotPreviewInspector.tsx` (376L): renderização, gestão e inspeção visual de slots Google AdSense e patrocinadores diretos.
- `PartnerLeadsPanel.tsx` (500L): painel de gestão de leads de financiamento/seguro/vistoria.
- `PanelNotificationsTab.tsx` (237L) & `PanelRecentListingsTab.tsx` (108L): abas auxiliares do painel do vendedor.

### 8.5 Aparência, IA & Integrações Admin
- `AdminAppearanceEditor.tsx` (1.484L): editor completo de identidade visual, hero, cores, banners e ícones.
- `AdminTypographyStudio.tsx` (828L): estúdio de fontes e tipografia do hero.
- `HeroCoverComposition.tsx` (572L): composição visual da capa hero com exportação PNG.
- `SupabaseProfileImporter.tsx` (712L): importador de perfis e anúncios a partir de tabelas Supabase descobertas dinamicamente.
- `GeminiErrorDiagnosticPanel.tsx` (135L): diagnóstico estruturado de erros Gemini.
- `AiStudio/AiEnhancePanel.tsx` (1.310L): painel de aprimoramento inteligente de fotos de veículos (balanço de branco, nitidez, recorte, cache IndexedDB).
- `AiStudio/colorBalanceAnalyzer.ts` (210L) + `.test.ts` (55L): análise de dominância de cor e escala segura de balanço de branco.
- `AiStudio/enhanceCacheDb.ts` (327L) + `.test.ts` (75L): cache persistente em IndexedDB com política LRU para pré-processamento e renders do AiEnhance.
- `creative/AiLabChatPanel.tsx` (512L): painel de chat interativo do Laboratório de Artes IA.

---

## 9. Motores Criativos, Serviços, Contextos, Dados, Hooks & Workers

### 9.1 Motores Criativos (`src/creative/` — 18 arquivos, incl. 6 testes)
- `creativeRegistry.ts` (68L) & `index.ts` (28L): registro central dos módulos criativos.
- `aiEditorialRenderer.ts` (943L) & `aiImageLabEngine.ts` (563L) + `.test.ts`: renderizador Canvas de artes editoriais com LUT de tons, smart crop, arquétipos e comparação antes/depois.
- `feiraoGridRenderer.ts` (670L) + `.test.ts`: gerador de pôsteres em grade para "Feirão de Caminhões" (múltiplos formatos e legenda automática).
- `feiraoIntelligence.ts` (260L): seleção inteligente de veículos, callouts e timeline de duração para vídeos de Feirão.
- `feiraoVideoRenderer.ts` (1.283L): renderizador de vídeo animado de Feirão em Canvas/WebM.
- `minimalistLayoutEngine.ts` (401L) + `.test.ts`: motor de layout minimalista premium e temas.
- `showroomVisualFx.ts` (407L): efeitos visuais de showroom (profundidade, reflexos, light leaks, faixas douradas, specular sweep).
- `socialExportFormats.ts` (653L) + `.test.ts`: presets de exportação social (Reels, Stories, Feed, YouTube, WhatsApp), safe zones e auto-crop.
- `truckVisibilityEnhance.ts` (308L) + `.test.ts`: filtros CSS/Canvas de visibilidade de caminhões, presets de foto e badges de atenção.
- `unifiedArtEngine.ts` (360L) + `.test.ts`: pipeline unificado de color grading cinematográfico e reflexos.

### 9.2 Serviços HTTP & Motores Client-Side (`src/services/` — 10 arquivos, incl. 1 teste)
- `authService.ts` (119L): registro, login, logout, sessão dev, token Bearer e atualização de perfil.
- `geminiService.ts` (790L): cliente de todas as APIs `/api/gemini/*` (texto, assistente, PDF blueprint, ícones SVG, social copy, promo kit, paid ads, imagem, vídeo).
- `facebookExtractorService.ts` (72L): chamadas para `/api/facebook/extract` (URL, texto, print).
- `supabaseSyncService.ts` (339L): CRUD `/api/listings`, sync, diagnóstico Supabase, perfis e download de schema SQL.
- `broadcastService.ts` (337L): campanhas, banner global, AdSense, patrocinadores, disparos e bulk update.
- `multichannelService.ts` (765L): OAuth multicanal, distribuições, campanhas pagas, XML feeds, Telegram e atribuição UTM.
- `partnerLeadsService.ts` (132L): envio, listagem e atualização de leads parceiros.
- `siteAppearanceService.ts` (137L): leitura/gravação de configurações de aparência e upload de assets.
- `localDepthService.ts` (1.221L) + `.test.ts` (184L): geração local/heurística de mapas de profundidade para efeito parallax 3D em vídeos e fotos no navegador.

### 9.3 Contextos (`src/context/`), Dados (`src/data/`), Hooks (`src/hooks/`) e Workers (`src/workers/`)
- `src/context/AppContext.tsx` (2.607L): estado global da aplicação (usuário autenticado, estoque de anúncios, favoritos, mensagens, roteamento SPA, toasts, banner global, configurações visuais, sincronização offline/Supabase).
- `src/context/IconPackContext.tsx` (9L): contexto leve do pacote de ícones ativo.
- `src/data/mockData.ts` (462L): dados iniciais/demonstração (`INITIAL_USERS`, `INITIAL_PARTNERS`, `INITIAL_PLANOS`, `INITIAL_TRUCKS`).
- `src/data/vehicleCatalog.ts` (1.126L): catálogo brasileiro completo de categorias, marcas, carrocerias, trações e câmbios de veículos pesados.
- `src/hooks/useOnlineStatus.ts` (23L): detecta estado online/offline do navegador.
- `src/hooks/usePWAInstall.ts` (60L): captura `beforeinstallprompt` e controla instalação PWA.
- `src/workers/imageProcessor.worker.ts` (446L): Web Worker para redimensionamento, compressão e filtros de imagem fora da thread principal.
- `src/workers/videoFrameWorker.ts` (636L): Web Worker para composição paralela de frames de vídeo (`OffscreenCanvas`).
- `src/workers/batchQueue.ts` (62L) + `.test.ts` (67L): fila de processamento em lotes para imagens.

---

## 10. Utilitários de Negócio (`src/utils/` — 98 módulos de produção + 83 suítes de teste)

### 10.1 PDFs & Documentos Comerciais (7 módulos)
- `pdfDocuments.ts` (2.121L) — Motor `jsPDF` principal (Avaliação Bancária, Ficha Técnica, Catálogo, Recibo, Contrato).
- `pdfDatasheetTheme.ts` (657L) — Paleta, fontes TTF, logo e layout fotográfico dos PDFs.
- `dealerCommercialProposalPdf.ts` (1.231L) — Dossiê/Proposta Comercial B2B para Revendas em PDF.
- `aiStudioFreeTools.ts` (951L) — Construtor local de PDF A4/Mobile Android + sanitizador SVG + validador de anexos da Central IA.
- `truckDatasheet.ts` (499L) — Configuração tipográfica e dados da Ficha Técnica.
- `bankValuation.ts` (274L) — Cálculo, protocolo e valor por extenso para Carta de Avaliação.
- `salesReceipt.ts` (210L) & `salesContract.ts` (454L) & `dealerProposalPricing.ts` (220L) — Modelos de Recibo, Contrato e precificação B2B.

### 10.2 Performance, Imagens, Lazy Loading `cv-auto`, PWA & Memória (16 módulos)
- `imageOptimization.ts` (382L) — Fallback, transforms Supabase, variantes WebP, dimensões intrínsecas, placeholder SVG zero-CLS (`buildNativeSvgPlaceholder`) e config de lazy loading nativo (`resolveLazyLoadingConfig`).
- `sharedObserver.ts` (81L) — `IntersectionObserver` compartilhado e cache de URLs carregadas.
- `imageBlur.ts` (190L) — Geometria normalizada e presets de borrão de placa em fotos.
- `smartPhotoFraming.ts` (376L) — Detecção de foco visual por grade RGBA e smart crop.
- `lightboxGallery.ts` (108L) — Controle de zoom, swipe e navegação circular do lightbox.
- `performanceUtils.ts` (277L) — Índice de busca em memória, filtros/ordenação rápidos e escrita idle no storage.
- `memoryOptimization.ts` (250L) — Limites de storage, compressão e poda LRU de listas persistidas.
- `routePrefetch.ts` (638L) — Mapa de loaders lazy das páginas e prefetch preditivo por histórico de cliques.
- `detailPrerender.ts` (239L) — Seleção e notificação de candidato para pré-renderização de detalhe.
- `skeletonState.ts` (75L) — Escolha de variante de skeleton e contagem de cards durante transição.
- `serverPerformance.ts` (369L) — Compressão dinâmica Brotli/Gzip e entrega de assets pré-comprimidos no Express.
- `swCacheStrategy.ts` (390L) & `swRegistration.ts` (143L) — Regras de cache do Service Worker e registro seguro sem conflito em dev.
- `offlineCatalogDb.ts` (307L) — Persistência do catálogo em IndexedDB para uso offline.
- `webFontLoader.ts` (145L) — Carregamento progressivo de fontes Google (essenciais vs estendidas).
- `browserPreviewSync.ts` (199L) — Sincronização de chat/preview entre abas via `BroadcastChannel`/`storage`.

### 10.3 Estúdio de Vídeo, Artes Sociais, OpenGraph & Workers (18 módulos)
- `socialCreativeStudio.ts` (2.699L) — Motor completo de criação de artes sociais (formatos, temas, badges, múltiplas fotos).
- `smartShareCardRenderer.ts` (1.702L) & `smartShare.ts` (631L) — Renderizador Canvas e configurações de cartões de compartilhamento inteligente.
- `themes/minimalistPremiumRenderer.ts` (1.194L) & `themes/theme3dPrimitives.ts` (837L) & `canvasThemePrimitives.ts` (255L) — Primitivas 2D/3D e renderização de pôsteres minimalistas premium.
- `openGraphCard.ts` (794L) — Templates e gerador de card OpenGraph `1200x630`.
- `truckBrandEmblems.ts` (653L) & `truckSpecIcons.ts` (588L) — Emblemas vetoriais de marcas de caminhões e ícones de implementos/especificações.
- `creativeRenderCache.ts` (239L) — Cache LRU para pacotes criativos e blobs do Feirão.
- `videoFrameCompositor.ts` (1.441L) & `localVideoRenderer.ts` (1.123L) & `localVideoEngines.ts` (482L) — Composição e exportação de vídeos de anúncios 100% no navegador (sem custo de API).
- `videoWorkerClient.ts` (912L), `sharedFrameRingBuffer.ts` (390L), `workerTypedProtocol.ts` (182L) — Protocolo binário/ring-buffer para envio de frames ao `videoFrameWorker`.
- `videoContainerFixer.ts` (283L) — Correção de metadados de duração em containers WebM.
- `facebookVideoExport.ts` (371L) — Perfis e argumentos FFmpeg para exportação de vídeo no padrão Facebook/Reels.
- `videoAnimation.ts` (291L), `videoJobQueue.ts` (740L), `videoMemoryCache.ts` (188L), `videoPerformanceMetrics.ts` (493L), `videoDebugLogger.ts` (667L), `videoDiagnosticExport.ts` (289L) — Presets de animação, fila de jobs, cache de clipes, telemetria de gargalos e exportação de diagnóstico `.txt`.

### 10.4 IA Gemini, Extração & Fallback Local (5 módulos)
- `geminiPoolConnectivity.ts` (969L) — Validação de endpoints Gemini, diagnóstico de falhas e relatório pré-render.
- `geminiRetry.ts` (334L) — Retry com backoff exponencial para chamadas Gemini.
- `videoAccountPool.ts` (369L) — Pool de contas Gemini com classificação de erro e cooldown.
- `localSmartEngine.ts` (649L) — Geração local de descrições, copies, kits promocionais e extração de campos.
- `facebookAdExtractor.ts` (802L) — Validação de hosts Facebook, sanitização de mídia e parsing de anúncios importados.

### 10.5 Divulgação Multicanal, Tráfego Pago, AdSense & Leads (15 módulos)
- `multichannelServerHandler.ts` (2.974L) — Handler Express com 22 rotas (OAuth, Meta/WhatsApp/Telegram, XML, UTM, campanhas).
- `multichannelEngine.ts` (1.972L) — Regras de diagnóstico, formatos por canal, status de distribuição e mídia primária.
- `multichannelQueueHelpers.ts` (469L) — Candidatos de fila manual, URLs de composer e filtro de feed ativo.
- `dealerXmlFeedParser.ts` (724L) — Parser seguro de XML de estoque de revendas com bloqueio SSRF de IPs privados.
- `channelAttribution.ts` (317L) — Validação de tokens UTM, agendamento XML e resumo de atribuição.
- `paidAdsIntelligence.ts` (1.024L) & `paidAdsCreativeCanvas.ts` (319L) — Resumo de anúncio para tráfego pago, feeds CSV Meta/Google e criativo em Canvas.
- `broadcastEngine.ts` (434L), `massBroadcast.ts` (713L), `extraShareChannels.ts` (455L), `promoKit.ts` (320L) — Validação de disparos e-mail/WhatsApp/webhook, templates, Telegram/LinkedIn e kits promocionais.
- `adSenseSlots.ts` (897L), `adSenseIntelligence.ts` (300L), `adSenseLoader.ts` (150L) — Validação de IDs/slots AdSense, recomendação de cadência e carregamento condicionado a consentimento LGPD.
- `partnerLeads.ts` (470L) & `partnerLeadsServerHandler.ts` (272L) — Schema, consentimento LGPD e 3 rotas API de leads de financiamento/seguro/vistoria.

### 10.6 Catálogo, Negócio, Preços, Comparação & Mensagens (13 módulos)
- `listingsStore.ts` (563L) — Validação, sanitização e persistência do catálogo local de anúncios.
- `listingDescriptionParser.ts` (778L) — Extração determinística de UF, ano, km, tração, câmbio e carroceria a partir de texto.
- `truckEdit.ts` (466L) — Permissões de edição, limpeza de specs e detecção de campos faltantes.
- `fipeLookup.ts` (102L) — Estimativa de tabela FIPE para pesados e selo "Abaixo da FIPE".
- `truckFinancing.ts` (290L) — Cálculo de parcelas (CDC/Finame/Consórcio) e resumo WhatsApp.
- `truckComparison.ts` (169L) — Colunas comparativas e estimativa de consumo entre veículos.
- `priceAlerts.ts` (259L) — Monitoramento de queda de preço e alertas para compradores.
- `savedSearchAndChat.ts` (218L) — URLs de buscas salvas, contagem de mensagens não lidas e threads do inbox.
- `userNotifications.ts` (140L) — Agregação e contagem de notificações do usuário.
- `regionalStats.ts` (191L) — Estatísticas de estoque agrupadas por UF e região do Brasil.
- `pixCheckout.ts` (126L) — Cálculo de desconto anual e payload EMV/CRC16 Copia e Cola (simulado/local).
- `adminMetrics.ts` (73L) — KPIs consolidados da plataforma, ranking de anúncios e log de auditoria.

### 10.7 Segurança, Autenticação, Supabase, SEO & Interface (15 módulos)
- `accessControl.ts` (734L) — Matriz de permissões por papel (`comprador`, `vendedor`, `revenda`, `admin`), sanitização de redirect e regras de acesso.
- `authRateLimit.ts` (70L) — Limitador de taxa por janela deslizante (`SlidingWindowRateLimiter`).
- `authSessions.ts` (50L) — Registro em memória de sessões ativas (`ActiveSessionRegistry`).
- `metaCrypto.ts` (61L) — Derivação de chave e criptografia/descriptografia de tokens secretos multicanal.
- `runtimeMode.ts` (117L) — Avaliação de prontidão para produção (`evaluateProductionReadiness`).
- `supabaseCatalogCache.ts` (192L) — Cache SWR e assinatura de catálogo leve para reduzir leituras Supabase.
- `supabaseProfileMapper.ts` (725L) — Descoberta OpenAPI de tabelas Supabase e mapeamento de perfis/anúncios/imagens.
- `supabaseTest.ts` (409L) — Diagnóstico de conectividade e classificação de erros Supabase.
- `dynamicSeo.ts` (760L) & `seoServerMeta.ts` (165L) — Meta tags dinâmicas no cliente + `robots.txt`, `sitemap.xml` e injeção OpenGraph no servidor.
- `siteAppearance.ts` (1.068L) & `heroTypography.ts` (539L) — Presets de capa hero, catálogo de fontes, pacotes de ícones e configuração visual.
- `headerNavConfig.ts` (419L), `navigationHistory.ts` (471L), `workspaceChrome.ts` (201L), `themeMode.ts` (35L) — Configuração do header, histórico de navegação/fallback de rota pai, modo workspace e alternância de tema claro/escuro.

### 10.8 Suíte de Testes Automatizados (93 arquivos `*.test.ts`)
- **83 arquivos** em `src/utils/*.test.ts` (cobrindo segurança, PDFs, IA gratuita, lazy loading `cv-auto`, WebP, multicanal, XML, vídeos, AdSense, PIX, FIPE, SEO, SW, offline DB, Supabase).
- **6 arquivos** em `src/creative/*.test.ts` (estúdio editorial, Feirão, layout minimalista, formatos sociais, visibilidade, arte unificada).
- **2 arquivos** em `src/components/AiStudio/*.test.ts` (balanço de cor e cache IndexedDB).
- **1 arquivo** em `src/services/localDepthService.test.ts` (mapa de profundidade local).
- **1 arquivo** em `src/workers/batchQueue.test.ts` (fila em lotes).
- Comandos principais: `npm test` (`src/utils/*.test.ts` + `src/creative/*.test.ts`), `npm run test:gemini-pool`, `npm run lint` (`tsc --noEmit`), `npm run build`.
