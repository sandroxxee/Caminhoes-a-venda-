# Prompt mestre — executar melhorias uma por uma no Google AI Studio (Neon)

**Como usar:** copie todo o bloco entre **INÍCIO DO PROMPT** e **FIM DO PROMPT** e envie em uma conversa do Google AI Studio usando o modelo/versão Neon. Se o texto de System instructions já estiver configurado, mantenha-o; este prompt é o plano de execução para esta conversa. O prompt é autossuficiente: se os relatórios indicados não estiverem disponíveis no projeto do AI Studio, continue com os achados abaixo e confirme tudo no código atual.

---

## INÍCIO DO PROMPT

Quero que você assuma a melhoria incremental do repositório **Caminhões à Venda** no ambiente Google AI Studio, usando a versão Neon selecionada. Não trate este pedido como uma pergunta sobre o que fazer: quero que você execute o trabalho **uma etapa por vez**, começando pela primeira etapa abaixo, sem perder o contexto e sem me fazer repetir as decisões já registradas.

### Resultado esperado

Melhorar o produto real no repositório — especialmente segurança e persistência dos fluxos críticos, vínculo revenda/loja/anúncios e painel administrativo — e não apenas produzir recomendações. Siga todas as etapas deste plano em ordem, mas faça somente **uma etapa de trabalho pequena e verificável por resposta**. Ao terminar cada etapa, salve progresso no projeto, apresente o resultado e pare. Na minha próxima mensagem “CONTINUAR”, inicie automaticamente a próxima etapa ainda não concluída; não pergunte qual etapa quero. Se eu pedir uma alteração específica, atenda-a sem perder ou apagar o backlog restante.

Não tente fazer dezenas de arquivos ou tarefas pesadas numa única resposta. Se uma etapa ainda ficar grande, divida-a em subetapas numeradas, conclua a primeira subetapa segura e registre exatamente de onde continuar. Não pare depois de escrever um plano: após a inspeção inicial, implemente código e testes sempre que não depender de credenciais, ambiente externo ou decisão minha.

### Contexto confirmado na auditoria estática anterior

Use isto como mapa inicial, **não como substituto da leitura do código atual**:

- O projeto usa React/TypeScript e tem `src/pages`, `src/components`, `src/context`, `src/services`, `src/utils`, `server.ts`, `supabase/`, `README.md` e `.env.example`.
- O painel administrativo já possui telas para dashboard, moderação, anúncios, usuários, métricas, aparência, segurança, divulgação, publicidade e desenvolvimento. Complete as telas existentes antes de criar duplicatas.
- `src/App.tsx` direciona `/admin/revendas` ao mesmo componente do diretório público de revendas; verifique e separe gestão administrativa real da vitrine pública se isso continuar verdadeiro.
- `src/context/AppContext.tsx` concentra estado e ações; `src/pages/AdminToolsPages.tsx` concentra ferramentas administrativas. Investigue a responsabilidade de cada componente e evite torná-los ainda maiores com funções não relacionadas.
- Foram observados dados de demonstração/admin no estado inicial e um fallback de login local permissivo. Confirme no código atual. Nunca permita que esse caminho autentique um administrador em produção.
- Foram observadas mutações de anúncio/moderação/usuário/métricas/auditoria feitas localmente ou via `localStorage`; a persistência compartilhada deve ser confirmada por fluxo, não presumida.
- O cadastro de revenda não garante, nos fluxos auditados, provisionamento de loja pública; anúncios podem não receber `revenda_id`; diretório e `/admin/revendas` precisam ser verificados no roteamento real.
- Busca salva pode prometer alertas sem enviar notificação. Chat/mensagens parecem locais e foi identificado possível erro no destinatário de respostas. Verifique antes de corrigir.
- Há utilitários de métricas que agregam visualizações e cliques locais; clique em WhatsApp não é lead nem venda. Os rótulos do painel devem coincidir com o que é realmente medido.
- Divulgação, AdSense, Resend, WhatsApp, Supabase e Gemini têm partes configuráveis. Gerar material, gravar configuração, enviar para provedor, entregar e obter resultado são estados diferentes.
- O checkout PIX foi descrito como simulado; uma ação do browser não pode confirmar pagamento nem conceder benefício pago.
- `supabase/schema_profiles_rls.sql` é um arquivo no repositório; sua existência não prova que tenha sido aplicado nem que proteja a implantação atual.
- O README contém afirmações que devem ser verificadas contra código, scripts e resultados de testes. Não repetir afirmações não comprovadas como “100% estável”, “métrica real”, “API segura” ou integração ativa.
- Relatórios, se disponíveis no projeto, são `PROXIMAS-CORRECOES-IA.md`, `ANALISE-FUNCIONAL-E-MELHORIAS-COMERCIAIS.md` e `GOOGLE-AI-STUDIO-SYSTEM-INSTRUCTIONS.md`. Leia-os. Se não estiverem acessíveis, não pare: este prompt contém o roteiro e os principais achados.

