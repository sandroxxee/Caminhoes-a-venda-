# Guia de E-mails, Contas, Chaves de API e Lançamento — Caminhões à Venda

Este documento reúne, em ordem prática, **quais e-mails criar**, **quais contas externas abrir**, **como conseguir cada chave de API suportada pelo código atual** (`.env.example` e `server.ts`) e o **checklist completo de lançamento em produção**.

> **Regra de segurança:** nunca salve chaves reais no repositório Git, no frontend ou em mensagens de chat. Cadastre todos os segredos apenas nas variáveis de ambiente do servidor (**Settings > Secrets** no ambiente de desenvolvimento ou painel de *Environment Variables* da sua hospedagem).

---

## 1. Lista de E-mails para Criar

### 1.1. E-mails Profissionais no Domínio Próprio (ex.: `@caminhoesavenda.com.br`)
Ideal usar **Google Workspace** (Gmail corporativo) ou **Zoho Mail / Cloudflare Email Routing** após registrar o domínio.

| E-mail | Finalidade | Prioridade |
| :--- | :--- | :--- |
| `admin@seudominio.com.br` | Conta master do proprietário (domínio, nuvem, Supabase, hospedagem, AdSense). **Nunca divulgar ao público.** | Obrigatório |
| `contato@seudominio.com.br` | E-mail público do portal (cabeçalho, rodapé, página de contato e cadastro institucional). | Obrigatório |
| `suporte@seudominio.com.br` | Atendimento a compradores, anunciantes, denúncias de anúncios e recuperação de acesso. | Obrigatório |
| `comercial@seudominio.com.br` | Parcerias com revendas, concessionárias, planos de destaque e patrocinadores diretos. | Obrigatório |
| `noreply@seudominio.com.br` | Remetente autenticado (`RESEND_FROM_EMAIL`) para alertas, boas-vindas e campanhas via Resend. | Recomendado |
| `financeiro@seudominio.com.br` | Cobranças de planos, notas fiscais, comprovantes PIX e contas de faturamento (Google Cloud, hospedagem). | Recomendado |
| `privacidade@seudominio.com.br` | Canal oficial de LGPD (exclusão de dados, pedidos de titulares e política de privacidade). | Recomendado |
| `dev@seudominio.com.br` | Contas técnicas (GitHub, logs, monitoramento, integrações de API). | Opcional |

### 1.2. Contas Gmail / Google Auxiliares (se ainda não tiver Google Workspace)
Se preferir começar sem pagar Google Workspace, crie **1 conta Google principal de operação** + contas dedicadas apenas onde necessário:

- `operacao.caminhoesavenda@gmail.com` — Conta principal de infraestrutura (Google Cloud, AI Studio, Search Console, Analytics, AdSense).
- `comercial.caminhoesavenda@gmail.com` — Redes sociais (YouTube, Meta/Instagram/Facebook, atendimento inicial).
- *(Opcional)* `ia2.caminhoesavenda@gmail.com` — Conta secundária caso queira usar o **pool multi-conta Gemini** (`GEMINI_API_KEY_2`) para geração de vídeo com maior cota.

### 1.3. Boas Práticas Obrigatórias para Todas as Contas
- [ ] Ativar **autenticação em dois fatores (2FA)** por aplicativo autenticador (Google Authenticator / Bitwarden / 1Password) em **todas** as contas.
- [ ] Guardar senhas e códigos de recuperação em um **gerenciador de senhas** (ex.: Bitwarden ou 1Password).
- [ ] Nunca usar senha repetida entre domínio, banco de dados, hospedagem e e-mail.

---

## 2. Contas Externas e Como Conseguir Cada Chave de API

Abaixo estão **exatamente** as integrações e variáveis de ambiente reconhecidas pelo `server.ts` e pelo `.env.example`.

### 2.1. Segurança Base do Servidor (Obrigatório em Produção)
Não precisa de conta externa — você gera localmente no terminal:

| Variável | Como gerar / valor | Obrigatória em produção? |
| :--- | :--- | :--- |
| `NODE_ENV` | `production` | **Sim** |
| `APP_URL` | URL pública final (ex.: `https://caminhoesavenda.com.br`) | **Sim** |
| `SESSION_SECRET` | Rode `openssl rand -hex 32` (mínimo 32 caracteres aleatórios e estáveis) | **Sim** |

