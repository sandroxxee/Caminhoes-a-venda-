# Coordenação de Agentes IA — Caminhões à Venda

**Criado em:** 26/11/2026  
**Repositório:** `sandroxxee/Caminhoes-a-venda-`  
**Branch:** `main`  
**Objetivo:** permitir que dois agentes de IA trabalhem no mesmo repositório sem editar os mesmos arquivos.

---

## 1. Regras de convivência

1. Cada arquivo tem **um único dono**. Somente o dono edita o arquivo.
2. O outro agente deve registrar um pedido na seção **Pedidos cruzados** ou abrir uma issue, sem alterar o arquivo.
3. O dono de `server.ts` controla o contrato das APIs. O outro agente não altera endpoints diretamente.
4. O dono de um arquivo-fonte também é dono do arquivo `*.test.ts` correspondente.
5. Antes de começar uma tarefa, o agente muda o status para `EM ANDAMENTO` neste arquivo.
6. Ao concluir, o agente registra arquivos alterados, testes executados e resultado.
7. Nenhum agente faz commit, push, deploy, migração real ou envio de campanha sem autorização explícita.
8. Nenhum agente usa `localStorage`, estado React ou mock como prova de operação real.
9. Se uma tarefa exigir um arquivo do outro agente, a tarefa fica `BLOQUEADA` até o pedido ser atendido.
10. O arquivo `COORDENACAO-AGENTES-IA.md` é editado apenas pelo operador humano ou pelo agente que estiver com a tarefa de coordenação.

---

## 2. Divisão de pastas

| Pasta/arquivo | Função | Dono |
|---|---|---|
| `server.ts` | Backend Express, APIs, autenticação, Gemini, Supabase, FFmpeg e SEO | **Perplexity** |
| `supabase/` | Schema e políticas RLS | **Perplexity** |
| `.env.example` | Contrato de variáveis de ambiente | **Perplexity** |
| `README.md` | Documentação oficial | **Perplexity** |
| `PROGRESSO-IMPLEMENTACAO-NEON.md` | Tracker oficial de correções | **Perplexity** |
| `src/services/authService.ts` | Cliente de autenticação | **Perplexity** |
| `src/services/supabaseSyncService.ts` | Sincronização com Supabase | **Perplexity** |
| `src/utils/authSessions.ts` | Registro e revogação de sessões | **Perplexity** |
| `src/utils/authRateLimit.ts` | Rate limit de login | **Perplexity** |
| `src/utils/accessControl.ts` | Regras de acesso e permissões | **Perplexity** |
| `src/utils/runtimeMode.ts` | Detecção de ambiente dev/produção | **Perplexity** |
| `src/App.tsx` | Rotas e guards visuais | **GitHub** |
| `src/context/AppContext.tsx` | Estado global e ações de negócio | **GitHub** |
| `src/pages/` | Páginas públicas, painel e admin | **GitHub** |
| `src/components/` | Componentes de UI, modais e criativos | **GitHub** |
| `src/data/mockData.ts` | Dados demonstrativos | **GitHub** |
| `src/types.ts` | Tipos compartilhados | **GitHub** |
| `src/creative/` | Renderizadores de feirão, vitrine e vídeo | **GitHub** |
| `src/utils/themes/` | Temas visuais do estúdio criativo | **GitHub** |
| Demais `src/utils/*.ts` | Utilitários de domínio, mídia, PDF, SEO e criativos | **GitHub** |
| `package.json`, `vite.config.ts`, `tsconfig.json` | Build e dependências | **Perplexity** |
| `index.html`, `metadata.json` | Entrada e metadados | **GitHub** |

---

## 3. Inventário por pasta e função dos arquivos

### 3.1 Raiz