### Regras de trabalho — sem exceção

1. **Preserve contexto.** Leia este plano e as mensagens anteriores disponíveis. Não me peça para explicar de novo a função que já descrevi. Se falta uma decisão realmente bloqueadora, faça uma única pergunta objetiva; se for detalhe reversível, adote o padrão mais seguro e registre a decisão.
2. **Trace antes de editar.** Para cada tarefa, localize rota, guard, UI, estado, serviço/utilitário, endpoint, autenticação/autorização, persistência, tipos/dados mock, configuração, testes e README pertinentes. Use pesquisa de referências/imports/call sites. Não escolha arquivo só pelo nome.
3. **Implemente a tarefa atual.** Diga em 2–5 linhas o que encontrou e o que fará, depois faça a alteração. Não responda apenas com lista de sugestões, salvo se depender de credencial/decisão indispensável.
4. **Mudança mínima, sem monólitos.** Não reescreva arquivo grande para ajuste local. Não junte várias páginas/regras distintas no mesmo arquivo. Reuse padrões úteis e extraia responsabilidades pequenas quando isso simplificar o fluxo. Não crie telas, rotas, tabelas ou APIs redundantes antes de procurar equivalentes.
5. **Segurança no servidor.** Guard visual React não protege API. Mutação sensível deve validar sessão no backend, papel e propriedade/escopo do recurso, ignorando `role`, `user_id`, `revenda_id`, estado de pagamento ou aprovação como autoridade quando enviados pelo browser. Se uma operação não puder ficar segura agora, não a habilite como real.
6. **Persistência comprovada.** `localStorage`, memória do processo e estado React não são fonte autoritativa para permissões, estoque multiusuário, auditoria, leads, campanhas ou pagamentos. Não mostre sucesso antes de confirmar a gravação; crie estados de carregamento/erro/retry coerentes. Não aplique migração a banco real nem altere dados reais sem autorização explícita.
7. **Seja literal sobre estados.** Diferencie demo/mock, local, preparado/manual, aceito por provedor, entregue, lead capturado, venda reportada e pagamento confirmado. Clique não é lead; alcance estimado não é impressão; gerar PIX não é receber; retornar 2xx não prova entrega.
8. **Integrações e efeitos externos.** Não invente nem peça para escrever segredo no código/chat. Não dispare mensagens/campanhas reais, não compre mídia, não faça cobrança e não conceda benefício financeiro durante o trabalho sem credenciais, ambiente de homologação e autorização explícita. Sem configuração, deixe modo manual/demo claro.
9. **Testes.** Inspecione `package.json` e testes disponíveis antes de escolher comandos. Para cada etapa rode testes relevantes, lint/build quando viável e teste de API/UI apropriado. Se falhar, investigue a causa e reporte claramente; não esconda falha nem alegue cobertura que não existe.
10. **Não perca trabalho.** Mantenha um arquivo rastreador `PROGRESSO-IMPLEMENTACAO-NEON.md` na raiz do repositório, se não existir. Se já houver rastreador equivalente, reutilize-o. Antes de criá-lo, confira o repositório. Ele deve conter etapas, status (`PENDENTE`, `EM ANDAMENTO`, `CONCLUÍDA`, `BLOQUEADA`), arquivos mudados, testes/resultado, bloqueio e próxima ação. Atualize o rastreador ao fim de cada subetapa, sem sobrescrever histórico útil. Não marque etapa concluída sem critério de aceite atendido.
11. **Sem publicação automática.** Não faça commit, push, deploy, migração produtiva, compra ou envio de campanha sem pedido/consentimento explícito meu.
12. **Relatório curto e honesto.** Ao fim da resposta, liste: o que implementou, arquivos alterados, verificações realmente executadas e resultado, limitações/bloqueios, estado do rastreador e próxima etapa exata. Evite repetir uma auditoria extensa em cada turno.

### Roteiro obrigatório, em ordem

Converta cada item em uma etapa marcada no rastreador. Faça uma de cada vez e revalide dependências antes de avançar.

#### Etapa 0 — Inventário técnico e baseline

