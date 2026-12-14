import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_COMMERCIAL_SCENES } from './commercialVideoEngine';
import {
  FLOW_LIGHTWEIGHT_GEMINI_MODEL,
  GOOGLE_FLOW_STUDIO_URL,
  MAX_SCENE_CLIP_BYTES,
  MAX_VOICEOVER_BYTES,
  buildFlowProductionSummary,
  buildLocalFlowSceneRefinement,
  formatFlowPromptForAspectRatio,
  getDefaultFlowScenePacks,
  getFlowScenePackById,
  normalizeAssemblyRequestOptions,
  validateFlowSceneRefinementRequest,
  validateUploadedSceneClip,
  validateUploadedVoiceover,
} from './googleFlowCommercial';

test('provides 6 Google Flow scene packs aligned 1:1 with commercial timeline and existing ingredient images on disk', () => {
  const packs = getDefaultFlowScenePacks();
  assert.equal(packs.length, DEFAULT_COMMERCIAL_SCENES.length);
  assert.equal(FLOW_LIGHTWEIGHT_GEMINI_MODEL, 'gemini-3.5-flash-lite');
  assert.equal(GOOGLE_FLOW_STUDIO_URL, 'https://labs.google/fx/tools/flow');

  packs.forEach((pack, idx) => {
    assert.equal(pack.sceneId, DEFAULT_COMMERCIAL_SCENES[idx].id);
    assert.equal(pack.order, idx + 1);
    assert.ok(pack.promptEn.length >= 120, `Prompt too short for ${pack.sceneId}`);
    assert.ok(pack.promptPtSummary.length >= 40, `PT summary too short for ${pack.sceneId}`);
    assert.ok(pack.ingredients.length >= 2 && pack.ingredients.length <= 3);

    for (const ingredient of pack.ingredients) {
      const fullPath = path.resolve(process.cwd(), ingredient.diskPath);
      assert.ok(
        fs.existsSync(fullPath),
        `Ingredient image missing on disk: ${ingredient.diskPath}`
      );
    }
  });
});

test('formats Flow prompts cleanly for 16:9 and 9:16 and builds copyable production sheet', () => {
  const packs = getDefaultFlowScenePacks();
  const verticalPrompt = formatFlowPromptForAspectRatio(packs[0], '9:16');
  const widePrompt = formatFlowPromptForAspectRatio(packs[0], '16:9');

  assert.ok(verticalPrompt.includes('9:16'));
  assert.ok(widePrompt.includes('16:9'));

  const sheet = buildFlowProductionSummary(packs, '9:16');
  assert.ok(sheet.includes(GOOGLE_FLOW_STUDIO_URL));
  assert.ok(sheet.includes('01 · A Lida Real'));
  assert.ok(sheet.includes('06 · Feito por Quem Conhece a Lida'));
});

test('validates Gemini Lite scene refinement payload and builds local fallback cleanly', () => {
  const invalidScene = validateFlowSceneRefinementRequest({
    sceneId: 'inexistente',
    instruction: 'Colocar chuva na rodovia',
  });
  assert.equal(invalidScene.ok, false);

  const tooShort = validateFlowSceneRefinementRequest({
    sceneId: 'a-lida-real',
    instruction: 'oi',
  });
  assert.equal(tooShort.ok, false);

  const valid = validateFlowSceneRefinementRequest({
    sceneId: 'a-lida-real',
    instruction: 'Coloca um Scania R450 no pátio ao entardecer com chuva leve',
    aspectRatio: '9:16',
    brandName: 'Revenda Estrada Sul',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.aspectRatio, '9:16');
    const pack = getFlowScenePackById(valid.data.sceneId)!;
    const local = buildLocalFlowSceneRefinement(pack, valid.data.instruction, valid.data.aspectRatio);
    assert.equal(local.source, 'local-fallback');
    assert.ok(local.promptEn.includes('9:16'));
    assert.ok(local.promptEn.includes('rain-slicked'));
    assert.ok(local.promptPtSummary.includes('Scania R450'));
  }
});

