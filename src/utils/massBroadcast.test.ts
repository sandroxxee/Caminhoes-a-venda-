import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeBrPhone,
  buildWhatsAppLink,
  filterBroadcastTrucks,
  getAudienceRecipients,
  buildWhatsAppBroadcastText,
  buildSocialMediaPack,
  buildCatalogCsv,
  buildEmailNewsletterHtml,
  computeCampaignSummary,
} from './massBroadcast';
import { INITIAL_TRUCKS, INITIAL_USERS, INITIAL_PARTNERS } from '../data/mockData';
import { BroadcastCampaign } from '../types';

test('normalizeBrPhone formats Brazilian numbers with country code 55', () => {
  assert.equal(normalizeBrPhone('(11) 99988-7766'), '5511999887766');
  assert.equal(normalizeBrPhone('+55 41 99876-5432'), '5541998765432');
  assert.equal(normalizeBrPhone(''), '');
});

test('buildWhatsAppLink creates valid encoded wa.me URL', () => {
  const url = buildWhatsAppLink('(11) 99999-0000', 'Oferta Scania R540');
  assert.equal(url, 'https://wa.me/5511999990000?text=Oferta%20Scania%20R540');
});

test('filterBroadcastTrucks excludes sold and pending vehicles by default and filters by state and search', () => {
  const withPending = [
    ...INITIAL_TRUCKS,
    {
      ...INITIAL_TRUCKS[0],
      id: 'pending-test-1',
      status_publicacao: 'pendente' as const,
      vendido: false,
    },
  ];
  const allAvailable = filterBroadcastTrucks(withPending, {});
  assert.ok(allAvailable.length > 0);
  assert.ok(
    allAvailable.every(
      (t) =>
        !t.vendido &&
        t.status_publicacao !== 'pendente' &&
        t.status_publicacao !== 'reprovado' &&
        t.status_publicacao !== 'arquivado'
    )
  );
  assert.equal(
    allAvailable.some((t) => t.id === 'pending-test-1'),
    false
  );

  const spOnly = filterBroadcastTrucks(INITIAL_TRUCKS, { estado: 'SP' });
  assert.ok(spOnly.every((t) => t.estado === 'SP'));

  const scaniaSearch = filterBroadcastTrucks(INITIAL_TRUCKS, { search: 'Scania' });
  assert.ok(scaniaSearch.length >= 1);
  assert.ok(scaniaSearch.every((t) => `${t.titulo} ${t.marca}`.toLowerCase().includes('scania')));
});

test('getAudienceRecipients segments buyers, partners without fabricated emails, and custom lists', () => {
  const all = getAudienceRecipients(INITIAL_USERS, INITIAL_PARTNERS, 'todos');
  const revendas = getAudienceRecipients(INITIAL_USERS, INITIAL_PARTNERS, 'revendas');
  const custom = getAudienceRecipients(
    INITIAL_USERS,
    INITIAL_PARTNERS,
    'personalizada',
    'Transportadora Sul; 41999112233; compras@sul.com.br\nFrota Norte; 11988776655'
  );

  assert.ok(all.length >= revendas.length);
  assert.ok(revendas.length >= INITIAL_PARTNERS.length);
  const partnerEntries = revendas.filter((r) => r.id.startsWith('partner-'));
  assert.ok(partnerEntries.every((r) => r.email === ''));
  assert.equal(custom.length, 2);
  assert.equal(custom[0].nome, 'Transportadora Sul');
  assert.equal(custom[0].email, 'compras@sul.com.br');
  assert.equal(custom[1].whatsapp, '11988776655');
});

test('buildWhatsAppBroadcastText includes selected vehicle titles, prices, and clean no-hyphen links', async () => {
  const { buildTruckCleanSlug } = await import('./smartShare');
  const sample = INITIAL_TRUCKS.slice(0, 2);
  const text = buildWhatsAppBroadcastText(
    sample,
    'FEIRÃO ESPECIAL',
    'Entre em contato hoje!',
    '(11) 4002-8922'
  );

  assert.ok(text.includes('*FEIRÃO ESPECIAL*'));
  assert.ok(text.includes(sample[0].titulo));
  assert.ok(text.includes(sample[1].titulo));
  assert.ok(text.includes(`/caminhoes/${buildTruckCleanSlug(sample[0])}`));
  assert.ok(text.includes('(11) 4002-8922'));
});

