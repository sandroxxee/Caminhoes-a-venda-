import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  clearGeminiDiagnosticsForTests,
  createGeminiRouteHandlers,
  enforceRateLimitForActor,
  getGeminiDiagnosticsSnapshot,
  recordGeminiDiagnostic,
} from './geminiServerHandler';
import { SlidingWindowRateLimiter } from './authRateLimit';
import { loadGeminiAccountsFromEnv, VideoAccountPool } from './videoAccountPool';

function makeValidPngDataUrl(): string {
  // 1x1 transparent PNG
  return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
}

test('enforceRateLimitForActor returns 429 with Retry-After once quota is exceeded', async () => {
  const limiter = new SlidingWindowRateLimiter(2, 60_000);
  const app = express();
  app.get('/limited', (req, res) => {
    const allowed = enforceRateLimitForActor(
      limiter,
      'actor-1',
      res,
      'Quota atingida'
    );
    if (!allowed) return;
    res.json({ ok: true });
  });

  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const r1 = await fetch(`${baseUrl}/limited`);
    const r2 = await fetch(`${baseUrl}/limited`);
    const r3 = await fetch(`${baseUrl}/limited`);
    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
    assert.equal(r3.status, 429);
    assert.ok(Number(r3.headers.get('retry-after')) >= 1);
    const body3 = (await r3.json()) as { ok: boolean; error: string };
    assert.equal(body3.ok, false);
    assert.equal(body3.error, 'Quota atingida');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('recordGeminiDiagnostic sanitizes secrets and serves diagnostics via handleGetDiagnostics', async () => {
  clearGeminiDiagnosticsForTests();
  recordGeminiDiagnostic({
    err: new Error('Failure with key AIzaSySecretTokenValue1234567890 inside trace'),
    route: '/api/gemini/description',
    model: 'gemini-4-hydrogen',
    httpStatus: 403,
  });

  const snapshot = getGeminiDiagnosticsSnapshot();
  assert.equal(snapshot.length, 1);
  assert.equal(JSON.stringify(snapshot).includes('AIzaSySecretTokenValue'), false);

  const accounts = loadGeminiAccountsFromEnv({
    GEMINI_API_KEY: 'AIzaSyHealthyUnitTestKey000001',
  });
  const pool = new VideoAccountPool(accounts, 'round-robin');
  const handlers = createGeminiRouteHandlers({
    getAiClient: () => null,
    createAiClientForKey: () => {
      throw new Error('Should not be called');
    },
    videoAccountPool: pool,
    getActorKey: () => 'unit-admin',
  });

  const app = express();
  app.use(express.json());
  app.get('/api/gemini/diagnostics', handlers.handleGetDiagnostics);
  app.post('/api/gemini/video-accounts/check', handlers.handleCheckVideoPool);
  app.post('/api/gemini/analyze-vehicle-image', handlers.handleAnalyzeVehicleImage);
  app.post('/api/gemini/refine-vehicle-art', handlers.handleRefineVehicleArt);
  app.post('/api/gemini/direct-video-4k', handlers.handleDirectVideo4k);

  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Diagnostics endpoint returns sanitized error + rate limit metadata
    const diagResp = await fetch(`${baseUrl}/api/gemini/diagnostics`);
    assert.equal(diagResp.status, 200);
    const diagData = (await diagResp.json()) as {
      ok: boolean;
      total: number;
      rateLimits: { paidMediaMaxRequests: number };
    };
    assert.equal(diagData.ok, true);
    assert.equal(diagData.total, 1);
    assert.equal(diagData.rateLimits.paidMediaMaxRequests, 5);

    // 2. Pool connectivity check defaults to zero-cost format/cooldown probe without calling SDK
    const checkResp = await fetch(`${baseUrl}/api/gemini/video-accounts/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope: 'all' }),
    });
    assert.equal(checkResp.status, 200);
    const checkData = (await checkResp.json()) as {
      canStartRender: boolean;
      healthyKeys: unknown[];
    };
    assert.equal(checkData.canStartRender, true);
    assert.equal(checkData.healthyKeys.length, 1);

    // 3. Missing API key returns clean 400 with requiresApiKey flag & records diagnostic
    const analyzeResp = await fetch(`${baseUrl}/api/gemini/analyze-vehicle-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageDataUrl: makeValidPngDataUrl(),
        vehicle: { title: 'Volvo FH 540', price: 650000 },
      }),
    });
    assert.equal(analyzeResp.status, 400);
    const analyzeData = (await analyzeResp.json()) as {
      ok: boolean;
      requiresApiKey: boolean;
      diagnostic?: { route: string };
    };
    assert.equal(analyzeData.ok, false);
    assert.equal(analyzeData.requiresApiKey, true);
    assert.equal(analyzeData.diagnostic?.route, '/api/gemini/analyze-vehicle-image');

    const refineResp = await fetch(`${baseUrl}/api/gemini/refine-vehicle-art`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageDataUrl: makeValidPngDataUrl(),
        instruction: 'Aumentar contraste da cabine',
        vehicle: { title: 'Volvo FH 540' },
      }),
    });
    assert.equal(refineResp.status, 400);

    const directResp = await fetch(`${baseUrl}/api/gemini/direct-video-4k`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageDataUrl: makeValidPngDataUrl(),
        prompt: 'Mostrar o caminhão em showroom',
        vehicleTitle: 'Volvo FH 540',
      }),
    });
    assert.equal(directResp.status, 400);
  } finally {
    clearGeminiDiagnosticsForTests();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
