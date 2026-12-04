# Caminhões à Venda

Plataforma web full-stack brasileira dedicada ao marketplace de veículos pesados — caminhões, carretas, implementos rodoviários, máquinas pesadas e peças — com catálogo público, painéis por perfil de acesso, geração de documentos comerciais em PDF, estúdio de vídeo local e com IA, extração de anúncios do Facebook, integração com Google Gemini (AI Studio) e sincronização com Supabase.

---

## Sumário

1. [Visão Geral e Stack Tecnológica](#visão-geral-e-stack-tecnológica)
2. [Sistema de Roteamento Dinâmico e Controle de Acesso (RBAC)](#sistema-de-roteamento-dinâmico-e-controle-de-acesso-rbac)
3. [Mapa Completo de Rotas](#mapa-completo-de-rotas)
4. [Funcionalidades Públicas e do Usuário](#funcionalidades-públicas-e-do-usuário)
5. [Painel Administrativo (`/admin/*`)](#painel-administrativo-admin)
6. [Estúdio de Artes, Status & Reels IA & Feirão (`/painel/artes`)](#estúdio-de-artes-status--reels-ia--feirão-painelartes)
7. [Central de Publicidade, Monetização AdSense & Tráfego Pago (`/admin/publicidade`)](#central-de-publicidade-monetização-adsense--tráfego-pago-adminpublicidade)
8. [Integração com AI Studio e Google Gemini (`@google/genai`)](#integração-com-ai-studio-e-google-gemini-googlegenai)
9. [Pipeline de Vídeo Local, FFmpeg e Exportação Facebook](#pipeline-de-vídeo-local-ffmpeg-e-exportação-facebook)
10. [Integração com Supabase e Autenticação Segura](#integração-com-supabase-e-autenticação-segura)
11. [Estilos de Design e Identidade Visual](#estilos-de-design-e-identidade-visual)
12. [Estrutura de Arquivos do Repositório](#estrutura-de-arquivos-do-repositório)
13. [Variáveis de Ambiente e Scripts](#variáveis-de-ambiente-e-scripts)
14. [Testes Automatizados](#testes-automatizados)

---

## Visão Geral e Stack Tecnológica

- **Frontend**: React 19, TypeScript, Vite 8 (`@vitejs/plugin-react`), Tailwind CSS v4 (`@tailwindcss/vite`).
- **Backend / Full-Stack**: Express (`server.ts`) servindo as rotas `/api/*` e montando o middleware do Vite em desenvolvimento (`tsx server.ts`) ou arquivos estáticos em produção (`dist/`).
- **Inteligência Artificial (AI Studio)**: SDK `@google/genai` executada exclusivamente no servidor (`server.ts`) usando variáveis de ambiente injetadas pelo AI Studio (`GEMINI_API_KEY`, pool multi-conta).
- **Banco de Dados & RLS**: `@supabase/supabase-js` com políticas de Row Level Security e proteção contra escalonamento de privilégios (`supabase/schema_profiles_rls.sql`).
- **Mídia & Documentos**:
  - `ffmpeg` e `ffprobe` no backend para finalização MP4 (`H.264 High`, `yuv420p`, `BT.709`, `30 fps CFR`, `AAC`, `+faststart`) e exportação otimizada para Facebook (`4:5` e `1:1`).
  - `jspdf` para geração de PDFs comerciais (Carta de Avaliação Bancária, Ficha de Anúncio, Catálogo Administrativo, Recibo de Compra e Venda e Contrato Formal).
  - `qrcode` e `canvas-confetti` para vitrines, QR Codes e fluxos de divulgação.
- **Ícones & Animação**: `lucide-react`, `motion` e stickers 3D customizados (`src/components/Icons3D.tsx`).

---

## Sistema de Roteamento Dinâmico e Controle de Acesso (RBAC)

O sistema de navegação é SPA com carregamento sob demanda (*code-splitting*), pré-carregamento inteligente e guarda de permissões por perfil:

### 1. Motor de Roteamento (`src/App.tsx` + `src/context/AppContext.tsx`)
- Gerenciamento de rota via `activeRoute` no `AppContext`, sincronizado com `window.history.pushState` e listener global `popstate` (botões Voltar/Avançar do navegador).
- Transições suaves envolvendo `React.startTransition` para evitar bloqueio da UI durante trocas de página.
- A página inicial (`Home`) é carregada de forma *eager* para First Paint imediato; os outros **26 componentes de página** (organizados em **24 chunks dinâmicos** em `routeLoaders`) são carregados sob demanda com `React.lazy` + `<Suspense fallback={<RouteLoadingSkeleton pathname={currentPath} />}>`, exibindo **Skeleton Loading** estrutural específico para listagem (`ListingsPageSkeleton`), detalhes (`DetailPageSkeleton`) ou transição padrão (`DefaultPageSkeleton`) no lugar do antigo spinner.
- `RouterContent` também renderiza o cabeçalho global (`Header`), o **Banner Promocional Global** (`globalBanner` nos temas `azul`, `verde` e `dourado`), a barra `<Navbar />` (exibida nas rotas internas com `currentPath !== '/'`), o `<Footer />` com banner de consentimento de cookies (`cv_cookie_consent`) e `<ToastContainer />`.

### 2. Registro Único de Chunks e Prefetch (`src/utils/routePrefetch.ts` & `src/utils/performanceUtils.ts`)
- `routeLoaders` centraliza os `import()` dinâmicos das **24 chaves de chunk** (`listings`, `detail`, `publish`, `video-studio`, `planos`, `map`, `partners`, `login`, `register`, `panel`, `panel-anuncios`, `panel-artes`, `panel-mensagens`, `panel-favoritos`, `admin`, `admin-pendentes`, `admin-assistente`, `admin-desenvolvedor`, `admin-divulgacao`, `admin-publicidade`, `admin-carta-avaliacao`, `admin-guia-video`, `admin-tools`, `institutional`), onde `admin-tools` agrupa os 5 sub-módulos administrativos (`AdminAnunciosPage`, `AdminUsuariosPage`, `AdminMetricasPage`, `AdminAparenciaPage`, `AdminSegurancaPage`).
- `resolveRoutePrefetchKey(route)` mapeia URLs (inclusive com query strings como `/caminhoes?categoria=implementos`) para a chave canônica do chunk.
- **Prefetch em 2 níveis**:
  - **Por intenção do usuário**: disparado no `onPointerEnter`, `onFocus` e ao chamar `navigate()` em botões, links de menu, `TruckCard`, `CategoryRow`, `AdminDashboard` e `Footer`.
  - **Em tempo ocioso (`scheduleIdleRoutePrefetch`)**: aquece os chunks mais acessados (`listings`, `detail`, `publish`) via `requestIdleCallback` após a renderização inicial.
- **Build otimizado (`vite.config.ts`)**: `manualChunks` separa `vendor-react`, `vendor-icons` (`lucide-react`) e `vendor-pdf` (`jspdf`).

### 3. Controle de Acesso por Perfil (`src/utils/accessControl.ts`)
- **5 modos de acesso (`AccessMode`)**: `visitante` (deslogado), `comprador`, `vendedor`, `revenda` e `admin`.
- `getRolePermissions(currentUser, userRole)` define dinamicamente visibilidade de menus no `Header`, CTA principal do cabeçalho e ações liberadas no painel.
- `checkRouteAccess(pathname, currentUser, userRole)` protege rotas privadas antes da renderização:
  - `/admin*`: exige perfil `admin`.
  - `/anunciar` e `/animar-video`: exige perfil `vendedor`, `revenda` ou `admin`.
  - `/painel/anuncios`: regra granular (`canAccessAdsManagementPanel`) exige usuário autenticado e ativo com perfil `revenda`, disparando redirecionamento automático para `/login?redirect=%2Fpainel%2Fanuncios&reason=...` (com `sanitizeInternalRedirect` contra *open redirect*).
  - `/painel*`: exige usuário autenticado.

---

## Mapa Completo de Rotas

### Rotas Públicas
| Rota | Componente / Chunk | Descrição |
| :--- | :--- | :--- |
| `/` | `Home` (eager) | Hero full-bleed, busca principal, barra de 8 categorias 3D, 4 anúncios em destaque, faixa de confiança e banner "Anuncie Grátis". |
| `/caminhoes`, `/carretas`, `/implementos`, `/maquinas`, `/pecas` | `ListingsPage` (`listings`) | Catálogo completo com busca indexada, `useDeferredValue`, todos os **27 estados (UFs)**, Ano Mín/Máx, Tração, Câmbio, faixa de preço, filtro por loja (`?revenda=...`), FIPE, verificados, gerenciador rápido de **Buscas Salvas** e **Comparador Lado a Lado** de até 3 veículos (`TruckCompareModal`). |
| `/caminhoes/:id` | `DetailPage` (`detail`) | Galeria com zoom fullscreen, ficha técnica, comparação FIPE, selos de status (`Reservado`, `Em Negociação`, `Vendido`), ações de `Editar Anúncio` e `Marcar Reservado` para o anunciante/admin, links sociais do anunciante, WhatsApp direto, chat, PDF da ficha técnica, Simulador de Financiamento, Cartão Open Graph e Kit Redes Sociais (IA). |
| `/mapa` | `MapPage` (`map`) | Mapa Interativo por **5 macro-regiões** (`Sul`, `Sudeste`, `Centro-Oeste`, `Nordeste`, `Norte`) e **27 UFs** (`regionalStats.ts`) com contagem, menor preço e preço médio sincronizados com filtros de categoria, busca textual e barra lateral de veículos. |
| `/parcerias/revendas` | `PartnerDirectoryPage` (`partners`) | Diretório de concessionárias e revendas com busca por nome/cidade, filtro por UF e tipo (`revenda`, `parceiro`, `concessionaria`), contagem de estoque, botão direto de WhatsApp e link para o estoque exclusivo da loja (`/caminhoes?revenda=...`). |
| `/planos` | `PlanosPage` (`planos`) | Planos de anúncio com alternância **Mensal / Anual (20% OFF)** e **Checkout Simulado via PIX** gerando QR Code real (`qrcode`) e código EMV BR Code copia-e-cola (`pixCheckout.ts`). |
| `/login` | `LoginPage` (`login`) | Login com suporte a credenciais server-side (`scrypt` / Supabase Auth), aviso de redirecionamento e alternador rápido de perfis de teste. |
| `/cadastro` | `RegisterPage` (`register`) | Cadastro público (`comprador`, `vendedor` ou `revenda` — bloqueia auto-cadastro `admin`) com vínculo de WhatsApp, Facebook, Instagram e site da empresa. |
| `/institucional/:sub` | `InstitutionalPage` (`institutional`) | Subpáginas `sobre`, `ajuda`, `seguranca`, `termos`, `privacidade` e `contato`. |

### Rotas de Usuário Autenticado (`/painel/*` e Criação)
| Rota | Perfil Mínimo | Componente / Chunk | Descrição |
| :--- | :--- | :--- | :--- |
| `/painel/artes` | Autenticado | `PanelCreativeStudioPage` (`panel-artes`) | **Estúdio de Artes, Status & Reels IA & Feirão**: Pôsteres de alta conversão em 4 formatos (Status 9:16, Instagram 1:1, Feed 4:5, WhatsApp 16:9) com 4 identidades visuais (`Concessionária Ouro`, `Supremo 2026`, `Anúncio Oficial` com emblema vetorial da marca, `Vitrine Editorial`), **Feirão do Dia & Carrossel (Grade 2×2)**, suporte a 1 ou até 8 fotos com reordenação por arrastar-e-soltar (*drag and drop*), palcos 3D com profundidade (*Parallax 2.5D*), caixas dedicadas para upload de Logo e ícones de marca, **instalação de fontes personalizadas (.ttf/.otf/.woff)**, efeitos 3D de letras, balões flutuantes 3D, redimensionamento/movimentação interativa de qualquer elemento no canvas por clique e arraste, gerador de roteiro/copy por IA local/Gemini e exportador de Reels em vídeo (Full HD 1080p 30fps) e Kit de 4 formatos. |
| `/anunciar` | `vendedor`, `revenda`, `admin` | `PublishPage` (`publish`) | Cadastro de anúncio com preenchimento automático pela descrição (instantâneo ou Gemini IA), extrator de anúncios do Facebook, **consulta à Tabela FIPE (`/api/fipe/estimate`)**, upload com compressão client-side e editor de desfoque de placa/adesivos (`PhotoBlurEditor`). |
| `/animar-video` | `vendedor`, `revenda`, `admin` | `VideoStudioPage` (`video-studio`) | Estúdio de geração de vídeo `16:9`, `9:16` ou ambos: 4 motores locais sem API (Canvas + MediaRecorder + FFmpeg MP4 H.264), integração opcional Gemini IA multi-conta, Exportador Facebook (`4:5` / `1:1`) e Pacote de Divulgação IA (`PromoKitPanel`). |
| `/painel` | Autenticado | `PanelPage` (`panel`) | Dashboard adaptado ao perfil com **notificações de mensagens não lidas**, gerenciador de **Buscas Salvas** (aplicar/excluir), **seção rápida "Meus Anúncios"** para `vendedor` e `admin` (edição via `EditTruckModal`, alternância `Reservado/Disponível` e `Vendido/Disponível`, exclusão), editor inline de perfil/redes sociais/empresa, emissão de Recibo PDF, Contrato PDF, Simulador de Financiamento e Extrator do Facebook. |
| `/painel/anuncios` | `revenda` (exclusivo) | `PanelAnunciosPage` (`panel-anuncios`) | Gestão completa do estoque da revenda (ativos, reservados, pendentes, vendidos), edição completa via `EditTruckModal`, alternância `Reservado/Disponível`, marcação de vendido, exclusão e emissão de Recibo PDF, Contrato PDF e Financiamento por veículo. |
| `/painel/mensagens` | Autenticado | `PanelMensagensPage` (`panel-mensagens`) | Chat interno por anúncio com filtro **"Apenas com conversas"**, contador de mensagens e não lidas por veículo, **marcação automática de leitura (`markConversationRead`)** e **respostas rápidas comerciais**. |
| `/painel/favoritos` | Autenticado | `PanelFavoritosPage` (`panel-favoritos`) | Lista de veículos favoritados pelo usuário. |

---

## Funcionalidades Públicas e do Usuário

- **Busca, Skeleton Loading & Performance (`src/components/PageSkeleton.tsx`, `src/utils/skeletonState.ts`, `src/utils/performanceUtils.ts`, `src/utils/memoryOptimization.ts`)**:
  - Índice de busca pré-computado (`buildTruckSearchIndex`), `useDeferredValue`, persistência em `localStorage` em tempo ocioso (`createIdleStorageWriter` com flush em `pagehide`/`visibilitychange`), limites de lista (`STORAGE_LIMITS`) e `OptimizedImage` com `IntersectionObserver` compartilhado (`src/utils/sharedObserver.ts`).
  - **Skeleton Loading estrutural (`PageSkeleton.tsx`)**: `TruckCardSkeleton`, `ListingsGridSkeleton`, `ListingsPageSkeleton`, `DetailPageSkeleton` e `RouteLoadingSkeleton` com animação *shimmer* em GPU (`transform: translate3d`), aplicados na troca de rotas dinâmicas (`<Suspense>`) e durante atualização de filtros diferidos/carregamento em `ListingsPage` e `DetailPage`.
  - **Otimização Mobile em Listagens (`src/index.css`, `TruckCard.tsx`, `PanelAnunciosPage.tsx`, `MapPage.tsx`)**: classes `.truck-card-perf` (`content-visibility: auto`, `contain-intrinsic-size: auto 360px`, `contain: layout style paint`, `will-change: transform`), `.truck-row-perf` (`content-visibility: auto`, `contain-intrinsic-size: auto 132px`, `will-change: transform`) e `.truck-card-media` (`will-change: transform`) para rolagem e transições fluidas em dispositivos móveis.
- **Privacidade em Fotos (`src/components/PhotoBlurEditor.tsx`, `src/utils/imageBlur.ts`)**:
  - Desfoque seletivo de placas, rostos e adesivos via Canvas antes da publicação, preservando opção de restaurar a foto original.
- **Extração de Anúncios (`src/utils/listingDescriptionParser.ts`, `src/components/FacebookAdExtractor.tsx`, `src/utils/facebookAdExtractor.ts`)**:
  - Preenchimento de 14 campos do formulário a partir de texto colado (WhatsApp/OLX/Facebook), lote de posts ou leitura de print de tela via Gemini Vision, com histórico de desfazer.
- **Documentos & Finanças**:
  - **Simulador de Financiamento (`FinancingSimulatorModal.tsx`, `src/utils/truckFinancing.ts`)**: cálculo PRICE e SAC para CDC Pesados, FINAME BNDES e Consórcio, além de resumo pronto para WhatsApp.
  - **Recibo de Compra e Venda PDF (`SalesReceiptModal.tsx`, `src/utils/salesReceipt.ts`)**: valor por extenso, validação CPF/CNPJ e download A4 via `jsPDF`.
  - **Contrato de Compra e Venda PDF (`SalesContractModal.tsx`, `src/utils/salesContract.ts`)**: cláusulas formais configuráveis, detalhamento de pagamento e geração PDF.
- **Compartilhamento Inteligente & Open Graph**:
  - `SmartShareModal.tsx` (`src/utils/smartShare.ts`, `src/utils/smartShareCardRenderer.ts`): gera cartão visual da foto + legenda otimizada por IA para WhatsApp, Facebook e Instagram.
  - `TruckOpenGraphCardGenerator.tsx` (`src/utils/openGraphCard.ts`): gera cartão `1200x630` e sincroniza `<meta property="og:*">` dinamicamente na página do veículo.

- **Edição Completa & Status de Negociação (`src/components/EditTruckModal.tsx`, `src/utils/truckEdit.ts`)**:
  - Edição de título, preço, preço FIPE, quilometragem, cidade/UF, WhatsApp, descrição e status/flags de negociação (`Disponível`, `Reservado`, `Em Negociação`, `Vendido`, `Abaixo da FIPE`, além de `Destaque` e `Verificado` para `admin`) com validação e consistência automática entre `status_negociacao`, `reservado` e `vendido`.
  - Selos visuais de `Reservado`, `Em Negociação` e `Vendido` integrados em `TruckCard.tsx`, `DetailPage`, `PanelAnunciosPage`, `PanelPage` e `AdminAnunciosPage`.
- **Comparador Lado a Lado (`src/components/TruckCompareModal.tsx`, `src/utils/truckComparison.ts`)**:
  - Seleção de até **3 veículos** diretamente nos cards de `ListingsPage` (`TruckCard.tsx`), com barra flutuante e tabela comparativa destacando menor preço, melhor desconto FIPE, menor KM, ano mais novo, tração, câmbio, motor e estimativa de consumo (`km/L`).
- **Buscas Salvas & Chat com Leitura Automática (`src/utils/savedSearchAndChat.ts`, `AppContext.tsx`)**:
  - Salvar, listar, aplicar diretamente aos filtros (`/caminhoes?...`) e excluir buscas (`removeSavedSearch`) tanto em `ListingsPage` quanto em `PanelPage`.
  - Contadores de mensagens totais e não lidas, marcação automática como lida (`markConversationRead`) ao abrir conversas e chips de respostas rápidas comerciais em `PanelMensagensPage`.
- **Planos Mensal/Anual & Checkout PIX (`PlanosPage.tsx`, `src/utils/pixCheckout.ts`)**:
  - Cálculo automático de desconto anual (`20% OFF`), geração de string EMV BR Code com CRC16-CCITT e renderização de QR Code PIX real via biblioteca `qrcode`.

---

## Painel Administrativo (`/admin/*`)

Todas as rotas administrativas exigem perfil `admin`. O hub principal (`src/pages/AdminDashboard.tsx`) apresenta 4 KPIs rápidos e acesso aos **16 módulos**:

| Rota | Componente | Funcionalidades |
| :--- | :--- | :--- |
| `/admin` | `AdminDashboard` | Visão geral de KPIs (pendentes, publicados, vendidos, revendas) e grade de ferramentas com ícones 3D. |
| `/admin/pendentes` | `AdminPendentes` | Fila de moderação para aprovar ou reprovar anúncios com motivo. |
| `/admin/anuncios` | `AdminToolsPages` (`AdminAnunciosPage`) | Gestão completa do catálogo: filtro por status/texto, **edição completa via `EditTruckModal`**, alternar **Reservado/Disponível**, Destaque, Verificado, Abaixo da FIPE, Aprovar, Reprovar, excluir, gerar Carta Bancária e exportar ficha PDF individual ou Catálogo PDF completo. |
| `/admin/publicidade` | `AdminPublicidade` | **Central de Publicidade & AdSense**: Gestão integrada de monetização com **Google AdSense** (5 slots visuais configuráveis, modo produção/simulação, controle de publisher `ca-pub-*` e respeito a cookies LGPD), catálogo de veículos com atalhos criativos, **Inteligência de Tráfego Pago** (`PaidAdsIntelligencePanel.tsx`: Meta Ads, Google Ads, YouTube Ads, TikTok Ads com estimativa de CPC/CPM e gerador de UTMs) e inspetor em tempo real de blocos de anúncios (`SlotPreviewInspector.tsx`). |
| `/admin/divulgacao` | `AdminDivulgacao` | **Central de Divulgação Multicanal**: Seletor multicanal de posicionamentos (Facebook Feed/Stories/Reels/Marketplace, Instagram Feed/Stories/Reels, YouTube Vídeo/Shorts, Google Ads Pesquisa/Display/Demand Gen/PMax, Classificados Mercado Livre MLB1743/OLX/Webmotors, WhatsApp Comercial/Chat/Status, TikTok, Kwai, Telegram e E-mail), painel de inspeção de formato dinâmico, área segura, cópias de trabalho com fotos originais em 2x supersampling, fila independente de distribuição, campanhas pagas com autorização explícita e histórico auditável. |
| `/admin/carta-avaliacao` | `AdminCartaAvaliacao` | **Carta de Avaliação Bancária & PDF** (`src/utils/bankValuation.ts`): emissão e histórico de laudos técnicos bancários (FIPE, valor de mercado, liquidação, vistoria, impressão A4 e PDF) + gerador de catálogo PDF, Recibo e Contrato. |
| `/admin/usuarios` | `AdminToolsPages` (`AdminUsuariosPage`) | Gestão de contas: troca de perfil (`comprador`, `vendedor`, `revenda`, `admin`) e ativação/bloqueio de usuários. |
| `/admin/revendas` | `PartnerDirectoryPage` | Visualização e acesso ao diretório de revendas parceiras. |
| `/admin/planos` | `PlanosPage` | Visualização dos planos e assinaturas. |
| `/admin/metricas` | `AdminToolsPages` (`AdminMetricasPage`) | Métricas consolidadas (`computePlatformMetrics`, `getTopPerformingTrucks`): views, cliques no WhatsApp e ranking de desempenho. |
| `/admin/assistente` | `AdminAssistente` | **Central IA Gemini**: aba de Chat Executivo e aba de **Estúdio Gerador de Imagens** (`16:9`, `4:3`, `1:1`, `9:16`). |
| `/painel/artes` | `PanelCreativeStudioPage` | Acesso ao Estúdio de Artes, Status 9:16, Feed 1:1 / 4:5, Banner 16:9, Feirão 2x2 e Reels Full HD. |
| `/animar-video` | `VideoStudioPage` | Acesso direto ao Estúdio de Vídeo IA (`16:9` / `9:16`) com exportação para Facebook e Pacote de Divulgação. |
| `/admin/guia-video` | `AdminVideoGuide` | Guia técnico interativo (`src/utils/socialVideoGuide.ts`) com especificações de FPS constante, H.264, zona segura e validador de vídeo para Facebook e WhatsApp. |
| `/admin/aparencia` | `AdminToolsPages` (`AdminAparenciaPage`) | Editor em tempo real de telefone, e-mail, slogan, subtítulo da marca e subtítulo do Hero da Home. |
| `/admin/seguranca` | `AdminToolsPages` (`AdminSegurancaPage`) | Log de auditoria (`auditLogs`) e ações do sistema com registro de usuário e timestamp. |
| `/admin/desenvolvedor` | `AdminDesenvolvedor` | **Checklist de Prontidão (Dev → Produção Go-Live)** (`/api/system/readiness`), links diretos para `/sitemap.xml` e `/robots.txt`, status dos serviços Express/Gemini/SEO/FFmpeg/FIPE e componente **`SupabaseProfileImporter`** para listar e importar perfis reais e seus anúncios do Supabase para testes. |

### Componentes Dedicados do Painel Administrativo, Modais e Criativos (`src/components/`)
Além das páginas em `src/pages/Admin*.tsx`, o ecossistema administrativo e operacional utiliza **30 componentes modulares**:
- **Layout, Navegação & Skeletons**: `Header`, `Navbar`, `Footer`, `ToastContainer`, `CategoryRow`, `Icons3D`, `OptimizedImage`, `PageSkeleton` (`TruckCardSkeleton`, `ListingsGridSkeleton`, `ListingsPageSkeleton`, `DetailPageSkeleton`, `RouteLoadingSkeleton`).
- **Catálogo, Detalhes, Edição & Comparação**: `TruckCard`, `EditTruckModal`, `TruckCompareModal`, `ListingImageGallery`, `ListingImageLightbox` (visualização fullscreen com zoom de alta resolução), `TruckDatasheetModal` (ficha técnica expandida com especificações de motor, tração, eixos e capacidade).
- **Publicidade & Monetização AdSense**: `AdSenseBannerSlot`, `AdSenseSlotManager`, `AdvertisingCenterSection`, `PaidAdsIntelligencePanel`, `SlotPreviewInspector`.
- **Estúdio Criativo & Feirão (`src/components/creative/`)**: `FeiraoCarrosselPanel` (grade 2x2, carrossel em lote e vídeo dinâmico de feirão), `SupremoVitrineShowcase` (palco 3D luxo e showroom executivo), `TruckVisibilityControls` (realce de iluminação, contraste e nitidez do veículo).
- **Administração & Integrações**: `ExtraMassSharePanel` (canais extras, vitrine QR Code e portais no `/admin/divulgacao`), `SupabaseProfileImporter` (importação de perfis e anúncios no `/admin/desenvolvedor`), `FacebookAdExtractor`.
- **Mídia, Vídeo & Compartilhamento**: `PhotoBlurEditor`, `FacebookVideoExportPanel`, `PromoKitPanel`, `SmartShareModal`, `TruckOpenGraphCardGenerator`.
- **Documentos & Finanças**: `FinancingSimulatorModal`, `SalesReceiptModal`, `SalesContractModal`.

---

## Estúdio de Artes, Status & Reels IA & Feirão (`/painel/artes`)

O **Estúdio de Artes, Status & Reels IA** (`src/pages/PanelCreativeStudioPage.tsx`, `src/creative/`, `src/utils/themes/`) é uma suíte criativa completa de alta conversão, projetada especificamente para o mercado de veículos pesados brasileiro. Ele unifica geração de peças gráficas estáticas, carrosséis em lote, grades de feirão e Reels/Stories animados em vídeo sem dependência de ferramentas externas:

### 1. Quatro Formatos Universais de Saída
- **Status / Stories (`9:16` - `1080×1920`)**: Otimizado para WhatsApp Status, Instagram Stories e TikTok, com zona segura calculada para não cobrir informações com avatares e barras nativas das redes.
- **Feed Quadrado (`1:1` - `1080×1080`)**: Padrão clássico para grade de publicações do Instagram e postagens no feed do Facebook.
- **Feed Vertical (`4:5` - `1080×1350`)**: Formato de máximo aproveitamento vertical na rolagem do feed móvel do Instagram e Facebook.
- **WhatsApp / Web Banner (`16:9` - `1920×1080`)**: Proporção horizontal ideal para transmissão em grupos de WhatsApp, banners de cabeçalho e apresentações para compradores.

### 2. Quatro Identidades Visuais Exclusivas
- **`Concessionária Ouro`** (`src/utils/themes/themeSupremoConcessionaria.ts`):
  - Fundo Dark Navy executivo com profundidade e degradê dourado acetinado.
  - Grade técnica com chips transparentes e tipografia de alto impacto.
  - Indicado para frotas de luxo, cavalos mecânicos novos e seminovos de concessionária.
- **`Supremo 2026`** (`src/components/creative/SupremoVitrineShowcase.tsx`):
  - Paleta Preto Absoluto e Dourado VIP com iluminação radial, spotlight central e anéis volumétricos.
  - Selos metálicos reflexivos e acabamento premium para veículos topo de linha.
- **`Anúncio Oficial`** (`src/utils/themes/themeAnuncioOficial.ts`):
  - Design promocional agressivo com **emblemas vetoriais autênticos da marca** (Mercedes-Benz, Scania, Volvo, Iveco, DAF, Volkswagen, etc.) renderizados via SVG de alta definição (`src/utils/truckBrandEmblems.ts`).
  - Ribbons 3D flutuantes, barras de valor em destaque contrastante, selos de garantia de vistoria e bandeira FIPE.
- **`Vitrine Editorial Clara`** (`src/utils/themes/theme04VitrineClara.ts`):
  - Fundo branco editorial cristalino com contraste cirúrgico WCAG AA, bordas elegantes e respiros generosos.
  - Ideal para impressão de cartazes de pátio, envio de fichas limpas para gerentes bancários e revendas que preferem estética minimalista.

### 3. Feirão do Dia & Carrossel em Lote (`src/creative/feiraoGridRenderer.ts`, `src/components/creative/FeiraoCarrosselPanel.tsx`)
- **Grade 2×2 de Alta Resolução (`renderFeiraoGrid2x2`)**: Renderiza em tela cheia um cartaz de feirão combinando até 4 veículos selecionados do estoque, com cabeçalho de impacto ("FEIRÃO DO DIA"), valores, anos e chamada direta para WhatsApp da concessionária.
- **Inteligência de Feirão (`src/creative/feiraoIntelligence.ts`)**: Calcula automaticamente a economia total combinada do feirão, descontos médios frente à Tabela FIPE e gera copies persuasivas focadas em escassez e oportunidade de renovação de frota.
- **Carrossel em Lote**: Gera sequências completas de imagens coordenadas (Capa de Feirão + Lâminas individuais de cada veículo + Card de encerramento com CTA) prontas para disparo em massa.
- **Vídeo de Feirão (`src/creative/feiraoVideoRenderer.ts`)**: Anima dinamicamente a grade e os veículos do feirão com transições de zoom, luzes pulsantes e badges de desconto para Reels e WhatsApp.

### 4. Palcos 3D Modulares & Modo Imagem Limpa
- **Alternância Instantânea**: Permite escolher entre o **Palco 3D** (com profundidade espacial, piso espelhado refletivo, sombras volumétricas de contato e iluminação de estúdio) e o **Modo Imagem Limpa** (veículo em foco total com o fundo original ou recorte limpo sem elementos artificiais de chão).
- **Realce de Iluminação e Nitidez (`src/creative/truckVisibilityEnhance.ts`, `TruckVisibilityControls.tsx`)**:
  - Ajustes de precisão em tempo real para Brilho (`brightness`), Contraste (`contrast`), Saturação (`saturate`) e Nitidez / Sharpness (`sharpenMatrix`), garantindo visibilidade mesmo em fotos escuras ou tiradas em pátio sob sol forte.

### 5. Caixas Dedicadas de Upload e Identidade Visual
- **Upload de Logo da Empresa**: Carregamento de logotipo PNG/SVG com controle de opacidade, escala e posicionamento automático no canto superior ou inferior da arte.
- **Upload e Seleção de Emblema da Marca**: Permite carregar o logo da montadora ou utilizar o seletor vetorial automático com as principais marcas do Brasil (`Mercedes-Benz`, `Scania`, `Volvo`, `Iveco`, `DAF`, `Volkswagen`, `Ford`).
- **Upload de PNG Limpo / Selo Personalizado**: Caixa dedicada para inserir adesivos próprios da revenda (ex.: "Único Dono", "Garantia 1 Ano", "Tanque Cheio", "Entrada Parcelada"), com recorte e arrasto livre.

### 6. Instalação Dinâmica de Fontes (.ttf / .otf / .woff)
- Sistema em tempo de execução que permite ao anunciante ou designer da revenda carregar arquivos de fonte locais (`.ttf`, `.otf`, `.woff`).
- A fonte é registrada dinamicamente via `FontFace API` no documento do navegador e disponibilizada imediatamente no contexto 2D do Canvas, permitindo tipografia personalizada na criação de cartazes e Reels.

### 7. Efeitos 3D de Letras e Balões Flutuantes (`src/utils/themes/theme3dPrimitives.ts`)
- **Tipografia 3D Volumétrica**: Letras com efeito chanfrado (*bevel*), extrusão em camadas simulada em Canvas, relevo metálico e sombras projetadas multicamadas (*drop shadows* e *ambient occlusion*).
- **Balões e Ribbons 3D Flutuantes**: Pílulas volumétricas com degradês esféricos para preços, taxas de financiamento e selos de oportunidade.

### 8. Controles Interativos no Canvas (Arrastar, Redimensionar e Centralizar)
- Manipulação direta sobre o Canvas: o usuário pode clicar em qualquer elemento (veículo, logo da revenda, logotipo da marca, adesivos ou balão de preço) para:
  - Arrastar livremente com posicionamento pixel-perfect;
  - Redimensionar proporcionalmente através de alças de controle;
  - Alinhar e centralizar no eixo horizontal/vertical em 1 clique.

### 9. Diretor de Reels & Vídeo Multi-Foto (1 a 8 Fotos)
- **Suporte Multi-Foto**: Seleção de 1 até 8 fotos reais da galeria do anúncio, com reordenação intuitiva por *drag-and-drop*.
- **Transições Cinematográficas**: Aplica movimentação suave estilo Ken Burns, *slow pan*, zoom gradual e efeito Parallax 2.5D com profundidade de camadas.
- **Exportação Rápida**: Renderização no navegador via `Canvas` + `MediaRecorder` com download direto de vídeo MP4 em **Full HD 1080p a 30fps**.
- **Download do Kit Completo**: Botão "Baixar Kit 4 Formatos" para gerar e exportar simultaneamente as 4 proporções em alta resolução para uma campanha multicanal unificada.

---

## Central de Publicidade, Monetização AdSense & Tráfego Pago (`/admin/publicidade`)

A **Central de Publicidade & AdSense** (`src/pages/AdminPublicidade.tsx`, `src/utils/adSenseSlots.ts`, `src/utils/adSenseLoader.ts`, `src/utils/adSenseIntelligence.ts`, `src/utils/paidAdsIntelligence.ts`) é o centro de comando de monetização e tração do portal:

### 1. Gerenciador de Slots Google AdSense (`src/components/AdSenseSlotManager.tsx`)
- Configuração visual e persistente de **5 posições estratégicas** de anúncios no portal:
  1. `banner_home_top`: Topo da Home (Abaixo da busca principal e acima dos destaques).
  2. `banner_catalogo_mid`: Meio do Catálogo (Entre a grade de ofertas em `/caminhoes`).
  3. `sidebar_detalhe`: Barra Lateral da Página de Detalhes (`/caminhoes/:id`).
  4. `footer_bottom`: Rodapé Global (Acima dos links institucionais).
  5. `in_feed_grid`: Entre Cards no Catálogo móvel e desktop.
- **Modo Produção vs. Modo Simulação**:
  - **Modo Simulação (Demo)**: Exibe mockups visuais realistas com dimensões exatas (`728×90`, `300×250`, `336×280`, `970×90`, responsivo), ideal para testes de layout e design sem necessidade de aprovação imediata do Google.
  - **Modo Produção**: Injeta assincronamente a biblioteca oficial do Google AdSense (`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js`) utilizando o Publisher ID validado do anunciante (`ca-pub-XXXXXXXXXXXXXXXX`).
- **Respeito à LGPD / Privacidade**: Integração com o consentimento de cookies da plataforma (`cv_cookie_consent`), bloqueando scripts de rastreamento caso o usuário não tenha aceito a política de privacidade.
- **Inspetor de Slots em Tempo Real (`src/components/SlotPreviewInspector.tsx`)**: Modal interativo que permite visualizar o comportamento responsivo e os tamanhos recomendados de cada posição de anúncio.

### 2. Inteligência de Tráfego Pago Multicanal (`src/components/PaidAdsIntelligencePanel.tsx`)
- **Planejador de Campanhas**:
  - Seleção de canais: **Meta Ads** (Feed/Stories no Facebook e Instagram), **Google Ads** (Rede de Pesquisa / Performance Max), **YouTube Ads** (In-Stream / Shorts) e **TikTok Ads**.
  - Definição de investimento diário e duração, calculando estimativas calibradas de alcance potencial, impressões e cliques com base no mercado brasileiro de pesados.
- **Gerador de Parâmetros UTM**:
  - Montagem automática de links rastreados com `utm_source`, `utm_medium`, `utm_campaign`, `utm_term` e `utm_content` específicos para cada veículo anunciado.
- **Gerador Multimodal de Textos e Roteiros por IA**:
  - Analisa os dados reais do caminhão (marca, modelo, tração, eixos, motor, FIPE, preço e localização) para produzir títulos de alto CTR, textos persuasivos de venda direta (*copywriting*), ganchos para os primeiros 3 segundos de vídeo e chamadas para ação (CTAs).

### 3. Central Oficial de Divulgação Multicanal & Meta Suite (`/admin/divulgacao`)
O sistema integra uma central de distribuição e contas conectadas de nível de produção (`src/components/MultichannelDistributionHub.tsx`, `src/utils/multichannelEngine.ts`, `src/utils/multichannelServerHandler.ts`, `src/utils/metaCrypto.ts`):
- **Fonte Única de Dados**: Seleciona veículos aprovados do estoque e adapta automaticamente fotos, título, ficha técnica, preço e links sem redigitação de informações.
- **23 Posicionamentos Independentes**: Módulos desacoplados para Facebook (Feed, Stories, Reels, Marketplace), Instagram (Feed, Stories, Reels), YouTube & Shorts, Google Ads (Search, Display, Demand Gen, Performance Max), Classificados (Mercado Livre MLB1743, OLX, Webmotors), WhatsApp (Card Comercial, Conversa Direta, Status Vertical) e canais adicionais (TikTok, Kwai, Telegram, E-mail Comercial). O `WhatsAppCommercialAdapter` respeita dinamicamente o `placementId` solicitado (`whatsapp_comercial`, `whatsapp_direto`, `whatsapp_status`).
- **Central Oficial de Integrações Meta**:
  - **Facebook Pages API**: Publicação nativa de fotos, vídeos e posts de feed em Páginas gerenciadas (`/{page_id}/photos`, `/{page_id}/feed`), com seletor dinâmico de página ativa (`select_page`).
  - **Instagram Graph API**: Publicação profissional em contêineres de mídia em 2 etapas (`POST /{ig_user_id}/media` -> `POST /{ig_user_id}/media_publish`).
  - **WhatsApp Business Cloud API**: Envio de mensagens comerciais e notificações autorizadas via endpoint oficial `/{phone_number_id}/messages`.
  - **Meta Ads (Marketing API v20.0)**: Gestão de campanhas patrocinadas com confirmação explícita do administrador.
- **Segurança de Tokens no Backend (AES-256-GCM)**: Tokens de longa duração (60 dias) e credenciais são criptografados com chave derivada SHA-256 e IV de 12 bytes em repouso no arquivo `data/multichannel-store.json`. O navegador cliente nunca tem acesso a credenciais brutas.
- **Validação e Renovação de Tokens**: Teste de conexão em tempo real (`test_connection`) com medição de latência na Graph API e renovação de tokens de 60 dias (`grant_type=fb_exchange_token`).
- **Fila de Tarefas & 8 Status Obrigatórios**: Preparando, Aguardando aprovação, Pronto para publicar, Publicado, Em análise, Reprovado, Pausado e Erro de integração, com controle estrito de duplicidade e retentativas seguras (máx. 3).
- **Publicação Manual Assistida**: Quando a conta oficial não possuir credenciais ou autorização externa ativa, a plataforma prepara o pacote completo (artes, títulos formatados, UTMs e JSON oficial) e registra confirmação do operador com identificador `ASSISTED-OPERADOR-...` sem simular chamadas de API inexistentes.

### 4. Captação de Leads de Parceiros com Consentimento LGPD (Financiamento, Seguro/Rastreador e Laudo)
Para gerar valor operacional para revendas, compradores e parceiros sem simular integração bancária ou de cobrança em ambiente de desenvolvimento:
- **Pré-Análise de Financiamento no Simulador (`src/components/FinancingSimulatorModal.tsx`)**: permite enviar os parâmetros da simulação (entrada, prazo, parcela estimada, PF/PJ, ANTT) para a fila de atendimento mediante marcação explícita de consentimento LGPD (desmarcada por padrão).
- **Cotação de Seguro, Proteção Veicular & Rastreador (`src/components/InsuranceQuoteModal.tsx`)**: acionada na página do anúncio (`/caminhoes/:id`), pré-preenche o veículo e coleta coberturas desejadas (Casco, Carga RCTR-C/RC-DC, Proteção Veicular, Rastreador), CEP de pernoite e perfil de operação com consentimento LGPD obrigatório.
- **Laudo Cautelar & Consulta de Procedência (`src/components/VehicleInspectionModal.tsx`)**: informa de forma transparente quando o anúncio não possui laudo externo anexado e permite solicitar consulta de histórico ou vistoria presencial com parceiro credenciado.
- **API Protegida & Isolamento entre Revendas (`src/utils/partnerLeads.ts`, `src/utils/partnerLeadsServerHandler.ts`, `src/services/partnerLeadsService.ts`)**:
  - `POST /api/partner-leads`: endpoint público com validação estrita, exigência de `lgpdConsent === true`, limite de taxa por IP (12 envios / 15 min) e derivação exclusiva no servidor de `truckTitle`, `truckPrice`, `truckOwnerId` e `revendaId` a partir do catálogo.
  - `GET /api/partner-leads` e `PATCH /api/partner-leads/:id`: protegidos por sessão autenticada (`vendedor`, `revenda`, `admin`) com isolamento por propriedade (`admin` vê todos; `vendedor`/`revenda` vê e atualiza somente leads dos próprios anúncios).
  - **Fila de Leads no Painel (`src/components/PartnerLeadsPanel.tsx` em `/painel/mensagens`)**: aba dedicada **Leads de Parceiros** ao lado do **Chat Interno**, com filtros por serviço/status, registro de data/hora do consentimento LGPD e anotações internas. Em ambiente local, os registros são persistidos no servidor em `data/partner-leads.json` (sem disparo automático para bancos, seguradoras ou gateways pagos).

### 5. Otimizações de Build, Conexão Preview e Sincronização de Chat
- **Build ultrarrápido com OXC (`vite.config.ts`)**: minificação em Rust (`minify: 'oxc'`) mantendo `sourcemap: false` e `manualChunks`, reduzindo o tempo de build de produção para ~1,8 s.
- **Conexão Servidor / Preview (`src/utils/serverPerformance.ts`, `server.ts`)**: `requestTimeout` ampliado para `180 s` (evitando quedas em chamadas longas de IA/FFmpeg), exclusão de streams `text/event-stream` da compressão dinâmica e compressão em DEV restrita a rotas `/api/`.
- **Cache SWR do Catálogo e Sincronização de Chat entre Abas (`src/context/AppContext.tsx`, `src/utils/browserPreviewSync.ts`)**: carga inicial aproveita o cache SWR do servidor e mensagens do chat interno sincronizam em tempo real entre abas/preview via `BroadcastChannel` com fallback `storage` e deduplicação por ID.

---

## Integração com AI Studio e Google Gemini (`@google/genai`)

Toda comunicação com a API do Gemini é feita exclusivamente no backend (`server.ts`), mantendo as chaves protegidas no servidor e declarando a capacidade `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API` em `metadata.json`. O cliente utiliza `GoogleGenAI` com header `User-Agent: aistudio-build` e as variáveis de ambiente configuradas em **Settings > Secrets** no AI Studio (além de respeitar `DISABLE_HMR` em `vite.config.ts`):

### Modelos Utilizados
- **Texto, Visão e JSON Estruturado**: `gemini-4-hydrogen`
- **Geração de Imagens**: `gemini-3.1-flash-lite-image` (padrão), `gemini-nano-banana-2.1` e `gemini-3-pro-image`
- **Geração de Vídeo (Interactions API)**: `gemini-omni-1.2-flash` (`ai.interactions.create` com `response_format.type = 'video'`, `720p`, `1080p` e `4k`)

### Endpoints de IA no Backend (`server.ts`) & Cliente (`src/services/geminiService.ts`)
- `POST /api/gemini/description`: gera descrição comercial para o veículo anunciado.
- `POST /api/gemini/extract-listing`: extrai JSON estruturado (`responseSchema`) de uma descrição colada (categoria, marca, modelo, anos, preço, KM, cidade, UF, carroceria, tração, câmbio, combustível, WhatsApp).
- `POST /api/facebook/extract`: extrai anúncios do Facebook nos modos `url` (com *allowlist* de domínios e proteção contra redirecionamentos), `text` (lote de até `MAX_FACEBOOK_BATCH_ADS` posts) e `screenshot` (leitura de print com Gemini Vision).
- `POST /api/gemini/assistant`: responde perguntas operacionais no Chat Executivo do Admin e gera textos de campanha.
- `POST /api/gemini/social-copy`: gerador multimodal (analisa foto anexada + especificações) para criar gancho, legenda curta para foto, legenda completa e hashtags para WhatsApp, Facebook e Instagram.
- `POST /api/gemini/promo-kit`: gera pacote completo simultâneo (Facebook + Instagram + WhatsApp) para acompanhar vídeos de anúncio.
- `POST /api/gemini/generate-image`: gera imagens automotivas/banners no Estúdio do Admin.
- **Pool Multi-Conta para Vídeo IA (`src/utils/videoAccountPool.ts`)**:
  - Carrega `GEMINI_API_KEY`, `GEMINI_API_KEY_2`, `GEMINI_API_KEYS` e `GEMINI_ACCOUNT_LABELS`.
  - Suporta estratégias `round-robin` e `failover` automático com *cooldown* em falhas de cota/autenticação/servidor, sem expor chaves no frontend:
    - `GET /api/gemini/video-accounts`
    - `POST /api/gemini/video-accounts/strategy`
    - `POST /api/gemini/video-accounts/reset-cooldowns`
    - `POST /api/gemini/animate-video`

---

## Pipeline de Vídeo Local, FFmpeg e Exportação Facebook

- **Renderização Local no Navegador (`src/utils/localVideoRenderer.ts`, `src/utils/localVideoEngines.ts`, `src/utils/videoMemoryCache.ts`)**:
  - 4 motores de animação sem custo de API (Parallax 3D, etc.), *color grades* (`showroom`, etc.), trilhas sonoras sintetizadas, overlays editoriais (`cinema`, `strip`, `minimal`) e correção de cabeçalho WebM (`src/utils/videoContainerFixer.ts`).
- **Finalização MP4 Universal (`POST /api/video/finalize-mp4`)**:
  - Converte o vídeo gravado para MP4 via `ffmpeg` com `libx264`, `yuv420p`, perfil `high` level `4.2`, cores `bt709`, `30 fps CFR`, GOP fechado (`-g 60 -sc_threshold 0`), áudio `aac 128k 44.1kHz stereo` e `-movflags +faststart`.
- **Exportador Dedicado para Facebook (`POST /api/video/export-facebook`, `src/components/FacebookVideoExportPanel.tsx`, `src/utils/facebookVideoExport.ts`)**:
  - Redimensiona automaticamente para **Feed Vertical `4:5` (`1080x1350`)** ou **Feed Quadrado `1:1` (`1080x1080`)**, aplica bitrate calibrado (`5.5 / 5.0 Mbps`), embute metadados (`mp42`, `title`, `comment`, `rotate=0`) e valida o arquivo final via `ffprobe`.

---

## Integração com Supabase e Autenticação Segura

- **Autenticação Local Server-Side + Supabase (`server.ts`, `src/services/authService.ts`)**:
  - `POST /api/auth/register`: valida payload (`validateRegistrationPayload`), bloqueia cargo `admin`, cria hash `scrypt` + salt aleatório, cria usuário no Supabase Auth (quando `SUPABASE_SERVICE_ROLE_KEY` configurada) e faz upsert na tabela de perfis.
  - `POST /api/auth/login`: verifica credenciais locais ou autentica via `supabase.auth.signInWithPassword`, emitindo token assinado com **HMAC-SHA256** mantido apenas em memória no cliente (`authTokenRef`, nunca em `localStorage`). Limita a cinco tentativas por combinação de IP/e-mail em 15 minutos; em excesso responde `429` com `Retry-After`. O contador é em memória por processo, não compartilhado entre réplicas e zerado ao reiniciar; para escala horizontal, substituir por armazenamento compartilhado. O Express não confia em cabeçalhos de proxy por padrão, então confirme a identificação do IP na topologia de produção antes de depender desse limite.
  - `PUT /api/profile/me`: exige Bearer token válido e bloqueia alteração de cargo para `admin`.
- **Importação & Sincronização Híbrida (`src/services/supabaseSyncService.ts`, `src/utils/supabaseProfileMapper.ts`, `src/components/SupabaseProfileImporter.tsx`, `server.ts`)**:
  - `GET /api/supabase/status`, `GET /api/supabase/profiles`, `POST /api/supabase/pull-profile` e `GET /api/supabase/schema-sql`.
  - Endpoints híbridos de catálogo (`GET /api/listings` e `POST /api/listings/sync`), prontos para alternar automaticamente do catálogo local de desenvolvimento para o PostgreSQL/Supabase quando as credenciais forem ligadas.
  - Consulta FIPE Pesados (`GET /api/fipe/estimate` + `src/utils/fipeLookup.ts`) com cache TTL e estimativa calibrada de fallback no cadastro (`PublishPage`) e edição (`EditTruckModal`).
  - Auto-detecção segura de tabelas (com validação contra SQL injection em `isValidSqlIdentifier`) e bloqueio de URLs privadas/inseguras (`validateSupabaseUrl`).
- **Schema SQL Completo e Políticas RLS (`supabase/schema_profiles_rls.sql`)**:
  - Tabelas `public.profiles`, `public.anuncios`, `public.anuncio_imagens`, `public.favoritos`, `public.buscas_salvas` e `public.mensagens`, com índices de busca, validações de URL (`http`/`https`), trigger `trg_prevent_profile_role_escalation`, visão pública `public.public_seller_profiles` e políticas RLS por tabela.

---

## Estilos de Design e Identidade Visual

Definidos principalmente em `index.html`, `src/index.css`, `src/utils/themeMode.ts` e nos componentes de layout:

- **Tema Duplo (Fundo Branco Padrão + Navy Escuro Alternável)**:
  - **Fundo Branco (`light`, padrão inicial)**: fundo base `#ffffff` (`--app-bg`), superfícies secundárias `#f8fafc` (`--app-bg-alt`) e cards brancos com bordas `border-slate-200`, texto principal `#0f172a` (`--app-text`) e acentos de alto contraste WCAG AA (`#1d4ed8` / `#1877f2` azul, `#047857` / `emerald-700` verde e `#d97706` / `amber-600` âmbar).
  - **Navy Escuro (`dark`, alternável em 1 clique no `Header` via `[data-testid="theme-toggle-btn"]`)**: classe `.dark` no `<html>` ativada por `@custom-variant dark (&:where(.dark, .dark *));`, fundo `#040a18`, cartões `#09132b` / `#0b162f` / `#060f24`, bordas `border-blue-500/25` a `border-blue-500/35`, ouro `#facc15` e ciano `#38bdf8`.
  - Persistência instantânea em `localStorage` (`cv_theme_mode`) com script inline anti-FOUC em `index.html` e utilitário puro `src/utils/themeMode.ts` (com testes unitários).
  - Palcos de mídia/impressão preservados em contraste nativo: player de vídeo/preview OG (`bg-[#040916]` / `bg-black`), editor de desfoque (`bg-slate-900`) e folha A4 de Carta Bancária (`.print-sheet` em `bg-white text-slate-900`).
- **Layout Widescreen Edge-to-Edge (`.site-container`)**:
  - Container global `.site-container` (`width: 100%; max-width: 1920px; margin-inline: auto;` com respiro lateral fluido de `0.75rem` no mobile até `3rem` em `2xl`) aproveitando todas as bordas da tela em monitores widescreen sem overflow horizontal.
  - Grades adaptativas em até 4 colunas no catálogo e vitrines (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4`).
- **Tipografia (`index.html` + `src/index.css`)**:
  - **Títulos / Display**: `'Outfit'` (com itálico em `font-display italic font-black` no logo, Hero e cabeçalhos de seção) e `text-wrap: balance`.
  - **Corpo / UI**: `'Plus Jakarta Sans'` com `tabular-nums` em preços, quilometragens e contadores.
  - Classes `.text-crisp` (sem sombra no tema claro, sombra sutil no escuro) e `.text-crisp-hero` para nitidez de textos sobre fotos e degradês.
- **Superfícies Limpas, Ícones sem Moldura & Micro-interações GPU-Composited (`src/index.css`)**:
  - `.nav-glass-dock`, `.cat-glass-tray` e `.icon-3d-stage` operam em modo **sem moldura** (*borderless* / fundo transparente), mantendo os ícones 3D (`Icons3D.tsx`) em WebP transparente (`128px`) flutuando diretamente sobre o layout e os botões sem bordas externas.
  - Botões com animações a 60fps: `.btn-modern-cta` (brilho metálico sem deslocamento), `.btn-modern-nav` (barra inferior luminosa azul ou dourada sem borda de caixa), `.btn-modern-cat` (spotlight radial e linha laser sem moldura), `.btn-modern-pill`, `.btn-modern-icon` e `.btn-modern-link`.
  - Hero *full-bleed* sem molduras ou linhas divisórias horizontais, barra de busca limpa e `.banner-slant` (`clip-path` inclinado no banner "Anuncie Grátis", responsivo abaixo de `1024px`).
- **Otimização de Renderização & Impressão**:
  - `.cv-auto` (`content-visibility: auto`), `.truck-card-perf` (`content-visibility: auto`, `contain-intrinsic-size: auto 360px`, `contain: layout style paint`, `will-change: transform`), `.truck-row-perf` (`content-visibility: auto`, `contain-intrinsic-size: auto 132px`, `will-change: transform`), `.truck-card-media` (`will-change: transform`) e `.skeleton-shimmer` adaptável aos temas Claro/Escuro (varredura horizontal GPU-composited).
  - Regras `@media (prefers-reduced-motion: reduce)` e `@media print` (oculta `header`, `nav`, `footer` e elementos `.no-print`, formatando `.print-sheet` para folha A4).
- **SEO Dinâmico & Metadados (`index.html`, `metadata.json`, `src/utils/seoServerMeta.ts`, `server.ts`)**:
  - Tags OpenGraph (`og:*`), Twitter Card (`summary_large_image`), JSON-LD `Schema.org/WebSite` com `SearchAction` e preload da imagem hero WebP.
  - Rotas server-side `GET /robots.txt`, `GET /sitemap.xml` (com todas as ofertas aprovadas) e injeção dinâmica de OpenGraph por veículo em produção ao acessar `/caminhoes/:id`.

---

## Estrutura de Arquivos do Repositório

```text
├── server.ts                         # Servidor Express + Vite middleware + rotas /api/*
├── index.html                        # HTML base, fontes Google, SEO/OG, JSON-LD e preload
├── metadata.json                     # Metadados do aplicativo no AI Studio
├── package.json                      # Dependências e scripts (dev, start, build, lint)
├── vite.config.ts                    # Configuração Vite, Tailwind plugin e manualChunks
├── .env.example                      # Modelo de variáveis de ambiente
├── supabase/
│   └── schema_profiles_rls.sql       # Schema SQL de profiles, trigger anti-admin, view pública e RLS
└── src/
    ├── App.tsx                       # Roteador dinâmico SPA, Banner Global e guarda de acesso RBAC
    ├── main.tsx                      # Entry point React
    ├── index.css                     # Tailwind CSS v4 + design tokens + efeitos 60fps + print CSS
    ├── types.ts                      # Interfaces TypeScript (TruckItem, UserProfile, AdSenseConfig, etc.)
    ├── context/
    │   └── AppContext.tsx            # Estado global, persistência idle, autenticação e auditoria
    ├── data/
    │   └── mockData.ts               # Catálogo inicial, usuários demo, parceiros e planos
    ├── creative/                     # Motor do Feirão 2x2, Carrossel, Vídeo de Feirão e Visibilidade
    │   ├── creativeRegistry.ts       # Registro dos temas visuais e configurações de renderização
    │   ├── feiraoGridRenderer.ts     # Renderizador de grade 2x2 em alta definição
    │   ├── feiraoIntelligence.ts     # Cálculo de economia, descontos médios e chamadas persuasivas
    │   ├── feiraoVideoRenderer.ts    # Motor de animação e exportação de vídeo MP4 para feirão
    │   ├── showroomVisualFx.ts       # Efeitos de showroom executivo e iluminação de estúdio
    │   └── truckVisibilityEnhance.ts # Ajuste de brilho, contraste, saturação e nitidez do caminhão
    ├── services/
    │   ├── authService.ts            # Cliente /api/auth/* e /api/profile/me
    │   ├── facebookExtractorService.ts # Cliente /api/facebook/extract
    │   ├── geminiService.ts          # Cliente /api/gemini/*
    │   ├── multichannelService.ts    # Cliente /api/multichannel/*
    │   ├── partnerLeadsService.ts    # Cliente /api/partner-leads (LGPD)
    │   └── supabaseSyncService.ts    # Cliente /api/supabase/*
    ├── components/                   # 51 componentes reutilizáveis (Header, Navbar, Footer, PageSkeleton, TruckCard, EditTruckModal, TruckCompareModal, ListingImageGallery, ListingImageLightbox, TruckDatasheetModal, FinancingSimulatorModal, InsuranceQuoteModal, VehicleInspectionModal, PartnerLeadsPanel, MultichannelDistributionHub, AdSenseSlotManager, PaidAdsIntelligencePanel, ExtraMassSharePanel, SupabaseProfileImporter, Icons3D, etc.)
    │   └── creative/                 # Componentes dedicados ao Estúdio Criativo (FeiraoCarrosselPanel, SupremoVitrineShowcase, TruckVisibilityControls)
    ├── pages/                        # 24 arquivos de páginas/módulos (Home, Listings, DetailModalOrPage, Publish, VideoStudio, PanelCreativeStudioPage, AdminDivulgacao, AdminPublicidade, Panel*, Admin*)
    └── utils/                        # 94 módulos utilitários/handlers + 91 suítes *.test.ts (incl. partnerLeads, browserPreviewSync, serverPerformance, multichannelEngine, etc.)
        └── themes/                   # Temas visuais e primitivas 3D (themeAnuncioOficial, themeSupremoConcessionaria, theme04VitrineClara, theme3dPrimitives)
```

---

## Variáveis de Ambiente e Scripts

### Variáveis de Ambiente (`.env.example`)
- `GEMINI_API_KEY`: chave principal da API Gemini (Conta #1).
- `GEMINI_API_KEY_2`, `GEMINI_API_KEYS`, `GEMINI_ACCOUNT_LABELS`: chaves adicionais e rótulos amigáveis para o pool multi-conta de geração de vídeo.
- `APP_URL`: URL pública da aplicação.
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`: credenciais server-side do Supabase (opcionais: `SUPABASE_PROFILES_TABLE`, `SUPABASE_LISTINGS_TABLE`, `SUPABASE_IMAGES_TABLE`).
- `SESSION_SECRET`: segredo estável para assinatura HMAC dos tokens de sessão; obrigatório em produção e deve ter pelo menos 32 caracteres. Nunca o exponha no cliente ou no repositório.

### Scripts (`package.json`)
- `npm run dev` — inicia o servidor full-stack de desenvolvimento na porta `3000` (`tsx server.ts`).
- `npm run build` — gera o bundle de produção com `vite build` (minificação `oxc`).
- `npm run build:clean` — limpa caches locais (`dist`, `.vite`, `.cache`) e gera o bundle limpo.
- `npm run start` — executa o servidor em produção (`node server.ts`).
- `npm run lint` — executa checagem de tipos TypeScript (`tsc --noEmit`).
- `npm run test` — executa a suíte de testes unitários (`tsx --test src/utils/*.test.ts src/creative/*.test.ts`).
- `npm run test:gemini-pool` — executa testes de pool multi-conta Gemini.

---

## Testes Automatizados

A lógica de negócio em `src/utils/` e `src/creative/` possui **91 arquivos `*.test.ts`** executados via `node:test` e `node:assert/strict`. Os testes cobrem regras selecionadas, mas não representam cobertura de 100%, nem substituem testes E2E ou validação com serviços reais:
- **Leads de Parceiros & LGPD**: Validação de consentimento obrigatório, sanitização, protocolos, transições de status e isolamento entre revendas (`partnerLeads.test.ts`).
- **Conexão Preview, Performance & Multicanal**: Sincronização cross-tab do chat (`browserPreviewSync.test.ts`), timeouts/compressão HTTP (`serverPerformance.test.ts`), motor multicanal com 23 posicionamentos (`multichannelEngine.test.ts`), fila/feeds XML/atribuição de canais.
- **Estúdio Criativo, Feirão & Renderização**: Grade 2x2 do Feirão (`feiraoGridRenderer.test.ts`), realce de visibilidade do caminhão (`truckVisibilityEnhance.test.ts`), gerador de artes sociais em 4 formatos (`socialCreativeStudio.test.ts`), primitivas de temas no canvas (`canvasThemePrimitives.test.ts`).
- **Publicidade & Tráfego Pago**: Slots e posições AdSense (`adSenseSlots.test.ts`), inteligência AdSense (`adSenseIntelligence.test.ts`), planejador de tráfego pago multi-canal (`paidAdsIntelligence.test.ts`).
- **Segurança, Roteamento & RBAC**: Controle de acesso por permissão (`accessControl.test.ts`), limitador de tentativas de login (`authRateLimit.test.ts`), sessões revogáveis (`authSessions.test.ts`), runtime mode (`runtimeMode.test.ts`), integridade de mapeamento Supabase (`supabaseProfileMapper.test.ts`), cache de catálogo (`supabaseCatalogCache.test.ts`).
- **Finanças, Documentos & Mercado**: Estimativa e consulta FIPE (`fipeLookup.test.ts`), financiamento Price/SAC (`truckFinancing.test.ts`), carta de avaliação bancária (`bankValuation.test.ts`), contrato formal e recibo de compra e venda (`salesContract.test.ts`, `salesReceipt.test.ts`), checkout PIX EMV CRC16 em modo demonstrativo (`pixCheckout.test.ts`).
- **Mídia, Vídeo & IA**: Exportação Facebook (`facebookVideoExport.test.ts`), motores locais de vídeo (`localVideoEngines.test.ts`, `localVideoRenderer.test.ts`), animação de vídeo (`videoAnimation.test.ts`), pool multi-conta Gemini (`videoAccountPool.test.ts`), correção de container WebM (`videoContainerFixer.test.ts`), cache de vídeo em memória (`videoMemoryCache.test.ts`), extrator de Facebook (`facebookAdExtractor.test.ts`), parser de anúncios (`listingDescriptionParser.test.ts`), desfoque de placa (`imageBlur.test.ts`), kit promocional IA (`promoKit.test.ts`), guia de vídeo social (`socialVideoGuide.test.ts`).
- **SEO, Performance & Navegação**: SEO dinâmico e sitemap (`seoServerMeta.test.ts`, `dynamicSeo.test.ts`), cartões Open Graph (`openGraphCard.test.ts`), skeleton states (`skeletonState.test.ts`), otimização de imagem e memória (`imageOptimization.test.ts`, `memoryOptimization.test.ts`), prefetch e rotas (`performanceUtils.test.ts`), tema claro/escuro (`themeMode.test.ts`), busca e chat com marcação de leitura (`savedSearchAndChat.test.ts`).
- **Catálogo & Comparação**: Edição de anúncio e status de negociação (`truckEdit.test.ts`), comparador de veículos e consumo (`truckComparison.test.ts`), ficha técnica detalhada (`truckDatasheet.test.ts`), galeria lightbox (`lightboxGallery.test.ts`), estatísticas regionais dos 27 estados (`regionalStats.test.ts`), transmissão em massa e canais extras (`broadcastEngine.test.ts`, `massBroadcast.test.ts`, `extraShareChannels.test.ts`), métricas da plataforma (`adminMetrics.test.ts`).

Para executar a suíte de testes:

```bash
npm run test
```
