# Auditoria Técnica Completa: Estúdio de Vídeo IA (`16:9` / `9:16`) & Estúdio de Artes, Status & Reels IA

> **Status Atual no Repositório (Verificado em 13/12/2026)**
> Este documento preserva a referência técnica detalhada dos motores de vídeo/artes originais. Na arquitetura atual em operação no repositório, a criação visual e audiovisual foi consolidada em **3 pilares ativos**:
> 1. **Laboratório IA de Fotos & Artes Editoriais (`/painel/estudio-ia` — `PanelAiImageLabPage.tsx`)**: unifica os aliases `/laboratorio-ia`, `/painel/artes`, `/estudio-artes`, `/artes-reels` e `/animar-video` em 3 modos (`enhance` com `AiEnhancePanel` + `colorBalanceAnalyzer` + cache IndexedDB, `clean-ai` com `StudioCleanPhotoPanel` e `editorial` com `aiEditorialRenderer` + `AiLabChatPanel` + motor `src/creative/`). Complementado pela **Prévia de Qualidade de Capa** (`CoverPhotoQualityPreview.tsx`) em `/painel/anuncios`.
> 2. **Estúdio de Vídeo Comercial + Produção Google Flow + Montador FFmpeg (`/video-comercial` e `/comercial` — `CommercialVideoPage.tsx` + `GoogleFlowProductionPanel.tsx`)**: conta agora com **2 roteiros completos** — **Roteiro 01** (*Do Pátio ao Fechamento*, institucional) e **Roteiro 02** (*Pátio que Gira · Sem Atravessador*, foco em revendas e divulgação multicanal), cada um com 6 cenas, MP4s oficiais pré-renderizados (`16:9` e `9:16` Reels), narração `gemini-3.8-flash-lite-tts`, kit de divulgação em 5 canais (WhatsApp, Reels/TikTok, Meta Ads, YouTube, Stories), 6 pacotes Google Flow com imagens ingredientes reais + refinamento via `POST /api/gemini/flow-scene-prompt` (`gemini-3.5-flash-lite`), upload de clipes reais + locução própria e montagem master local via **FFmpeg** (`POST /api/video/assemble-commercial`, MP4 H.264/AAC `+faststart`).
> 3. **Endpoints Locais de Vídeo FFmpeg (`/admin/guia-video` — `AdminGuiaVideoPage.tsx`)**: `POST /api/video/finalize-mp4`, `POST /api/video/export-facebook` (`4:5` e `1:1`) e `POST /api/video/assemble-commercial`.
>
> **Pendências verificadas neste módulo em 13/12/2026:**
> - `CommercialVideoPage.tsx:772` chama `navigate('/entrar')` ao solicitar login na aba Google Flow, mas a rota real em `src/App.tsx` é `/login`.
> - As 5 novas imagens `.jpg` do Roteiro 02 (`src/assets/images/roteiro2_*.jpg`) ainda não têm contrapartes `.webp` otimizadas, fazendo `src/utils/staticWebpAudit.test.ts` falhar (`40 !== 35`).
>
> **Nota histórica original**: As seções abaixo mantêm o registro técnico dos algoritmos Canvas 2D, Web Audio, WebM EBML e motores criativos `src/creative/` que serviram de base para a evolução atual.

---

## Sumário

