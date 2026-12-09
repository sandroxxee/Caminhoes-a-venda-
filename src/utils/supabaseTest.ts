import { isValidSqlIdentifier, validateSupabaseUrl } from './supabaseProfileMapper';

export type SupabaseDiagnosticCategory =
  | 'ok'
  | 'credenciais'
  | 'rls'
  | 'estrutura'
  | 'vazia'
  | 'rede'
  | 'desconhecido';

export interface SupabaseTableProbeResult {
  table: string;
  ok: boolean;
  category: SupabaseDiagnosticCategory;
  rowCount: number | null;
  columns: string[];
  sampleRow: Record<string, unknown> | null;
  errorCode?: string | null;
  errorMessage?: string | null;
  hint: string;
}

export interface SupabaseDiagnosticReport {
  ok: boolean;
  configured: boolean;
  host?: string;
  keyMode?: 'service_role' | 'anon';
  testedAt: string;
  source: 'direct-env' | 'server-api';
  summaryCategory: SupabaseDiagnosticCategory;
  summaryHint: string;
  tables: SupabaseTableProbeResult[];
}

const SENSITIVE_FIELD_PATTERN =
  /(password|senha|secret|token|api_key|apikey|private_key|auth_key|hash|cpf|cnpj|email|payment_notes)/i;

const DEFAULT_TEST_TABLES = ['anuncios', 'trucks'] as const;

/**
 * Classifica um erro retornado pelo Supabase/PostgREST para identificar se a falha
 * está em credenciais, política de acesso (RLS), estrutura da consulta/tabela ou rede.
 */
export function classifySupabaseError(
  err: { code?: string | null; message?: string | null; details?: string | null; status?: number } | null | undefined,
  keyMode?: 'service_role' | 'anon'
): { category: SupabaseDiagnosticCategory; hint: string } {
  if (!err) {
    return {
      category: 'ok',
      hint: 'Consulta executada com sucesso.',
    };
  }

  const code = String(err.code || '').toUpperCase();
  const message = `${err.message || ''} ${err.details || ''}`.toLowerCase();
  const status = typeof err.status === 'number' ? err.status : 0;

  // 1. Credenciais inválidas, JWT expirado ou chave incorreta
  if (
    status === 401 ||
    code === 'PGRST301' ||
    code === 'PGRST302' ||
    message.includes('invalid api key') ||
    message.includes('jwt') ||
    message.includes('no api key found') ||
    message.includes('invalid authentication credentials') ||
    message.includes('unauthorized')
  ) {
    return {
      category: 'credenciais',
      hint:
        'Erro de CREDENCIAIS: verifique SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY / SUPABASE_ANON_KEY nas variáveis de ambiente.',
    };
  }

  // 2. Política de acesso (RLS) ou permissão negada no Postgres
  if (
    status === 403 ||
    code === '42501' ||
    message.includes('row-level security') ||
    message.includes('permission denied') ||
    message.includes('violates row-level security') ||
    message.includes('forbidden')
  ) {
    return {
      category: 'rls',
      hint:
        keyMode === 'anon'
          ? 'Erro de RLS (Política de Acesso): a chave anon não tem permissão SELECT nesta tabela. Crie uma policy SELECT pública ou use SUPABASE_SERVICE_ROLE_KEY no servidor.'
          : 'Erro de RLS / Permissão: a role atual não possui permissão SELECT nesta tabela no Supabase.',
    };
  }

  // 3. Estrutura da consulta / tabela ou coluna inexistente
  if (
    code === '42P01' ||
    code === '42703' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    code === 'PGRST200' ||
    code === '22P02' ||
    message.includes('does not exist') ||
    message.includes('could not find the table') ||
    message.includes('schema cache') ||
    message.includes('column')
  ) {
    return {
      category: 'estrutura',
      hint:
        'Erro de ESTRUTURA DA CONSULTA: a tabela ou coluna informada não existe no schema public do seu projeto Supabase.',
    };
  }

  // 4. Erro de rede / DNS / timeout
  if (
    message.includes('fetch failed') ||
    message.includes('enotfound') ||
    message.includes('econnrefused') ||
    message.includes('timeout') ||
    message.includes('network')
  ) {
    return {
      category: 'rede',
      hint:
        'Erro de REDE: não foi possível alcançar o endpoint do Supabase. Confira se o projeto não está pausado e se a URL está correta.',
    };
  }

  return {
    category: 'desconhecido',
    hint: `Erro retornado pelo Supabase (${code || status || 'sem código'}): ${err.message || 'verifique os detalhes no console.'}`,
  };
}