---

### 2.2. Supabase (Banco de Dados PostgreSQL, Autenticação e Storage de Fotos)
- **Site:** `https://supabase.com`
- **Conta necessária:** criar conta com `admin@seudominio.com.br` (ou GitHub corporativo).

**Passo a passo para pegar as chaves:**
1. Clique em **New Project** e escolha a região **South America (São Paulo — `sa-east-1`)** para menor latência no Brasil.
2. Salve a senha do banco PostgreSQL no gerenciador de senhas.
3. No painel do projeto, acesse **Project Settings → API** (ou *Data API / API Keys*).
4. Copie:
   - **Project URL** → `SUPABASE_URL`
   - **anon / public key** → `SUPABASE_ANON_KEY`
   - **service_role / secret key** → `SUPABASE_SERVICE_ROLE_KEY` *(somente no servidor — nunca expor no navegador!)*
5. No **SQL Editor** do Supabase, execute o arquivo `supabase/schema_profiles_rls.sql` deste repositório para criar as tabelas e políticas RLS.
6. Em **Storage**, crie o bucket público de fotos (ex.: `truck-images`) e configure `SUPABASE_STORAGE_BUCKET` (se usar nome diferente do padrão).

**Variáveis suportadas no `server.ts`:**
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- *(Opcionais, caso os nomes das tabelas/bucket sejam customizados)*: `SUPABASE_PROFILES_TABLE`, `SUPABASE_LISTINGS_TABLE`, `SUPABASE_IMAGES_TABLE`, `SUPABASE_STORAGE_BUCKET`

---

### 2.3. Google Gemini / AI Studio (Descrições IA, Assistente, Artes e Vídeo IA)
- **Site:** `https://aistudio.google.com/apikey`
- **Conta necessária:** conta Google (`admin@seudominio.com.br` ou `operacao.caminhoesavenda@gmail.com`).

**Passo a passo para pegar as chaves:**
1. Entre no Google AI Studio com a conta Google escolhida.
2. Clique em **Get API key → Create API key**.
3. Vincule a um projeto do **Google Cloud** (para produção e cotas maiores, ative o faturamento no Google Cloud Billing e defina um **alerta de orçamento mensal**, ex.: R$ 50 ou US$ 20).
4. Copie a chave gerada (`AIza...`) e salve em `GEMINI_API_KEY`.
5. *(Opcional — Pool Multi-Conta para Vídeo IA)*: repita o processo em uma segunda conta/projeto e salve em `GEMINI_API_KEY_2` (ou várias chaves separadas por vírgula em `GEMINI_API_KEYS` + nomes amigáveis em `GEMINI_ACCOUNT_LABELS`).

**Variáveis suportadas:**
- `GEMINI_API_KEY` *(principal)*
- `GEMINI_API_KEY_2` *(opcional — failover)*
- `GEMINI_API_KEYS` *(opcional — lista separada por vírgula)*
- `GEMINI_ACCOUNT_LABELS` *(opcional — rótulos não secretos, ex.: `"Conta Principal,Conta Marketing"`)*

---

### 2.4. Resend (Envio Automático de E-mails e Campanhas) — *Opcional*
- **Site:** `https://resend.com`
- **Conta necessária:** `dev@seudominio.com.br` ou `admin@seudominio.com.br`.

**Passo a passo para pegar a chave:**
1. Crie sua conta no Resend.
2. Vá em **Domains → Add Domain** e adicione `seudominio.com.br`.
3. Copie os registros DNS fornecidos (**SPF**, **DKIM** e **DMARC**) e cadastre no painel de DNS do seu domínio (Cloudflare / Registro.br).
4. Aguarde o status mudar para **Verified**.
5. Vá em **API Keys → Create API Key**, escolha permissão **Sending access** restrita ao seu domínio e copie a chave (`re_...`).

