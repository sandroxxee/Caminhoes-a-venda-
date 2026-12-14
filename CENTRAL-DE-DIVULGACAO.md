# Central de Divulgação Multicanal — Caminhões à Venda

Documentação técnica e funcional do motor de divulgação multicanal, seletor de posicionamentos, inspetor dinâmico de formatos, fila de distribuição e módulo de campanhas patrocinadas da plataforma **Caminhões à Venda**.

---

## 1. Visão Geral e Propósito

A **Central de Divulgação** é o módulo centralizador de distribuição de estoque da plataforma Caminhões à Venda. Ela substitui abordagens genéricas ou disparos desordenados por uma arquitetura multicanal estruturada, permitindo que cada caminhão cadastrado no estoque seja adaptado com máxima fidelidade visual e técnica para cada plataforma de mídia, rede social, classificado e canal de mensagens.

### Objetivos Principais
1. **Fonte Única da Verdade**: Utilizar o cadastro original do anúncio (fotos reais, ficha técnica, preço, quilometragem, ano e contato) como fonte exclusiva de dados, sem imagens genéricas nem sobreposição das fotos originais.
2. **Qualidade Máxima de Imagem (2x Supersampling)**: Renderização gráfica de alta resolução em Canvas com supersampling (resolução real de até 2160×2160 px para formato quadrado 1:1 e 1080×1920 px para vertical 9:16), preservando nitidez de texto, selos de compra segura e especificações mecânicas.
3. **Distribuição Transparente e Auditável**: Separação clara entre publicação orgânica, compartilhamento assistido, envio para classificados e criação de campanhas de tráfego pago, sem falsas simulações de sucesso.
4. **Isolamento de Estoque (Segurança RBAC)**: No painel do vendedor/revenda (`/painel/divulgacao`), o usuário gerencia estritamente os seus próprios veículos aprovados. No painel administrativo (`/admin/divulgacao`), o operador gerencia todo o catálogo com ferramentas ampliadas de moderação e APIs oficiais.

---

## 2. Seção B: Selecionar Posicionamentos & Inspecionar Formato

A seção **B. SELECIONAR POSICIONAMENTOS & INSPECIONAR FORMATO** foi projetada para que o operador ou revendedor possa escolher múltiplos destinos simultaneamente, enquanto inspeciona detalhadamente a prévia, cópia e parâmetros técnicos de cada canal sem perder a seleção dos outros.

### 2.1 Canais e Posicionamentos Suportados

| Plataforma | Posicionamento | Proporção | Dimensões Recomendadas | Tipo de Mídia | Características Específicas |
|---|---|---|---|---|---|
| **Facebook** | Facebook Feed | `1:1` | 1080 × 1080 px (até 2160×2160 px) | Imagem / Carrossel | Link clicável para o portal, ficha completa, galeria de fotos |
| **Facebook** | Facebook Stories | `9:16` | 1080 × 1920 px | Híbrido (Arte/Vídeo) | Tela cheia vertical, chamada de preço e toque no link |
| **Facebook** | Facebook Reels | `9:16` | 1080 × 1920 px | Vídeo vertical | Gancho rápido de 3 segundos, áudio comercial e legenda técnica |
| **Facebook** | Facebook Marketplace | `1:1` | 1080 × 1080 px | Imagem + Dados | Cadastro assistido estruturado na categoria Veículos Pesados |
| **Instagram** | Instagram Feed | `1:1` | 1080 × 1080 px | Imagem | Gancho nas primeiras 2 linhas, ficha técnica e até 15 hashtags |
| **Instagram** | Instagram Stories | `9:16` | 1080 × 1920 px | Híbrido (Arte/Vídeo) | Otimizado para Sticker de Link (portal ou WhatsApp) |
| **Instagram** | Instagram Reels | `9:16` | 1080 × 1920 px | Vídeo vertical | Vídeo dinâmico 9:16 com especificações do chassi e implemento |
| **YouTube** | Vídeo Horizontal | `16:9` | 1920 × 1080 px | Vídeo horizontal | Título SEO automotivo (<= 100 caracteres), descrição completa e tags |
| **YouTube** | YouTube Shorts | `9:16` | 1080 × 1920 px | Vídeo vertical (<= 60s) | Tag `#Shorts` obrigatória, preço em evidência e link fixado |
| **Google Ads** | Rede de Pesquisa | Texto | RSA (Headlines 30c / Descrições 90c) | Texto responsivo | Anúncio responsivo de busca focado em intenção de compra |
| **Google Ads** | Rede de Display | `16:9` / `1:1` | 1200 × 628 px e 1080 × 1080 px | Imagem gráfica | Banners responsivos para portais de logística e agronegócio |
| **Google Ads** | Demand Gen | Multiformato | 1080 × 1080 px e 1080 × 1920 px | Híbrido | Impacto em YouTube Feed, Discover e Gmail |
| **Google Ads** | Performance Max | Multiformato | Grupo de recursos integrado | Híbrido | Combina imagens, vídeos, títulos e sinais de audiência compradora |
| **Classificados**| Mercado Livre | `listing` | Ficha Oficial MLB1743 (1200 × 900 px)| Item de catálogo | Mapeamento dinâmico da categoria Caminhões com atributos obrigatórios |
| **Classificados**| OLX | `4:3` | 1024 × 768 px | Item de catálogo | Título limpo, atributos de tração/carroceria e localização |
| **Classificados**| Webmotors | `4:3` | Formato padrão de pesados | Item de catálogo | Estrutura para integração com classificados especializados |
| **WhatsApp** | Card Comercial | `1:1` | Card quadrado + link | Mensagem formatada | Negrito nativo (`*`), ficha resumida, selo e link limpo |
| **WhatsApp** | Conversa Direta | Texto | Link direto `wa.me` | Mensagem direta | Texto pré-formatado para iniciar negociação com 1 clique |
| **WhatsApp** | Status Vertical | `9:16` | 1080 × 1920 px | Arte vertical | Card vertical para Status do anunciante ou vendedor |
| **Adicionais** | TikTok | `9:16` | 1080 × 1920 px (<= 60s) | Vídeo vertical | Vídeo dinâmico com trilha, legenda curta e hashtags do setor |
| **Adicionais** | Kwai | `9:16` | 1080 × 1920 px | Vídeo vertical | Foco em caminhoneiros e motoristas autônomos regionais |
| **Adicionais** | Telegram | `1:1` | Post com foto + Markdown | Híbrido | Markdown estruturado para grupos e canais públicos de pesados |
| **Adicionais** | E-mail Comercial | `16:9` | Newsletter HTML responsiva | HTML / CCO | Newsletter pronta em HTML com múltiplos veículos e links UTM |

