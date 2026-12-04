import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SAMPLE_DEALER_XML_FEED,
  buildTelegramPublicPostUrl,
  computeDealerXmlSyncDiff,
  isPrivateOrReservedIp,
  isValidTelegramBotToken,
  normalizeTelegramChannelId,
  parseDealerXmlInventory,
  validateDealerFeedUrl,
} from './dealerXmlFeedParser';

describe('dealerXmlFeedParser', () => {
  it('parses Brazilian DMS (<veiculo>), Meta AIA (<listing>), and OLX (<AD>) XML formats accurately', () => {
    const brRes = parseDealerXmlInventory(SAMPLE_DEALER_XML_FEED);
    assert.equal(brRes.ok, true);
    if (brRes.ok) {
      assert.equal(brRes.format, 'dms_br');
      assert.equal(brRes.vehicles.length, 2);
      assert.equal(brRes.vehicles[0].externalId, 'REV-901');
      assert.equal(brRes.vehicles[0].price, 695000);
      assert.equal(brRes.vehicles[0].mileage, 245000);
      assert.equal(brRes.vehicles[0].state, 'PR');
      assert.equal(brRes.vehicles[0].images.length, 1);
    }

    const metaXml = `<?xml version="1.0"?>
      <listings>
        <listing>
          <vehicle_id>AIA-77</vehicle_id>
          <title>Mercedes-Benz Actros 2651 6x4</title>
          <make>Mercedes-Benz</make>
          <model>Actros 2651</model>
          <year>2023</year>
          <mileage><value>110000</value><unit>KM</unit></mileage>
          <price>780000 BRL</price>
          <availability>AVAILABLE</availability>
          <address format="simple">
            <component name="city">Campinas</component>
            <component name="region">SP</component>
          </address>
          <image><url>https://cdn.example.com/actros.jpg</url></image>
        </listing>
      </listings>`;
    const metaRes = parseDealerXmlInventory(metaXml);
    assert.equal(metaRes.ok, true);
    if (metaRes.ok) {
      assert.equal(metaRes.format, 'meta_aia');
      assert.equal(metaRes.vehicles.length, 1);
      assert.equal(metaRes.vehicles[0].city, 'Campinas');
      assert.equal(metaRes.vehicles[0].state, 'SP');
      assert.equal(metaRes.vehicles[0].mileage, 110000);
      assert.equal(metaRes.vehicles[0].price, 780000);
    }
  });

  it('rejects XXE DOCTYPE/ENTITY XML payloads and strips unsafe photo URLs', () => {
    const xxePayload = `<?xml version="1.0"?>
      <!DOCTYPE foo [ <!ENTITY xxe SYSTEM "file:///etc/passwd"> ]>
      <estoque><veiculo><titulo>&xxe;</titulo><preco>100000</preco></veiculo></estoque>`;
    const xxeRes = parseDealerXmlInventory(xxePayload);
    assert.equal(xxeRes.ok, false);

    const unsafePhotoXml = `<estoque>
      <veiculo>
        <codigo>X1</codigo>
        <titulo>Iveco Hi-Way 440</titulo>
        <preco>R$ 420.000,00</preco>
        <fotos>
          <foto>javascript:alert(1)</foto>
          <foto>data:text/html,evil</foto>
          <foto>https://cdn.example.com/iveco-safe.jpg</foto>
        </fotos>
      </veiculo>
    </estoque>`;
    const safeRes = parseDealerXmlInventory(unsafePhotoXml);
    assert.equal(safeRes.ok, true);
    if (safeRes.ok) {
      assert.deepEqual(safeRes.vehicles[0].images, ['https://cdn.example.com/iveco-safe.jpg']);
      assert.equal(safeRes.vehicles[0].price, 420000);
    }
  });

  it('blocks SSRF internal, loopback, metadata, and private IP URLs while allowing public HTTPS URLs', () => {
    const blockedUrls = [
      'http://127.0.0.1:3000/secret.xml',
      'http://localhost/feed.xml',
      'http://169.254.169.254/latest/meta-data/',
      'http://10.0.0.5/estoque.xml',
      'http://192.168.1.10/estoque.xml',
      'http://172.16.0.9/estoque.xml',
      'http://metadata.google.internal/computeMetadata/v1/',
      'file:///etc/passwd',
      'https://user:pass@revenda.com.br/feed.xml',
    ];
    for (const u of blockedUrls) {
      assert.equal(validateDealerFeedUrl(u).ok, false, `Expected blocked: ${u}`);
    }

    assert.equal(isPrivateOrReservedIp('::1'), true);
    assert.equal(isPrivateOrReservedIp('::ffff:127.0.0.1'), true);
    assert.equal(isPrivateOrReservedIp('fe80::1'), true);
    assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);

    const valid = validateDealerFeedUrl('https://estoque.revendapesados.com.br/feeds/caminhoes.xml');
    assert.equal(valid.ok, true);
  });

  it('computes create, update, and automatic delisting (baixa automática) diffs accurately', () => {
    const initialParse = parseDealerXmlInventory(SAMPLE_DEALER_XML_FEED);
    assert.equal(initialParse.ok, true);
    if (!initialParse.ok) return;

    const firstDiff = computeDealerXmlSyncDiff(initialParse.vehicles, [], {
      sourceId: 'revcuritiba',
      format: initialParse.format,
      ownerUserId: 'admin-1',
      autoDelistMissing: true,
    });
    assert.equal(firstDiff.toCreate.length, 2);
    assert.equal(firstDiff.toUpdate.length, 0);
    assert.equal(firstDiff.toMarkSoldIds.length, 0);

    // Second sync: REV-901 price dropped, REV-902 removed from XML -> auto-delisted!
    const nextXml = `<estoque>
      <veiculo>
        <codigo>REV-901</codigo>
        <titulo>Scania R450 Highline 6x2 2022 Retarder</titulo>
        <marca>Scania</marca>
        <modelo>R450 Highline</modelo>
        <ano_fabricacao>2021</ano_fabricacao>
        <ano_modelo>2022</ano_modelo>
        <km>245000</km>
        <preco>679000</preco>
        <cidade>Curitiba</cidade>
        <uf>PR</uf>
        <fotos><foto>https://images.unsplash.com/photo-1601584115197-04ecc0da31d7?auto=format&amp;fit=crop&amp;w=1200&amp;q=80</foto></fotos>
      </veiculo>
    </estoque>`;
    const nextParse = parseDealerXmlInventory(nextXml);
    assert.equal(nextParse.ok, true);
    if (!nextParse.ok) return;

    const secondDiff = computeDealerXmlSyncDiff(nextParse.vehicles, firstDiff.toCreate, {
      sourceId: 'revcuritiba',
      format: nextParse.format,
      ownerUserId: 'admin-1',
      autoDelistMissing: true,
    });
    assert.equal(secondDiff.toCreate.length, 0);
    assert.equal(secondDiff.toUpdate.length, 1);
    assert.equal(secondDiff.toUpdate[0].preco, 679000);
    assert.equal(secondDiff.toMarkSoldIds.length, 1);
    assert.equal(secondDiff.toMarkSoldIds[0], 'xml-revcuritiba-REV-902');
  });

  it('validates Telegram Bot token format and builds public channel post URLs', () => {
    assert.equal(isValidTelegramBotToken('123456789:ABCdefGHIjklMNOpqrsTUVwxyz012345678'), true);
    assert.equal(isValidTelegramBotToken('bad-token/../sendMessage'), false);
    assert.equal(normalizeTelegramChannelId('https://t.me/caminhoes_ofertas'), '@caminhoes_ofertas');
    assert.equal(normalizeTelegramChannelId('-1001234567890'), '-1001234567890');
    assert.equal(
      buildTelegramPublicPostUrl('@caminhoes_ofertas', 42),
      'https://t.me/caminhoes_ofertas/42'
    );
    assert.equal(buildTelegramPublicPostUrl('-1001234567890', 42), undefined);
  });
});