**Variáveis suportadas:**
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL` (ex.: `Caminhões à Venda <noreply@seudominio.com.br>`)

---

### 2.5. WhatsApp Automático (Disparo de Campanhas) — *Opcional*
O sistema funciona normalmente sem essa API (usando links diretos `wa.me` para contato). Se quiser **disparo automático server-side**, escolha **um** dos dois caminhos abaixo:

#### Caminho A — Meta WhatsApp Cloud API (Oficial)
- **Site:** `https://developers.facebook.com` + `https://business.facebook.com`
- **Requisitos:** CNPJ/empresa verificada no Meta Business Suite e **um número de telefone exclusivo** (que não esteja em uso no WhatsApp comum/Business do celular).
- **Passo a passo:**
  1. Crie um app do tipo **Business** no Meta for Developers e adicione o produto **WhatsApp**.
  2. Em **WhatsApp → API Setup**, registre o número oficial e anote o **Phone Number ID** → `WHATSAPP_PHONE_NUMBER_ID`.
  3. No **Meta Business Settings → System Users**, crie um usuário de sistema, atribua o app e gere um **Token Permanente** com permissões `whatsapp_business_messaging` e `whatsapp_business_management` → `WHATSAPP_CLOUD_TOKEN`.
  4. Crie e aprove os *templates* de mensagem exigidos pela Meta para mensagens iniciadas pela empresa.

#### Caminho B — Webhook HTTPS Próprio (Evolution API / Z-API / n8n)
- **Passo a passo:** configure sua instância (ex.: Z-API, Evolution API ou fluxo n8n), obtenha a URL do webhook HTTPS e defina um segredo de validação compartilhado.
- **Variáveis suportadas:**
  - `WHATSAPP_WEBHOOK_URL`
  - `WHATSAPP_WEBHOOK_SECRET`

---

### 2.6. Google AdSense (Monetização por Banners) — *Opcional*
- **Site:** `https://adsense.google.com`
- **Requisitos:** domínio próprio ativo com HTTPS, conteúdo real (anúncios publicados, páginas **Sobre**, **Contato**, **Termos de Uso** e **Política de Privacidade/LGPD** preenchidas).
- **Passo a passo:**
  1. Cadastre o domínio principal no Google AdSense.
  2. Copie o **Publisher ID** (`ca-pub-XXXXXXXXXXXXXXXX`) e os **Slot IDs** dos blocos de anúncio criados.
  3. No portal, entre como administrador em `/admin/publicidade`, informe o `Publisher ID`, cadastre os slots e ative o AdSense.
  4. O portal já gera/serve o conteúdo do arquivo `ads.txt` pela rota `/ads.txt` conforme configuração salva.

---

### 2.7. Pagamentos PIX / Planos Pagos — *Decisão Comercial Pendente*
> **Importante (verdade operacional):** atualmente, `/planos` gera QR Code e BR Code PIX localmente em modo demonstrativo/simulado; **ainda não há baixa automática de pagamento conectada a um banco/PSP real**. A variável `PIX_WEBHOOK_SECRET` é verificada no painel de prontidão (`/api/system/readiness`), mas a integração efetiva depende da escolha do provedor.

**Provedores recomendados para o Brasil (escolha 1 antes de cobrar planos em produção):**
- **Asaas** (`https://www.asaas.com`) — ótimo para assinaturas recorrentes, PIX automático e boleto no Brasil.
- **Mercado Pago** (`https://www.mercadopago.com.br/developers`) — aprovação rápida e PIX instantâneo.
- **Efí Bank / Gerencianet** (`https://sejaefi.com.br`) — API PIX direta com taxas competitivas.
- **Pagar.me** (`https://pagar.me`) ou **Stripe** (`https://stripe.com/br`) — ideal para cartão de crédito + assinatura.

**O que será necessário após escolher o provedor:**
1. Abrir conta PJ (MEI/CNPJ) no provedor escolhido e concluir a verificação KYC.
2. Obter as credenciais de produção (API Key / Client ID + Client Secret / Webhook Secret).
3. Implementar o endpoint real de criação de cobrança + validação de assinatura do webhook de confirmação no `server.ts`.

---

### 2.8. Google Cloud Console & Central Multicanal OAuth (YouTube & Google Ads)
- **Site:** `https://console.cloud.google.com`
- **Conta necessária:** a mesma conta Google Corporativa utilizada no Google AI Studio / Gemini (`admin@seudominio.com.br` ou e-mail operacional).
- **Para que serve:** autorizar o envio automático de vídeos e Shorts criados no Estúdio para canais do YouTube (`YouTube Data API v3`) e a criação/sincronização de campanhas patrocinadas no Google Ads (`Google Ads API`).