---

## 3. Controles do Seletor

A interface dispõe de comandos ágeis e intuitivos:
- **Marcar Todos**: Seleciona todos os posicionamentos disponíveis em um clique para campanhas amplas.
- **Apenas Atual**: Isola a seleção no posicionamento que está em foco na tela de prévia.
- **Limpar Seleção**: Desmarca todos os itens para reinício da montagem.
- **Contador Dinâmico**: Exibe em tempo real a quantidade de posicionamentos selecionados (ex: `23 ativo(s)` quando todos os canais suportados estão marcados).
- **Seleção Independente**: Clicar no nome ou rótulo de um posicionamento abre sua respectiva pré-visualização e dados técnicos **sem alterar ou desmarcar** os demais itens previamente selecionados.
- **Adaptação Fiel por Posicionamento**: O adaptador comercial do WhatsApp (`WhatsAppCommercialAdapter`) resolve dinamicamente as especificações e o `placementId` exato entre `whatsapp_comercial` (`1:1`), `whatsapp_direto` (`text`) e `whatsapp_status` (`9:16`).

---

## 4. Inspecionar Formato & Painel de Pré-visualização Dinâmica

Para cada posicionamento focado, o operador visualiza imediatamente:
1. **Proporção Geométrica**: Indicador visual de aspecto (`1:1`, `9:16`, `16:9`, `4:3`, `listing`, `text`).
2. **Dimensões Recomendadas**: Resolução recomendada em pixels para exportação e veiculação.
3. **Prévia Visual em Tempo Real**: Renderização ao vivo da foto original do anúncio adaptada no formato com dados de ano, quilometragem, tração, localização, preço em destaque e botão de ação comercial.
4. **Área Segura e Enquadramento**: Enquadramento inteligente que protege a integridade visual da cabine, faróis, implemento e dados textuais contra cortes nas margens das interfaces (ex: stories/reels).
5. **Texto Adaptado**: Título e corpo do texto ajustados automaticamente para o tamanho máximo permitido por cada canal (ex: 2.200 caracteres no Instagram, 100 caracteres no YouTube, 30/90 caracteres no Google Ads RSA).
6. **Legenda e Hashtags Segmentadas**: Montagem de até 15 hashtags específicas do modelo, marca, estado e segmento rodoviário (ex: `#Scania #R450 #CaminhoesSP #TransporteRodoviario`).
7. **Chamada Comercial (CTA)**: Definição clara da ação desejada (ex: "Chamar no WhatsApp", "Ver Anúncio no Portal", "Consultar Disponibilidade").
8. **Link Rastreável (UTM)**: Geração de link limpo com parâmetros UTM completos (`utm_source`, `utm_medium`, `utm_campaign`, `utm_content`) para mensuração precisa na origem.
9. **Inspetor de Payload Oficial**: Prévia do JSON técnico enviado para as APIs externas oficiais (Graph API, Google Ads API, Mercado Livre Items API).