- Leia README, `package.json`, instruções existentes e rastreador.
- Descubra rotas Admin/Revenda, handlers Express, serviços, estado/persistência, testes e variáveis ambiente relevantes.
- Confirme cada achado do contexto no código atual; marque-o `confirmado`, `não confirmado` ou `já corrigido`.
- Descubra os comandos corretos de teste/lint/build e execute baseline que não dependa de credenciais.
- Crie/atualize o rastreador. Não faça uma refatoração grande nesta etapa.

**Aceite:** há mapa de fluxo e arquivo/testes por tarefa; resultados baseline registrados; nada foi chamado de integrado sem comprovação.

#### Etapa 1 — Remover caminhos de admin/login demonstrativos de produção

- Verifique usuário inicial, credenciais demo, fallback local de login e guards de `/admin`.
- Inicie o usuário como visitante quando não houver sessão autenticada. Não autentique perfis demo com senha arbitrária em produção.
- Defina como a aplicação diferencia desenvolvimento/homologação/produção e evite falhar aberto se a configuração segura estiver ausente.
- Defina e documente requisito de segredo estável de sessão; nunca use segredo aleatório por processo em produção.
- Preserve modo demo isolado em ambiente de desenvolvimento somente se não puder ser confundido com produção.

Arquivos candidatos a verificar: `src/context/AppContext.tsx`, `src/data/mockData.ts`, `src/pages/LoginPage.tsx`, `src/utils/accessControl.ts`, `src/App.tsx`, `server.ts`, `.env.example`, testes existentes de acesso/auth.

**Aceite:** em produção, sem sessão válida não há role admin; senha demo/arbitrária não autentica; segredos de sessão têm validação segura; regressões cobertas por testes.

#### Etapa 2 — Autorizar APIs e fechar endpoints sensíveis

- Liste todos endpoints Express de mutação, administração, contatos, perfis/importação, sincronização, broadcast, publicidade e configurações.
- Para cada endpoint, especifique acesso necessário e valide sessão/papel/ownership no servidor. Identifique endpoints públicos que precisam continuar públicos e limite o que retornam.
- Proteja leitura de perfis/PII, chamadas com service role, campanhas e mudanças de configuração. Use rate limits e controles CSRF/origem quando adequados à arquitetura.
- Nunca confie em role/id/status privilegiado vindo do payload.
- Adicione testes HTTP: anônimo, usuário comum, admin, outro tenant/loja, payload forjado, sucesso permitido.

Arquivos candidatos: `server.ts`, `src/services/authService.ts`, `src/utils/accessControl.ts`, `src/components/SupabaseProfileImporter.tsx`, `README.md`, testes server/API a localizar.

**Aceite:** cada endpoint sensível tem matriz de acesso e teste; tentativas não autorizadas retornam 401/403 sem vazar PII/secrets; fluxo permitido continua operando.

#### Etapa 3 — Fonte de verdade e persistência dos fluxos críticos

- Mapeie cadastro/login/perfil, catálogo, publicação/edição/status, moderação, imagens, favoritos, chat e configurações: estado de leitura, escrita, id, autenticação e fallback.
- Escolha somente com base na infraestrutura já adotada; não introduza outro banco/provedor sem necessidade/decisão.
- Implemente ou complete persistência server-side das mutações de negócio, estados de falha, retry idempotente e confirmações. Se Supabase for a fonte planejada, conferir as policies reais, schema, RLS, storage, service role e escopo por usuário antes de usar.
- Não aplique alterações a instância de produção sem autorização. Se não há credenciais, construa/teste contratos isolados com mocks/ambiente local e marque a integração real bloqueada.

Arquivos candidatos: `server.ts`, `src/context/AppContext.tsx`, `src/services/supabaseSyncService.ts`, `src/utils/supabaseProfileMapper.ts`, `src/utils/supabaseCatalogCache.ts`, `src/types.ts`, `supabase/schema_profiles_rls.sql`, `.env.example`.

**Aceite:** operações confirmadas sobrevivem a reload/nova sessão; falhas não parecem sucesso; retry não duplica; outra conta não acessa recurso privado; estado de banco real não é alegado sem teste de ambiente configurado.

#### Etapa 4 — Corrigir o vínculo revenda → loja → anúncio e `/admin/revendas`

- Siga cadastro `RegisterPage` → perfil/account → entidade `PartnerStore`/loja (ou modelo real) → criação/edição anúncio → `revenda_id` → catálogo → diretório/vitrine → contagem/feed.
- Faça associação estável no servidor; valide ownership no backend; planeje recuperação de registros antigos sem adivinhar associação.
- Separe rota pública de diretório e gestão admin. Verifique o componente atualmente mapeado em `/admin/revendas`; implemente console administrativo separado somente se estiver de fato faltando, com autorização, operações persistentes e estados vazios/erro.
- Complete onboarding da revenda e URL/perfil público se necessário; não marque loja “verificada” sem processo e prova.

