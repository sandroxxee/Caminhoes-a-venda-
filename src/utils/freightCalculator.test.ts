import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFreightQuoteSummaryText,
  calculateFreightEstimate,
  formatDurationPtBr,
  inferTruckFreightProfileId,
  isGoogleMapsQuotaError,
  parseGoogleDurationSeconds,
  parseGoogleRouteTollInfo,
  TRUCK_FREIGHT_PROFILES,
} from './freightCalculator';

test('parseGoogleRouteTollInfo extracts real-time BRL toll from route travelAdvisory', () => {
  const parsed = parseGoogleRouteTollInfo({
    tollInfo: {
      estimatedPrice: [{ currencyCode: 'BRL', units: '42', nanos: 600_000_000 }],
    },
  });

  assert.equal(parsed.available, true);
  assert.equal(parsed.basePassengerAmount, 42.6);
  assert.equal(parsed.currencyCode, 'BRL');
  assert.equal(parsed.isTollFree, false);
});

test('parseGoogleRouteTollInfo sums leg-level tolls when route-level tollInfo is absent', () => {
  const parsed = parseGoogleRouteTollInfo(null, [
    { tollInfo: { estimatedPrice: [{ currencyCode: 'BRL', units: '15', nanos: 500_000_000 }] } },
    { tollInfo: { estimatedPrice: [{ currencyCode: 'BRL', units: '12', nanos: 200_000_000 }] } },
  ]);

  assert.equal(parsed.available, true);
  assert.equal(parsed.basePassengerAmount, 27.7);
});

test('parseGoogleRouteTollInfo marks toll-free when avoidTolls is enabled', () => {
  const parsed = parseGoogleRouteTollInfo(null, [], true);
  assert.equal(parsed.available, true);
  assert.equal(parsed.basePassengerAmount, 0);
  assert.equal(parsed.isTollFree, true);
});

test('calculateFreightEstimate computes diesel, Brazilian axle-multiplied toll, margin, and Lei do Motorista breaks', () => {
  const result = calculateFreightEstimate({
    oneWayDistanceKm: 410,
    oneWayTrafficDurationSeconds: 5 * 3600 + 30 * 60, // 5h30
    oneWayStaticDurationSeconds: 5 * 3600, // 30 min traffic delay
    roundTrip: false,
    axles: 5,
    kmPerLiter: 2.5,
    dieselPricePerLiter: 6.2,
    googleBasePassengerTollOneWay: 40,
    maintenancePerKm: 0.8,
    extraExpenses: 150,
    profitMarginPercent: 25,
    avgTruckSpeedKmh: 64,
  });

  assert.equal(result.totalDistanceKm, 410);
  assert.equal(result.fuelLiters, 164);
  assert.equal(result.fuelCost, 1016.8);
  assert.equal(result.outboundTollCost, 200); // 40 * 5 axles
  assert.equal(result.totalTollCost, 200);
  assert.equal(result.tollSource, 'google_realtime');
  assert.equal(result.maintenanceCost, 328);
  assert.equal(result.totalOperationalCost, 1694.8);
  assert.equal(result.suggestedFreightPrice, 2118.5);
  assert.equal(result.trafficDelayMinutes, 30);
  assert.equal(result.mandatoryRestStops, 1);
  assert.equal(result.mandatoryRestMinutes, 30);
});

test('calculateFreightEstimate exempts suspended axles on empty return trip', () => {
  const result = calculateFreightEstimate({
    oneWayDistanceKm: 300,
    oneWayTrafficDurationSeconds: 4 * 3600,
    roundTrip: true,
    axles: 6,
    returnSuspendedAxles: 2,
    kmPerLiter: 3.0,
    dieselPricePerLiter: 6.0,
    googleBasePassengerTollOneWay: 25,
    maintenancePerKm: 0,
    extraExpenses: 0,
    profitMarginPercent: 20,
  });

  assert.equal(result.totalDistanceKm, 600);
  assert.equal(result.commercialAxlesOutbound, 6);
  assert.equal(result.commercialAxlesReturn, 4);
  assert.equal(result.outboundTollCost, 150); // 25 * 6
  assert.equal(result.returnTollCost, 100); // 25 * 4
  assert.equal(result.totalTollCost, 250);
  assert.equal(result.fuelLiters, 200);
  assert.equal(result.fuelCost, 1200);
});

test('inferTruckFreightProfileId identifies common Brazilian heavy vehicle classes', () => {
  assert.equal(
    inferTruckFreightProfileId({ titulo: 'Scania R450 6x2 Highline', modelo: 'R450', tracao: '6x2', perfil: 'caminhoes' }),
    'truck'
  );
  assert.equal(
    inferTruckFreightProfileId({ titulo: 'Volvo FH 540 6x4 Carreta', modelo: 'FH 540', tracao: '6x4', perfil: 'caminhoes' }),
    'carreta-ls'
  );
  assert.equal(
    inferTruckFreightProfileId({ titulo: 'MB Accelo 1016 3/4 Baú', modelo: 'Accelo', tracao: '4x2', perfil: 'caminhoes' }),
    'vuc-3-4'
  );
  assert.equal(
    inferTruckFreightProfileId({ titulo: 'Bitrem Graneleiro Randon 7 eixos', modelo: 'Bitrem', tracao: '', perfil: 'carretas' }),
    'bitrem'
  );
});

test('parseGoogleDurationSeconds and formatDurationPtBr handle duration strings and minutes', () => {
  assert.equal(parseGoogleDurationSeconds('14520s'), 14520);
  assert.equal(parseGoogleDurationSeconds(3600), 3600);
  assert.equal(formatDurationPtBr(45), '45 min');
  assert.equal(formatDurationPtBr(120), '2h');
  assert.equal(formatDurationPtBr(155), '2h 35min');
});

test('isGoogleMapsQuotaError triggers only on quota/rate-limit errors, never on zero results', () => {
  assert.equal(isGoogleMapsQuotaError({ status: 429 }), true);
  assert.equal(isGoogleMapsQuotaError({ status: 'RESOURCE_EXHAUSTED' }), true);
  assert.equal(isGoogleMapsQuotaError({ code: 'OVER_QUERY_LIMIT' }), true);
  assert.equal(isGoogleMapsQuotaError(new Error('OverQuotaMapError: daily limit')), true);
  assert.equal(isGoogleMapsQuotaError(new Error('ZERO_RESULTS')), false);
  assert.equal(isGoogleMapsQuotaError(new Error('Network offline')), false);
  assert.equal(isGoogleMapsQuotaError(null), false);
});

test('buildFreightQuoteSummaryText produces clean formatted Portuguese summary', () => {
  const result = calculateFreightEstimate({
    oneWayDistanceKm: 400,
    oneWayTrafficDurationSeconds: 18000,
    roundTrip: false,
    axles: 3,
    kmPerLiter: 4,
    dieselPricePerLiter: 6.2,
    googleBasePassengerTollOneWay: 30,
    profitMarginPercent: 20,
  });

  const text = buildFreightQuoteSummaryText({
    originLabel: 'São Paulo, SP',
    destinationLabel: 'Curitiba, PR',
    truckLabel: TRUCK_FREIGHT_PROFILES[2].label,
    roundTrip: false,
    kmPerLiter: 4,
    dieselPricePerLiter: 6.2,
    result,
  });

  assert.match(text, /São Paulo, SP/);
  assert.match(text, /Curitiba, PR/);
  assert.match(text, /Distância total: 400 km/);
  assert.match(text, /Frete sugerido/);
});
