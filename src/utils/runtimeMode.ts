export type ReadinessStage = 'ativo_dev' | 'pronto_producao' | 'pendente_go_live';

export interface ProductionReadinessItem {
  id: string;
  title: string;
  description: string;
  stage: ReadinessStage;
  envKeys: string[];
  devNote: string;
  prodAction: string;
}

export interface ProductionReadinessReport {
  environment: 'development' | 'production';
  readyScore: number;
  totalChecks: number;
  readyChecks: number;
  items: ProductionReadinessItem[];
}

export interface ServerEnvSnapshot {
  NODE_ENV?: string;
  GEMINI_API_KEY?: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  SUPABASE_ANON_KEY?: string;
  SESSION_SECRET?: string;
  APP_URL?: string;
  PIX_WEBHOOK_SECRET?: string;
}

/**
 * Evaluates which marketplace subsystems are already live in AI Studio Development
 * versus which switches/secrets are turned on when deploying to production.
 * Never returns raw secret values.
 */
export function evaluateProductionReadiness(env: ServerEnvSnapshot): ProductionReadinessReport {
  const isProd = env.NODE_ENV === 'production';
  const hasGemini = Boolean((env.GEMINI_API_KEY || '').trim());
  const hasSupabaseUrl = Boolean((env.SUPABASE_URL || '').trim());
  const hasSupabaseService = Boolean((env.SUPABASE_SERVICE_ROLE_KEY || '').trim());
  const hasSupabaseAnyKey = hasSupabaseService || Boolean((env.SUPABASE_ANON_KEY || '').trim());
  const hasFixedSessionSecret = Boolean((env.SESSION_SECRET || '').trim());
  const hasAppUrl = Boolean((env.APP_URL || '').trim());
  const hasPixWebhook = Boolean((env.PIX_WEBHOOK_SECRET || '').trim());

  const items: ProductionReadinessItem[] = [
    {
      id: 'gemini-ai',
      title: 'IA Gemini Server-Side (@google/genai)',
      description: 'Extração de anúncios, descrição automática, kit social, imagens e vídeo IA.',
      stage: hasGemini ? 'pronto_producao' : 'ativo_dev',
      envKeys: ['GEMINI_API_KEY', 'GEMINI_API_KEY_2'],
      devNote: 'Ativo com chaves configuradas em Secrets no AI Studio.',
      prodAction: hasGemini
        ? 'Pronto: chave principal configurada com pool opcional.'
        : 'Configure GEMINI_API_KEY em Settings > Secrets para ativar respostas de IA.',
    },
    {
      id: 'supabase-db',
      title: 'Banco de Dados & RLS (Perfis + Anúncios)',
      description: 'Persistência real de usuários, anúncios, fotos, favoritos, buscas e chat.',
      stage: hasSupabaseUrl && hasSupabaseService ? 'pronto_producao' : hasSupabaseUrl && hasSupabaseAnyKey ? 'ativo_dev' : 'pendente_go_live',
      envKeys: ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_ANON_KEY'],
      devNote: 'Em desenvolvimento usa catálogo local + importação opcional para testes.',
      prodAction:
        hasSupabaseUrl && hasSupabaseService
          ? 'Conectado com Service Role. Execute o script SQL completo no Supabase.'
          : 'Ao publicar, adicione SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY e rode o SQL completo.',
    },
    {
      id: 'auth-session',
      title: 'Sessão HMAC Persistente & Bloqueio de Perfis Dev',
      description: 'Tokens HMAC-SHA256 estáveis entre reinícios e remoção do seletor rápido.',
      stage: hasFixedSessionSecret && isProd ? 'pronto_producao' : hasFixedSessionSecret ? 'ativo_dev' : 'pendente_go_live',
      envKeys: ['SESSION_SECRET', 'NODE_ENV'],
      devNote: 'Em dev o alternador de perfis fica visível no topo para facilitar testes.',
      prodAction: hasFixedSessionSecret
        ? 'SESSION_SECRET fixo configurado. Defina NODE_ENV=production no deploy.'
        : 'Defina um SESSION_SECRET aleatório longo e NODE_ENV=production ao publicar.',
    },
    {
      id: 'seo-og',
      title: 'SEO Dinâmico (/sitemap.xml, /robots.txt, OpenGraph)',
      description: 'Indexação no Google e prévia rica por caminhão ao compartilhar links.',
      stage: hasAppUrl ? 'pronto_producao' : 'ativo_dev',
      envKeys: ['APP_URL'],
      devNote: 'Rotas /sitemap.xml e /robots.txt já ativas usando a URL da requisição.',
      prodAction: hasAppUrl
        ? 'APP_URL definida para URL canônica e sitemaps.'
        : 'Defina APP_URL com o domínio oficial (ex: https://caminhoesavenda.com.br).',
    },
    {
      id: 'pix-gateway',
      title: 'Gateway PIX & Webhooks de Assinatura',
      description: 'QR Code EMV já funciona; falta conectar baixa bancária automática no Go-Live.',
      stage: hasPixWebhook ? 'pronto_producao' : 'pendente_go_live',
      envKeys: ['PIX_WEBHOOK_SECRET'],
      devNote: 'Checkout simulado em /planos gera QR Code EMV CRC16 real para validação.',
      prodAction: hasPixWebhook
        ? 'Segredo de webhook PIX configurado.'
        : 'Conectar PSP (Asaas / Mercado Pago / Pagar.me) ao publicar planos pagos.',
    },
  ];

  const readyChecks = items.filter((item) => item.stage === 'pronto_producao').length;
  const totalChecks = items.length;

  return {
    environment: isProd ? 'production' : 'development',
    readyScore: Math.round((readyChecks / totalChecks) * 100),
    totalChecks,
    readyChecks,
    items,
  };
}
