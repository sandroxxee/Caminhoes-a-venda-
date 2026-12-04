import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateChannelAttribution,
  formatChannelDisplayName,
  isValidSchedulerInterval,
  parseUtmFromSearch,
  sanitizeAttributionPath,
  sanitizeAttributionToken,
  type ChannelAttributionEvent,
} from './channelAttribution';

describe('channelAttribution & xmlScheduler helpers', () => {
  it('parses valid UTM query strings and sanitizes unsafe characters', () => {
    const parsed = parseUtmFromSearch(
      '?utm_source=Social_Extra<script>&utm_medium=telegram_broadcast&utm_campaign=Oferta-2026!&utm_content=truck-42',
      '/caminhoes/scania-r450'
    );
    assert.ok(parsed);
    assert.equal(parsed.utmSource, 'social_extrascript');
    assert.equal(parsed.utmMedium, 'telegram_broadcast');
    assert.equal(parsed.utmCampaign, 'oferta-2026');
    assert.equal(parsed.truckId, 'truck-42');
    assert.equal(parsed.path, '/caminhoes/scania-r450');

    // Missing utm_source must return null (direct organic visit is not UTM attributed)
    assert.equal(parseUtmFromSearch('?page=2&marca=Scania', '/anuncios'), null);
    assert.equal(sanitizeAttributionPath('javascript:alert(1)'), '/');
    assert.equal(sanitizeAttributionToken('  META_ADS!!  '), 'meta_ads');
  });

  it('keeps UTM visits, WhatsApp clicks, and submitted leads strictly separated across periods', () => {
    const now = Date.parse('2026-12-04T12:00:00.000Z');
    const events: ChannelAttributionEvent[] = [
      {
        id: 'ev-1',
        timestamp: '2026-12-03T10:00:00.000Z', // 1 day ago (in 7d, 30d, all)
        eventType: 'utm_visit',
        utmSource: 'social_extra',
        utmMedium: 'telegram_broadcast',
        utmCampaign: 'ofertas',
        truckId: 'truck-1',
        truckTitle: 'Scania R450 2022',
        path: '/caminhoes/truck-1',
      },
      {
        id: 'ev-2',
        timestamp: '2026-12-03T10:05:00.000Z', // 1 day ago
        eventType: 'whatsapp_click',
        utmSource: 'social_extra',
        utmMedium: 'telegram_broadcast',
        utmCampaign: 'ofertas',
        truckId: 'truck-1',
        truckTitle: 'Scania R450 2022',
        path: '/caminhoes/truck-1',
      },
      {
        id: 'ev-3',
        timestamp: '2026-11-20T10:00:00.000Z', // 14 days ago (NOT in 7d, IN 30d)
        eventType: 'lead_submitted',
        utmSource: 'facebook_organic',
        utmMedium: 'facebook_marketplace',
        utmCampaign: 'fila-manual',
        truckId: 'truck-2',
        truckTitle: 'Volvo FH 540',
        path: '/caminhoes/truck-2',
      },
      {
        id: 'ev-4',
        timestamp: '2026-09-01T10:00:00.000Z', // > 90 days ago (only in 'all')
        eventType: 'utm_visit',
        utmSource: 'google_ads',
        utmMedium: 'google_search',
        utmCampaign: 'search',
        path: '/anuncios',
      },
    ];

    const summary7d = aggregateChannelAttribution(events, '7d', now);
    assert.equal(summary7d.totals.utmVisits, 1);
    assert.equal(summary7d.totals.whatsappClicks, 1);
    assert.equal(summary7d.totals.leadsSubmitted, 0);
    assert.equal(summary7d.byChannel.length, 1);
    assert.equal(summary7d.byChannel[0].displayName, 'Telegram (Canal / Bot)');

    const summary30d = aggregateChannelAttribution(events, '30d', now);
    assert.equal(summary30d.totals.utmVisits, 1);
    assert.equal(summary30d.totals.whatsappClicks, 1);
    assert.equal(summary30d.totals.leadsSubmitted, 1);
    assert.equal(summary30d.byChannel.length, 2);
    assert.equal(summary30d.topVehicles.length, 2);

    const summaryAll = aggregateChannelAttribution(events, 'all', now);
    assert.equal(summaryAll.totals.utmVisits, 2);
    assert.equal(summaryAll.totals.uniqueChannels, 3);
  });

  it('validates only allowlisted XML scheduler intervals and maps channel names', () => {
    assert.equal(isValidSchedulerInterval(15), true);
    assert.equal(isValidSchedulerInterval(60), true);
    assert.equal(isValidSchedulerInterval(1440), true);
    assert.equal(isValidSchedulerInterval(1), false);
    assert.equal(isValidSchedulerInterval(-30), false);
    assert.equal(isValidSchedulerInterval('999999'), false);
    assert.equal(formatChannelDisplayName('facebook_organic', 'facebook_marketplace'), 'Facebook Marketplace');
    assert.equal(formatChannelDisplayName('social_extra', 'telegram_broadcast'), 'Telegram (Canal / Bot)');
  });
});