| Arquivo | Função |
|---|---|
| `.env.example` | Lista as variáveis de ambiente esperadas pelo backend e integrações. |
| `.gitignore` | Exclui artefatos locais, dependências e segredos do Git. |
| `ANALISE-FUNCIONAL-E-MELHORIAS-COMERCIAIS.md` | Auditoria funcional e comercial, com riscos e prioridades. |
| `GOOGLE-AI-STUDIO-SYSTEM-INSTRUCTIONS.md` | Instruções de comportamento para agentes no AI Studio. |
| `PROGRESSO-IMPLEMENTACAO-NEON.md` | Tracker canônico A0–A11, com estado e evidências. |
| `PROMPT-MESTRE-EXECUCAO-NEON.md` | Plano de execução em etapas para o agente Neon. |
| `PROXIMAS-CORRECOES-IA.md` | Backlog P0/P1/P2 com critérios de aceite. |
| `README.md` | Documentação geral, rotas, stack, integrações e limitações. |
| `bun.lock` | Lockfile de dependências. |
| `index.html` | HTML de entrada da SPA. |
| `metadata.json` | Metadados do projeto. |
| `package.json` | Scripts e dependências Node. |
| `server.ts` | Servidor Express, APIs, autenticação, IA, mídia e SEO. |
| `tsconfig.json` | Configuração TypeScript. |
| `vite.config.ts` | Build, chunks e plugins Vite. |

### 3.2 `src/` raiz

| Arquivo | Função |
|---|---|
| `App.tsx` | Define rotas, lazy loading, guards e layout global. |
| `main.tsx` | Monta o React no DOM. |
| `index.css` | Estilos globais, Tailwind e classes de performance. |
| `types.ts` | Tipos de usuário, anúncio, loja, campanha, métricas e configurações. |

### 3.3 `src/context/`

| Arquivo | Função |
|---|---|
| `AppContext.tsx` | Estado global, persistência local, autenticação, anúncios, mensagens, campanhas e navegação. |

### 3.4 `src/data/`

| Arquivo | Função |
|---|---|
| `mockData.ts` | Dados iniciais demonstrativos de usuários, anúncios, lojas e configurações. |

### 3.5 `src/pages/`

| Arquivo | Função |
|---|---|
| `AdminAssistente.tsx` | Chat executivo e geração de imagens com Gemini. |
| `AdminCartaAvaliacao.tsx` | Laudos bancários, catálogo, recibos e contratos em PDF. |
| `AdminDashboard.tsx` | Hub do admin com KPIs e 16 módulos. |
| `AdminDesenvolvedor.tsx` | Checklist de produção, status de serviços e importador Supabase. |
| `AdminDivulgacao.tsx` | Central de Divulgação Multicanal, seletor de posicionamentos, banner global, newsletter e canais. |
| `AdminPendentes.tsx` | Fila de moderação de anúncios. |
| `AdminPublicidade.tsx` | AdSense, tráfego pago, UTMs e inspeção de slots. |
| `AdminToolsPages.tsx` | Anúncios, usuários, métricas, aparência e segurança. |
| `AdminVideoGuide.tsx` | Guia técnico de vídeo para redes sociais. |
| `DetailModalOrPage.tsx` | Página de detalhe do veículo, galeria, FIPE, WhatsApp e documentos. |
| `Home.tsx` | Hero, busca, categorias e destaques. |
| `InstitutionalPage.tsx` | Páginas sobre, ajuda, segurança, termos, privacidade e contato. |
| `ListingsPage.tsx` | Catálogo, filtros, busca, comparação e buscas salvas. |
| `LoginPage.tsx` | Login local/Supabase e redirecionamento. |
| `MapPage.tsx` | Mapa por regiões e UFs. |
| `PanelAnunciosPage.tsx` | Gestão de estoque da revenda. |
| `PanelCreativeStudioPage.tsx` | Estúdio de artes, status, feed, feirão e Reels. |
| `PanelFavoritosPage.tsx` | Lista de favoritos. |
| `PanelMensagensPage.tsx` | Chat por anúncio e respostas rápidas. |
| `PanelPage.tsx` | Dashboard do usuário, perfil, anúncios e documentos. |
| `PartnerDirectoryPage.tsx` | Diretório público de revendas. |
| `PlanosPage.tsx` | Planos, desconto anual e checkout PIX simulado. |
| `PublishPage.tsx` | Cadastro de anúncio, FIPE, fotos e extração de descrição. |
| `RegisterPage.tsx` | Cadastro de comprador, vendedor e revenda. |
| `VideoStudioPage.tsx` | Estúdio de vídeo local/IA e exportação social. |