**Passo a passo para obter `GOOGLE_OAUTH_CLIENT_ID` e `GOOGLE_OAUTH_CLIENT_SECRET`:**
1. Acesse o **Google Cloud Console** e selecione ou crie um projeto (ex.: `caminhoes-a-venda-prod`).
2. Em **APIs e Serviços → Biblioteca**:
   - Pesquise e ative a **YouTube Data API v3**.
   - Pesquise e ative a **Google Ads API**.
3. Em **APIs e Serviços → Tela de permissão OAuth (OAuth consent screen)**:
   - Escolha o tipo de usuário: **Externo** (ou Interno se possuir Google Workspace corporativo).
   - Nome do aplicativo: `Caminhões à Venda`.
   - E-mail de suporte e dados de contato: informe seu e-mail administrativo.
   - Na etapa de **Escopos (Scopes)**, clique em *Adicionar ou remover escopos* e selecione:
     - `https://www.googleapis.com/auth/youtube.upload` (Upload de vídeos e Shorts)
     - `https://www.googleapis.com/auth/youtube.readonly` (Consulta de canal conectado)
     - `https://www.googleapis.com/auth/adwords` (Gerenciamento de campanhas Google Ads)
   - Na etapa de **Usuários de teste (Test users)**, adicione os e-mails das contas Google e canais do YouTube que farão login enquanto o app estiver em modo de teste.
4. Em **APIs e Serviços → Credenciais**:
   - Clique em **+ Criar Credenciais → ID do cliente OAuth**.
   - Tipo de aplicativo: selecione **Aplicativo da Web**.
   - Nome: `Caminhões à Venda - Central Multicanal`.
   - **Origens JavaScript autorizadas**:
     - Produção: `https://seudominio.com.br`
     - Desenvolvimento: URL do applet no AI Studio (ex.: `https://ais-dev-...run.app` ou `http://localhost:3000`)
   - **URIs de redirecionamento autorizados (Callback URLs)**:
     - `https://seudominio.com.br/auth/multichannel/google_ads/callback`
     - `https://seudominio.com.br/auth/multichannel/youtube/callback`
     - *(Para testes no ambiente dev do AI Studio)*: adicione a URL informada pelo servidor em `/admin/divulgacao` (ex.: `https://ais-dev-...run.app/auth/multichannel/youtube/callback`).
5. Copie o **ID do cliente** gerado para `GOOGLE_OAUTH_CLIENT_ID` e a **Chave secreta** para `GOOGLE_OAUTH_CLIENT_SECRET`.
6. Cadastre essas duas variáveis em **Settings > Secrets** no AI Studio ou no painel de ambiente da sua hospedagem.

**Modo Assistido / Fallback Oficial sem Burocracia:**
- Se você ainda não tiver uma conta MCC aprovada no Google Ads ou quiser publicar no YouTube sem configurar o projeto Google Cloud:
  - O **Estúdio de Anúncios Pagos** gera e exporta a planilha **CSV oficial pronta para o Google Ads Editor** em 1 clique (com títulos de 30 caracteres, descrições de 90 caracteres, palavras-chave exatas e negativas).
  - O **Estúdio de Vídeo IA** gera o arquivo MP4 finalizado (H.264/AAC), o título otimizado para SEO com `#Shorts`, a descrição completa com capítulos e as tags prontas para você fazer o upload diretamente no **YouTube Studio**.

**Variáveis suportadas:**
- `GOOGLE_OAUTH_CLIENT_ID`
- `GOOGLE_OAUTH_CLIENT_SECRET`
- `GOOGLE_ADS_DEVELOPER_TOKEN` *(opcional — para mutações diretas via Google Ads API)*
- `GOOGLE_ADS_CUSTOMER_ID` *(opcional — ID da conta no Google Ads)*

---

