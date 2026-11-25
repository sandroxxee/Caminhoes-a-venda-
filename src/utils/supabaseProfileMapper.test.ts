import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidSqlIdentifier,
  extractDiscoveredTableNamesFromOpenApi,
  extractSupabaseStorageBucketFromUrl,
  validateSupabaseUrl,
  sanitizeSafeMediaUrl,
  mapSupabaseRowToUserProfile,
  mapSupabaseRowToTruckItem,
  validatePullProfileRequest,
} from './supabaseProfileMapper';

test('isValidSqlIdentifier accepts safe PostgreSQL table names and rejects injection payloads', () => {
  assert.equal(isValidSqlIdentifier('profiles'), true);
  assert.equal(isValidSqlIdentifier('anuncio_imagens_2026'), true);
  assert.equal(isValidSqlIdentifier('profiles; DROP TABLE users;--'), false);
  assert.equal(isValidSqlIdentifier('123invalid'), false);
  assert.equal(isValidSqlIdentifier(''), false);
});

test('extractDiscoveredTableNamesFromOpenApi extracts only safe public table names', () => {
  const tables = extractDiscoveredTableNamesFromOpenApi({
    paths: {
      '/': {},
      '/anuncios': {},
      '/anuncio_imagens': {},
      '/profiles': {},
      '/rpc/my_func': {},
      '/invalid;drop': {},
    },
  });
  assert.deepEqual(tables, ['anuncios', 'anuncio_imagens', 'profiles']);
});

test('extractSupabaseStorageBucketFromUrl extracts bucket names from public Storage URLs', () => {
  assert.equal(
    extractSupabaseStorageBucketFromUrl(
      'https://xyz.supabase.co/storage/v1/object/public/truck-images/u1/t1/0.jpg',
      'https://xyz.supabase.co'
    ),
    'truck-images'
  );
  assert.equal(
    extractSupabaseStorageBucketFromUrl(
      'https://other.example.com/storage/v1/object/public/truck-images/0.jpg',
      'https://xyz.supabase.co'
    ),
    undefined
  );
});

test('validateSupabaseUrl accepts public HTTPS Supabase URLs and blocks private/loopback/http URLs', () => {
  const valid = validateSupabaseUrl('https://abcdefg.supabase.co/');
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.url, 'https://abcdefg.supabase.co');
    assert.equal(valid.host, 'abcdefg.supabase.co');
  }

  assert.equal(validateSupabaseUrl('http://abcdefg.supabase.co').ok, false);
  assert.equal(validateSupabaseUrl('https://127.0.0.1:54321').ok, false);
  assert.equal(validateSupabaseUrl('https://169.254.169.254/latest/meta-data').ok, false);
  assert.equal(validateSupabaseUrl('https://localhost/rest/v1').ok, false);
  assert.equal(validateSupabaseUrl('https://192.168.1.10').ok, false);
});

test('sanitizeSafeMediaUrl permits https/http/local assets, resolves Supabase Storage paths, and rejects javascript/data/traversal', () => {
  assert.equal(
    sanitizeSafeMediaUrl('https://xyz.supabase.co/storage/v1/object/public/trucks/1.jpg'),
    'https://xyz.supabase.co/storage/v1/object/public/trucks/1.jpg'
  );
  assert.equal(
    sanitizeSafeMediaUrl('/storage/v1/object/public/fotos/a.jpg', 'https://xyz.supabase.co'),
    'https://xyz.supabase.co/storage/v1/object/public/fotos/a.jpg'
  );
  assert.equal(
    sanitizeSafeMediaUrl(
      'c1b5dc6e/4a44b105/photo-1.jpg',
      'https://xyz.supabase.co',
      'truck-images'
    ),
    'https://xyz.supabase.co/storage/v1/object/public/truck-images/c1b5dc6e/4a44b105/photo-1.jpg'
  );
  assert.equal(
    sanitizeSafeMediaUrl('../secret/photo.jpg', 'https://xyz.supabase.co', 'truck-images'),
    undefined
  );
  assert.equal(
    sanitizeSafeMediaUrl('folder/payload.html', 'https://xyz.supabase.co', 'truck-images'),
    undefined
  );
  assert.equal(
    sanitizeSafeMediaUrl('/src/assets/images/truck_actros_white_1794670547112.jpg'),
    '/src/assets/images/truck_actros_white_1794670547112.jpg'
  );
  assert.equal(sanitizeSafeMediaUrl('javascript:alert(1)'), undefined);
  assert.equal(sanitizeSafeMediaUrl('data:text/html,<script>alert(1)</script>'), undefined);
});