/**
 * Remove colunas sensíveis antes de exibir uma linha de amostra no console.
 */
export function sanitizeDiagnosticRow(
  row: Record<string, unknown> | null | undefined
): Record<string, unknown> | null {
  if (!row || typeof row !== 'object') return null;
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (SENSITIVE_FIELD_PATTERN.test(key)) {
      clean[key] = '[OCULTO]';
      continue;
    }
    if (typeof value === 'string' && value.length > 180) {
      clean[key] = `${value.slice(0, 180)}…`;
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

/**
 * Imprime o diagnóstico de forma organizada no console (terminal ou DevTools).
 */
export function logSupabaseDiagnosticReport(report: SupabaseDiagnosticReport): void {
  const title = `[Supabase Test] Diagnóstico (${report.source}) — ${report.ok ? 'OK' : `FALHA: ${report.summaryCategory.toUpperCase()}`}`;
  if (typeof console.group === 'function') {
    console.group(title);
  } else {
    console.log(`\n=== ${title} ===`);
  }

  console.info('Status geral:', {
    ok: report.ok,
    configured: report.configured,
    host: report.host || '(não configurado)',
    keyMode: report.keyMode || '(nenhuma chave)',
    causaPrincipal: report.summaryCategory,
    diagnostico: report.summaryHint,
    testadoEm: report.testedAt,
  });

  for (const probe of report.tables) {
    const label = `Tabela "${probe.table}" -> [${probe.category.toUpperCase()}]`;
    if (probe.ok) {
      console.info(label, {
        totalRegistros: probe.rowCount,
        colunas: probe.columns,
        primeiraLinha: probe.sampleRow,
        diagnostico: probe.hint,
      });
    } else if (probe.category === 'vazia') {
      console.warn(label, {
        totalRegistros: probe.rowCount,
        diagnostico: probe.hint,
      });
    } else {
      console.error(label, {
        codigo: probe.errorCode || null,
        erro: probe.errorMessage || null,
        diagnostico: probe.hint,
      });
    }
  }

  if (typeof console.groupEnd === 'function') {
    console.groupEnd();
  }
}

async function runDirectNodeProbe(tables: readonly string[]): Promise<SupabaseDiagnosticReport | null> {
  if (typeof process === 'undefined' || !process.env) return null;

  const rawUrl = (process.env.SUPABASE_URL || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY || '').trim();
  const key = serviceKey || anonKey;

  if (!rawUrl || !key) {
    return null;
  }

  const testedAt = new Date().toISOString();
  const urlCheck = validateSupabaseUrl(rawUrl);
  if (!urlCheck.ok) {
    return {
      ok: false,
      configured: false,
      testedAt,
      source: 'direct-env',
      summaryCategory: 'credenciais',
      summaryHint: `Erro de CREDENCIAIS: ${urlCheck.error}`,
      tables: [],
    };
  }

  const keyMode: 'service_role' | 'anon' = serviceKey ? 'service_role' : 'anon';
  const { createClient } = await import('@supabase/supabase-js');
  const client = createClient(urlCheck.url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const results: SupabaseTableProbeResult[] = [];
  for (const table of tables) {
    if (!isValidSqlIdentifier(table)) {
      results.push({
        table,
        ok: false,
        category: 'estrutura',
        rowCount: null,
        columns: [],
        sampleRow: null,
        errorCode: 'INVALID_IDENTIFIER',
        errorMessage: 'Nome de tabela inválido.',
        hint: 'Use apenas letras, números e underline no nome da tabela.',
      });
      continue;
    }

    try {
      const { data, count, error, status } = await client
        .from(table)
        .select('*', { count: 'exact' })
        .limit(1);

      if (error) {
        const classified = classifySupabaseError({ ...error, status }, keyMode);
        results.push({
          table,
          ok: false,
          category: classified.category,
          rowCount: null,
          columns: [],
          sampleRow: null,
          errorCode: error.code || String(status || ''),
          errorMessage: error.message,
          hint: classified.hint,
        });
      } else {
        const firstRow =
          Array.isArray(data) && data.length > 0 ? (data[0] as Record<string, unknown>) : null;
        if (!firstRow) {
          results.push({
            table,
            ok: false,
            category: keyMode === 'anon' ? 'rls' : 'vazia',
            rowCount: typeof count === 'number' ? count : 0,
            columns: [],
            sampleRow: null,
            hint:
              keyMode === 'anon'
                ? 'A consulta funcionou sem erro, mas retornou 0 linhas. Com chave anon, isso normalmente indica tabela vazia OU política RLS bloqueando SELECT público.'
                : 'A consulta funcionou, mas esta tabela está vazia (0 registros).',
          });
        } else {
          results.push({
            table,
            ok: true,
            category: 'ok',
            rowCount: typeof count === 'number' ? count : data.length,
            columns: Object.keys(firstRow),
            sampleRow: sanitizeDiagnosticRow(firstRow),
            hint: `Sucesso! 1 linha lida de "${table}" (total na tabela: ${count ?? data.length}).`,
          });
        }
      }
    } catch (err: any) {
      const classified = classifySupabaseError({ message: err?.message }, keyMode);
      results.push({
        table,
        ok: false,
        category: classified.category,
        rowCount: null,
        columns: [],
        sampleRow: null,
        errorMessage: err?.message || 'Falha inesperada na requisição.',
        hint: classified.hint,
      });
    }
  }

  const anyOk = results.some((r) => r.ok);
  const firstFailure = results.find((r) => !r.ok);
  return {
    ok: anyOk,
    configured: true,
    host: urlCheck.host,
    keyMode,
    testedAt,
    source: 'direct-env',
    summaryCategory: anyOk ? 'ok' : firstFailure?.category || 'desconhecido',
    summaryHint: anyOk
      ? `Conexão OK! Tabela(s) respondendo com dados: ${results
          .filter((r) => r.ok)
          .map((r) => `${r.table} (${r.rowCount ?? 1} reg.)`)
          .join(', ')}.`
      : firstFailure?.hint || 'Nenhuma tabela testada retornou dados.',
    tables: results,
  };
}

/**
 * Executa o teste de consulta no Supabase (1 linha de 'anuncios' e 'trucks' por padrão)
 * e exibe no console se eventual erro está em credenciais, RLS ou estrutura da consulta.
 */
export async function runSupabaseTest(options?: {
  tables?: readonly string[];
  apiBaseUrl?: string;
}): Promise<SupabaseDiagnosticReport> {
  const tables =
    options?.tables && options.tables.length > 0
      ? options.tables.filter((t) => isValidSqlIdentifier(t)).slice(0, 6)
      : [...DEFAULT_TEST_TABLES];

  // 1. Em Node com variáveis de ambiente carregadas diretamente, testa direto no Supabase
  const directReport = await runDirectNodeProbe(tables);
  if (directReport) {
    logSupabaseDiagnosticReport(directReport);
    return directReport;
  }

  // 2. No navegador ou em terminal sem secrets expostos, consulta a rota segura do servidor
  const baseUrl =
    options?.apiBaseUrl !== undefined
      ? options.apiBaseUrl.replace(/\/+$/, '')
      : typeof window !== 'undefined'
        ? ''
        : 'http://localhost:3000';

  const qs = new URLSearchParams({ tables: tables.join(',') });
  try {
    const resp = await fetch(`${baseUrl}/api/supabase/diagnostic?${qs.toString()}`);
    const data = (await resp.json()) as SupabaseDiagnosticReport;
    logSupabaseDiagnosticReport(data);
    return data;
  } catch (err: any) {
    const fallback: SupabaseDiagnosticReport = {
      ok: false,
      configured: false,
      testedAt: new Date().toISOString(),
      source: 'server-api',
      summaryCategory: 'rede',
      summaryHint: `Não foi possível conectar à API local (${baseUrl || '/api/supabase/diagnostic'}): ${err?.message || 'servidor indisponível'}.`,
      tables: [],
    };
    logSupabaseDiagnosticReport(fallback);
    return fallback;
  }
}

/**
 * Disponibiliza `window.runSupabaseTest()` no console do navegador para testes rápidos.
 */
export function registerSupabaseTestInConsole(): void {
  if (typeof window !== 'undefined') {
    (window as unknown as { runSupabaseTest?: typeof runSupabaseTest }).runSupabaseTest =
      runSupabaseTest;
  }
}

// Permite executar diretamente via CLI: `npx tsx src/utils/supabaseTest.ts`
const isDirectCliExecution =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  typeof process.argv[1] === 'string' &&
  process.argv[1].endsWith('supabaseTest.ts');

if (isDirectCliExecution) {
  const cliTables = process.argv.slice(2).filter((arg) => isValidSqlIdentifier(arg));
  void runSupabaseTest(cliTables.length > 0 ? { tables: cliTables } : undefined);
}