### 3.6 `src/components/`

| Arquivo | Função |
|---|---|
| `AdSenseBannerSlot.tsx` | Renderiza um bloco AdSense individual. |
| `AdSenseSlotManager.tsx` | Configura e valida slots AdSense. |
| `AdvertisingCenterSection.tsx` | Central de publicidade e monetização. |
| `CategoryRow.tsx` | Barra de categorias com ícones 3D. |
| `EditTruckModal.tsx` | Edição completa de anúncio e status. |
| `ExtraMassSharePanel.tsx` | Canais extras de divulgação e QR Code. |
| `FacebookAdExtractor.tsx` | Extrai dados de anúncios do Facebook/WhatsApp/OLX. |
| `FacebookVideoExportPanel.tsx` | Exporta vídeos nos formatos do Facebook. |
| `FinancingSimulatorModal.tsx` | Simulação CDC, FINAME e consórcio. |
| `Footer.tsx` | Rodapé, links e consentimento de cookies. |
| `Header.tsx` | Cabeçalho, navegação e CTA por perfil. |
| `Icons3D.tsx` | Ícones 3D customizados. |
| `ListingImageGallery.tsx` | Galeria de imagens do anúncio. |
| `ListingImageLightbox.tsx` | Visualização fullscreen com zoom. |
| `Navbar.tsx` | Barra de navegação interna. |
| `OptimizedImage.tsx` | Imagem com lazy loading e observer compartilhado. |
| `PageSkeleton.tsx` | Skeletons de listagem, detalhe e rota. |
| `PaidAdsIntelligencePanel.tsx` | Estimativas e UTMs para mídia paga. |
| `PhotoBlurEditor.tsx` | Desfoque de placas, rostos e adesivos. |
| `PromoKitPanel.tsx` | Kit de divulgação com IA. |
| `SalesContractModal.tsx` | Contrato de compra e venda em PDF. |
| `SalesReceiptModal.tsx` | Recibo de compra e venda em PDF. |
| `SlotPreviewInspector.tsx` | Inspeção visual de slots de anúncio. |
| `SmartShareModal.tsx` | Compartilhamento com cartão e legenda. |
| `SupabaseProfileImporter.tsx` | Importa perfis e anúncios do Supabase. |
| `ToastContainer.tsx` | Notificações globais. |
| `TruckCard.tsx` | Card do veículo no catálogo. |
| `TruckCompareModal.tsx` | Comparação de até três veículos. |
| `TruckDatasheetModal.tsx` | Ficha técnica expandida. |
| `TruckOpenGraphCardGenerator.tsx` | Cartão Open Graph 1200x630. |

### 3.7 `src/components/creative/`

| Arquivo | Função |
|---|---|
| `CreativeFormatStrip.tsx` | Seleção de formatos 9:16, 1:1, 4:5 e 16:9. |
| `CreativeHeaderBar.tsx` | Cabeçalho do estúdio criativo. |
| `CreativeLegendasTab.tsx` | Geração de legendas. |
| `CreativeReelsTab.tsx` | Configuração e exportação de Reels. |
| `CreativeStageCanvas.tsx` | Canvas principal do estúdio. |
| `CreativeTextosTab.tsx` | Textos e copies da arte. |
| `CreativeTypes.tsx` | Tipos e seletores de identidade visual. |
| `CreativeVehicleStep.tsx` | Seleção e upload de veículo. |
| `CreativeVisualTab.tsx` | Ajustes visuais, logo, fonte e emblemas. |
| `FeiraoCarrosselPanel.tsx` | Feirão 2x2, carrossel e vídeo. |
| `SupremoVitrineShowcase.tsx` | Palco 3D premium. |
| `TruckVisibilityControls.tsx` | Brilho, contraste, saturação e nitidez. |
| `useCreativeStudioGestures.ts` | Arrastar, redimensionar e mover elementos. |

### 3.8 `src/services/`

| Arquivo | Função |
|---|---|
| `authService.ts` | Login, logout, sessão e chamadas de autenticação. |
| `broadcastService.ts` | Envio de campanhas por provedores. |
| `facebookExtractorService.ts` | Chamada de extração de anúncios. |
| `geminiService.ts` | Chamadas de texto e imagem ao Gemini. |
| `localDepthService.ts` | Profundidade/parallax local para imagens. |
| `supabaseSyncService.ts` | Sincronização de perfis e catálogo com Supabase. |