### 2.9. Domínio, DNS, Hospedagem e Ferramentas de Crescimento
| Serviço | Sugestões | Para que serve |
| :--- | :--- | :--- |
| **Registro de Domínio** | Registro.br (`.com.br`) ou Cloudflare Registrar (`.com`) | Endereço oficial do portal |
| **DNS + SSL + CDN** | Cloudflare (plano gratuito) | HTTPS automático, proteção DDoS, gestão fácil de SPF/DKIM/DMARC |
| **Hospedagem Full-Stack (Node + FFmpeg)** | Railway, Render, Fly.io, Cloud Run ou VPS (Hetzner/Contabo/DigitalOcean) | Rodar `server.ts` (Express) + build Vite + `ffmpeg` para vídeos MP4 |
| **Código-fonte** | GitHub (repositório privado) | Versionamento, CI e deploy contínuo |
| **SEO / Indexação** | Google Search Console (`search.google.com/search-console`) | Indexar páginas de anúncios e monitorar buscas orgânicas |
| **Tráfego & Métricas** | Google Analytics 4 (`analytics.google.com`) | Medir visitantes reais, páginas mais vistas e origem de tráfego |
| **Redes Sociais Oficiais** | Instagram, Facebook, YouTube, TikTok e WhatsApp Business | Divulgação de estoque, Reels/Shorts gerados no Estúdio e captação de revendas |

---

## 3. Modelo de Variáveis de Ambiente para Produção

Use esta lista como referência para cadastrar no painel de **Secrets / Environment Variables** do servidor (sem preencher neste arquivo):

```env
# Obrigatórias em produção
NODE_ENV=production
APP_URL=https://seudominio.com.br
SESSION_SECRET=

# Banco de dados e storage (Supabase)
SUPABASE_URL=
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_STORAGE_BUCKET=

# Inteligência Artificial (Google Gemini)
GEMINI_API_KEY=
GEMINI_API_KEY_2=
GEMINI_API_KEYS=
GEMINI_ACCOUNT_LABELS=

# E-mail automático (Resend - opcional)
RESEND_API_KEY=
RESEND_FROM_EMAIL=

# WhatsApp automático (opcional: Meta Cloud API ou Webhook próprio)
WHATSAPP_CLOUD_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_WEBHOOK_URL=
WHATSAPP_WEBHOOK_SECRET=

# Webhook de confirmação PIX (após integrar PSP real)
PIX_WEBHOOK_SECRET=

# Central Multicanal de Divulgação — Google Ads & YouTube Data API v3
GOOGLE_OAUTH_CLIENT_ID=
GOOGLE_OAUTH_CLIENT_SECRET=
GOOGLE_ADS_DEVELOPER_TOKEN=
GOOGLE_ADS_CUSTOMER_ID=

# Central Multicanal de Divulgação — Meta (Facebook & Instagram)
META_APP_ID=
META_APP_SECRET=
META_ACCESS_TOKEN=
```

---

## 4. Checklist Completo de Lançamento

### Fase 1 — Infraestrutura e Domínio (Pré-lançamento)
- [ ] Registrar domínio principal (`.com.br`) e configurar DNS no Cloudflare com HTTPS/SSL **Full (Strict)**.
- [ ] Criar os e-mails obrigatórios (`admin@`, `contato@`, `suporte@`, `comercial@`, `noreply@`) com 2FA ativo.
- [ ] Configurar registros DNS **SPF**, **DKIM** e **DMARC** para garantir entrega de e-mails fora da caixa de spam.
- [ ] Criar projeto no Supabase (`sa-east-1`), aplicar `supabase/schema_profiles_rls.sql` e conferir que o RLS bloqueia escalonamento para `admin`.
- [ ] Configurar hospedagem Node.js com `ffmpeg` instalado (necessário para finalização MP4 H.264 no Estúdio de Vídeo).
- [ ] Cadastrar todas as variáveis obrigatórias no ambiente de produção (`NODE_ENV=production`, `APP_URL`, `SESSION_SECRET`, chaves Supabase e `GEMINI_API_KEY`).

### Fase 2 — Segurança e Qualidade Técnica
- [ ] Rodar localmente antes do deploy: `npm run lint`, `npm test` e `npm run build`.
- [ ] Conferir em produção que o seletor de troca rápida de perfil (`import.meta.env.DEV`) **não aparece** no cabeçalho.
- [ ] Criar a conta real de **Administrador** no banco e testar login/logout, renovação de sessão e rate limit.
- [ ] Acessar `/admin/desenvolvedor` e conferir o painel de prontidão (`/api/system/readiness`) sem alertas críticos.
- [ ] Verificar que `/robots.txt`, `/sitemap.xml` e `/ads.txt` respondem corretamente no domínio oficial.
- [ ] Confirmar que `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET` e `GEMINI_API_KEY` **não** aparecem em nenhum arquivo do bundle (`dist/`).