1. [Visão Geral Comparativa dos Dois Estúdios](#1-visão-geral-comparativa-dos-dois-estúdios)
2. [Parte I — Estúdio de Vídeo IA (`/animar-video`)](#2-parte-i--estúdio-de-vídeo-ia-animar-video)
   - [2.1 Arquitetura e Mapa de Arquivos](#21-arquitetura-e-mapa-de-arquivos)
   - [2.2 Os 4 Motores Locais sem API (`localVideoEngines.ts`)](#22-os-4-motores-locais-sem-api-localvideoenginests)
   - [2.3 Motor de Arte Comercial com Foto Estável (`commercialAdVideoRenderer.ts`)](#23-motor-de-arte-comercial-com-foto-estável-commercialadvideorendererts)
   - [2.4 Pipeline de Renderização MP4 H.264 / WebM (`localVideoRenderer.ts` & `videoFrameCompositor.ts`)](#24-pipeline-de-renderização-mp4-h264--webm-localvideorendererts--videoframecompositorts)
   - [2.5 Síntese de Áudio Procedural via Web Audio API (`buildSoundtrackSchedule`)](#25-síntese-de-áudio-procedural-via-web-audio-api-buildsoundtrackschedule)
   - [2.6 Correção de Container WebM EBML (`videoContainerFixer.ts`)](#26-correção-de-container-webm-ebml-videocontainerfixerts)
   - [2.7 Exportador Facebook 4:5 e 1:1 (`facebookVideoExport.ts`) & Guia Técnico (`socialVideoGuide.ts`)](#27-exportador-facebook-45-e-11-facebookvideoexportts--guia-técnico-socialvideoguidets)
   - [2.8 Integração Gemini / Veo Opcional & Pool Multi-Conta (`videoAccountPool.ts`)](#28-integração-gemini--veo-opcional--pool-multi-conta-videoaccountpoolts)
   - [2.9 Pacote Promocional IA (`promoKit.ts` & `PromoKitPanel.tsx`)](#29-pacote-promocional-ia-promokitts--promokitpaneltsx)
3. [Parte II — Estúdio de Artes, Status & Reels IA (`/painel/artes`)](#3-parte-ii--estúdio-de-artes-status--reels-ia-painelartes)
   - [3.1 Arquitetura e Mapa de Arquivos](#31-arquitetura-e-mapa-de-arquivos)
   - [3.2 Kit de 4 Formatos no Mesmo Padrão Visual (`CREATIVE_FORMATS` & `SOCIAL_EXPORT_PRESETS`)](#32-kit-de-4-formatos-no-mesmo-padrão-visual-creative_formats--social_export_presets)
   - [3.3 As 4 Identidades Visuais Minimalist Premium (`minimalistLayoutEngine.ts` & `minimalistPremiumRenderer.ts`)](#33-as-4-identidades-visuais-minimalist-premium-minimalistlayoutenginets--minimalistpremiumrendererts)
   - [3.4 Motor Unificado de Processamento Visual (`unifiedArtEngine.ts`, `truckVisibilityEnhance.ts`, `showroomVisualFx.ts`)](#34-motor-unificado-de-processamento-visual-unifiedartenginets-truckvisibilityenhancets-showroomvisualfxts)
   - [3.5 Palco Interativo Canvas 2D, Hit-Testing e Gestos (`useCreativeStudioGestures.ts`)](#35-palco-interativo-canvas-2d-hit-testing-e-gestos-usecreativestudiogesturests)
   - [3.6 Diretor de Reels Animado 30fps (`exportAnimatedReelsVideo`) & Profundidade 2.5D (`localDepthService.ts`)](#36-diretor-de-reels-animado-30fps-exportanimatedreelsvideo--profundidade-25d-localdepthservicets)
   - [3.7 Feirão do Dia & Carrossel em Grade 2×2 (`feiraoGridRenderer.ts`, `feiraoVideoRenderer.ts`, `feiraoIntelligence.ts`)](#37-feirão-do-dia--carrossel-em-grade-22-feiraogridrendererts-feiraovideorendererts-feiraointelligencets)
   - [3.8 Gerador de Copy, Roteiro e Legendas (Motor Local + Gemini Opcional)](#38-gerador-de-copy-roteiro-e-legendas-motor-local--gemini-opcional)
   - [3.9 Máquina de Estados do Estúdio (`creativeStudioStore.ts`)](#39-máquina-de-estados-do-estúdio-creativestudiostorets)
4. [Diagnóstico Crítico: Lições Aprendidas e Como Construir a Versão 2.0](#4-diagnóstico-crítico-lições-aprendidas-e-como-construir-a-versão-20)

---

## 1. Visão Geral Comparativa dos Dois Estúdios

| Dimensão | Estúdio de Vídeo IA (`/animar-video`) | Estúdio de Artes, Status & Reels IA (`/painel/artes`) |
| :--- | :--- | :--- |
| **Foco Principal** | Geração de vídeo comercial (`9:16`, `16:9`, `1:1`, `4:5`) a partir de 1 a 5 fotos do caminhão, com trilha sonora sintetizada e exportação MP4/WebM. | Suíte completa multi-formato: Pôsteres PNG 2× Retina nos 4 formatos (`9:16`, `1:1`, `4:5`, `16:9`), Reels animado, Feirão 2×2 (4 caminhões) e legendas multicanal. |
| **Dependência de API** | **Zero** no modo local (Canvas 2D + Web Audio + MediaRecorder + FFmpeg endpoint opcional). Possui integração opcional com Gemini/Veo no backend. | **Zero** na renderização visual/vídeo e copy padrão (`buildLocalCreativeCaptions`). Possui endpoint `/api/ai/creative-studio` opcional via Gemini para reescrita criativa. |
| **Resoluções Nativas** | `1080×1920` (9:16), `1920×1080` (16:9), `1080×1080` (1:1), `1080×1350` (4:5 Facebook). Modo rápido `720p`. | `1080×1920` (Status/Reels 9:16), `1080×1080` (Feed 1:1), `1080×1350` (Feed 4:5), `1200×675` (WhatsApp 16:9), `1200×627` (LinkedIn). Exportação PNG em 2× (`2160×3840`, etc.). |
| **Áudio** | Sintetizador procedural Web Audio API (`MediaStreamAudioDestinationNode`) mixado ao stream do Canvas. | Vídeo silencioso focado em impacto visual para Status/Reels ou pronto para áudio nativo do Instagram/TikTok. |

---

## 2. Parte I — Estúdio de Vídeo IA (`/animar-video`)

### 2.1 Arquitetura e Mapa de Arquivos

- **Página Principal**:
  - `src/pages/VideoStudioPage.tsx`: Interface do estúdio de vídeo, seleção de fotos do estoque próprio, escolha de estilo comercial, formato (`9:16`, `16:9`, `1:1`), duração (`5s`, `8s`, `10s`), trilha sonora, preview em tempo real e histórico de clipes gerados.
- **Motores de Renderização de Vídeo**:
  - `src/utils/localVideoEngines.ts`: Especificação matemática dos **4 motores locais sem API** (`orbit-3d`, `drone-cinematic`, `turbo-Action`, `luxury-reveal`), 5 perfis de *Color Grading*, partículas de atmosfera (reflexos de showroom, poeira dourada, chuva noturna, *lens flare*) e síntese de áudio Web Audio API.
  - `src/utils/commercialAdVideoRenderer.ts`: Renderizador de vídeo comercial com **foto 100% estável** (sem zoom/pan que distorça ou corte a cabine) e 3 layouts publicitários animados (`vitrine-ouro`, `oferta-turbo`, `lancamento-3d`).
  - `src/utils/localVideoRenderer.ts` & `src/utils/videoFrameCompositor.ts`: Loop de gravação 30fps com `MediaRecorder`, compositor de quadros com *offscreen background cache*, overlays editoriais (`cinema`, `strip`, `minimal`) e *fallback* de visibilidade da aba.
  - `src/workers/videoFrameWorker.ts` & `src/utils/videoWorkerClient.ts`: Renderização paralela em Web Worker usando `OffscreenCanvas` e `SharedArrayBuffer` / ring buffer (`src/utils/sharedFrameRingBuffer.ts`).
  - `src/utils/videoContainerFixer.ts`: Patcher binário EBML para injetar a duração exata no cabeçalho de arquivos WebM gerados pelo `MediaRecorder` e endpoint `/api/video/finalize-mp4` (conversão FFmpeg para MP4 H.264 `yuv420p` + `faststart`).
- **Exportação Social, Diagnóstico e IA**:
  - `src/utils/facebookVideoExport.ts` & `src/components/FacebookVideoExportPanel.tsx`: Perfis específicos para Facebook Feed/Marketplace (`4:5` `1080×1350`, `1:1`, `9:16`, `16:9`) com *safe zones* e copy otimizada.
  - `src/utils/socialVideoGuide.ts` & `src/pages/AdminVideoGuide.tsx`: Guia técnico e validador de conformidade de vídeo (FPS constante, codec H.264, bitrate, proporção).
  - `src/utils/videoAnimation.ts` & `src/utils/videoAccountPool.ts`: Prompts cinematográficos para modelos generativos (Veo) e pool multi-conta de chaves Gemini com rotação automática em caso de *rate limit* (`429`).
  - `src/utils/promoKit.ts` & `src/components/PromoKitPanel.tsx`: Gerador de kit de divulgação (título A/B, descrição longa, mensagem de WhatsApp, hashtags e ganchos de anúncio).
  - `src/utils/videoJobQueue.ts`, `src/utils/videoMemoryCache.ts`, `src/utils/videoPerformanceMetrics.ts`, `src/utils/videoDiagnosticExport.ts`: Fila persistente de jobs, cache LRU de *frames*/blobs e telemetria de FPS.

---

### 2.2 Os 4 Motores Locais sem API (`localVideoEngines.ts`)

Os 4 motores locais foram desenhados para transformar fotos estáticas de caminhões em vídeos comerciais usando transformações afins 2D, iluminação sintética e curvas de aceleração (*easing*) sem custo de nuvem:

1. **`orbit-3d` — Parallax 3D & Reflexo Metálico**:
   - **Lógica**: Desacopla o fundo desfocado em escala ampliada (`bgScale = 1.24 + sin(t * π) * 0.04`) do caminhão em primeiro plano (`fgScale = 1.0 + easeInOutCubic(t) * 0.085`), movendo-os em velocidades horizontais opostas (`bgPanX = -pan * 0.45`, `fgPanX = pan`).
   - **Efeito Visual**: Cria percepção de profundidade 2.5D ao redor da cabine, somada a um feixe de luz especular diagonal (*specular sweep*) que cruza a lataria simulando luz de estúdio.
2. **`drone-cinematic` — Voo Panorâmico de Pátio**:
   - **Lógica**: Movimento contínuo horizontal suave com leve inclinação angular (`tiltRad = sin(t * π * 2) * 0.008`) e curva `easeInOutSine`.
   - **Efeito Visual**: Simula um travelling estabilizado de gimbal/drone percorrendo a lateral e a frente do caminhão no pátio.
3. **`turbo-action` — Impacto Comercial & Pulso de Torque**:
   - **Lógica**: Entrada rápida com curva `easeOutBack`, micro-pulsos sincronizados nas trocas de cena e vinheta de alto contraste nas bordas.
   - **Efeito Visual**: Voltado para ofertas "Abaixo da FIPE" e feirões de giro rápido, onde os primeiros 1,5s precisam capturar a atenção no feed.
4. **`luxury-reveal` — Cortina de Luz & Showroom**:
   - **Lógica**: Revelação progressiva a partir de penumbra (`spotlightAlpha` evoluindo de `0.65` para `0.15` nos primeiros 25% do vídeo) com partículas sutis de bokeh dourado flutuante.
   - **Efeito Visual**: Apresentação executiva para cavalos mecânicos rodoviários topo de linha (Scania Highline, Volvo FH, Actros).

#### Perfis de Color Grading (`ColorGradeId`)
- `showroom`: `contrast(1.08) saturate(1.12) brightness(1.03)` + luz fria superior.
- `cinema-warm`: `contrast(1.07) saturate(1.10) sepia(0.08)` + atmosfera âmbar fim de tarde.
- `titanium-night`: `contrast(1.14) saturate(0.94) brightness(1.01)` + reflexo azul cobalto.
- `vibrant-commercial`: `contrast(1.10) saturate(1.22) brightness(1.04)`.
- `natural`: Sem alteração cromática.

---

### 2.3 Motor de Arte Comercial com Foto Estável (`commercialAdVideoRenderer.ts`)

Após feedback operacional de que movimentos exagerados na foto podiam cortar detalhes da cabine ou parecer artificiais, o Estúdio de Vídeo incorporou também o motor `renderCommercialAdVideo()`, cuja premissa é:
- **Foto 100% Estável e Inteira**: Em vídeos `9:16` com fotos horizontais, renderiza um fundo ambientado desfocado (`blur(28px) brightness(0.38)`) e posiciona a foto original 100% íntegra no centro do palco com sombra projetada e moldura fina.
- **Múltiplas Fotos por Corte Limpo**: Quando o anúncio possui de 2 a 5 fotos, divide a duração total igualmente entre as fotos com *crossfade* suave de `0.35s` e indicador superior de progresso.
- **3 Estilos de Arte Animada**:
  1. `vitrine-ouro`: Faixa inferior azul-marinho/grafite com linha dourada animada, selo no topo, título, especificações, pílula verde de preço com brilho (*sheen sweep*), barra de WhatsApp e QR Code.
  2. `oferta-turbo`: Layout de alto impacto em vermelho/amarelo com selo pulsante e destaque máximo na etiqueta de preço.
  3. `lancamento-3d`: Moldura flutuante estilo card de vidro (*glassmorphism*) com iluminação de estúdio ao redor da foto.

---

### 2.4 Pipeline de Renderização MP4 H.264 / WebM (`localVideoRenderer.ts` & `videoFrameCompositor.ts`)

1. **Seleção de Codec (`pickSupportedVideoMimeType`)**:
   - Prioriza `video/mp4;codecs="avc1.42E01E,mp4a.40.2"` ou `video/mp4` quando suportado nativamente pelo `MediaRecorder` do navegador.
   - Caso contrário, utiliza `video/webm;codecs=vp9,opus` ou `video/webm;codecs=vp8,opus` com bitrate de `8 Mbps` (720p) a `12 Mbps` (1080p).
2. **Pacing Determinístico de 30 FPS**:
   - Utiliza um loop híbrido (`requestAnimationFrame` quando a aba está visível + `setTimeout` quando em segundo plano) garante que todos os `totalFrames = durationSec * 30` sejam desenhados na cadência correta.
3. **Finalização H.264 no Servidor (`/api/video/finalize-mp4`)**:
   - O cliente pode enviar o blob gravado para `POST /api/video/finalize-mp4`, onde o servidor executa `ffmpeg` (via `ffmpeg-static`) convertendo para MP4 H.264 (`-c:v libx264 -pix_fmt yuv420p -movflags +faststart -r 30`), garantindo compatibilidade universal com WhatsApp Status, Instagram Reels e iOS.

---

### 2.5 Síntese de Áudio Procedural via Web Audio API (`buildSoundtrackSchedule`)

Para evitar problemas de direitos autorais (*copyright strikes* no Instagram/Facebook) e não depender de arquivos MP3 externos:
- O estúdio instancia um `AudioContext` e um `MediaStreamAudioDestinationNode`.
- Gera trilhas procedurais em tempo real com osciladores (`sine`, `triangle`, `sawtooth` filtrada por `BiquadFilterNode` *lowpass*) e envelopes ADSR (`gain.exponentialRampToValueAtTime`):
  - `corporate-drive`: Acordes graves pulsantes + arpejo limpo em 110 BPM.
  - `heavy-torque`: Sub-bass profundo (55 Hz – 110 Hz) + percussão sintética industrial.
  - `ambient-horizon`: Pad atmosférico suave com filtro passa-baixa.
  - `mute`: Sem trilha de áudio.

---

### 2.6 Correção de Container WebM EBML (`videoContainerFixer.ts`)

O `MediaRecorder` do Chromium grava streams WebM sem o elemento `Duration` (`0x4489`) no bloco `Info` (`0x1549A966`), fazendo com que o WhatsApp e o Instagram mostrem duração `00:00` ou rejeitem o arquivo.
- `patchWebmDurationBlob(blob, durationMs)` inspeciona os primeiros 4 KB do binário WebM, localiza a assinatura EBML do segmento `Info` / `TimecodeScale` e injeta/atualiza o float IEEE 754 de 64 bits da duração exata em milissegundos, tornando o vídeo 100% navegável (*seekable*) instantaneamente.

---

### 2.7 Exportador Facebook 4:5 e 1:1 (`facebookVideoExport.ts`) & Guia Técnico (`socialVideoGuide.ts`)

- **Formatos Facebook**:
  - `fb-feed-4x5`: `1080×1350` (ocupa 25% mais área vertical no feed mobile do Facebook que o 1:1).
  - `fb-square-1x1`: `1080×1080` (ideal para carrossel e Marketplace).
  - `fb-reels-9x16`: `1080×1920`.
- **Safe Zones**:
  - Calcula margens seguras inferior (`22%` no Reels para não colidir com legenda/botões do app) e superior (`12%`).

---

### 2.8 Integração Gemini / Veo Opcional & Pool Multi-Conta (`videoAccountPool.ts`)

- **Rota Backend**: `POST /api/video/generate` em `server.ts`.
- **Pool Multi-Conta (`videoAccountPool.ts`)**:
  - Lê chaves de `GEMINI_API_KEYS` (lista separada por vírgula) ou `GEMINI_API_KEY`.
  - Mantém estado de saúde por chave (`healthy`, `cooldown`, `exhausted`), rotacionando automaticamente para a próxima chave se ocorrer erro HTTP `429` (*Quota Exceeded*).

---

### 2.9 Pacote Promocional IA (`promoKit.ts` & `PromoKitPanel.tsx`)

- Gera instantaneamente (via motor heurístico local ou endpoint `/api/video/promo-kit`):
  - 3 variações de Gancho (*Hook*) para os primeiros 3 segundos do vídeo;
  - Legenda formatada para WhatsApp (com emojis técnicos, preço, ano, tração e link direto);
  - Texto de anúncio para Facebook/Instagram Feed + lista de hashtags segmentadas (`#CaminhoesAVenda`, `#ScaniaBrasil`, `#TransportePesado`, etc.).

---

## 3. Parte II — Estúdio de Artes, Status & Reels IA (`/painel/artes`)

### 3.1 Arquitetura e Mapa de Arquivos

- **Página e Controlador**:
  - `src/pages/PanelCreativeStudioPage.tsx`: Shell principal do estúdio com alternância entre modo **Anúncio Individual** e **Feirão & Carrossel (Grade 2×2)**.
  - `src/components/creative/useCreativeStudioController.ts`: Hook controlador que orquestra pré-carregamento de imagens + QR Code (`preloadCreativeAssets`), loop de animação 30fps do preview Reels, exportação PNG Retina 2×, exportação de Kit com 4 formatos em lote, exportação de vídeo Reels e chamadas de IA.
  - `src/components/creative/creativeStudioStore.ts`: Reducer puro (`creativeStudioReducer`) que gerencia toda a árvore de estado do estúdio.
- **Componentes de Interface do Estúdio (`src/components/creative/`)**:
  - `CreativeHeaderBar.tsx`: Barra superior com seletor de modo, seletor rápido de formatos e botões de exportação (`Baixar PNG`, `Kit 4 Formatos`, `Baixar Vídeo Reels`).
  - `CreativeVehicleStep.tsx`: Seletor de veículo do estoque do anunciante, upload de fotos extras, upload de logo da revenda e reordenação de fotos.
  - `CreativeStageCanvas.tsx` & `useCreativeStudioGestures.ts`: Palco interativo HTML5 Canvas com suporte a arrastar e redimensionar qualquer elemento (`photo`, `hero3dText`, `priceBlock`, `whatsappBar`, `headerLogo`, `qrCode`, `customText`, `sticker`), *pinch-to-zoom* e miniaturas em tempo real dos 4 formatos (`CreativeFormatStrip.tsx`).
  - `CreativeVisualTab.tsx` & `TruckVisibilityControls.tsx`: Painel do Motor Unificado (perfis de 1 clique, 4 temas minimalistas, cores cinematográficas, reflexos de showroom, selos de destaque, tipografia e palco limpo).
  - `CreativeReelsTab.tsx`: Diretor de Reels (modo multi-fotos com *storyboard* arrastável vs. 1 foto fixa, duração `6s` a `20s`, transições, movimento de câmera, animação de texto e qualidade Full HD 1080p / HD 720p).
  - `CreativeTextosTab.tsx` & `CreativeLegendasTab.tsx`: Editor de textos da arte (chapéu/kicker, título, especificações, preço, comparativo FIPE) e gerador de legendas prontas para WhatsApp, Instagram Feed e Reels/Status.
  - `FeiraoCarrosselPanel.tsx`: Painel dedicado à montagem de artes e vídeos de **Feirão do Dia (Grade 2×2 com 4 caminhões)**.
- **Motores Gráficos Canvas 2D (`src/creative/` & `src/utils/`)**:
  - `src/utils/socialCreativeStudio.ts`: Orquestrador central de renderização (`drawCreativeFrame`, `exportCreativePngBlob`, `exportAnimatedReelsVideo`), parser de especificações técnicas e deduplicação inteligente.
  - `src/utils/themes/minimalistPremiumRenderer.ts`: Renderizador de alta precisão das 4 identidades visuais *Minimalist Premium*.
  - `src/creative/minimalistLayoutEngine.ts`: Cálculo proporcional de margens, grids e bandas tipográficas sem sobreposição para qualquer razão de aspecto.
  - `src/creative/unifiedArtEngine.ts`: Motor unificado que integra Composição, Cores Cinematográficas (6 grades) e Reflexos de Showroom (3 níveis) tanto no poster estático quanto no vídeo Reels.
  - `src/creative/socialExportFormats.ts`: Geometria de *Safe Zones* (zonas seguras de interface do Instagram Stories, Reels, Feed 1:1 e LinkedIn) e *Auto-Crop* inteligente.
  - `src/creative/truckVisibilityEnhance.ts` & `src/creative/showroomVisualFx.ts`: Filtros de nitidez automotiva, fitas diagonais de destaque (*attention ribbons*), luzes de showroom, reflexos especulares e vinhetas.
  - `src/creative/feiraoGridRenderer.ts`, `src/creative/feiraoVideoRenderer.ts`, `src/creative/feiraoIntelligence.ts`: Renderizadores estático e animado da grade 2×2 de Feirão e seleção automática de lotes do estoque.

---

### 3.2 Kit de 4 Formatos no Mesmo Padrão Visual (`CREATIVE_FORMATS` & `SOCIAL_EXPORT_PRESETS`)

O estúdio garante identidade visual consistente exportando a mesma peça adaptada automaticamente para 4 proporções canônicas (com super-amostragem 2× Retina no PNG):

1. **`status-reels` (`9:16` — `1080×1920`, exportado em PNG `2160×3840` ou Vídeo `1080×1920` 30fps)**:
   - Canais: WhatsApp Status, Instagram Stories, Instagram Reels, TikTok.
   - Zonas Seguras (`socialExportFormats.ts`): Reserva `220px` no topo e `380px`–`420px` na base no modo Reels para evitar sobreposição com botões de curtir/comentar e legenda do app.
2. **`insta-square` (`1:1` — `1080×1080`, exportado em PNG `2160×2160`)**:
   - Canais: Feed do Instagram, Grupos de Compra e Venda no WhatsApp, Facebook Marketplace.
3. **`insta-portrait` (`4:5` — `1080×1350`, exportado em PNG `2160×2700`)**:
   - Canais: Feed Retrato do Instagram e Facebook (máxima ocupação vertical permitida no feed estático).
4. **`whatsapp-wide` (`16:9` — `1200×675` / LinkedIn `1200×627`, exportado em PNG `2400×1350`)**:
   - Canais: Prévia de link direto no WhatsApp, listas de transmissão, LinkedIn e banners horizontais.

---

### 3.3 As 4 Identidades Visuais Minimalist Premium (`minimalistLayoutEngine.ts` & `minimalistPremiumRenderer.ts`)

Todas as 4 identidades visuais seguem regras rígidas de design editorial automotivo (sem poluição visual e com deduplicação automática de informações já presentes no título):

1. **`showroom-obsidian` (Showroom Obsidian — Escuro Executivo)**:
   - Fundo `#070B12` com gradiente de profundidade, foto ocupando o palco principal com *scrim* suave, tipografia branca de alto contraste, detalhes em Ouro Champagne (`#D4AF37`), especificações separadas por ponto médio (`·`) sem caixas pesadas, preço em destaque e doca inferior com WhatsApp + QR Code.
2. **`galeria-branca` (Galeria Branca — Editorial Suíço Claro)**:
   - Fundo claro `#F8FAFC` com moldura arquitetônica limpa ao redor da foto do caminhão, tipografia `#0F172A`, linha divisória fina e ficha técnica minimalista estilo catálogo europeu de concessionária.
3. **`assinatura-grafite` (Assinatura Grafite — Palco Puro + Doca Matte)**:
   - Mantém a área superior da foto do caminhão 100% desobstruída e concentra todas as informações comerciais em uma doca arquitetônica inferior em grafite fosco (`#111827`).
4. **`estudio-livre` (Estúdio Livre — Canvas Interativo)**:
   - Foto em tela cheia com blocos flutuantes independentes que o usuário pode clicar, arrastar e redimensionar livremente no canvas.

#### Deduplicação Inteligente de Especificações (`selectMinimalistSpecs` & `splitImpactHeadline`)
- Separa automaticamente o título do anúncio em:
  - `brandLine` (ex.: `SCANIA`),
  - `modelHighlight` (ex.: `R 450 HIGHLINE`),
  - `tractionSuffix` (ex.: `6X2`),
  - `yearLine` (ex.: `2022/2023`).
- Filtra clichês genéricos (`"Pronto para trabalhar"`, `"Revisado"`, `"Diesel"`, `"Doc OK"`) e remove das especificações itens que já apareceram no título ou no selo de ano, mantendo apenas até 3 atributos de alto sinal (Quilometragem, Implemento/Carroceria e Cidade/UF).

---

### 3.4 Motor Unificado de Processamento Visual (`unifiedArtEngine.ts`, `truckVisibilityEnhance.ts`, `showroomVisualFx.ts`)

O pipeline `resolveUnifiedArtPipeline(config)` une três camadas que antes ficavam separadas:
1. **Perfis Integrados de 1 Clique (`UNIFIED_ART_PROFILES`)**:
   - `showroom-cinema` (Obsidian + Cor Showroom + Reflexo Intenso)
   - `galeria-editorial` (Galeria Clara + Cor Fiel + Reflexo Sutil)
   - `estrada-dourada` (Obsidian + Cinema Dourado + Reflexo Intenso + Impacto Oferta)
   - `noite-grafite` (Assinatura Grafite + Titânio Noturno + Reflexo Sutil)
2. **6 Grades de Cor Cinematográfica (`CINEMATIC_COLOR_GRADES`)**:
   - `natural`, `showroom`, `vibrante`, `hdr-pesado`, `cinema-quente`, `noite-fria` (combinando filtros CSS de contraste/saturação no canvas com tintura atmosférica em `soft-light` / `overlay`).
3. **Reflexos & Iluminação de Showroom (`drawTruckPhotoDepthAndReflections`)**:
   - Cone de luz superior (*overhead studio spotlight*), brilho de borda dourado (*rim highlight*), vinheta fotográfica suave, feixe especular diagonal sobre a cabine e pontos sutis de *bokeh* cromado.

---

### 3.5 Palco Interativo Canvas 2D, Hit-Testing e Gestos (`useCreativeStudioGestures.ts`)

- Durante cada chamada de `drawMinimalistPremiumPoster`, o renderizador grava as caixas delimitadoras normalizadas (`[0..1]`) de cada elemento renderizado em `lastElementBounds`:
  - `photo`, `hero3dText`, `priceBlock`, `whatsappBar`, `headerLogo`, `headerTitle`, `yearBadge`, `qrCode`, `customText`, `sticker`.
- Quando o usuário clica/toca ou arrasta no canvas (`hitTestMinimalistElement(normX, normY)`):
  - Se atingir um bloco de texto/preço/logo/QR, despacha `UPDATE_ELEMENT_TRANSFORM` atualizando `{ dx, dy, scale }`.
  - Se atingir a foto do caminhão (ou usar a roda do mouse / pinça touch), despacha `UPDATE_PHOTO_ADJUSTMENT` ajustando `{ zoom, offsetX, offsetY }` individualmente para a foto ativa, com suporte a **Enquadramento Inteligente sem Cortar o Caminhão (`depth-3d-smart`)**.

---

### 3.6 Diretor de Reels Animado 30fps (`exportAnimatedReelsVideo`) & Profundidade 2.5D (`localDepthService.ts`)

- **Modos de Foto**:
  - `multi` (Slideshow dinâmico de até 8 fotos com reordenação *drag-and-drop* e contador `1/N`);
  - `single` (1 foto com movimento cinematográfico contínuo).
- **Transições entre Fotos (`ReelsTransitionId`)**:
  - `fade` (dissolução cruzada com física elástica), `slide-left` (deslizamento lateral com sombra de junção), `zoom-cut` (corte com pulso de escala), `wipe` (cortina dourada).
- **Movimentos de Câmera (`ReelsMotionId`)**:
  - `ken-burns`, `zoom-out`, `pan`, `static`, e `parallax-3d` (usa mapa de profundidade estimado localmente em `src/services/localDepthService.ts` para deslocar o caminhão em relação ao fundo sem depender de API externa).
- **Animação Tipográfica (`ReelsTextAnimId`)**:
  - `dinamico`, `suave`, `urgencia` (pulso no preço), `fixo`.

---

### 3.7 Feirão do Dia & Carrossel em Grade 2×2 (`feiraoGridRenderer.ts`, `feiraoVideoRenderer.ts`, `feiraoIntelligence.ts`)

Módulo voltado para revendas divulgarem **4 caminhões simultaneamente** em uma única arte ou vídeo:
- **Seleção Inteligente de Lote (`feiraoIntelligence.ts`)**:
  - Presets automáticos: *Destaques da Semana*, *Abaixo da FIPE*, *Cavalos Rodoviários*, *Mais Recentes*.
- **Grade 2×2 Estática (`feiraoGridRenderer.ts`)**:
  - Renderiza cabeçalho de campanha (ex.: `"FEIRÃO DA SEMANA"`), 4 cards simétricos com foto enquadrada, selo de destaque, título, ano, ícone vetorial da carroceria e etiqueta de preço, além de rodapé unificado com WhatsApp e QR Code da loja nos formatos `9:16`, `4:5` e `1:1`.
- **Vídeo Animado do Feirão (`feiraoVideoRenderer.ts`)**:
  - Destaca um caminhão por vez em tela cheia sincronizado com a grade 2×2 final e gera legenda estruturada com os 4 veículos e seus respectivos links.

---

### 3.8 Gerador de Copy, Roteiro e Legendas (Motor Local + Gemini Opcional)

- **Motor Local Determinístico (`buildLocalCreativeCaptions`)**:
  - Funciona 100% offline. Extrai marca, modelo, tração, ano, km, implemento, cidade/UF, preço, diferencial FIPE e link do anúncio para montar 3 textos prontos para copiar:
    1. **WhatsApp (Grupos & Lista de Transmissão)**;
    2. **Instagram / Facebook Feed** (com blocos escaneáveis e hashtags);
    3. **Reels / Status (Legenda curta de rápida leitura)**.
- **Integração Gemini Opcional (`/api/ai/creative-studio`)**:
  - Quando o botão `"Gerar Textos com IA"` é acionado e há chave configurada no servidor, solicita ao Gemini um pacote JSON contendo `kicker`, `headline`, `subheadline`, `specChips`, `ctaText`, `reelsScenes` e `captions` adaptado ao objetivo comercial (`venda-rapida`, `abaixo-fipe`, `revenda-premium`, `financiamento`), com cache LRU em `src/utils/creativeRenderCache.ts`.

---

### 3.9 Máquina de Estados do Estúdio (`creativeStudioStore.ts`)

O estado centralizado `CreativeStudioState` gerencia:
- `studioMode`: `'individual' | 'feirao'`
- `inspectorTab`: `'visual' | 'reels' | 'textos' | 'legendas'`
- `previewMode`: `'static' | 'reels'`
- `config`: `CreativeStudioConfig` completo (formato, preset social, tema, cor de destaque, perfil unificado, cor cinematográfica, modo de reflexo, textos, lista de fotos selecionadas, ajustes individuais de zoom/offset por foto e transformações `{ dx, dy, scale }` por elemento do canvas).

---

## 4. Diagnóstico Crítico: Lições Aprendidas e Como Construir a Versão 2.0

Ao pesquisar e projetar a nova versão futura a partir desta auditoria, considere os seguintes aprendizados arquiteturais:

1. **Unificar Estúdio de Artes e Estúdio de Vídeo em Uma Única Ferramenta**:
   - Manter duas rotas separadas (`/painel/artes` e `/animar-video`) com dois renderizadores de vídeo diferentes (`socialCreativeStudio.ts` vs. `commercialAdVideoRenderer.ts` / `localVideoRenderer.ts`) duplicou controles de formato, trilha sonora, legendas e exportação.
   - **Recomendação v2.0**: Um único **Estúdio do Anúncio** onde a mesma arte escolhida pode ser baixada em **1 clique como Imagem PNG** ou **1 clique como Vídeo MP4 com Áudio**.
2. **Menos Abas e Controles Fragmentados**:
   - Em vez de dezenas de botões separados para filtro, visibilidade, reflexo, transição, fonte e *safe zone*, o padrão de **Perfis Visuais Unificados de 1 Clique** (onde o perfil já coordena fundo, tipografia, cor e iluminação) entrega resultados melhores em 5 segundos para o vendedor de caminhões.
3. **Foto do Caminhão Sempre Íntegra**:
   - Fotos de caminhões são quase sempre tiradas na horizontal (`4:3` ou `16:9`). Ao exportar para `9:16` (Status/Reels), jamais aplicar *crop* lateral agressivo que corte o para-choque ou a carreta; o palco com **fundo ambientado desfocado + caminhão 100% inteiro centralizado** é o padrão ideal para veículos pesados.
4. **Isolamento Estrito por Propriedade do Anúncio (`user_id === currentUser.id`)**:
   - Nenhuma ferramenta de criação deve exibir anúncios de terceiros como *fallback* quando o usuário logado ainda não publicou veículos, nem exibir botões de criação na página pública de anúncios que pertencem a outras contas.
5. **Conversão Nativa para MP4 H.264**:
   - O `MediaRecorder` do navegador gera WebM na maioria dos desktops/Androids. Para máxima compatibilidade no WhatsApp e iOS sem depender de FFmpeg pesado no servidor, a versão futura pode utilizar **WebCodecs API (`VideoEncoder` H.264 + `mp4-muxer`)** diretamente no navegador, gerando arquivos `.mp4` H.264 puros em 1 segundo (mais rápido que tempo real).
