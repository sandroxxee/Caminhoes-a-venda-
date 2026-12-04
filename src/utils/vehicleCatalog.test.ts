import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_CARROCERIA_OPTIONS,
  VEHICLE_CATEGORIES,
  VEHICLE_CATEGORY_LABELS,
  getAllCatalogBrands,
  getBrandsForCategory,
  getCarroceriasForCategory,
  getCategoryMeta,
  getModelsForBrand,
} from '../data/vehicleCatalog';

test('VEHICLE_CATEGORIES covers all 8 heavy/commercial vehicle categories with defaults', () => {
  assert.equal(VEHICLE_CATEGORIES.length, 8);
  const ids = VEHICLE_CATEGORIES.map((c) => c.id);
  assert.deepEqual(ids, [
    'caminhoes',
    'carretas',
    'implementos',
    'onibus',
    'utilitarios',
    'maquinas',
    'agricola',
    'pecas',
  ]);
  for (const cat of VEHICLE_CATEGORIES) {
    assert.ok(VEHICLE_CATEGORY_LABELS[cat.id]);
    assert.ok(getBrandsForCategory(cat.id).length >= 5, `expected >= 5 brands for ${cat.id}`);
    assert.ok(getCarroceriasForCategory(cat.id).length >= 6, `expected >= 6 carrocerias for ${cat.id}`);
    assert.equal(getCategoryMeta(cat.id).id, cat.id);
  }
});

test('getModelsForBrand resolves predefined truck, bus, utility, trailer, and machine models', () => {
  assert.ok(getModelsForBrand('caminhoes', 'Scania').includes('R 450'));
  assert.ok(getModelsForBrand('caminhoes', 'Volvo').includes('FH 540'));
  assert.ok(getModelsForBrand('caminhoes', 'Mercedes-Benz').includes('Actros 2651'));
  assert.ok(getModelsForBrand('caminhoes', 'Volkswagen').includes('Constellation 24.280'));
  assert.ok(getModelsForBrand('caminhoes', 'DAF').includes('XF 530'));
  assert.ok(getModelsForBrand('carretas', 'Randon').includes('Bitrem Graneleiro 7 Eixos'));
  assert.ok(getModelsForBrand('onibus', 'Marcopolo').includes('Paradiso G8 1800 DD'));
  assert.ok(getModelsForBrand('utilitarios', 'Mercedes-Benz').includes('Sprinter 416'));
  assert.ok(getModelsForBrand('agricola', 'John Deere').includes('6150J'));
  assert.ok(getModelsForBrand('caminhoes', 'volvo').includes('FH 540'));
  assert.deepEqual(getModelsForBrand('caminhoes', ''), []);
});

test('getAllCatalogBrands and ALL_CARROCERIA_OPTIONS expose broad deduplicated Brazilian presets', () => {
  const allBrands = getAllCatalogBrands();
  assert.ok(allBrands.length >= 45);
  assert.equal(new Set(allBrands).size, allBrands.length);
  assert.ok(ALL_CARROCERIA_OPTIONS.length >= 40);
  assert.ok(ALL_CARROCERIA_OPTIONS.includes('Cavalo Mecânico'));
  assert.ok(ALL_CARROCERIA_OPTIONS.includes('Ônibus Rodoviário'));
  assert.ok(ALL_CARROCERIA_OPTIONS.includes('Trator Agrícola'));
});
