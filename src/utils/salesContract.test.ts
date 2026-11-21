import test from 'node:test';
import assert from 'node:assert/strict';
import { TruckItem } from '../types';
import {
  StorageLike,
  buildFormalContractClauses,
  buildSalesContractFilename,
  computeContractPaymentBreakdown,
  createDefaultSalesContractFromTruck,
  deleteSavedContract,
  generateContractNumber,
  loadSavedContracts,
  saveContractLocally,
  validateSalesContract,
} from './salesContract';

const sampleHeavyTruck: TruckItem = {
  id: 'truck-scania-r450',
  user_id: 'seller-2',
  titulo: 'Scania R450 Highline 6x2',
  marca: 'Scania',
  modelo: 'R450 Highline',
  ano_fabricacao: 2021,
  ano_modelo: 2022,
  preco: 620000,
  preco_fipe: 645000,
  quilometragem: 310000,
  cidade: 'Joinville',
  estado: 'SC',
  perfil: 'caminhoes',
  carroceria: 'Cavalo Mecânico',
  tracao: '6x2',
  motor: '450 cv Euro 5',
  cambio: 'Opticruise Automático',
  combustivel: 'Diesel S10',
  cor: 'Azul',
  descricao: 'Único dono, revisões em concessionária Scania.',
  whatsapp: '5547999112233',
  telefone: '47999112233',
  status: 'ativo',
  status_publicacao: 'aprovado',
  status_negociacao: 'disponivel',
  vendido: false,
  reservado: false,
  destaque: true,
  verificado: true,
  abaixo_fipe: true,
  views: 250,
  visualizacoes: 250,
  cliques_whatsapp: 19,
  created_at: '2026-02-01T10:00:00Z',
  updated_at: '2026-02-01T10:00:00Z',
  imagens: [],
};

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

test('generateContractNumber creates standardized CCV-YYYYMMDD-XXXX identifier', () => {
  assert.equal(generateContractNumber(new Date(2026, 10, 20), 12), 'CCV-20261120-0012');
});

test('createDefaultSalesContractFromTruck prefills heavy truck specs, price, and jurisdiction', () => {
  const contract = createDefaultSalesContractFromTruck(sampleHeavyTruck, {
    sellerName: 'Sul Pesados Revenda Ltda',
    date: new Date('2026-11-20T12:00:00Z'),
    sequence: 2,
  });

  assert.equal(contract.marca, 'Scania');
  assert.equal(contract.modelo, 'R450 Highline');
  assert.equal(contract.valorTotal, 620000);
  assert.equal(contract.foroComarca, 'Joinville/SC');
  assert.equal(contract.motorPotencia, '450 cv Euro 5');
  assert.equal(contract.vendedorTelefone, '(47) 99911-2233');
  assert.equal(contract.numeroContrato, 'CCV-20261120-0002');
});

test('computeContractPaymentBreakdown calculates remaining balance and installments accurately', () => {
  const breakdown = computeContractPaymentBreakdown(620000, 120000, 10);
  assert.equal(breakdown.saldoRestante, 500000);
  assert.equal(breakdown.valorParcela, 50000);
  assert.match(breakdown.valorTotalExtenso, /seiscentos e vinte mil reais/i);
  assert.match(breakdown.saldoRestanteExtenso, /quinhentos mil reais/i);
});

test('validateSalesContract catches invalid total or entry exceeding total', () => {
  const contract = createDefaultSalesContractFromTruck(sampleHeavyTruck);
  assert.deepEqual(validateSalesContract(contract), { ok: true });

  assert.equal(validateSalesContract({ ...contract, valorTotal: 0 }).ok, false);
  assert.equal(
    validateSalesContract({ ...contract, valorEntrada: contract.valorTotal + 1000 }).ok,
    false
  );
  assert.equal(validateSalesContract({ ...contract, multaRescisoriaPercent: 60 }).ok, false);
});

test('buildFormalContractClauses generates all 7 heavy-vehicle clauses with ATPV-e, ANTT, and forum', () => {
  const contract = createDefaultSalesContractFromTruck(sampleHeavyTruck, {
    date: new Date('2026-11-20T12:00:00Z'),
  });
  contract.modalidadePagamento = 'Entrada + Parcelas Diretas';
  contract.valorEntrada = 220000;
  contract.numeroParcelas = 4;
  contract.placa = 'QWE9R87';
  contract.clausulasAdicionais = 'Entrega com 6 pneus novos no eixo de tração.';

  const clauses = buildFormalContractClauses(contract);
  assert.equal(clauses.length, 7);
  assert.equal(clauses[0].number, 'CLÁUSULA 1ª');
  assert.equal(clauses[6].number, 'CLÁUSULA 7ª');

  const fullText = clauses.map((c) => c.paragraphs.join(' ')).join('\n');
  assert.match(fullText, /Scania R450 Highline/);
  assert.match(fullText, /placa QWE9R87/);
  assert.match(fullText, /ATPV-e/);
  assert.match(fullText, /ANTT/);
  assert.match(fullText, /4 parcela\(s\) de R\$\s*100\.000,00/);
  assert.match(fullText, /6 pneus novos/);
  assert.match(fullText, /Joinville\/SC/);
});

test('saveContractLocally, loadSavedContracts, and deleteSavedContract persist contracts locally', () => {
  const mem = createMemoryStorage();
  const c1 = createDefaultSalesContractFromTruck(sampleHeavyTruck, {
    date: new Date('2026-11-20T12:00:00Z'),
    sequence: 1,
  });
  c1.vendedorDocumento = '42815920000164';
  c1.placa = 'abc1d23';

  const afterSave = saveContractLocally(c1, mem);
  assert.equal(afterSave.length, 1);
  assert.equal(afterSave[0].vendedorDocumento, '42.815.920/0001-64');
  assert.equal(afterSave[0].placa, 'ABC1D23');

  const reloaded = loadSavedContracts(mem);
  assert.equal(reloaded.length, 1);
  assert.equal(reloaded[0].numeroContrato, 'CCV-20261120-0001');

  const afterDelete = deleteSavedContract(c1.id, mem);
  assert.equal(afterDelete.length, 0);
  assert.equal(loadSavedContracts(mem).length, 0);
});

test('buildSalesContractFilename produces clean lowercase PDF slug', () => {
  const c = createDefaultSalesContractFromTruck(sampleHeavyTruck, {
    date: new Date('2026-11-20T12:00:00Z'),
    sequence: 4,
  });
  assert.equal(
    buildSalesContractFilename(c),
    'contrato-compra-venda-scania-r450-highline-ccv-20261120-0004.pdf'
  );
});