### 3.9 `src/creative/`

| Arquivo | Função |
|---|---|
| `creativeRegistry.ts` | Registro de temas e renderizadores. |
| `feiraoGridRenderer.ts` | Grade 2x2 do feirão. |
| `feiraoIntelligence.ts` | Economia, descontos e copies do feirão. |
| `feiraoVideoRenderer.ts` | Vídeo animado do feirão. |
| `index.ts` | Exportações públicas do módulo criativo. |
| `showroomVisualFx.ts` | Efeitos de showroom e iluminação. |
| `truckVisibilityEnhance.ts` | Realce de imagem do veículo. |

### 3.10 `src/utils/` — núcleo

| Arquivo | Função |
|---|---|
| `accessControl.ts` | Permissões por perfil e guards de rota. |
| `adminMetrics.ts` | Agrega views, cliques e ranking. |
| `authRateLimit.ts` | Limite de tentativas de login. |
| `authSessions.ts` | Sessões assinadas e revogação. |
| `runtimeMode.ts` | Detecta desenvolvimento, produção e modo demo. |
| `routePrefetch.ts` | Registro de chunks e prefetch. |
| `performanceUtils.ts` | Mapeamento de rotas e otimizações. |
| `memoryOptimization.ts` | Limites e escrita idle no storage. |
| `skeletonState.ts` | Estado de skeletons. |
| `sharedObserver.ts` | IntersectionObserver compartilhado. |
| `themeMode.ts` | Tema claro/escuro. |

### 3.11 `src/utils/` — domínio de veículos

| Arquivo | Função |
|---|---|
| `truckComparison.ts` | Comparação de veículos. |
| `truckDatasheet.ts` | Ficha técnica. |
| `truckEdit.ts` | Validação e consistência de edição. |
| `truckFinancing.ts` | Cálculos PRICE, SAC e consórcio. |
| `truckSpecIcons.ts` | Ícones de especificações. |
| `truckBrandEmblems.ts` | Emblemas vetoriais das montadoras. |
| `fipeLookup.ts` | Consulta e normalização FIPE. |
| `regionalStats.ts` | Estatísticas por região e UF. |
| `listingDescriptionParser.ts` | Extrai campos de descrições. |
| `facebookAdExtractor.ts` | Extrai dados de anúncios do Facebook. |
| `savedSearchAndChat.ts` | Buscas salvas, mensagens e leitura. |

### 3.12 `src/utils/` — documentos e comunicação

| Arquivo | Função |
|---|---|
| `pdfDocuments.ts` | Geração de PDFs comerciais. |
| `bankValuation.ts` | Carta de avaliação bancária. |
| `salesContract.ts` | Contrato de compra e venda. |
| `salesReceipt.ts` | Recibo de compra e venda. |
| `pixCheckout.ts` | Payload PIX e QR Code. |
| `promoKit.ts` | Kit de divulgação. |
| `smartShare.ts` | Legendas e compartilhamento. |
| `smartShareCardRenderer.ts` | Cartão visual de compartilhamento. |
| `openGraphCard.ts` | Cartão Open Graph. |
| `extraShareChannels.ts` | Telegram, LinkedIn, X, SMS e portais. |
| `massBroadcast.ts` | Listas e disparo em massa. |
| `broadcastEngine.ts` | Motor de campanhas e estados. |

### 3.13 `src/utils/` — SEO, anúncios e Supabase

| Arquivo | Função |
|---|---|
| `dynamicSeo.ts` | Metadados dinâmicos por rota e veículo. |
| `seoServerMeta.ts` | Metadados SEO no servidor. |
| `adSenseSlots.ts` | Validação de publisher e slots. |
| `adSenseLoader.ts` | Carregamento do script AdSense. |
| `adSenseIntelligence.ts` | Estimativas e inteligência de anúncios. |
| `paidAdsIntelligence.ts` | CPC, CPM e UTMs. |
| `supabaseCatalogCache.ts` | Cache do catálogo Supabase. |
| `supabaseProfileMapper.ts` | Mapeamento de perfis Supabase. |
| `supabaseTest.ts` | Testes de conexão Supabase. |

