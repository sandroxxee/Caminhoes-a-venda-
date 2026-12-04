import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEssentialSpecs,
  buildLabeledSpecsForTeste1,
  buildOportunidadeSpecs,
  buildOrganizedCleanPhotoSpecs,
  buildPhotoBottomLeftSpecs,
  computeCleanPhotoLayoutPlan,
  formatDisplayPhoneBR,
  inferOportunidadeIconForLabel,
  splitHeroTruckTitle,
  type ShareCardRenderOptions,
} from './smartShareCardRenderer';

const BASE_OPTIONS: ShareCardRenderOptions = {
  imageSrc: '/src/assets/images/truck_actros_white_1794670547112.jpg',
  aspect: '4:5',
  style: 'teste1',
  title: 'Ford Cargo 1119 4x2',
  marca: 'Ford',
  modelo: 'Cargo 1119',
  callPhrase: 'Um parceiro de trabalho para quem precisa seguir produzindo.',
  yearText: '2014/2015',
  priceText: 'R$ 210.000',
  kmText: '197.000 km',
  tracaoText: '4x2',
  combustivelText: 'Diesel',
  carroceriaText: 'Baú Alumínio',
  cambioText: 'Manual',
  specsLine: '2014/2015 · 197.000 km · 4x2',
  specItems: ['Baú Alumínio', 'Diesel', 'Manual', '4x2', 'Chapecó/SC'],
  locationLine: 'Chapecó/SC',
  quickCaption: 'Ford Cargo 1119',
  badgeText: 'OPORTUNIDADE PARA SUA OPERAÇÃO',
  whatsappText: '5549999362681',
  brandName: 'Caminhões à Venda',
  showPrice: true,
  showBadge: true,
  showWhatsapp: true,
  showQuickCaption: false,
  showCallPhrase: true,
  showSpecs: true,
  showLocation: true,
  showQrCode: false,
};

test('splitHeroTruckTitle splits truck title into two stacked lines like FORD CARGO / 1119 without repeating 4x2 or year', () => {
  const lines = splitHeroTruckTitle('Ford Cargo 1119 4x2 2015', 'Ford', 'Cargo 1119');
  assert.deepEqual(lines, ['FORD CARGO', '1119']);

  const volvoLines = splitHeroTruckTitle('Volvo FH 540 6x4 Globetrotter');
  assert.deepEqual(volvoLines, ['VOLVO FH 540', 'GLOBETROTTER']);
});

test('buildPhotoBottomLeftSpecs builds uppercase traction and fuel pair like 4X2 • DIESEL and honors custom override', () => {
  const line = buildPhotoBottomLeftSpecs({
    title: BASE_OPTIONS.title,
    tracaoText: BASE_OPTIONS.tracaoText,
    combustivelText: BASE_OPTIONS.combustivelText,
  });
  assert.equal(line, '4X2   •   DIESEL');

  const custom = buildPhotoBottomLeftSpecs({
    title: BASE_OPTIONS.title,
    customPhotoBottomLeftLine: '6x2 • Baú 8,5m',
  });
  assert.equal(custom, '6X2 • BAÚ 8,5M');
});

test('formatDisplayPhoneBR formats Brazilian WhatsApp numbers into (49) 99936-2681', () => {
  assert.equal(formatDisplayPhoneBR('5549999362681'), '(49) 99936-2681');
  assert.equal(formatDisplayPhoneBR('49999362681'), '(49) 99936-2681');
});

test('buildOportunidadeSpecs builds the 4 icon-labeled columns matching Image 2: ANO, QUILOMETRAGEM, CARROCERIA, LOCALIZAÇÃO', () => {
  const oportunidadeCells = buildOportunidadeSpecs({
    yearText: '2014/2014',
    kmText: '197.000 km',
    carroceriaText: 'Outra',
    locationLine: 'São Paulo/SC',
  });
  assert.deepEqual(oportunidadeCells, [
    { label: 'ANO', value: '2014/2014', icon: 'calendar' },
    { label: 'QUILOMETRAGEM', value: '197.000 km', icon: 'road' },
    { label: 'CARROCERIA', value: 'Outra', icon: 'truck' },
    { label: 'LOCALIZAÇÃO', value: 'São Paulo/SC', icon: 'pin' },
  ]);
  assert.equal(inferOportunidadeIconForLabel('QUILOMETRAGEM'), 'road');
  assert.equal(inferOportunidadeIconForLabel('LOCALIZAÇÃO'), 'pin');
});

