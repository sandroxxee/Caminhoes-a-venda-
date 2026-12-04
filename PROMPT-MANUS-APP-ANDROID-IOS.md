# Prompt para Manus — Criar App Instalável Android & iOS com Visual Único para Celular (Sem Expo)

Copie o bloco abaixo e cole diretamente no **Manus**:

```markdown
Você é o engenheiro mobile e full-stack encarregado de executar TUDO do início ao fim — SEM parar apenas para revisar, analisar ou apresentar plano teórico — para transformar o projeto **Caminhões à Venda** em um **aplicativo instalável real para Android (APK/AAB) e iOS (projeto Xcode / IPA)**, com **visual único e nativo para celular**, usando os **ícones oficiais do repositório** e **ZERO dependência de Expo (não usar Expo, Expo Go nem EAS em nenhuma etapa)**.

---

## 1. Modo de Execução Direta (Não Revisar, Executar do Início ao Fim)

- **Não pare em auditoria, lista de sugestões ou revisão documental.** Leia apenas o necessário dos arquivos `.md` e do código para respeitar as regras e **execute e instale tudo diretamente do início ao fim**.
- Conecte-se ao repositório GitHub: **`sandroxxee/Caminhoes-a-venda-`** (branch `main`).
- Crie uma branch dedicada (`feat/mobile-app-android-ios`) preservando intactos o build Web desktop e o servidor Express (`server.ts`).
- Consulte rapidamente os `.md` da raiz (`README.md`, `PROGRESSO-IMPLEMENTACAO-NEON.md`, `PROXIMAS-CORRECOES-IA.md`, `ANALISE-FUNCIONAL-E-MELHORIAS-COMERCIAIS.md`, `GUIA-CONTAS-EMAILS-APIS-E-LANCAMENTO.md`, `.env.example`) apenas para manter compatibilidade com rotas, variáveis de ambiente e regras de segurança.
- Instale todas as dependências, plugins nativos, JDK 17, Android SDK/Gradle e ferramentas de ícones diretamente no ambiente do Manus e gere o build instalável real.

---

## 2. Visual Único Exclusivo para Celular + Ícones Oficiais do Repositório

O aplicativo no celular NÃO deve parecer um "site desktop espremido" dentro de uma WebView. Crie uma camada visual dedicada exclusiva para o app mobile / telas de smartphone (ativada em `Capacitor.isNativePlatform()` e otimizada para mobile, mantendo o desktop intacto):

1. **Usar Obrigatoriamente os Ícones e Marca do Próprio Repositório (não inventar ícones genéricos):**
   - **Logo oficial 3D:** `public/assets/brand-logo-3d-sticker.png` e `public/assets/brand-logo-3d-sticker-sm.webp`.
   - **Ícones de App / Splash / Adaptive Icon:** `public/pwa-512x512.png`, `public/pwa-maskable-512x512.png`, `public/apple-touch-icon.png`, `public/icon.svg`.
   - **Coleção completa de ícones 3D do repositório (`public/assets/icons3d/*.webp` e `src/components/Icons3D.tsx`):** `home.webp`, `caminhoes.webp`, `implementos.webp`, `pecas.webp`, `servicos.webp`, `acessorios.webp`, `maquinas.webp`, `onibus.webp`, `utilitarios.webp`, `anunciar.webp`, `favoritos.webp`, `usuario.webp`, `usuarios.webp`, `admin.webp`, `revendas.webp`, `planos.webp`, `chat.webp`, `ia.webp`, `megafone.webp`, `metricas.webp`, `moderacao.webp`, `aparencia.webp`, `seguranca.webp`, `dev.webp`.
2. **Layout Mobile Nativo (App Shell Exclusivo para Celular):**
   - **App Bar superior compacta** (com `env(safe-area-inset-top)`), exibindo logo/título da tela atual, botão **Voltar** (`44x44px`) automático em toda tela interna e alternador rápido de tema (Claro / Navy Escuro `#040a18`).
   - **Barra de Navegação Inferior fixa (Bottom Tab Bar ergonômica para o polegar)** com `env(safe-area-inset-bottom)` usando os ícones 3D oficiais do repositório (`Início`, `Estoque`, `Anunciar` em destaque central, `Favoritos` ou `Artes IA`, e `Painel`/`Admin`/`Entrar` conforme o perfil do usuário).
   - **Cards, filtros em Bottom Sheet, botões táteis (`min-h-[44px]`), carrossel horizontal de categorias com os ícones 3D e fluxo limpo de uma mão**, eliminando barras utilitárias de desktop (telefone/e-mail/rodapé gigante de desktop) quando estiver rodando no app nativo.
   - **Transições suaves entre telas e feedback háptico (`@capacitor/haptics`)** em cliques principais, favoritos e gestos.
   - **Splash Screen nativa exclusiva** com fundo `#040a18` + `public/assets/brand-logo-3d-sticker.png` / `public/pwa-512x512.png`.

---

## 3. Arquitetura Nativa Android & iOS (Capacitor — Zero Expo)

Instale e configure **Capacitor** do início ao fim (**PROIBIDO usar Expo, Expo Go ou EAS**):
- Pacotes: `@capacitor/core`, `@capacitor/cli`, `@capacitor/android`, `@capacitor/ios`, `@capacitor/assets`, `@capacitor/app`, `@capacitor/status-bar`, `@capacitor/splash-screen`, `@capacitor/browser`, `@capacitor/camera`, `@capacitor/share`, `@capacitor/network`, `@capacitor/haptics`, `@capacitor/preferences`.
- **Configuração (`capacitor.config.ts`):**
  - `appId: 'br.com.caminhoesavenda.app'`
  - `appName: 'Caminhões à Venda'`
  - `webDir: 'dist'`
- **Conexão real com o backend (`server.ts`) no celular:**
  - Crie `src/utils/apiBaseUrl.ts` lendo `import.meta.env.VITE_API_BASE_URL` (mantendo `/api/...` na Web e usando a URL HTTPS configurada no build nativo).
  - Atualize todas as chamadas `fetch('/api/...')` em `src/services/*`, `src/context/AppContext.tsx` e `src/utils/localVideoRenderer.ts` para usar esse helper.
  - Configure CORS no `server.ts` liberando explicitamente `capacitor://localhost`, `https://localhost`, `http://localhost` e `APP_URL`, sem abrir brechas inseguras.
  - Adicione `VITE_API_BASE_URL=` no `.env.example`.
- **Integrações Nativas Obrigatórias:**
  - **Botão Voltar físico e gesto do Android (`@capacitor/app`):** ligar `backButton` diretamente ao `goBack()` já existente em `AppContext.tsx` / `src/utils/navigationHistory.ts` (fecha modal/bottom sheet/menu primeiro, volta no histórico nas telas internas e pede confirmação na Home antes de sair).
  - **Status Bar e Safe Areas:** `viewport-fit=cover` no `index.html`, `env(safe-area-inset-*)` no `src/index.css` e sincronização da Status Bar nativa com o modo Claro/Escuro.
  - **Links externos:** abrir WhatsApp (`https://wa.me/...`), `tel:` e `mailto:` nos aplicativos nativos do celular via `@capacitor/browser` / intent nativo sem travar a WebView.
  - **Câmera, Galeria e Compartilhamento:** configurar permissões em português no `AndroidManifest.xml` e `ios/App/App/Info.plist` (`NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription`, `NSPhotoLibraryAddUsageDescription`) e integrar compartilhamento nativo (`@capacitor/share`).
  - **Service Worker:** desativar registro do PWA Service Worker quando `Capacitor.isNativePlatform()` for `true`.
  - **Ícones Nativos Gerados Automaticamente:** rodar `npx capacitor-assets generate` usando `public/pwa-512x512.png`, `public/pwa-maskable-512x512.png` e `public/assets/brand-logo-3d-sticker.png` para gerar todos os `mipmap-*` adaptativos do Android e `AppIcon.appiconset` + `Splash` do iOS.

---

## 4. Segurança e Verdade Operacional (Obrigatório)

- Nunca embutir chaves privadas (`GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET`, `RESEND_API_KEY`) no APK/IPA.
- Nunca ativar login demo, troca rápida de perfil ou admin automático em build de produção.
- Manter checkout PIX claramente marcado como demonstrativo até existir gateway real no servidor.
- Garantir persistência segura de sessão via Bearer Token no mobile (`@capacitor/preferences` com fallback seguro) sem depender de cookies cross-site bloqueados no iOS.

---

## 5. Instalação Completa, Compilação Real do APK e Automação Android + iOS

Execute tudo isso diretamente no ambiente do Manus:
1. Adicione no `package.json` os scripts: `build:mobile`, `mobile:sync`, `mobile:assets`, `android:apk:debug` (`./gradlew assembleDebug`), `android:aab:release` (`./gradlew bundleRelease`) e `mobile:ios`.
2. Instale/configure no ambiente Linux **JDK 17 + Android SDK + Command Line Tools + Gradle** e rode `npx cap add android`, `npx cap add ios`, `npx capacitor-assets generate`, `npm run build` e `npx cap sync`.
3. **Compile o Android APK instalável de verdade** (`cd android && ./gradlew assembleDebug`) e entregue o arquivo `.apk` pronto para baixar e instalar no celular (informando caminho exato e tamanho).
4. **Deixe o projeto `ios/` 100% pronto** e crie `.github/workflows/mobile-build.yml` com:
   - Job **Android (`ubuntu-latest`)** compilando APK e AAB como artifacts;
   - Job **iOS (`macos-latest`)** rodando `xcodebuild` para compilar e empacotar `.ipa` (com suporte aos secrets da Apple Developer para TestFlight/App Store).
5. Crie `MOBILE-APP-GUIDE.md` curto e direto com os comandos de build/instalação Android e iOS.

---

## 6. Validação Final Obrigatória

Antes de concluir, execute e reporte os resultados reais de:
1. `npm run lint` (`tsc --noEmit`) — 0 erros.
2. `npm test` — todos os testes passando (incluindo testes para `apiBaseUrl.ts` e bridge nativa).
3. `npm run build` — build web intacto.
4. `npx cap sync` + `./gradlew assembleDebug` — **APK gerado e verificado com sucesso**.
Entregue diretamente o caminho/arquivo do APK compilado, o resumo das telas mobile com os ícones do repositório e os próximos passos apenas para publicação nas lojas (Google Play / Apple Developer).
```