test('buildWhatsAppBroadcastText supports new templates (ficha_individual, disponivel_estado, lista_rapida) and batch clean links', async () => {
  const { buildBatchCleanLinksText, buildIndividualTruckCards } = await import('./massBroadcast');
  const { buildTruckCleanSlug } = await import('./smartShare');
  const sample = INITIAL_TRUCKS.slice(0, 2);

  const fichaText = buildWhatsAppBroadcastText(
    sample,
    '',
    '',
    '(11) 4002-8922',
    'https://caminhoesavenda.com',
    {
      templateId: 'ficha_individual',
      customCommercialNote: 'Pneus seminovos · Pronta entrega',
    }
  );
  assert.ok(fichaText.includes('Disponível à venda'));
  assert.ok(fichaText.includes('Pneus seminovos · Pronta entrega'));
  assert.ok(fichaText.includes(`/caminhoes/${buildTruckCleanSlug(sample[0])}`));

  const estadoText = buildWhatsAppBroadcastText(
    sample,
    '',
    '',
    '(11) 4002-8922',
    'https://caminhoesavenda.com',
    { templateId: 'disponivel_estado' }
  );
  assert.ok(estadoText.includes(`ESTADO ${sample[0].estado.toUpperCase()}`));

  const urlsOnly = buildBatchCleanLinksText(sample, 'https://caminhoesavenda.com', 'urls_only');
  assert.ok(urlsOnly.includes(`https://caminhoesavenda.com/caminhoes/${buildTruckCleanSlug(sample[0])}`));

  const cards = buildIndividualTruckCards(sample, '(11) 4002-8922', 'https://caminhoesavenda.com');
  assert.equal(cards.length, 2);
  assert.equal(cards[0].cleanSlug, buildTruckCleanSlug(sample[0]));
  assert.ok(cards[0].text.includes('DISPONÍVEL À VENDA'));
});

test('buildSocialMediaPack generates captions for Instagram and Stories', () => {
  const sample = INITIAL_TRUCKS.slice(0, 2);
  const ig = buildSocialMediaPack(sample, 'instagram');
  const stories = buildSocialMediaPack(sample, 'stories');

  assert.ok(ig.includes('#CaminhoesAVenda'));
  assert.ok(ig.includes(sample[0].titulo));
  assert.ok(stories.includes('[SLIDE 1]'));
  assert.ok(stories.includes('[SLIDE 2]'));
});

test('buildCatalogCsv properly formats headers and escapes commas/quotes', () => {
  const sample = [
    {
      ...INITIAL_TRUCKS[0],
      titulo: 'Scania R540, "Top Line" 6x4',
    },
  ];
  const csv = buildCatalogCsv(sample);
  const lines = csv.split('\r\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[0].startsWith('id,titulo,marca,modelo'));
  assert.ok(lines[1].includes('"Scania R540, ""Top Line"" 6x4"'));
});

test('buildEmailNewsletterHtml escapes HTML entities and includes clean vehicle CTA links', async () => {
  const { buildTruckCleanSlug } = await import('./smartShare');
  const sample = INITIAL_TRUCKS.slice(0, 1);
  const html = buildEmailNewsletterHtml(
    'Feirão <Especial> & Ofertas',
    'Confira nossa seleção.',
    sample,
    '(11) 4002-8922',
    'contato@caminhoesavenda.com'
  );

  assert.ok(html.includes('Feirão &lt;Especial&gt; &amp; Ofertas'));
  assert.ok(html.includes(`/caminhoes/${buildTruckCleanSlug(sample[0])}`));
  assert.ok(html.includes('Ver Oferta Completa'));
});

test('computeCampaignSummary aggregates reach and promoted vehicle counts accurately', () => {
  const campaigns: BroadcastCampaign[] = [
    {
      id: 'c1',
      nome: 'Campanha A',
      canal: 'whatsapp',
      segmento: 'todos',
      destinatarios_count: 45,
      veiculos_count: 4,
      veiculo_ids: ['1', '2', '3', '4'],
      mensagem: 'Teste',
      status: 'enviada',
      created_at: new Date().toISOString(),
    },
    {
      id: 'c2',
      nome: 'Campanha B',
      canal: 'email',
      segmento: 'revendas',
      destinatarios_count: 15,
      veiculos_count: 2,
      veiculo_ids: ['1', '2'],
      mensagem: 'Teste 2',
      status: 'ativa',
      created_at: new Date().toISOString(),
    },
  ];

  const summary = computeCampaignSummary(campaigns);
  assert.equal(summary.totalCampaigns, 2);
  assert.equal(summary.totalReach, 60);
  assert.equal(summary.totalTrucksPromoted, 6);
  assert.equal(summary.activeCount, 2);
});

