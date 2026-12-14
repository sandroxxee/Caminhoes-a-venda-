# Caminhões à Venda — Plataforma Brasileira de Veículos Pesados, Estúdio Criativo, Tráfego Pago & Documentos

Plataforma web full-stack (React 19 + TypeScript + Vite + Tailwind CSS v4 + Express + Supabase opcional + Google Maps + Gemini API + FFmpeg local) construída para a rotina real de quem anuncia, avalia, divulga, calcula frete e fecha negócio no mercado brasileiro de caminhões, carretas, implementos, ônibus, utilitários, máquinas pesadas, linha agrícola e peças/acessórios.

> **Inventário verificado no repositório (13/12/2026)**
> - **31 páginas** (`src/pages/`) | **70 componentes** (`src/components/`) | **13 serviços** (`src/services/`) | **12 motores criativos** (`src/creative/`) | **134 módulos utilitários** (`src/utils/`)
> - **130 rotas Express** no backend (`server.ts` + 6 handlers especializados, incluindo auditoria admin e métricas deduplicadas)
> - **123 arquivos de teste** (`*.test.ts`), sendo 118 em `npm test` (**647/647 passando**, 0 falhas) + 5 complementares (**18/18 passando**)
> - Para o mapa técnico completo e o estado das auditorias, consulte [`MAPA_COMPLETO_REPOSITORIO.md`](./MAPA_COMPLETO_REPOSITORIO.md) e [`PROGRESSO-IMPLEMENTACAO-NEON.md`](./PROGRESSO-IMPLEMENTACAO-NEON.md).

---

## Índice Rápido