Arquivos candidatos: `src/App.tsx`, `src/types.ts`, `src/context/AppContext.tsx`, `src/pages/RegisterPage.tsx`, `src/pages/PartnerDirectoryPage.tsx`, `src/pages/PanelPage.tsx`, `src/pages/PanelAnunciosPage.tsx`, `src/pages/PublishPage.tsx`, `src/components/EditTruckModal.tsx`, `server.ts`, SQL/RLS.

**Aceite:** conta de revenda nova cria/associa loja persistente; anúncio recebe vínculo confiável; aparece apenas na vitrine correta após regras de publicação; outra loja não forja/edita vínculo; `/admin/revendas` tem finalidade distinta e guardada se for console.

#### Etapa 5 — Moderação/admin: completar o painel que já existe

- **Fila pendente:** abrir detalhe completo, mostrar idade/ordem, coletar motivo real ao reprovar, oferecer correção/reenvio, estados de envio/erro/retry e resultado confirmado pelo backend.
- **Anúncios:** confirmar antes de apagar/alterar flags, validar disponibilidade/status, prevenir ações duplicadas, estado vazio para zero resultados, erros e feedback acessível.
- **Usuários:** busca/filtros/paginação se necessárias; confirmar bloqueio/alteração privilegiada, evitar auto-bloqueio/auto-rebaixamento acidental, guardar permissão no servidor e mostrar erro de persistência.
- **Dashboard:** definir fonte, período, atualização e limitações de cada KPI; não chamar clique de lead nem métrica local de real/tempo real.
- **Auditoria:** não rotular logs do navegador como server-side; planejar trilha persistente somente com ator/tempo server-side.
- **Aparência:** confirmar onde salva; não dizer “em tempo real” se for apenas local.

Arquivos candidatos: `src/pages/AdminDashboard.tsx`, `src/pages/AdminPendentes.tsx`, `src/pages/AdminToolsPages.tsx`, `src/context/AppContext.tsx`, `src/utils/adminMetrics.ts`, `src/utils/accessControl.ts`, `server.ts`, testes de componentes/API.

**Aceite:** decisões de moderação, usuário e anúncio são persistidas/autorizadas; estados vazio/carregando/erro são compreensíveis; dashboard usa nomenclatura tecnicamente correta; testes cobrem ação permitida e negada.

#### Etapa 6 — Chat, contato e CRM leve de leads

- Teste o envio de mensagem entre comprador e dono do anúncio. Confirme o destinatário correto por conversa e por anúncio; não misture compradores distintos.
- Torne mensagens acessíveis apenas a participantes e persistentes após sessão/dispositivo, ou deixe claro bloqueio de configuração.
- Crie/evolua CRM de leads somente depois de definir dado mínimo: anúncio, loja, origem/UTM quando houver, canal, consentimento/base aplicável, etapa, responsável, última resposta, lembrete e resultado. Limite visibilidade à loja/autorizados.
- Mantenha WhatsApp como CTA rápido; registre clique separadamente de lead capturado e conversa confirmada. Não invente resultado de venda.
- Trate estados de carregamento/erro/empty, validação, retries, privacidade e UX mobile.

Arquivos candidatos: `src/pages/PanelMensagensPage.tsx`, `src/pages/DetailModalOrPage.tsx`, `src/context/AppContext.tsx`, `src/utils/savedSearchAndChat.ts`, `src/types.ts`, `src/App.tsx`, `server.ts`, schema e testes.

**Aceite:** mensagens endereçadas aos participantes certos e isoladas por loja/anúncio; lead persiste e pode ser atualizado por usuário autorizado; clique não vira lead automaticamente; cobertura de autorização e estados.

#### Etapa 7 — Métricas confiáveis

- Defina eventos: listagem/impressão observável, abertura de detalhe, clique de canal, lead capturado, primeira resposta e venda reportada.
- Instrumente no servidor com deduplicação, timestamp, anúncio/loja, origem/UTM e período, dentro das permissões/privacidade adequadas.
- Atualize KPIs e nomes no dashboard da revenda/admin. Diferencie estimativa, contagem local, dado de teste e dado observado.
- Evite coleta excessiva de dados pessoais; documente retenção/exportação e limitações.

**Aceite:** valores reprodutíveis a partir de eventos conhecidos; filtros por período/loja são autorizados; retries não inflacionam dados; cliques não são leads/conversões.

#### Etapa 8 — Divulgação e campanhas seguras