test('buildEssentialSpecs builds the 3 essential columns: ANO / MODELO, CARROCERIA, and SITUAÇÃO (Disponível à venda)', () => {
  const essential = buildEssentialSpecs({
    yearText: '2014/2015',
    carroceriaText: 'Baú Alumínio',
    availabilityText: 'Disponível à venda',
  });
  assert.deepEqual(essential, [
    { label: 'ANO / MODELO', value: '2014/2015' },
    { label: 'CARROCERIA', value: 'Baú Alumínio' },
    { label: 'SITUAÇÃO', value: 'Disponível à venda' },
  ]);
});

test('buildLabeledSpecsForTeste1 honors custom user-edited columns (3 for teste1, up to 4 for oportunidade)', () => {
  const customCells = buildLabeledSpecsForTeste1({
    ...BASE_OPTIONS,
    customLabeledSpecs: [
      { label: 'QUILOMETRAGEM', value: '197.000 km' },
      { label: 'CONDIÇÃO DOS PNEUS', value: 'Seminovos' },
      { label: 'INTERIOR', value: 'Ok' },
    ],
  });
  assert.deepEqual(customCells, [
    { label: 'QUILOMETRAGEM', value: '197.000 km', icon: 'road' },
    { label: 'CONDIÇÃO DOS PNEUS', value: 'Seminovos', icon: 'truck' },
    { label: 'INTERIOR', value: 'Ok', icon: 'truck' },
  ]);

  const opCells = buildLabeledSpecsForTeste1({
    ...BASE_OPTIONS,
    style: 'oportunidade',
    yearText: '2014/2014',
    kmText: '197.000 km',
    carroceriaText: 'Baú Alumínio',
    locationLine: 'São Paulo/SC',
  });
  assert.equal(opCells.length, 4);
  assert.equal(opCells[0].label, 'ANO');
  assert.equal(opCells[1].label, 'QUILOMETRAGEM');
  assert.equal(opCells[2].label, 'CARROCERIA');
  assert.equal(opCells[3].label, 'LOCALIZAÇÃO');
});

test('buildLabeledSpecsForTeste1 builds 3 distinct columns for the lower sheet without repeating Year, Traction, Fuel, or Title', () => {
  const cells = buildLabeledSpecsForTeste1({
    title: 'Scania R450 6x2 Cavalo Mecânico 2022',
    yearText: '2022/2022',
    kmText: '110.000 km',
    cambioText: 'Automático',
    corText: 'Branco',
    specsLine: '2022/2022 · 110.000 km · 6x2',
    specItems: ['Cavalo Mecânico', 'Automático', 'Cor Branco', 'Diesel', 'Joinville/SC'],
    locationLine: 'Joinville/SC',
    showSpecs: true,
    showLocation: true,
  });

  assert.equal(cells.length, 3);
  assert.deepEqual(cells[0], { label: 'QUILOMETRAGEM', value: '110.000 km' });
  assert.deepEqual(cells[1], { label: 'CÂMBIO', value: 'Automático' });
  assert.deepEqual(cells[2], { label: 'LOCALIZAÇÃO', value: 'Joinville/SC' });
});

test('computeCleanPhotoLayoutPlan computes two-zone photoHeight and sheetHeight across aspects and supports style=oportunidade and style=essencial', () => {
  const planOportunidade = computeCleanPhotoLayoutPlan(
    { ...BASE_OPTIONS, aspect: '1:1', style: 'oportunidade' },
    1.0
  );
  assert.equal(planOportunidade.width, 1080);
  assert.equal(planOportunidade.height, 1080);
  assert.equal(planOportunidade.photoHeight + planOportunidade.sheetHeight, 1080);
  assert.equal(planOportunidade.labeledSpecs.length, 4);
  assert.equal(planOportunidade.labeledSpecs[0].label, 'ANO');
  assert.equal(planOportunidade.labeledSpecs[3].label, 'LOCALIZAÇÃO');

  const planEssencial = computeCleanPhotoLayoutPlan(
    { ...BASE_OPTIONS, aspect: '1:1', style: 'essencial' },
    1.5
  );
  assert.equal(planEssencial.width, 1080);
  assert.equal(planEssencial.height, 1080);
  assert.equal(planEssencial.photoHeight + planEssencial.sheetHeight, 1080);
  assert.deepEqual(planEssencial.heroTitleLines, ['FORD CARGO', '1119']);
  assert.equal(planEssencial.labeledSpecs[0].label, 'ANO / MODELO');
  assert.equal(planEssencial.labeledSpecs[1].label, 'CARROCERIA');
  assert.equal(planEssencial.labeledSpecs[2].label, 'SITUAÇÃO');
});