---

## 5. Adaptação dos Materiais (Princípio da Fonte Única)

A plataforma obedece rigorosamente às diretrizes de integridade visual e operacional:
- **Sem Fotos Aleatórias**: Nunca utiliza fotos de bancos genéricos ou modelos não correspondentes.
- **Preservação das Fotos Originais**: Os arquivos originais cadastrados pelo vendedor permanecem intactos; o motor cria cópias de trabalho em memória ou temporárias com enquadramento proporcional.
- **Sem Distorção**: Nenhuma imagem é esticada ou deformada. É aplicado corte proporcional centrado (`cover`) com margem de segurança.
- **Motor de Renderização em Alta Resolução (2x Supersampling)**: Utiliza `window.devicePixelRatio = 2` ou escala dobrada no Canvas, renderizando elementos em alta densidade de pixels (2160×2160 px para 1:1) com `imageSmoothingQuality = 'high'`.

---

## 6. Fila de Distribuição & Monitoramento de Tarefas

Cada posicionamento selecionado gera uma **tarefa independente** na fila de distribuição. Isso assegura que o sucesso ou falha de uma rede social (ex: Instagram) não interfira na publicação de outro destino (ex: Mercado Livre ou WhatsApp).

### Estrutura de Cada Tarefa
- **Anúncio de Origem**: ID, título, preço e foto do caminhão.
- **Plataforma & Posicionamento**: Destino específico da tarefa (ex: `facebook_organic` / `facebook_feed`).
- **Material Gerado**: Título, descrição, hashtags, links e criativo adaptado.
- **Método de Distribuição**:
  - `api_oficial`: Disparo automatizado via chamadas de API autenticadas.
  - `manual_assistido`: Fluxo assistido com cópia de texto, download do criativo e redirecionamento para o app oficial.
- **Situação (Status Auditável)**:
  1. `preparando`: Adaptando imagens, copy e links.
  2. `aguardando_aprovacao`: Retido na fila até validação manual do gestor.
  3. `pronto_para_publicar`: Material pronto para disparo imediato.
  4. `publicado`: Concluído com sucesso e identificador registrado.
  5. `em_analise`: Submetido à aprovação de políticas externas da plataforma.
  6. `reprovado`: Recusado pelas regras da plataforma ou pelo operador.
  7. `pausado`: Temporariamente suspenso.
  8. `erro_integracao`: Falha de rede, token expirado ou pendência de credenciais.
- **Ações Disponíveis**:
  - **Aprovar**: Libera a tarefa para envio.
  - **Confirmar Publicação Assistida**: Registra que a postagem foi realizada manualmente.
  - **Disparar API Oficial**: Envia imediatamente para a API conectada.
  - **Retentar**: Reexecuta tarefas com erro (limite seguro de até 3 tentativas para evitar duplicidade).
  - **Pausar**: Interrompe o agendamento da tarefa.
  - **Remover**: Exclui a tarefa da fila.

---

## 7. Diferenciação Crucial: Publicação Orgânica vs. Criação de Campanhas Pagas

O sistema separa explicitamente ações orgânicas de investimentos publicitários:

```
┌────────────────────────────────────────────────────────────────────────┐
│                      CENTRAL DE DIVULGAÇÃO                             │
├───────────────────────────────────┬────────────────────────────────────┤
│      PUBLICAÇÃO ORGÂNICA /        │       CAMPANHAS PATROCINADAS       │
│      COMPARTILHAMENTO ASSISTIDO   │       (MÍDIA PAGA / ADTECH)        │
├───────────────────────────────────┼────────────────────────────────────┤
│ • Publicação no Feed/Stories/Reels│ • Meta Ads (Facebook & Instagram)  │
│ • Envio para grupos WhatsApp      │ • Google Ads (Search, Display,     │
│ • Postagem em canais do Telegram  │   Demand Gen, Performance Max)     │
│ • Cadastro em classificados       │ • Orçamento diário e teto total    │
│ • Custo de veiculação: R$ 0,00    │ • Geolocalização por raio em km    │
│ • Ação imediata ou agendamento    │ • Segmentação B2B de frotistas     │
│                                   │ • CONFIRMAÇÃO EXPLÍCITA OBRIGATÓRIA│
└───────────────────────────────────┴────────────────────────────────────┘
```

> **Aviso de Segurança Financeira**:
> A geração de uma imagem ou criativo publicitário **nunca** é tratada como criação de campanha concluída. Toda campanha paga exige que o administrador confirme conscientemente o orçamento diário, data de início/fim e forma de pagamento na conta de anúncios.

---

## 8. Segurança, OAuth & Verdade Operacional

