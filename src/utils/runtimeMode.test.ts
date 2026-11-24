import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateProductionReadiness } from './runtimeMode';

test('evaluateProductionReadiness separates dev mode defaults from go-live secrets cleanly', () => {
  const devReport = evaluateProductionReadiness({
    NODE_ENV: 'development',
    GEMINI_API_KEY: 'test-key-present',
  });

  assert.equal(devReport.environment, 'development');
  assert.equal(devReport.totalChecks, 5);
  assert.equal(devReport.readyChecks, 1);
  assert.equal(devReport.items.find((i) => i.id === 'gemini-ai')?.stage, 'pronto_producao');
  assert.equal(devReport.items.find((i) => i.id === 'supabase-db')?.stage, 'pendente_go_live');

  const prodReport = evaluateProductionReadiness({
    NODE_ENV: 'production',
    GEMINI_API_KEY: 'gem',
    SUPABASE_URL: 'https://proj.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'srv',
    SESSION_SECRET: 'super-long-secret',
    APP_URL: 'https://caminhoesavenda.com.br',
    PIX_WEBHOOK_SECRET: 'whsec',
  });

  assert.equal(prodReport.environment, 'production');
  assert.equal(prodReport.readyChecks, 5);
  assert.equal(prodReport.readyScore, 100);
});