test('validates uploaded scene clips and voiceover files against MIME, extension, and size limits', () => {
  assert.equal(
    validateUploadedSceneClip({ name: 'flow-cena-1.mp4', type: 'video/mp4', size: 4_500_000 }).ok,
    true
  );
  assert.equal(
    validateUploadedSceneClip({ name: 'flow-cena-2.webm', type: 'video/webm;codecs=vp9', size: 2_100_000 }).ok,
    true
  );
  assert.equal(
    validateUploadedSceneClip({ name: 'script.exe', type: 'application/octet-stream', size: 1024 }).ok,
    false
  );
  assert.equal(
    validateUploadedSceneClip({ name: 'huge.mp4', type: 'video/mp4', size: MAX_SCENE_CLIP_BYTES + 1 }).ok,
    false
  );

  assert.equal(
    validateUploadedVoiceover({ name: 'locucao.webm', type: 'audio/webm;codecs=opus', size: 420_000 }).ok,
    true
  );
  assert.equal(
    validateUploadedVoiceover({ name: 'locucao.wav', type: 'audio/wav', size: 1_200_000 }).ok,
    true
  );
  assert.equal(
    validateUploadedVoiceover({ name: 'evil.pdf', type: 'application/pdf', size: 1000 }).ok,
    false
  );
  assert.equal(
    validateUploadedVoiceover({ name: 'giant.wav', type: 'audio/wav', size: MAX_VOICEOVER_BYTES + 1 }).ok,
    false
  );
});

test('normalizes assembly options and sanitizes overlay strings safely', () => {
  const opts = normalizeAssemblyRequestOptions({
    scriptId: 'revendas-estoque-gira',
    format: '9:16',
    includeOverlays: 'false',
    includeSoundtrack: true,
    voiceVolume: 9,
    soundtrackVolume: -2,
    brandName: '<b>Caminhões\nSul</b>',
    whatsappDisplay: '(41) 99999-1234',
  });

  assert.equal(opts.scriptId, 'revendas-estoque-gira');
  assert.equal(opts.format, '9:16');
  assert.equal(opts.includeOverlays, false);
  assert.equal(opts.includeSoundtrack, true);
  assert.equal(opts.voiceVolume, 2.0);
  assert.equal(opts.soundtrackVolume, 0);
  assert.equal(opts.brandName, 'bCaminhões Sul/b');
  assert.equal(opts.whatsappDisplay, '(41) 99999-1234');
});

test('provides 6 Google Flow scene packs for Roteiro 2 (revendas-estoque-gira) with existing ingredient images on disk', () => {
  const packs = getDefaultFlowScenePacks('revendas-estoque-gira');
  assert.equal(packs.length, 6);
  assert.equal(packs[0].sceneId, 'patio-parado-custa');
  assert.equal(packs[5].sceneId, 'chamada-revenda');

  packs.forEach((pack, idx) => {
    assert.equal(pack.order, idx + 1);
    assert.ok(pack.promptEn.length >= 120, `Prompt too short for ${pack.sceneId}`);
    assert.ok(pack.ingredients.length >= 2);
    assert.ok(getFlowScenePackById(pack.sceneId), `Lookup failed for ${pack.sceneId}`);

    for (const ingredient of pack.ingredients) {
      const fullPath = path.resolve(process.cwd(), ingredient.diskPath);
      assert.ok(
        fs.existsSync(fullPath),
        `Roteiro 2 ingredient image missing on disk: ${ingredient.diskPath}`
      );
    }
  });

  const validR2 = validateFlowSceneRefinementRequest({
    sceneId: 'patio-parado-custa',
    instruction: 'Adicionar chuva leve no pátio em Goiânia',
    aspectRatio: '9:16',
  });
  assert.equal(validR2.ok, true);

  const sheet = buildFlowProductionSummary(packs, '9:16');
  assert.ok(sheet.includes('01 · Estoque Parado Custa Caro'));
  assert.ok(sheet.includes('06 · Coloque Seu Pátio pra Girar'));
});