- **Criptografia AES-256-GCM no Backend**: Tokens de acesso e chaves de APIs oficiais da Meta, Google, YouTube e Mercado Livre são armazenados com criptografia autenticada de 256 bits (`metaCrypto.ts`). O navegador nunca recebe credenciais brutas nem secrets.
- **Zero Falsas Simulações**: Se uma integração não possuir credenciais configuradas nos Secrets do ambiente (ex: `META_APP_ID`, `GOOGLE_ADS_DEVELOPER_TOKEN`), o sistema apresenta claramente a pendência técnica e oferece imediatamente o **fluxo assistido**, garantindo que o usuário consiga trabalhar sem bloqueios.
- **Isolamento de Contas e Estoque**: No modo revendedor/painel (`isPanelMode = true`), o usuário tem acesso restrito ao seu próprio inventário, impedindo qualquer vazamento de leads ou dados entre lojistas concorrentes.

---

## 9. Mapeamento dos Arquivos Principais

| Arquivo | Responsabilidade |
|---|---|
| `src/pages/AdminDivulgacao.tsx` | Workspace completo com **7 abas**: Central Multicanal, WhatsApp, E-mail, Redes & Materiais (XML/Telegram), Tráfego Pago, Portal & Banner Global e Histórico (operando em `/admin/divulgacao` e em modo isolado em `/painel/divulgacao`). |
| `src/components/MultichannelDistributionHub.tsx` | Seletor de 23 posicionamentos, inspetor dinâmico de formatos, gerador de criativo, fila de monitoramento OAuth e configurador de mídia paga. |
| `src/components/PaidAdsIntelligencePanel.tsx` | Painel de tráfego pago inteligente para Meta Ads, Google Ads, YouTube Ads e TikTok Ads (estrutura de campanha, criativos 1:1/9:16, UTMs e integração com feeds Meta AIA). |
| `src/components/DealerXmlAndTelegramPanel.tsx` | Importador e sincronizador de Feeds XML de revendas (DMS) com prévia, agendador server-side (`1h/6h/24h`) e baixa automática de vendidos, além da configuração de Bot do Telegram. |
| `src/components/ManualQueueRunner.tsx` | Executor assistido 1-a-1 para fila manual quando o canal não possui credencial OAuth ativa. |
| `src/components/ChannelAttributionPanel.tsx` | Relatório de atribuição de visitas reais por origem/canal UTM (`POST /api/multichannel/attribution/visit` e `GET /api/multichannel/attribution/summary`). |
| `src/components/ExtraMassSharePanel.tsx` | Exportação de pacotes para LinkedIn B2B, X/Twitter, SMS, Vitrine QR, Cartão Open Graph e CSVs. |
| `src/components/BroadcastHistoryPanel.tsx` | Histórico persistido de campanhas e canais disparados (`/api/broadcast/campaigns`). |
| `src/utils/multichannelEngine.ts` | Motor de adaptação multicanal: especificações técnicas de cada formato (`PLACEMENT_FORMAT_SPECS`), adaptadores por plataforma, cálculo de orçamentos e validação estrita. |
| `src/services/multichannelService.ts` | Camada de serviços para comunicação segura com os **23 endpoints** de `/api/multichannel/*`. |
| `src/utils/multichannelServerHandler.ts` | Handlers Express de OAuth + callbacks, persistência de tarefas, campanhas pagas, webhooks, XML DMS, Telegram e atribuição UTM. |
| `src/utils/paidAdsCreativeCanvas.ts` | Motor de desenho e renderização em Canvas dos criativos 1:1 e 9:16 com as fotos originais do veículo, selos FIPE e CTA. |
| `src/utils/smartShareCardRenderer.ts` | Renderizador em alta resolução (2x supersampling) para cartões comerciais de oportunidade com 4 colunas de especificações e selo Compra Segura. |

---

## 10. Feeds Automotivos, XML DMS e Atribuição UTM (Operacionais Hoje)

- **Feeds Meta AIA (Automotive Inventory Ads)**: `GET /api/feeds/meta-aia.xml` e `GET /api/feeds/meta-aia.csv` gerados diretamente a partir do estoque aprovado no servidor.
- **Sincronizador XML de Revendas (DMS)**: rotas `/api/multichannel/xml-feeds*` permitem cadastrar URLs de feed da loja, pré-visualizar novos itens/atualizações, aplicar em lote e ativar o agendador com baixa automática quando um veículo sai do XML.
- **Telegram Bot**: configuração em `POST /api/multichannel/accounts/telegram/configure` para envio direto em canais/grupos quando `TELEGRAM_BOT_TOKEN` ou o token do bot estiver configurado.
- **Atribuição UTM Real**: visitas com parâmetros UTM são contabilizadas separadamente de cliques em WhatsApp e leads LGPD, mantendo transparência total entre alcance, visita e contato.