test('mapSupabaseRowToUserProfile normalizes fields, social links and drops sensitive columns', () => {
  const mapped = mapSupabaseRowToUserProfile({
    id: 'uuid-999',
    full_name: 'Transportadora Sul',
    email: 'vendas@transpsul.com.br',
    whatsapp: '(41) 99988-7766',
    facebook_url: 'https://facebook.com/transpsul',
    instagram_url: 'https://instagram.com/transpsul',
    empresa_nome: 'Transportadora Sul Pesados',
    empresa_url: 'javascript:alert(1)',
    cidade: 'Curitiba',
    estado: 'pr',
    role: 'revenda',
    avatar_url: 'https://xyz.supabase.co/storage/v1/object/public/avatars/sul.jpg',
    password_hash: 'secret-hash-should-never-leak',
    api_token: 'secret-token',
  });

  assert.equal(mapped.id, 'uuid-999');
  assert.equal(mapped.nome, 'Transportadora Sul');
  assert.equal(mapped.email, 'vendas@transpsul.com.br');
  assert.equal(mapped.telefone, '(41) 99988-7766');
  assert.equal(mapped.whatsapp, '5541999887766');
  assert.equal(mapped.facebook_url, 'https://facebook.com/transpsul');
  assert.equal(mapped.instagram_url, 'https://instagram.com/transpsul');
  assert.equal(mapped.empresa_nome, 'Transportadora Sul Pesados');
  assert.equal(mapped.empresa_url, undefined);
  assert.equal(mapped.cidade, 'Curitiba');
  assert.equal(mapped.estado, 'PR');
  assert.equal(mapped.role, 'revenda');
  assert.equal('password_hash' in mapped, false);
  assert.equal('api_token' in mapped, false);
});

test('mapSupabaseRowToTruckItem normalizes Portuguese/English listing rows, JSON arrays, storage paths, and infers traction', () => {
  const owner = mapSupabaseRowToUserProfile({
    id: 'owner-1',
    nome: 'Sandro Revenda',
    email: 'sandro@teste.com',
    telefone: '49999362600',
  });

  const truck = mapSupabaseRowToTruckItem(
    {
      id: '42',
      titulo: 'Scania R450 Highline 6x2',
      marca: 'Scania',
      modelo: 'R450',
      ano_fabricacao: 2021,
      ano_modelo: 2022,
      preco: 'R$ 590.000',
      preco_fipe: 620000,
      km: '215.000',
      cidade: 'Chapecó',
      uf: 'sc',
      categoria: 'Caminhões',
      imagens: JSON.stringify([
        '/storage/v1/object/public/fotos/scania-1.jpg',
        'javascript:alert(1)',
      ]),
    },
    owner,
    0,
    [{ url_imagem: 'https://cdn.example.com/scania-extra.jpg', ordem: 1 }],
    { supabaseBaseUrl: 'https://xyz.supabase.co' }
  );

  assert.equal(truck.id, 'sb-42');
  assert.equal(truck.user_id, 'owner-1');
  assert.equal(truck.preco, 590000);
  assert.equal(truck.quilometragem, 215000);
  assert.equal(truck.estado, 'SC');
  assert.equal(truck.tracao, '6x2');
  assert.equal(truck.abaixo_fipe, true);
  assert.equal(truck.imagens.length, 2);
  assert.equal(truck.imagens[0].image_url, 'https://cdn.example.com/scania-extra.jpg');
  assert.equal(
    truck.imagens[1].image_url,
    'https://xyz.supabase.co/storage/v1/object/public/fotos/scania-1.jpg'
  );
});

test('validatePullProfileRequest rejects unsafe table names and clamps limits safely', () => {
  const bad = validatePullProfileRequest({ profilesTable: 'users; delete from users' });
  assert.equal(bad.ok, false);

  const ok = validatePullProfileRequest({
    email: '  Vendas@Teste.com ',
    profilesTable: 'perfis',
    listingsTable: 'anuncios',
    limit: 500,
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.value.email, 'vendas@teste.com');
    assert.equal(ok.value.profilesTable, 'perfis');
    assert.equal(ok.value.listingsTable, 'anuncios');
    assert.equal(ok.value.limit, 100);
  }
});