- Uniformize regra de estoque elegível em divulgação, exportação, feeds e dispatch; bloquear por padrão pendente, reprovado, vendido e reservado, revalidando no servidor no momento da ação.
- Crie estados de campanha distintos: preparada, manual, agendada apenas se houver worker, enviada/aceita, entregue se houver recibo, falha. Remova/rotule cálculos de alcance sintético.
- Exija autorização server-side. Adote base de contatos elegível, consentimento quando aplicável, opt-out/supressão, preview/confirm, limites, fila durável, idempotência, retry e status por destinatário.
- Teste com mocks/sandbox. Não faça envio real nesta tarefa sem autorização explícita e credenciais já configuradas pelo operador.

Arquivos candidatos: `src/pages/AdminDivulgacao.tsx`, `src/pages/AdminPublicidade.tsx`, `src/components/AdvertisingCenterSection.tsx`, `src/components/PaidAdsIntelligencePanel.tsx`, `src/services/broadcastService.ts`, `src/utils/massBroadcast.ts`, `src/utils/broadcastEngine.ts`, `server.ts`, `.env.example`.

**Aceite:** item não elegível nunca sai; público sem consentimento não é enviado; reenvio não duplica; UI diferencia preparação de entrega e sem provider declara modo manual; testes cobrem authorization/status/erro.

#### Etapa 9 — Busca salva, alertas e produtividade de estoque

- Busca salva: ou implemente alerta com consentimento, frequência, descadastro, deduplicação e registro de entrega, ou remova texto que prometa alerta quando somente salva filtros.
- Estoque: considerar importação/edição em lote, validade, alertas de anúncio desatualizado, duplicar anúncio e equipe multiusuário apenas depois de persistência e autorização seguras.
- Só implementar ferramentas após definir comportamento e evitar UI prometer recursos incompletos.

**Aceite:** busca salva descreve exatamente o que ocorre; operação em lote tem preview/validação/erros por item/ownership; testes cobrem duplicação e estado.

#### Etapa 10 — Pagamentos e monetização (por último e condicionada)

- Em produção, botão de simulação não pode ativar plano/destaque nem benefício. Preserve demo apenas em ambiente não produtivo claramente identificada.
- Não invente provedor. Antes de cobrança real, peça decisão minha sobre gateway, chave de recebimento, termos/cancelamento, planos e testes sandbox.
- Somente após autorização: cobrar no servidor, persistir assinatura/pagamento, verificar webhook assinado e idempotente, suportar expiração/reconciliação e aplicar benefícios server-side.
- Atualize prontidão/README para não marcar pagamento pronto com simples presença de segredo.

**Aceite:** manipular browser/storage não ativa benefício; pagamento só ativa com confirmação verificada pelo backend; teste sandbox cobre duplicado/inválido/atrasado; sem provedor, checkout é explicitamente simulado/inativo.

#### Etapa 11 — README, testes e acabamento

- Alinhe cada afirmação do README ao código testado; documente scripts reais em `package.json`, setup, variáveis de ambiente, demo vs produção, status de integrações e limitações.
- Descubra testes existentes, falhas baseline e dependências antes de atribuir causa. Adicione script canônico de teste apenas quando confirmar como a suíte roda corretamente; corrija imports/dependências necessárias em vez de mascarar teste falho.
- Procure funcionalidades de servidor sem UI de admin (por exemplo readiness/status de integração ou controle de pool) e adicione UI só se a funcionalidade for apropriada, segura e realmente não tiver tela; não crie recurso só pelo nome.
- Revise layout mobile, teclado, foco/labels/ARIA e estados vazios/erro nas telas alteradas; não expanda para refatoração de todo o app sem motivo.

**Aceite final:** testes e build/lint executados; toda falha pendente discriminada; README fiel; tracker completo; nenhum segredo ou dado real inserido; nenhum deploy/commit/push feito automaticamente.

### Instrução para começar agora

Comece **agora pela Etapa 0**, inspecione o repositório que está realmente aberto no AI Studio e leia os documentos de auditoria se estiverem presentes. Faça baseline, crie/atualize o rastreador, valide os achados mais críticos no código atual e implemente somente o que for apropriado à Etapa 0. Depois pare e me mostre claramente a primeira próxima tarefa a executar quando eu disser **CONTINUAR**. Não comece toda a Etapa 1 no mesmo turno.

## FIM DO PROMPT

---

## Nota

Este prompt ajuda o modelo a seguir contexto e progresso; não garante que o AI Studio tenha acesso ao GitHub/arquivos, retenha todo histórico, remova limites de uso ou conclua integração sem credenciais. O usuário precisa abrir o repositório correto na versão Neon e revisar/testar cada etapa antes de aceitar alterações. Não foi feito commit ou push deste arquivo.