### Fase 3 — Conteúdo Real e Vitrine Comercial
- [ ] Atualizar telefone, e-mail, slogan e textos institucionais em `/admin/aparencia`.
- [ ] Revisar textos legais nas rotas `/institucional/termos`, `/institucional/privacidade`, `/institucional/seguranca` e `/institucional/sobre` (incluindo CNPJ/razão social e e-mail LGPD).
- [ ] Substituir ou separar claramente dados de demonstração antes da abertura pública.
- [ ] Cadastrar as primeiras **revendas parceiras reais** (meta inicial sugerida: 5 a 15 lojas) com logo, cidade/UF, WhatsApp verificado e estoque vinculado.
- [ ] Publicar um catálogo inicial real (meta sugerida: 20 a 50 veículos pesados com fotos nítidas, preço real, ano, KM e tração) para o portal nunca abrir vazio.
- [ ] Definir política comercial inicial: começar com **anúncios gratuitos / período promocional de lançamento** até a integração do PSP PIX real estar concluída.

### Fase 4 — Testes Reais Antes de Divulgar (Desktop + Celular Android e iPhone)
- [ ] **Fluxo Comprador:** buscar por estado/categoria/preço, abrir detalhe do caminhão, testar zoom de fotos, comparar 2–3 veículos, salvar favoritos e clicar em WhatsApp/Chat.
- [ ] **Fluxo Revenda/Vendedor:** criar conta, publicar anúncio com fotos e desfoque de placa, editar preço/status (`Reservado` / `Vendido`), gerar Ficha Técnica PDF, Recibo/Contrato PDF e arte/vídeo no Estúdio.
- [ ] **Fluxo Admin:** aprovar/rejeitar anúncio em `/admin/pendentes`, verificar revenda, ajustar aparência e checar auditoria.
- [ ] **Navegação Mobile:** testar em celular real os botões **Voltar**, menu mobile, gesto de arrastar da borda esquerda para voltar, instalação como PWA e velocidade de carregamento no 4G.

### Fase 5 — Dia do Lançamento e Primeiros 30 Dias
- [ ] **Dia 0 (Lançamento controlado / Soft Launch):** liberar primeiro para 5–10 revendas parceiras e amigos do setor testarem cadastro e publicação por 48–72 horas; corrigir qualquer atrito imediato.
- [ ] **Indexação Google:** verificar o domínio no Google Search Console e enviar o `sitemap.xml`.
- [ ] **Analytics:** conferir se os acessos e eventos principais estão sendo medidos no Google Analytics 4.
- [ ] **Divulgação Orgânica:** publicar vídeo/carrossel de lançamento (gerado no próprio Estúdio do portal) no Instagram, Facebook, YouTube Shorts, TikTok e grupos de caminhoneiros/revendas.
- [ ] **Captação de Revendas:** enviar convite direto pelo WhatsApp comercial oferecendo **cadastro gratuito de fundadores + destaque inicial** para lojas que cadastrarem seu estoque no primeiro mês.
- [ ] **Rotina Semanal Pós-Lançamento:**
  - Moderar fila de pendentes diariamente (`/admin/pendentes`) para nenhum anunciante esperar mais de 24h.
  - Acompanhar métricas reais (anúncios ativos, buscas mais feitas, cliques em WhatsApp vs leads confirmados, erros no servidor).
  - Verificar gastos/cotas no Google Cloud (Gemini) e uso de banco/storage no Supabase.
  - Confirmar backups automáticos ativos no Supabase.

---

## 5. Ordem Recomendada para Começar Hoje (Resumo Rápido)

1. **Domínio + E-mail:** registrar domínio `.com.br` e criar `admin@`, `contato@`, `comercial@` e `suporte@`.
2. **Banco + IA:** criar contas no **Supabase** e no **Google AI Studio** e guardar as chaves no gerenciador de senhas.
3. **Hospedagem:** escolher provedor Node.js (com FFmpeg), configurar variáveis de ambiente e apontar o DNS via Cloudflare.
4. **Soft Launch gratuito:** colocar revendas parceiras iniciais com estoque real, validar tudo no celular e só depois ativar AdSense e cobrança de planos pagos com PSP PIX real.
