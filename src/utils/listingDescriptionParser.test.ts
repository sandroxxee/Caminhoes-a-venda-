import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_BRAZIL_UFS,
  mergeParsedListingFields,
  parseListingDescription,
  sanitizeExtractedListingFields,
} from './listingDescriptionParser';

test('parseListingDescription extracts complete Scania cavalo mecânico listing from WhatsApp text', () => {
  const text =
    'Vendo Scania R450 Highline 6x2 ano 2021/2022, câmbio Opticruise, 290.000 km originais, cavalo mecânico diesel S10. Valor R$ 685.000. Caminhão em Curitiba/PR. WhatsApp (41) 99988-7766.';

  const result = parseListingDescription(text);
  assert.equal(result.fields.perfil, 'caminhoes');
  assert.equal(result.fields.marca, 'Scania');
  assert.equal(result.fields.modelo, 'R450 Highline');
  assert.equal(result.fields.anoFabricacao, 2021);
  assert.equal(result.fields.anoModelo, 2022);
  assert.equal(result.fields.preco, 685000);
  assert.equal(result.fields.quilometragem, 290000);
  assert.equal(result.fields.tracao, '6x2');
  assert.equal(result.fields.cambio, 'Automatizado');
  assert.equal(result.fields.carroceria, 'Cavalo Mecânico');
  assert.equal(result.fields.combustivel, 'Diesel S10');
  assert.equal(result.fields.cidade, 'Curitiba');
  assert.equal(result.fields.estado, 'PR');
  assert.equal(result.fields.whatsapp, '5541999887766');
  assert.ok(result.filledFieldKeys.length >= 12);
});

test('parseListingDescription handles abbreviations like MB, 20/21, 310 mil km, and 540 mil', () => {
  const text =
    'MB Actros 2651 6x4 traçado 20/21 - 310 mil km - R$ 540 mil - PowerShift - Campinas - SP - Zap 19 98877-6655';

  const result = parseListingDescription(text);
  assert.equal(result.fields.marca, 'Mercedes-Benz');
  assert.equal(result.fields.modelo, 'Actros 2651');
  assert.equal(result.fields.anoFabricacao, 2020);
  assert.equal(result.fields.anoModelo, 2021);
  assert.equal(result.fields.preco, 540000);
  assert.equal(result.fields.quilometragem, 310000);
  assert.equal(result.fields.tracao, '6x4');
  assert.equal(result.fields.cambio, 'Automatizado');
  assert.equal(result.fields.cidade, 'Campinas');
  assert.equal(result.fields.estado, 'SP');
  assert.equal(result.fields.whatsapp, '5519988776655');
});

test('parseListingDescription detects carreta graneleira, máquinas pesadas, and known hubs without slash', () => {
  const carreta = parseListingDescription(
    'Carreta Graneleira Randon 3 eixos 2019/2020 excelente estado, R$ 145.000 em Goiânia GO, contato (62) 99123-4567'
  );
  assert.equal(carreta.fields.perfil, 'carretas');
  assert.equal(carreta.fields.marca, 'Randon');
  assert.equal(carreta.fields.carroceria, 'Graneleiro');
  assert.equal(carreta.fields.preco, 145000);
  assert.equal(carreta.fields.cidade, 'Goiânia');
  assert.equal(carreta.fields.estado, 'GO');

  const maquina = parseListingDescription(
    'Escavadeira Caterpillar 320D ano 2018 diesel valor R$ 480.000,00 em Contagem/MG'
  );
  assert.equal(maquina.fields.perfil, 'maquinas');
  assert.equal(maquina.fields.marca, 'Caterpillar');
  assert.equal(maquina.fields.anoFabricacao, 2018);
  assert.equal(maquina.fields.preco, 480000);
  assert.equal(maquina.fields.cidade, 'Contagem');
  assert.equal(maquina.fields.estado, 'MG');
});

test('sanitizeExtractedListingFields and mergeParsedListingFields guard invalid data and preserve fallbacks', () => {
  assert.equal(ALL_BRAZIL_UFS.length, 27);

  const sanitized = sanitizeExtractedListingFields({
    perfil: 'caminhoes',
    marca: 'Volvo',
    modelo: 'FH 540',
    anoFabricacao: 2023,
    anoModelo: 2024,
    preco: 890000,
    quilometragem: 85000,
    estado: 'sc',
    whatsapp: '(47) 99222-3344',
  });

  assert.equal(sanitized.estado, 'SC');
  assert.equal(sanitized.whatsapp, '5547992223344');

  const merged = mergeParsedListingFields(sanitized, {
    cidade: 'Itajaí',
    tracao: '6x4',
    marca: 'Outro',
  });
  assert.equal(merged.fields.marca, 'Volvo');
  assert.equal(merged.fields.cidade, 'Itajaí');
  assert.equal(merged.fields.tracao, '6x4');
});