### 3.14 `src/utils/` — imagem, vídeo e criativos

| Arquivo | Função |
|---|---|
| `imageBlur.ts` | Desfoque de imagem. |
| `imageOptimization.ts` | Compressão e redimensionamento. |
| `lightboxGallery.ts` | Navegação da galeria. |
| `smartPhotoFraming.ts` | Enquadramento inteligente. |
| `canvasThemePrimitives.ts` | Primitivas de desenho no canvas. |
| `concessionariaVitrineRenderer.ts` | Vitrine de concessionária. |
| `socialCreativeStudio.ts` | Motor do estúdio criativo. |
| `socialVideoGuide.ts` | Especificações de vídeo social. |
| `localSmartEngine.ts` | Geração local de textos. |
| `localVideoEngines.ts` | Motores locais de vídeo. |
| `localVideoRenderer.ts` | Renderização de vídeo. |
| `videoAccountPool.ts` | Pool de contas Gemini. |
| `videoAnimation.ts` | Animações de vídeo. |
| `videoContainerFixer.ts` | Correção de container MP4. |
| `videoMemoryCache.ts` | Cache de vídeo em memória. |
| `facebookVideoExport.ts` | Exportação para Facebook. |

### 3.15 `src/utils/themes/`

| Arquivo | Função |
|---|---|
| `theme04VitrineClara.ts` | Tema editorial claro. |
| `theme3dPrimitives.ts` | Letras 3D, balões e efeitos. |
| `themeAnuncioOficial.ts` | Tema promocional com emblemas. |
| `themeSupremoConcessionaria.ts` | Tema dark navy e dourado. |

### 3.16 `supabase/`

| Arquivo | Função |
|---|---|
| `schema_profiles_rls.sql` | Schema de perfis e políticas RLS propostas. |

### 3.17 Testes

Cada arquivo `*.test.ts` testa o módulo de mesmo nome. Exemplos: `accessControl.test.ts`, `authSessions.test.ts`, `pixCheckout.test.ts`, `salesContract.test.ts`, `supabaseProfileMapper.test.ts`, `socialCreativeStudio.test.ts` e `videoContainerFixer.test.ts`. O dono do módulo é dono do teste correspondente.

---

## 4. Lista de correções e divisão de trabalho

### 4.1 Perplexity — backend, segurança e persistência

| ID | Correção | Arquivos exclusivos | Status | Critério de aceite |
|---|---|---|---|---|
| P-01 | Sessão multi-instância, logout atômico e revogação uniforme | `server.ts`, `src/utils/authSessions.ts`, `src/utils/authRateLimit.ts`, `src/services/authService.ts` | PENDENTE | Token revogado falha em qualquer réplica; logout só confirma após revogação; testes negativos passam. |
| P-02 | Matriz de autorização server-side por endpoint | `server.ts`, `src/utils/accessControl.ts`, testes de API | PENDENTE | Anônimo, papel errado, tenant cruzado e payload forjado recebem 401/403; fluxo permitido continua. |
| P-03 | Contrato de persistência Supabase/RLS e confirmação de gravação | `supabase/schema_profiles_rls.sql`, `src/services/supabaseSyncService.ts`, `.env.example` | PENDENTE | Criar, recarregar e ler em outra sessão; falha não parece sucesso; retry não duplica. |
| P-04 | Remover login demo e segredo aleatório de produção | `server.ts`, `src/utils/runtimeMode.ts`, `.env.example` | PENDENTE | Produção inicia como visitante; `SESSION_SECRET` obrigatório; demo só em DEV. |
| P-05 | Documentação fiel e tracker atualizado | `README.md`, `PROGRESSO-IMPLEMENTACAO-NEON.md` | PENDENTE | README separa pronto, parcial, demo e bloqueado; tracker tem evidência. |

### 4.2 Agente GitHub — UI, domínio e operação