1. [Arquitetura e Stack](#1-arquitetura-e-stack)
2. [Catálogo Público, Busca, Mapa e Acessórios](#2-catálogo-público-busca-mapa-e-acessórios)
3. [Calculadora de Frete com Mapa Google e Pedágio em Tempo Real](#3-calculadora-de-frete-com-mapa-google-e-pedágio-em-tempo-real)
4. [Publicação, Gestão de Anúncios e Qualidade de Foto](#4-publicação-gestão-de-anúncios-e-qualidade-de-foto)
5. [Estúdio de Criação: Laboratório IA de Fotos, Artes e Vídeo Comercial (Google Flow + FFmpeg)](#5-estúdio-de-criação-laboratório-ia-de-fotos-artes-e-vídeo-comercial-google-flow--ffmpeg)
6. [Central de Divulgação, Compartilhamento e Painel de Tráfego Pago](#6-central-de-divulgação-compartilhamento-e-painel-de-tráfego-pago)
7. [Publicidade, AdSense e Patrocinadores Diretos](#7-publicidade-adsense-e-patrocinadores-diretos)
8. [Central de PDFs (11 Geradores), Laudos, Contratos e Preenchimento via WhatsApp](#8-central-de-pdfs-11-geradores-laudos-contratos-e-preenchimento-via-whatsapp)
9. [Painel do Comprador, Vendedor e Revenda (`/painel`)](#9-painel-do-comprador-vendedor-e-revenda-painel)
10. [Painel Administrativo White-Label (`/admin`)](#10-painel-administrativo-white-label-admin)
11. [Backend Express (130 Rotas), Segurança, IA Gemini e Persistência](#11-backend-express-130-rotas-segurança-ia-gemini-e-persistência)
12. [Matriz de Verdade Operacional (Real vs. Local/Assistido vs. Demonstrativo)](#12-matriz-de-verdade-operacional-real-vs-localassistido-vs-demonstrativo)
13. [Variáveis de Ambiente, Scripts e Testes](#13-variáveis-de-ambiente-scripts-e-testes)

---

## 1. Arquitetura e Stack

| Camada | Tecnologias e Padrões |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS v4 (`@import "tailwindcss";`), Tema Claro padrão + Navy Escuro alternável (`cv_theme_mode`), PWA (`vite-plugin-pwa`), Lucide React, Ícones 3D próprios (`Icons3D.tsx`), Recharts |
| **Backend** | Node.js + Express (`server.ts`, porta `3000`, `vite.middlewares` em dev e estáticos em prod), compressão gzip, timeouts defensivos, sessões HMAC revogáveis com cookies `HttpOnly` e criptografia `AES-256-GCM` para tokens OAuth |
| **Mapas & Frete** | Google Maps JavaScript API + Places API + Routes API v2 com pedágio real por categoria/eixos (`@googlemaps/js-api-loader` via `VITE_GOOGLE_MAPS_API_KEY`) |
| **IA Server-Side** | `@google/genai` com pool multi-conta (`videoAccountPool.ts` / `geminiPoolConnectivity.ts`), usando `gemini-4-hydrogen` (texto/visão/JSON/PDF/SVG/tráfego/copy), `gemini-3.5-flash-lite` (prompts Google Flow), `gemini-3.8-flash-lite-tts` (narração comercial), `gemini-3.1-flash-lite-image` (geração/refino de imagem) e `gemini-omni-1.2-flash` (animação de vídeo) |
| **Mídia & PDF Local** | Canvas 2D 2× Supersampling, `OffscreenCanvas` / Web Worker, Web Audio API procedural, **FFmpeg local (`ffmpeg-static`)** no servidor para MP4 H.264/AAC `+faststart`, `jsPDF`, `html2canvas` e `qrcode` |
| **Persistência** | Modo híbrido: **Supabase** (PostgreSQL + RLS + Storage) quando configurado em ambiente, com fallback resiliente em JSON local no servidor (`data/*.json`) e cache offline no navegador via **IndexedDB** (`offlineCatalogDb.ts` e `enhanceCacheDb.ts`) |

---

## 2. Catálogo Público, Busca, Mapa e Acessórios

### 8 Categorias de Estoque (`ListingsPage.tsx`)
- `/caminhoes` — Caminhões (cavalos mecânicos, tocos, trucks, bitrucks, 3/4)
- `/carretas` — Carretas e semirreboques
- `/implementos` — Implementos rodoviários e carrocerias
- `/onibus` — Ônibus rodoviários e urbanos
- `/utilitarios` — Utilitários e VUC
- `/maquinas` — Máquinas pesadas e linha amarela
- `/agricola` — Tratores e implementos agrícolas
- `/pecas` — Peças e **Acessórios para Caminhão**, incluindo catálogo inicial de 8 acessórios com exibição **"Valor a consultar"** (`preco_sob_consulta`): ar-condicionado de teto, capa de porca cromada, alarme automotivo pesado, rastreador GPS com bloqueio, antena Starlink (SpaceX), rádio PX, gerador de energia portátil e geladeira de caminhão.

### Recursos de Navegação e Decisão do Comprador
- **Home (`Home.tsx`)**: Hero full-bleed editável (`HeroCoverComposition`), barra de busca direta, vitrine por categorias, ofertas em destaque VIP, resumo de revendas parceiras, prévia institucional e slots AdSense/patrocinadores.
- **Página de Detalhes (`/caminhoes/:id` — `DetailModalOrPage.tsx`)**:
  - Galeria de alta nitidez com zoom/fullscreen (`ListingImageGallery` + `ListingImageLightbox`);
  - Selo automático **"Abaixo da FIPE"** e estimativa de referência (`fipeLookup.ts` + `GET /api/fipe/estimate`);
  - **Simulador de Financiamento** (`FinancingSimulatorModal.tsx` — tabelas Price/SAC, entrada e parcelas);
  - **Cotação de Seguro/Rastreador** (`InsuranceQuoteModal.tsx`) e **Solicitação de Laudo/Vistoria** (`VehicleInspectionModal.tsx`), registrando leads com consentimento obrigatório **LGPD** via `POST /api/partner-leads`;
  - **Comparador lado a lado** (`TruckCompareModal.tsx`) com consumo, ano, KM e valor;
  - **Ficha Técnica PDF** (`TruckDatasheetModal.tsx`) sem links externos para o concorrente;
  - **Chat interno sincronizado** entre abas (`browserPreviewSync.ts`) e contato direto por WhatsApp (registrado separadamente de lead fechado);
  - **Alerta de Queda de Preço** (`priceWatches` / `priceAlerts`) e **Busca Salva**.
- **Mapa Nacional (`/mapa` — `MapPage.tsx`)**: Distribuição dos anúncios pelos 27 estados brasileiros (`regionalStats.ts`).
- **Diretório de Revendas (`/parcerias/revendas` — `PartnerDirectoryPage.tsx`)**: Vitrine de lojas parceiras, selo de cadastro conferido e estoque filtrado por loja/vendedor.
- **Planos e Upgrade (`/planos` — `PlanosPage.tsx`)**: Exibição dos planos dinâmicos (`GET /api/plans`), comparativo de benefícios e geração local de payload PIX EMV/CRC16 + QR Code (ver seção de verdade operacional).

---

## 3. Calculadora de Frete com Mapa Google e Pedágio em Tempo Real

- **Rotas**: `/frete` e `/calculadora-frete` (`src/pages/FreightCalculatorPage.tsx` + `src/utils/freightCalculator.ts`).
- **Integração Real com Google Maps**:
  - Carregamento dinâmico de Google Maps JS + Places Autocomplete (`origem` e `destino` com endereços reais no Brasil);
  - Cálculo de rota real via **Google Routes API v2** com traçado no mapa interativo, distância real em km, duração estimada de viagem e **valor de pedágio em tempo real** calculado conforme o número de eixos do conjunto (2 a 9 eixos, considerando eixos suspensos no retorno vazio se configurado).
- **Inteligência Financeira do Frete**:
  - Perfis de caminhão configuráveis (3/4, Toco, Truck 6×2, Bitruck 8×2, Cavalo 4×2/6×2/6×4, Rodotrem/Bitrem 9 eixos);
  - Consumo médio de diesel (km/L), preço do litro do diesel, custos extras (alimentação, chapa, seguro/despesas), margem desejada e comparação entre valor cobrado vs. custo real por km rodado;
  - Cálculo automático de **consumo total em litros, gasto com diesel, gasto com pedágio, custo operacional total, lucro líquido estimado e tempo de percurso** (considerando paradas/jornada).

---

## 4. Publicação, Gestão de Anúncios e Qualidade de Foto

- **Publicar Anúncio (`/anunciar` — `PublishPage.tsx`)**:
  - Cadastro completo de veículos pesados e acessórios (suporte a `preco_sob_consulta`);
  - **Gerador de Descrição com IA** (`POST /api/gemini/description`);
  - **Extrator Inteligente de Texto e Anúncio do Facebook** (`FacebookAdExtractor.tsx` → `POST /api/gemini/extract-listing` e `POST /api/facebook/extract`) que transforma um texto solto ou post em ficha estruturada;
  - **Consulta FIPE automática** (`GET /api/fipe/estimate`);
  - **Editor de Desfoque de Placa** (`PhotoBlurEditor.tsx`) direto no navegador para ocultar placas antes de publicar;
  - **Compressor de Fotos em Lote** (`TruckPhotoCompressorModal.tsx`) para reduzir peso das imagens mantendo nitidez.
- **Meus Anúncios (`/painel/anuncios` — `PanelAnunciosPage.tsx`)**:
  - Controle de status em 1 clique (**Disponível**, **Em Negociação**, **Reservado**, **Vendido**);
  - Edição completa (`EditTruckModal.tsx`);
  - **Prévia de Qualidade da Foto de Capa** (`CoverPhotoQualityPreview.tsx`): analisa resolução, proporção e enquadramento da foto principal nos cards do catálogo antes e depois da publicação.

---

## 5. Estúdio de Criação: Laboratório IA de Fotos, Artes e Vídeo Comercial (Google Flow + FFmpeg)

O que normalmente se chama de **"ferramenta de criação"** reúne hoje **três módulos especializados** integrados no sistema:

### 5.1 Laboratório IA de Fotos & Artes Editoriais (`/painel/estudio-ia`)
- **Aliases ativos**: `/painel/estudio-ia`, `/laboratorio-ia`, `/painel/artes`, `/estudio-artes`, `/artes-reels`, `/animar-video` (`src/pages/PanelAiImageLabPage.tsx`).
- **3 Modos Operacionais**:
  1. **Realce Profissional (`enhance`)**: `AiEnhancePanel.tsx` + `colorBalanceAnalyzer.ts` + cache persistente em IndexedDB (`enhanceCacheDb.ts`), corrigindo luz, nitidez, balanço de branco e presença visual da foto real do caminhão sem deformar o veículo.
  2. **Foto Limpa de Estúdio IA (`clean-ai`)**: `StudioCleanPhotoPanel.tsx`, com análise visual do veículo (`POST /api/gemini/analyze-vehicle-image`) e refino/limpeza de cenário assistida por IA (`POST /api/gemini/refine-vehicle-art` e `POST /api/gemini/generate-image`).
  3. **Arte Editorial & Kit Criativo (`editorial`)**: `aiEditorialRenderer.ts` + `AiLabChatPanel.tsx` + motor `src/creative/` (enquadramento 1:1 Feed, 4:5 Retrato, 9:16 Stories/Reels, 16:9 WhatsApp, 4 identidades visuais minimalistas, tarja de preço, selo FIPE, WhatsApp e QR Code, além de Feirão 2×2 em grade).
- **Isolamento de Estoque**: No painel do vendedor, lista estritamente os veículos da própria conta.

### 5.2 Estúdio de Vídeo Comercial, Produção Google Flow & Montador FFmpeg (`/video-comercial` e `/comercial`)
- **Página**: `src/pages/CommercialVideoPage.tsx` + `src/components/GoogleFlowProductionPanel.tsx` + `src/utils/googleFlowCommercial.ts` + `src/utils/commercialAssemblerServer.ts`.
- **3 Abas de Produção**:
  1. **Assistir & Gravar MP4/WebM**: Player comercial com **2 roteiros completos** de 6 cenas (*Roteiro 01 · "Do Pátio ao Fechamento"* e *Roteiro 02 · "Pátio que Gira · Sem Atravessador"*), MP4s oficiais pré-renderizados em `16:9` e `9:16` Reels, kit pronto de divulgação em 5 canais (WhatsApp, Reels/TikTok, Meta Ads, YouTube e Stories) e geração de narração neural (`POST /api/gemini/commercial-voiceover` via `gemini-3.8-flash-lite-tts` com fallback de voz do navegador).
  2. **Personalizar Cenas & Voz**: Edição de texto, tempo, CTA, identidade visual da marca/revenda e trilha procedural sem direitos autorais.
  3. **Produção Google Flow (Cenas Reais + Montador FFmpeg)**:
     - 6 pacotes de cena alinhados 1:1 com o roteiro oficial, cada um com **imagem ingrediente real do repositório**, prompt cinematográfico pronto em português/inglês para o **Google Flow (Veo / Flow Studio)** e refinamento inteligente sob demanda via `POST /api/gemini/flow-scene-prompt` (`gemini-3.5-flash-lite` com fallback determinístico local);
     - Upload individual dos clipes reais gerados no Google Flow (`.mp4` / `.webm` / `.mov`) e gravação ou upload de **locução própria pelo microfone**;
     - **Montagem Master no Servidor (`POST /api/video/assemble-commercial`)**: executa **FFmpeg local** misturando os clipes reais enviados com cenas oficiais de fallback para qualquer cena pendente, aplica overlays de marca opcionais, normaliza a locução e faz *ducking* automático da trilha sonora, entregando um **MP4 H.264/AAC `+faststart` (`1280×720`)** pronto para WhatsApp, Instagram, YouTube e apresentações comerciais.

### 5.3 Pipeline Local de Vídeo Social & Exportação MP4 (`/admin/guia-video` e `/api/video/*`)
- `POST /api/video/finalize-mp4`: converte WebM do navegador para MP4 H.264 (`libx264`, `yuv420p`, 30fps CFR, AAC 128 kbps, `+faststart`).
- `POST /api/video/export-facebook`: redimensiona vídeos até 80 MB para `4:5` (`1080×1350`) ou `1:1` (`1080×1080`) com `crop` ou `pad` e inspeção via `ffprobe`.
- `POST /api/video/assemble-commercial`: montador master do comercial Google Flow + voz + trilha.
- `POST /api/gemini/animate-video` e `POST /api/gemini/direct-video-4k`: rotas opcionais via pool multi-conta Gemini (`videoAccountPool.ts`).

---

## 6. Central de Divulgação, Compartilhamento e Painel de Tráfego Pago

Acessível em **`/admin/divulgacao`** (catálogo completo + APIs oficiais + banner global) e **`/painel/divulgacao`** (modo isolado para o estoque próprio da revenda/vendedor), implementada em `src/pages/AdminDivulgacao.tsx` e `src/utils/multichannelServerHandler.ts` (23 rotas).

### As 7 Áreas do Workspace de Divulgação (`AdminDivulgacao.tsx`)
1. **Central Multicanal (`MultichannelDistributionHub.tsx`)**:
   - **23 posicionamentos mapeados** (`multichannelEngine.ts`): Facebook (Feed, Stories, Reels, Marketplace), Instagram (Feed, Stories, Reels), YouTube (Horizontal, Shorts), Google Ads (Search RSA, Display, Demand Gen, Performance Max), Classificados (Mercado Livre `MLB1743`, OLX, Webmotors), WhatsApp (Card Comercial, Conversa Direta, Status 9:16), TikTok, Kwai, Telegram e E-mail Comercial;
   - **Inspetor Dinâmico de Formato** com prévia ao vivo em Canvas 2×, copy adaptada ao limite de caracteres de cada rede, hashtags, CTA, link **UTM rastreável** e inspetor do payload oficial;
   - **Fila de Distribuição Auditável** (`preparando`, `aguardando_aprovacao`, `pronto_para_publicar`, `publicado`, `em_analise`, `reprovado`, `pausado`, `erro_integracao`) com fluxo **API Oficial** (OAuth Meta/Google/Mercado Livre com tokens criptografados em `AES-256-GCM`) ou **Fluxo Manual Assistido 1-a-1** (`ManualQueueRunner.tsx`);
   - **Atribuição de Canais & UTM (`ChannelAttributionPanel.tsx`)**: contabiliza visitas reais por origem (`POST /api/multichannel/attribution/visit` e `GET /api/multichannel/attribution/summary`).
2. **Painel de Tráfego Pago Inteligente (`PaidAdsIntelligencePanel.tsx`)**:
   - Planejamento e estruturação de campanhas para **Meta Ads (Facebook/Instagram)**, **Google Ads (Search/Display/PMax)**, **YouTube Ads** e **TikTok Ads** (`POST /api/gemini/paid-ads` + motor local `paidAdsIntelligence.ts`);
   - Orçamento diário/total, segmentação geográfica e de frotistas, criativos 1:1 e 9:16 em Canvas (`paidAdsCreativeCanvas.ts`), links UTM e **confirmação explícita obrigatória** antes de registrar campanha paga;
   - **Feeds Automotivos Meta AIA**: `GET /api/feeds/meta-aia.xml` e `GET /api/feeds/meta-aia.csv` gerados diretamente do estoque aprovado.
3. **WhatsApp & Disparos Segmentados**:
   - Templates de oferta, links limpos em lote, cartões individuais, `SmartShareModal.tsx` (cartão 2× Supersampling em `smartShareCardRenderer.ts`), envio via **WhatsApp Cloud API** (`POST /api/broadcast/send-whatsapp`) quando configurada ou disparo assistido via `wa.me`.
4. **E-mail Marketing & Newsletter**:
   - Geração de Newsletter HTML responsiva com veículos selecionados, destinatários da base ou Supabase (`GET /api/broadcast/recipients`), envio via **Resend API** (`POST /api/broadcast/send-email`) ou `mailto:` com CCO.
5. **Redes, Materiais, XML DMS & Telegram (`ExtraMassSharePanel.tsx` + `DealerXmlAndTelegramPanel.tsx`)**:
   - Exportação de pacotes sociais, CSV de catálogo/destinatários, LinkedIn B2B, X/Twitter, SMS, Cartão Open Graph e Vitrine QR;
   - **Importador/Sincronizador de Feeds XML de Revendas (DMS)** com preview, aplicação em lote, **agendador server-side** (`1h / 6h / 24h`) e **baixa automática de veículos vendidos** quando somem do XML;
   - **Integração com Bot do Telegram** (`POST /api/multichannel/accounts/telegram/configure`) para postagem direta em grupos/canais.
6. **Portal & Banner Global**:
   - Edição do banner promocional no topo do site (`GET/PUT /api/broadcast/banner`) e atualizações em lote de veículos (`POST /api/broadcast/bulk-update-trucks`).
7. **Histórico de Campanhas (`BroadcastHistoryPanel.tsx`)**:
   - Registro persistido de campanhas e canais acionados (`GET/POST/DELETE /api/broadcast/campaigns`).

> Documentação aprofundada dos 23 posicionamentos e fluxos da Central: [`CENTRAL-DE-DIVULGACAO.md`](./CENTRAL-DE-DIVULGACAO.md).

---

## 7. Publicidade, AdSense e Patrocinadores Diretos

- **Rota**: `/admin/publicidade` (`src/pages/AdminPublicidade.tsx` + `src/components/AdSenseSlotManager.tsx` + `src/utils/adSenseIntelligence.ts`).
- **Google AdSense**:
  - Configuração de Publisher ID (`ca-pub-...`), ativação global e gestão individual de slots por página (Home, Catálogo, Detalhes, Mapa, etc.);
  - Rota pública `GET /ads.txt` gerada dinamicamente com base na configuração salva (`GET/PUT /api/adsense/config`);
  - **Blindagem VIP**: anúncios e vitrines de contas VIP/Revenda Pro não exibem anúncios de concorrentes.
- **Patrocinadores Diretos**:
  - Cadastro de banners diretos próprios com contagem real de impressões e cliques via `POST /api/adsense/sponsors/:id/event`.

---

## 8. Central de PDFs (11 Geradores), Laudos, Contratos e Preenchimento via WhatsApp

- **Rota**: `/admin/pdfs` (`src/pages/AdminPdfsPage.tsx`, também acessível em fluxos do vendedor em `/painel` e `/caminhoes/:id`).
- **11 Geradores de Peças e Documentos Reunidos**:
  1. **Arte Oportunidade 3D (PNG / PDF)** — Peça comercial de alto impacto para WhatsApp/Feed;
  2. **Anúncio Visual Universal** — Layout limpo de divulgação com foto inteira, especificações e contato;
  3. **Ficha Técnica Mobile Navy / A4** (`TruckDatasheetModal.tsx` + `truckDatasheet.ts`) — Bento Grid sem corte na cabine, 12 especificações, QR Code do WhatsApp da loja e **zero links externos**;
  4. **Dossiê Visual / Laudo Comercial por IA** (`CommercialInspectionModal.tsx` + `commercialInspectionServerHandler.ts` — 7 rotas `/api/inspection-reports`) — Inspeção visual fotográfica estruturada com assistência Gemini, emissão de protocolo e exportação PDF;
  5. **Vitrine / Catálogo Executivo em Lote** — PDF multipágina com seleção de veículos publicados/filtrados e soma de frota;
  6. **Carta de Avaliação Bancária** (`/admin/carta-avaliacao` — `AdminCartaAvaliacao.tsx` + `bankValuation.ts`) — Minuta A4 institucional com protocolo, presets bancários (BB, Bradesco, Itaú, Santander, Sicredi, Sicoob, BNDES, Rodobens), vistoria de 7 sistemas, comparativo FIPE e valor de liquidação forçada;
  7. **Autorização de Divulgação e Intermediação** (`IntermediationAuthModal.tsx` + `intermediationAuthPdf.ts`) — Captação formal de veículo de terceiro com dados do proprietário, placa/chassi/RENAVAM, valor mínimo, comissão, prazo, exclusividade e versão digital ou em branco para impressão;
  8. **Recibo de Compra e Venda** (`SalesReceiptModal.tsx` + `salesReceipt.ts`) — Sinal/arras ou quitação total com valor por extenso;
  9. **Contrato Particular de Compra e Venda** (`SalesContractModal.tsx` + `salesContract.ts`) — 7 cláusulas formais para veículos pesados (Código Civil, ATPV-e, ANTT/RNTRC, multas, gravame e foro) com histórico local;
  10. **Proposta Comercial B2B para Revendas** (`/admin/proposta-revendas` — `AdminPropostaRevendas.tsx` + `dealerCommercialProposalPdf.ts` + `dealerDynamicProposalPdf.ts`) — PDF visual (2 págs) ou dossiê executivo (3 págs) com logo da revenda, desconto negociado, dias de implantação e tabela de planos;
  11. **Criador Editorial de PDFs com IA** (`POST /api/gemini/pdf-blueprint`) — Transforma um briefing em PDF A4 executivo ou Mobile minimalista.
- **Preenchimento Remoto de Documentos via Link no WhatsApp**:
  - Componente `DocumentWhatsappFillPanel.tsx` + página pública **`/preencher-documento/:token`** (`PublicDocumentFillPage.tsx`) + 6 rotas `/api/document-requests` (`documentFillServerHandler.ts`);
  - O vendedor/admin gera um link seguro, envia no WhatsApp do cliente/proprietário, o cliente preenche seus dados no celular e o documento retorna pronto na caixa de entrada para conferência e emissão final do PDF.

---

## 9. Painel do Comprador, Vendedor e Revenda (`/painel`)

- **Visão Geral (`/painel` — `PanelPage.tsx`)**: Abas `Início`, `Últimos Anúncios`, `Notificações` (alertas de preço e mensagens não lidas) e `Meu Perfil` (`UserProfilePanel.tsx` com upload de avatar e vinculação opcional de perfil Google OAuth).
- **Onboarding de Vendedor/Revenda (`SellerOnboardingForm.tsx`)**: Ativa perfil comercial, WhatsApp, loja e cidade/UF.
- **Atalhos Operacionais do Painel**:
  - `/painel/anuncios`: Gestão de estoque, edição, status, compressor de fotos e `CoverPhotoQualityPreview`;
  - `/painel/estudio-ia`: Laboratório IA de Fotos, Limpeza e Artes Editoriais;
  - `/painel/divulgacao`: Central Multicanal e Tráfego Pago isolada ao estoque do usuário;
  - `/painel/mensagens` (`PanelMensagensPage.tsx`): Chat comprador ↔ vendedor + **Fila de Leads de Parceiros LGPD** (`PartnerLeadsPanel.tsx` — financiamento, seguro/rastreador e laudo);
  - `/painel/favoritos` (`PanelFavoritosPage.tsx`): Veículos favoritados, buscas salvas e alertas de preço;
  - **Modais de Fechamento no Painel**: Recibo, Contrato, Ficha Técnica, Simulador de Financiamento, Extrator de Anúncio do Facebook, Importador Supabase e Limpeza de Cache Local (`BrowserCacheCleanupModal.tsx`).

---

## 10. Painel Administrativo White-Label (`/admin`)

Organizado em **4 grupos** em `src/utils/adminNavigation.ts` com modo opcional **"Ocultar rotas técnicas"** e checklist de prontidão comercial/White-Label (`AdminDashboard.tsx`):

| Grupo | Rotas Ativas | O que faz |
| :--- | :--- | :--- |
| **1. Operação Diária** | `/admin/pendentes`, `/admin/anuncios` | Fila de aprovação/reprovação em 1 clique, destaques VIP, reservas, vendidos, exclusões e ações em lote |
| **2. Vendas, Planos & Revenda** | `/admin/planos`, `/admin/proposta-revendas`, `/admin/revendas`, `/admin/usuarios` | Edição persistida de preços/cotas dos planos, liberação de selo VIP, proposta B2B PDF, verificação de lojas parceiras (nota: `/admin/revendas` compartilha `PartnerDirectoryPage.tsx`) e gestão de usuários/cargos/bloqueio |
| **3. Marketing, Docs & White-Label** | `/admin/publicidade`, `/admin/divulgacao`, `/admin/pdfs`, `/admin/carta-avaliacao`, `/admin/aparencia`, `/admin/seo` | AdSense + patrocinadores, Central 23 canais + Tráfego Pago + XML/Telegram, 11 geradores de PDF + preenchimento WhatsApp, Carta Bancária, Editor White-Label (`AdminAppearanceEditor`, `AdminTypographyStudio`, `AdminWhiteLabelKitCard`) e SEO/OpenGraph/Sitemap dinâmico |
| **4. Sistema, IA & Técnico** | `/admin/metricas`, `/admin/assistente`, `/admin/seguranca`, `/admin/desenvolvedor`, `/admin/guia-video` | Métricas reais de visualizações e cliques WhatsApp, Assistente IA Gemini (Chat + PDFs + Estúdio de Ícones SVG), Logs de auditoria e sessão, Painel Dev (Go-Live readiness, diagnóstico Gemini Pool, diagnóstico/pull Supabase) e Guia Técnico de Vídeo FFmpeg |

---

## 11. Backend Express (127 Rotas), Segurança, IA Gemini e Persistência

O servidor (`server.ts` + 5 módulos handlers em `src/utils/`) expõe **127 rotas HTTP**:

| Arquivo de Rotas | Quantidade | Principais Grupos |
| :--- | :---: | :--- |
| `server.ts` | **81** | Saúde (`/api/health`, `/api/system/readiness`), 24 endpoints Gemini + Pool multi-conta, 3 endpoints FFmpeg (`/api/video/*`), Autenticação & Perfil Google OAuth (`/api/auth/*`, `/api/profile/*`), SEO (`/api/seo/config`, `/robots.txt`, `/sitemap.xml`), Feeds Meta AIA (`/api/feeds/meta-aia.*`), FIPE (`/api/fipe/estimate`), CRUD de Anúncios (`/api/listings*`), Broadcast/E-mail/WhatsApp/Banner (`/api/broadcast/*`), AdSense/Patrocinadores (`/api/adsense/*`, `/ads.txt`), Aparência/Uploads (`/api/site-settings*`), Supabase (`/api/supabase/*`) e SPA/OG fallback |
| `src/utils/multichannelServerHandler.ts` | **23** | Estado multicanal, OAuth Meta/Google/Mercado Livre + callbacks, desconexão/teste/renovação, página Meta, config WhatsApp/Telegram, Fila de Distribuições, Campanhas Pagas, Webhooks, Feeds XML DMS + Agendador + Sync All, Atribuição UTM |
| `src/utils/adminPersistenceHandler.ts` | **7** | Listagem pública de parceiros e planos, edição de planos, gestão VIP, verificação de revendas e gestão administrativa de usuários |
| `src/utils/commercialInspectionServerHandler.ts` | **7** | CRUD, emissão de protocolo e assistência visual IA dos Dossiês/Laudos Comerciais (`/api/inspection-reports*`) |
| `src/utils/documentFillServerHandler.ts` | **6** | Criação, listagem, finalização, exclusão e preenchimento público por token (`/api/document-requests*`) |
| `src/utils/partnerLeadsServerHandler.ts` | **3** | Captação LGPD (`POST /api/partner-leads`), listagem isolada por revenda/admin (`GET`) e atualização de status (`PATCH`) |

### Segurança Implementada no Servidor
- **Autenticação & RBAC server-side**: Sessões assinadas com HMAC (`SESSION_SECRET` obrigatório em produção com ≥32 chars), cookies `HttpOnly`, revogação no logout (`authSessions.ts`), rate-limit de login (`authRateLimit.ts`) e validação de propriedade/papel em endpoints sensíveis (`requireAdmin`, `requireAuthenticatedUser`, `requireBroadcastUser`).
- **Proteção contra escalação de privilégio**: SQL do Supabase (`supabase/schema_profiles_rls.sql`) inclui trigger anti-auto-promoção para `admin` e políticas RLS.
- **Segredos isolados**: Nenhuma chave privada (`GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `WHATSAPP_CLOUD_ACCESS_TOKEN`, tokens OAuth) é enviada ao navegador. Tokens OAuth multicanal são criptografados com **AES-256-GCM** (`metaCrypto.ts`).

---

## 12. Matriz de Verdade Operacional (Real vs. Local/Assistido vs. Demonstrativo)

Esta tabela deixa explícito o que opera de forma autônoma hoje e o que depende de credenciais de produção ou ação manual assistida:

| Recurso | Estado Real Atual | Observação Honesta |
| :--- | :--- | :--- |
| **Catálogo, Busca, Filtros, Acessórios, Mapa, Chat, Favoritos** | **Funcional** | Persiste em Supabase quando configurado; caso contrário usa JSON local (`data/*.json`) + dados iniciais de demonstração. |
| **Calculadora de Frete + Pedágio Real (`/frete`)** | **Real via Google Maps** | Usa Google Maps JS, Places e Routes API v2 com `VITE_GOOGLE_MAPS_API_KEY` configurada no ambiente. |
| **Central de 11 PDFs, Laudos, Contratos, Recibos, Proposta B2B** | **Funcional 100% Local** | Geração real em PDF (`jsPDF` / Canvas / `html2canvas`) sem depender de serviço pago. Minutas têm caráter auxiliar e não substituem assessoria jurídica ou vistoria cautelar oficial. |
| **Preenchimento Remoto via WhatsApp (`/preencher-documento/:token`)** | **Funcional no Servidor** | Gera link real com token, recebe dados do cliente no backend e disponibiliza na caixa de entrada para gerar o PDF. |
| **Laboratório IA (`/painel/estudio-ia`) & Assistente IA** | **Real via Gemini / Fallback Local** | Funções de texto/visão/refino/narração usam `GEMINI_API_KEY` no backend (pool multi-conta); realce, enquadramento, artes Canvas e legendas base funcionam mesmo sem chave. |
| **Estúdio Comercial + Google Flow + Montador FFmpeg (`/video-comercial`)** | **Híbrido Real (Flow Manual + FFmpeg Local)** | O Google Flow não possui API pública: o sistema gera prompts refinados + imagens ingredientes para você gerar os clipes no Flow; após subir os clipes/voz, o **FFmpeg no servidor monta o MP4 H.264/AAC real** (validado em teste real: `1280×720`, 43s). |
| **Central Multicanal (23 Posicionamentos) & Tráfego Pago** | **Real sob OAuth/Credenciais + Fluxo Assistido** | Disparo automático em Meta/Instagram, WhatsApp Cloud, Google Ads, Mercado Livre, Telegram e Resend exige credenciais/OAuth de ambiente; sem elas, opera de forma honesta em **modo preparação / fila manual 1-a-1**, sem simular envio falso. |
| **Feeds XML DMS + Agendador + Baixa de Vendidos** | **Funcional Server-Side** | Lê feeds XML HTTP/HTTPS públicos da revenda, mostra prévia e sincroniza estoque/vendidos no servidor. |
| **Checkout PIX em `/planos`** | **Gerador EMV Local (Demonstrativo)** | Gera código Copia-e-Cola EMV/CRC16 e QR Code válidos visualmente, mas **não possui gateway bancário nem baixa/confirmação automática de pagamento**. |
| **Métricas, Cliques WhatsApp e Atribuição UTM** | **Contagem Transparente** | Visualização, visita UTM e clique no botão WhatsApp são métricas distintas de lead qualificado ou venda concluída. |

---

## 13. Variáveis de Ambiente, Scripts e Testes

### Variáveis Principais (`.env.example`)
- **Núcleo & Sessão**: `APP_URL`, `SESSION_SECRET` (≥32 chars em produção), `ALLOW_DEV_QUICK_LOGIN` (`false` em prod), `ALLOW_LOCAL_FALLBACK_IN_PROD` (`false` em prod)
- **Google Maps**: `VITE_GOOGLE_MAPS_API_KEY`
- **Gemini IA (Pool Multi-Conta)**: `GEMINI_API_KEY`, `GEMINI_API_KEY_2`, `GEMINI_API_KEYS`, `GEMINI_ACCOUNT_LABELS`
- **Supabase (Opcional)**: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_PROFILES_TABLE`, `SUPABASE_LISTINGS_TABLE`, `SUPABASE_IMAGES_TABLE`
- **Mensageria & Canais (Opcionais)**: `RESEND_API_KEY`, `BROADCAST_FROM_EMAIL`, `WHATSAPP_CLOUD_ACCESS_TOKEN`, `WHATSAPP_CLOUD_PHONE_NUMBER_ID`, `TELEGRAM_BOT_TOKEN`, `META_APP_ID`, `META_APP_SECRET`, `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_ADS_DEVELOPER_TOKEN`, `MERCADOLIVRE_APP_ID`, `MERCADOLIVRE_CLIENT_SECRET`, `MULTICHANNEL_ENCRYPTION_KEY`

### Scripts (`package.json`)
```bash
npm run dev              # Servidor full-stack (Express + Vite middleware) na porta 3000
npm run start            # Execução em produção (tsx server.ts)
npm run build            # Bundle de produção (vite build)
npm run build:clean      # Limpa caches e gera bundle limpo
npm run lint             # Verificação de tipos TypeScript (tsc --noEmit)
npm run test             # Suíte unitária oficial (src/utils/*.test.ts + src/creative/*.test.ts)
npm run test:gemini-pool # Testes do pool multi-conta Gemini
```

### Cobertura de Testes Automatizados
A suíte oficial `npm test` executa **641 testes unitários** (distribuídos em **117 arquivos** de `src/utils/*.test.ts` e `src/creative/*.test.ts`, dentro de um total de **122 arquivos `*.test.ts`** no repositório — os outros 5 arquivos somam **18 testes**). Em **13/12/2026**, **640/641** passam em `npm test` (1 pendência aberta em `staticWebpAudit.test.ts` referente às 5 imagens `.jpg` do Roteiro 02 ainda sem versão `.webp`) e **18/18** passam nos testes complementares. A suíte cobre segurança/RBAC/sessões/rate-limit, calculadora de frete e pedágio, produção Google Flow + roteiros comerciais, 11 geradores de PDF e preenchimento remoto, Dossiê Visual IA, motor multicanal 23 canais + feeds XML + tráfego pago + atribuição UTM, AdSense, FIPE, financiamento, leads LGPD, motor criativo/Feirão 2×2, otimização de fotos/capa, SEO/sitemap e pool Gemini.