| ID | Correção | Arquivos exclusivos | Status | Critério de aceite |
|---|---|---|---|---|
| G-01 | Vínculo conta → loja → anúncio | `src/context/AppContext.tsx`, `src/pages/RegisterPage.tsx`, `src/pages/PublishPage.tsx`, `src/components/EditTruckModal.tsx`, `src/types.ts` | PENDENTE | Revenda nova cria loja; anúncio recebe `revenda_id`; outra loja não edita. |
| G-02 | Separar `/admin/revendas` do diretório público | `src/App.tsx`, `src/pages/PartnerDirectoryPage.tsx`, novo `src/pages/AdminRevendasPage.tsx` | PENDENTE | Admin tem console próprio, protegido e com estados de erro/vazio. |
| G-03 | Completar moderação e admin | `src/pages/AdminPendentes.tsx`, `src/pages/AdminToolsPages.tsx`, `src/pages/AdminDashboard.tsx` | PENDENTE | Aprovar/reprovar persiste; motivo real; KPIs com fonte e semântica. |
| G-04 | CRM leve de leads | `src/pages/PanelMensagensPage.tsx`, `src/utils/savedSearchAndChat.ts`, `src/types.ts` | PENDENTE | Lead persiste, tem origem, etapa e responsável; clique não vira lead. |
| G-05 | Métricas confiáveis | `src/utils/adminMetrics.ts`, `src/pages/AdminDashboard.tsx`, `src/pages/DetailModalOrPage.tsx` | PENDENTE | Eventos deduplicados; clique, lead e venda têm definições distintas. |
| G-06 | Campanhas seguras | `src/pages/AdminDivulgacao.tsx`, `src/utils/broadcastEngine.ts`, `src/utils/massBroadcast.ts`, `src/services/broadcastService.ts` | PENDENTE | Pendente/reprovado/vendido/reservado nunca entram; opt-out funciona; sem credencial é manual. |
| G-07 | Busca salva sem promessa falsa | `src/utils/savedSearchAndChat.ts`, `src/pages/ListingsPage.tsx` | PENDENTE | Texto diz apenas “salva”; alerta só existe se houver canal real. |
| G-08 | PIX sem benefício indevido na UI | `src/pages/PlanosPage.tsx`, `src/utils/pixCheckout.ts` | PENDENTE | Simulação rotulada; botão não ativa destaque em produção. |
| G-09 | Acessibilidade e estados de erro | `src/pages/*`, `src/components/*` | PENDENTE | Foco, labels, ARIA, loading, vazio e erro nas telas alteradas. |

---

## 5. Dependências entre agentes

| Tarefa | Depende de | Motivo |
|---|---|---|
| G-01 | P-02, P-03 | O vínculo precisa de autorização e persistência no servidor. |
| G-02 | P-02 | O console admin precisa de guard server-side. |
| G-03 | P-02, P-03 | Moderação precisa gravar e autorizar no backend. |
| G-04 | P-03 | Leads precisam de fonte de verdade. |
| G-05 | G-04 | Métricas dependem dos eventos de lead. |
| G-06 | P-02, G-01 | Campanha precisa de elegibilidade e ownership. |
| G-08 | P-02 | Benefício não pode ser concedido pelo cliente. |

---

## 6. Pedidos cruzados

Use esta seção para solicitar mudança em arquivo do outro agente. Não edite o arquivo solicitado.

| Data | Solicitante | Arquivo | Mudança solicitada | Status |
|---|---|---|---|---|
| — | — | — | — | — |

---

## 7. Registro de execução

| Data | Agente | Tarefa | Arquivos | Testes | Resultado |
|---|---|---|---|---|---|
| 26/11/2026 | Perplexity | Criação deste arquivo | `COORDENACAO-AGENTES-IA.md` | Não aplicável | Inventário e divisão registrados. |

---

## 8. Próxima rodada sugerida

1. **Perplexity:** executar P-01 e P-02, sem tocar em `src/pages`, `src/components` ou `AppContext.tsx`.
2. **Agente GitHub:** executar G-01 e G-02, sem tocar em `server.ts`, `supabase/`, `authService.ts` ou `accessControl.ts`.
3. Cada agente atualiza apenas sua linha de status neste arquivo ao concluir.
4. O operador revisa os dois resultados antes de liberar G-03 em diante.
