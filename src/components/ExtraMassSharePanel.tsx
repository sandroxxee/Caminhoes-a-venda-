import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Send,
  Briefcase,
  Hash,
  Smartphone,
  QrCode,
  Code2,
  Copy,
  Check,
  ExternalLink,
  Download,
  FileSpreadsheet,
  Megaphone,
  Share2,
  Printer,
  Link2,
  Image as ImageIcon,
} from 'lucide-react';
import { TruckOpenGraphCardGenerator } from './TruckOpenGraphCardGenerator';
import { AudienceSegment, BroadcastChannel, TruckItem } from '../types';
import { BroadcastRecipient, formatBRL } from '../utils/massBroadcast';
import {
  ExtraShareChannelId,
  ExternalPortalFormat,
  buildShowcaseShareUrl,
  buildTelegramBroadcastText,
  buildTelegramShareUrl,
  buildLinkedInB2BPost,
  buildLinkedInShareUrl,
  buildTwitterXThread,
  buildTwitterXShareUrl,
  buildSmsBroadcastMessage,
  buildSmsDeepLink,
  buildSmsBulkCsv,
  buildClassifiedsPasteText,
  buildPartnerCatalogJson,
  buildPartnerCatalogXml,
  buildPrintableShowcaseHtml,
} from '../utils/extraShareChannels';

interface ExtraMassSharePanelProps {
  selectedTrucks: TruckItem[];
  recipients: BroadcastRecipient[];
  segment: AudienceSegment;
  campaignName: string;
  sitePhone: string;
  siteEmail: string;
  onNotify: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
  onRegisterCampaign: (payload: {
    nome: string;
    canal: BroadcastChannel;
    destinatarios_count: number;
    mensagem: string;
  }) => void;
  onOpenShowcaseRoute: (route: string) => void;
}

type ExtraPanelTabId = ExtraShareChannelId | 'cartao_og';

const EXTRA_CHANNEL_TABS: Array<{
  id: ExtraPanelTabId;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'cartao_og',
    label: 'Cartão Open Graph',
    subtitle: 'Imagem dinâmica 1200×630 por caminhão com download em lote para redes sociais',
    icon: ImageIcon,
  },
  {
    id: 'telegram',
    label: 'Telegram',
    subtitle: 'Canais e grupos de caminhoneiros e frotistas',
    icon: Send,
  },
  {
    id: 'linkedin',
    label: 'LinkedIn B2B',
    subtitle: 'Transportadoras, operadores logísticos e compras corporativas',
    icon: Briefcase,
  },
  {
    id: 'twitter_x',
    label: 'X / Twitter',
    subtitle: 'Thread numerada no limite de 280 caracteres por post',
    icon: Hash,
  },
  {
    id: 'sms',
    label: 'SMS em Lote',
    subtitle: 'Mensagem leve para motoristas em rodovias + CSV E.164',
    icon: Smartphone,
  },
  {
    id: 'vitrine_qr',
    label: 'Link & QR Code',
    subtitle: 'Vitrine exclusiva do lote, QR Code SVG e cartaz imprimível de pátio',
    icon: QrCode,
  },
  {
    id: 'portais_externos',
    label: 'Portais & Feeds',
    subtitle: 'Fichas OLX / Mercado Livre / Marketplace e feeds JSON / XML',
    icon: Code2,
  },
];

function downloadTextFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const ExtraMassSharePanel: React.FC<ExtraMassSharePanelProps> = ({
  selectedTrucks,
  recipients,
  campaignName,
  sitePhone,
  siteEmail,
  onNotify,
  onRegisterCampaign,
  onOpenShowcaseRoute,
}) => {
  const [activeTab, setActiveTab] = useState<ExtraPanelTabId>('cartao_og');
  const [portalFormat, setPortalFormat] = useState<ExternalPortalFormat>('olx');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [editedText, setEditedText] = useState<Partial<Record<ExtraShareChannelId, string>>>({});
  const [qrSvgMarkup, setQrSvgMarkup] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const originUrl =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://caminhoesavenda.com';

  const selectedIdsKey = useMemo(
    () => selectedTrucks.map((t) => t.id).join(','),
    [selectedTrucks]
  );

  // Clear manual text overrides when selected truck batch or portal sub-format changes
  useEffect(() => {
    setEditedText({});
  }, [selectedIdsKey, portalFormat]);

  const showcaseUrl = useMemo(
    () => buildShowcaseShareUrl(selectedTrucks, originUrl),
    [selectedTrucks, originUrl]
  );

  const showcaseRelativeRoute = useMemo(() => {
    if (selectedTrucks.length === 0) return '/caminhoes';
    if (selectedTrucks.length === 1) return `/caminhoes/${encodeURIComponent(selectedTrucks[0].id)}`;
    return `/caminhoes?ids=${selectedTrucks
      .slice(0, 25)
      .map((t) => encodeURIComponent(t.id))
      .join(',')}`;
  }, [selectedTrucks]);

  // Generate real ISO-compliant QR Code locally (SVG + PNG Data URL for safe <img> rendering)
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      QRCode.toString(showcaseUrl, {
        type: 'svg',
        margin: 2,
        width: 220,
        color: { dark: '#0a1633', light: '#ffffff' },
      }),
      QRCode.toDataURL(showcaseUrl, {
        margin: 2,
        width: 260,
        color: { dark: '#0a1633', light: '#ffffff' },
      }),
    ])
      .then(([svg, dataUrl]) => {
        if (!cancelled) {
          setQrSvgMarkup(svg);
          setQrDataUrl(dataUrl);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrSvgMarkup('');
          setQrDataUrl('');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [showcaseUrl]);

  const telegramDefault = useMemo(
    () => buildTelegramBroadcastText(selectedTrucks, campaignName, sitePhone, originUrl),
    [selectedTrucks, campaignName, sitePhone, originUrl]
  );
  const telegramText = editedText.telegram ?? telegramDefault;
  const telegramShareHref = useMemo(
    () => buildTelegramShareUrl(showcaseUrl, telegramText),
    [showcaseUrl, telegramText]
  );

  const linkedInDefault = useMemo(
    () => buildLinkedInB2BPost(selectedTrucks, campaignName, sitePhone, originUrl),
    [selectedTrucks, campaignName, sitePhone, originUrl]
  );
  const linkedInText = editedText.linkedin ?? linkedInDefault;
  const linkedInShareHref = useMemo(() => buildLinkedInShareUrl(showcaseUrl), [showcaseUrl]);

  const twitterThread = useMemo(
    () => buildTwitterXThread(selectedTrucks, campaignName, originUrl),
    [selectedTrucks, campaignName, originUrl]
  );

  const smsDefault = useMemo(
    () => buildSmsBroadcastMessage(selectedTrucks, sitePhone, originUrl),
    [selectedTrucks, sitePhone, originUrl]
  );
  const smsText = editedText.sms ?? smsDefault.text;
  const smsSegments = Math.max(1, Math.ceil(smsText.length / 160));
  const smsPhoneCount = useMemo(
    () => recipients.filter((r) => r.whatsapp.replace(/\D/g, '').length >= 8).length,
    [recipients]
  );
  const smsDeepHref = useMemo(() => buildSmsDeepLink('', smsText), [smsText]);

  const classifiedsDefault = useMemo(
    () => buildClassifiedsPasteText(selectedTrucks, sitePhone, portalFormat),
    [selectedTrucks, sitePhone, portalFormat]
  );
  const classifiedsText = editedText.portais_externos ?? classifiedsDefault;

  const totalBatchValue = useMemo(
    () => selectedTrucks.reduce((sum, t) => sum + t.preco, 0),
    [selectedTrucks]
  );

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopy = async (text: string, key: string, label: string) => {
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedKey(key);
      onNotify(`${label} copiado para a área de transferência!`, 'success');
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } else {
      onNotify('Não foi possível copiar automaticamente. Selecione o texto no campo.', 'warning');
    }
  };

  const handleNativeShare = async () => {
    if (!canNativeShare) {
      await handleCopy(showcaseUrl, 'showcase-url', 'Link da Vitrine');
      return;
    }
    try {
      await navigator.share({
        title: campaignName.trim() || 'Vitrine Caminhões à Venda',
        text: `Confira ${selectedTrucks.length} oportunidade(s) selecionada(s) no portal Caminhões à Venda.`,
        url: showcaseUrl,
      });
      onNotify('Compartilhamento aberto no dispositivo!', 'success');
    } catch {
      // User dismissed native share sheet
    }
  };

  const handleDownloadSmsCsv = () => {
    if (smsPhoneCount === 0) {
      onNotify('Nenhum contato com telefone válido no público-alvo selecionado.', 'warning');
      return;
    }
    const csv = '\uFEFF' + buildSmsBulkCsv(recipients, smsText);
    downloadTextFile(
      csv,
      `disparo-sms-${smsPhoneCount}-contatos.csv`,
      'text/csv;charset=utf-8;'
    );
    onNotify(`Planilha SMS E.164 com ${smsPhoneCount} contato(s) baixada!`, 'success');
  };

  const handleDownloadQrSvg = () => {
    if (!qrSvgMarkup) {
      onNotify('QR Code ainda está sendo gerado. Tente novamente em instantes.', 'warning');
      return;
    }
    downloadTextFile(
      qrSvgMarkup,
      `qrcode-vitrine-${selectedTrucks.length || 'catalogo'}.svg`,
      'image/svg+xml;charset=utf-8'
    );
    onNotify('QR Code vetorial (.svg) baixado!', 'success');
  };

  const handleDownloadPrintableSheet = () => {
    if (selectedTrucks.length === 0) {
      onNotify('Selecione ao menos 1 veículo para gerar o cartaz de vitrine.', 'warning');
      return;
    }
    const html = buildPrintableShowcaseHtml(
      selectedTrucks,
      campaignName,
      sitePhone,
      siteEmail,
      showcaseUrl,
      qrSvgMarkup
    );
    downloadTextFile(
      html,
      `vitrine-patio-qrcode-${selectedTrucks.length}-veiculos.html`,
      'text/html;charset=utf-8'
    );
    onNotify('Cartaz imprimível com QR Code baixado (.html)!', 'success');
  };

  const handleDownloadJsonFeed = () => {
    if (selectedTrucks.length === 0) {
      onNotify('Selecione ao menos 1 veículo para exportar o feed JSON.', 'warning');
      return;
    }
    const json = buildPartnerCatalogJson(selectedTrucks, campaignName, originUrl);
    downloadTextFile(
      json,
      `feed-veiculos-${selectedTrucks.length}.json`,
      'application/json;charset=utf-8'
    );
    onNotify(`Feed JSON com ${selectedTrucks.length} veículo(s) exportado!`, 'success');
  };

  const handleDownloadXmlFeed = () => {
    if (selectedTrucks.length === 0) {
      onNotify('Selecione ao menos 1 veículo para exportar o feed XML.', 'warning');
      return;
    }
    const xml = buildPartnerCatalogXml(selectedTrucks, campaignName, originUrl);
    downloadTextFile(
      xml,
      `feed-veiculos-${selectedTrucks.length}.xml`,
      'application/xml;charset=utf-8'
    );
    onNotify(`Feed XML com ${selectedTrucks.length} veículo(s) exportado!`, 'success');
  };

  const registerCurrentChannel = (
    canal: ExtraShareChannelId,
    defaultLabel: string,
    message: string,
    reachFallback: number
  ) => {
    if (selectedTrucks.length === 0) {
      onNotify('Selecione ao menos 1 veículo no catálogo antes de registrar.', 'warning');
      return;
    }
    onRegisterCampaign({
      nome: campaignName.trim()
        ? `${campaignName.trim()} (${defaultLabel})`
        : `${defaultLabel} (${selectedTrucks.length} veículos)`,
      canal,
      destinatarios_count: Math.max(reachFallback, recipients.length),
      mensagem: message,
    });
  };

  const activeMeta =
    EXTRA_CHANNEL_TABS.find((t) => t.id === activeTab) || EXTRA_CHANNEL_TABS[0];

  return (
    <section
      id="outras-opcoes-compartilhamento"
      data-testid="extra-mass-share-section"
      aria-label="Outras opções de compartilhamento em massa"
      className="bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm dark:shadow-none p-5 sm:p-6 space-y-5"
    >
      {/* Section Header */}
      <div className="space-y-3.5 pb-4 border-b border-slate-200 dark:border-blue-900/60">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
              3. Outras Opções de Compartilhamento
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Canais extras separados do envio principal, sincronizados com os{' '}
              <span className="font-bold text-amber-600 dark:text-[#facc15] tabular-nums">
                {selectedTrucks.length}
              </span>{' '}
              anúncios selecionados acima · Valor do lote:{' '}
              <span className="font-bold text-emerald-700 dark:text-[#4ade80] tabular-nums">
                {formatBRL(totalBatchValue)}
              </span>
            </p>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {selectedTrucks.length} veículo(s) · {recipients.length} contato(s) na base
          </span>
        </div>

        {/* Separated Single-Row Channel Selector */}
        <div
          role="tablist"
          aria-label="Canais extras de compartilhamento"
          className="inline-flex flex-wrap sm:flex-nowrap items-center gap-1.5 bg-slate-100 dark:bg-[#060f24] p-1 rounded-xl border border-slate-200 dark:border-blue-500/25 max-w-full overflow-x-auto"
        >
          {EXTRA_CHANNEL_TABS.map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                data-testid={`extra-share-tab-${tab.id}`}
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                  selected
                    ? 'bg-[#1877f2] text-white shadow'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-white/5'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Sub-Channel Context Line */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
        <span>
          <strong className="text-slate-900 dark:text-white">{activeMeta.label}</strong>
          <span aria-hidden="true" className="mx-1.5 text-slate-400 dark:text-slate-500">
            ·
          </span>
          <span>{activeMeta.subtitle}</span>
        </span>
      </div>

      {/* 0. CARTÃO OPEN GRAPH DINÂMICO (1200x630) */}
      {activeTab === 'cartao_og' && (
        <TruckOpenGraphCardGenerator
          trucks={selectedTrucks}
          sitePhone={sitePhone}
          embedded
          onNotify={onNotify}
          onRegisterBatchCampaign={({ count, message }) =>
            onRegisterCampaign({
              nome: campaignName.trim()
                ? `${campaignName.trim()} (Cartão Open Graph)`
                : `Cartões Open Graph (${count} veículos)`,
              canal: 'cartao_og',
              destinatarios_count: Math.max(recipients.length, count * 90),
              mensagem: message,
            })
          }
        />
      )}

      {/* 1. TELEGRAM */}
      {activeTab === 'telegram' && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <label htmlFor="extra-telegram-text" className="font-bold text-slate-800 dark:text-slate-200">
                Mensagem para Canais e Grupos no Telegram (editável)
              </label>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {telegramText.length} caract.
              </span>
            </div>
            <textarea
              id="extra-telegram-text"
              data-testid="extra-telegram-textarea"
              rows={8}
              value={telegramText}
              onChange={(e) =>
                setEditedText((prev) => ({ ...prev, telegram: e.target.value }))
              }
              className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/30 rounded-2xl p-4 text-xs text-slate-900 dark:text-slate-100 font-mono leading-relaxed focus:outline-none focus:border-blue-600 dark:focus:border-[#38bdf8]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href={telegramShareHref}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="extra-telegram-open-link"
              className="bg-[#0284c7] hover:bg-[#0369a1] text-white px-5 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 transition whitespace-nowrap"
            >
              <ExternalLink className="w-4 h-4 shrink-0" />
              <span>Abrir no Telegram</span>
            </a>
            <button
              type="button"
              onClick={() => handleCopy(telegramText, 'telegram', 'Texto para Telegram')}
              className="bg-white dark:bg-[#060f24] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-900 dark:text-white px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              {copiedKey === 'telegram' ? (
                <Check className="w-4 h-4 text-emerald-600 dark:text-[#4ade80]" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>Copiar Mensagem</span>
            </button>
            <button
              type="button"
              onClick={() =>
                registerCurrentChannel(
                  'telegram',
                  'Telegram',
                  telegramText,
                  Math.max(recipients.length, selectedTrucks.length * 80)
                )
              }
              className="bg-white dark:bg-[#060f24] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-700 dark:text-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              <Megaphone className="w-4 h-4" />
              <span>Registrar no Histórico</span>
            </button>
          </div>
        </div>
      )}

      {/* 2. LINKEDIN B2B */}
      {activeTab === 'linkedin' && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <label htmlFor="extra-linkedin-text" className="font-bold text-slate-800 dark:text-slate-200">
                Publicação Corporativa para Frotistas e Transportadoras (editável)
              </label>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {linkedInText.length} caract.
              </span>
            </div>
            <textarea
              id="extra-linkedin-text"
              data-testid="extra-linkedin-textarea"
              rows={9}
              value={linkedInText}
              onChange={(e) =>
                setEditedText((prev) => ({ ...prev, linkedin: e.target.value }))
              }
              className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/30 rounded-2xl p-4 text-xs text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none focus:border-blue-600 dark:focus:border-[#38bdf8]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href={linkedInShareHref}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="extra-linkedin-open-link"
              className="bg-[#0a66c2] hover:bg-[#004182] text-white px-5 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 transition whitespace-nowrap"
            >
              <ExternalLink className="w-4 h-4 shrink-0" />
              <span>Compartilhar no LinkedIn</span>
            </a>
            <button
              type="button"
              onClick={() => handleCopy(linkedInText, 'linkedin', 'Post B2B LinkedIn')}
              className="bg-white dark:bg-[#060f24] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-900 dark:text-white px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              {copiedKey === 'linkedin' ? (
                <Check className="w-4 h-4 text-emerald-600 dark:text-[#4ade80]" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>Copiar Post B2B</span>
            </button>
            <button
              type="button"
              onClick={() =>
                registerCurrentChannel(
                  'linkedin',
                  'LinkedIn B2B',
                  linkedInText,
                  Math.max(recipients.length, selectedTrucks.length * 95)
                )
              }
              className="bg-white dark:bg-[#060f24] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-700 dark:text-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              <Megaphone className="w-4 h-4" />
              <span>Registrar no Histórico</span>
            </button>
          </div>
        </div>
      )}

      {/* 3. X / TWITTER THREAD */}
      {activeTab === 'twitter_x' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-800 dark:text-slate-200">
              Thread pronta ({twitterThread.tweetCount} publicações dentro de 280 caract.)
            </span>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-blue-900/50 bg-slate-50 dark:bg-[#060f24] rounded-2xl border border-slate-200 dark:border-blue-500/25">
            {twitterThread.tweets.map((tweet, index) => (
              <div
                key={index}
                className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <p className="text-xs text-slate-900 dark:text-slate-100 leading-relaxed break-words">
                    {tweet}
                  </p>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    Post {index + 1} · {tweet.length}/280 caracteres
                  </div>
                </div>
                {selectedTrucks.length > 0 && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(tweet, `tw-${index}`, `Post ${index + 1} da Thread`)
                      }
                      className="px-3 py-1.5 rounded-lg bg-white dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200 dark:border-transparent text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      {copiedKey === `tw-${index}` ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-[#4ade80]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>Copiar</span>
                    </button>
                    <a
                      href={buildTwitterXShareUrl(tweet)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-950 text-xs font-extrabold inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Postar</span>
                    </a>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href={buildTwitterXShareUrl(twitterThread.firstTweet)}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-950 px-5 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 transition whitespace-nowrap"
            >
              <ExternalLink className="w-4 h-4 shrink-0" />
              <span>Abrir 1º Post no X</span>
            </a>
            <button
              type="button"
              onClick={() =>
                handleCopy(twitterThread.fullThread, 'tw-all', 'Thread completa para X')
              }
              className="bg-white dark:bg-[#060f24] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-900 dark:text-white px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              {copiedKey === 'tw-all' ? (
                <Check className="w-4 h-4 text-emerald-600 dark:text-[#4ade80]" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>Copiar Thread Completa</span>
            </button>
            <button
              type="button"
              onClick={() =>
                registerCurrentChannel(
                  'twitter_x',
                  'X / Twitter',
                  twitterThread.firstTweet,
                  Math.max(recipients.length, selectedTrucks.length * 60)
                )
              }
              className="bg-white dark:bg-[#060f24] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-700 dark:text-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              <Megaphone className="w-4 h-4" />
              <span>Registrar no Histórico</span>
            </button>
          </div>
        </div>
      )}

      {/* 4. SMS EM LOTE */}
      {activeTab === 'sms' && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <label htmlFor="extra-sms-text" className="font-bold text-slate-800 dark:text-slate-200">
                Mensagem SMS Compacta (sem emojis para entrega GSM confiável)
              </label>
              <span className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                {smsText.length} caract. · {smsSegments}{' '}
                {smsSegments === 1 ? 'SMS' : 'segmentos SMS'} · {smsPhoneCount} telefone(s) na base
              </span>
            </div>
            <textarea
              id="extra-sms-text"
              data-testid="extra-sms-textarea"
              rows={4}
              value={smsText}
              onChange={(e) =>
                setEditedText((prev) => ({ ...prev, sms: e.target.value }))
              }
              className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/30 rounded-2xl p-4 text-xs text-slate-900 dark:text-slate-100 font-mono leading-relaxed focus:outline-none focus:border-blue-600 dark:focus:border-[#38bdf8]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href={smsDeepHref}
              className="bg-emerald-600 hover:bg-emerald-500 text-white px-5 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 transition whitespace-nowrap"
            >
              <Smartphone className="w-4 h-4 shrink-0" />
              <span>Abrir App de SMS</span>
            </a>
            <button
              type="button"
              onClick={handleDownloadSmsCsv}
              className="bg-[#1877f2] hover:bg-[#0f5fc8] text-white px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Exportar Lista SMS (.csv · {smsPhoneCount})</span>
            </button>
            <button
              type="button"
              onClick={() => handleCopy(smsText, 'sms', 'Texto SMS')}
              className="bg-white dark:bg-[#060f24] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-900 dark:text-white px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              {copiedKey === 'sms' ? (
                <Check className="w-4 h-4 text-emerald-600 dark:text-[#4ade80]" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>Copiar SMS</span>
            </button>
            <button
              type="button"
              onClick={() =>
                registerCurrentChannel('sms', 'SMS em Lote', smsText, smsPhoneCount)
              }
              className="bg-white dark:bg-[#060f24] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-700 dark:text-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              <Megaphone className="w-4 h-4" />
              <span>Registrar no Histórico</span>
            </button>
          </div>
        </div>
      )}

      {/* 5. VITRINE PÚBLICA & QR CODE */}
      {activeTab === 'vitrine_qr' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
          <div className="md:col-span-4 flex flex-col items-center justify-center bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-5 space-y-3">
            {qrDataUrl ? (
              <div className="bg-white p-3 rounded-xl border border-slate-200 dark:border-transparent">
                <img
                  src={qrDataUrl}
                  alt="QR Code da vitrine de caminhões selecionados"
                  data-testid="extra-showcase-qr-img"
                  className="w-44 h-44 block"
                />
              </div>
            ) : (
              <div className="w-44 h-44 rounded-xl bg-slate-200 dark:bg-slate-900 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                Gerando QR Code...
              </div>
            )}
            <div className="text-[11px] text-slate-600 dark:text-slate-300 text-center tabular-nums">
              QR Code ativo para {selectedTrucks.length || 'todo o catálogo'}{' '}
              {selectedTrucks.length === 1 ? 'veículo' : 'veículos'}
            </div>
          </div>

          <div className="md:col-span-8 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="extra-showcase-url" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Link Direto da Vitrine Selecionada
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="extra-showcase-url"
                  data-testid="extra-showcase-url-input"
                  type="text"
                  readOnly
                  value={showcaseUrl}
                  className="flex-1 bg-slate-50 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100 font-mono focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleCopy(showcaseUrl, 'showcase-url', 'Link da Vitrine')}
                  className="bg-[#1877f2] hover:bg-[#0f5fc8] text-white px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copiedKey === 'showcase-url' ? (
                    <Check className="w-4 h-4" />
                  ) : (
                    <Link2 className="w-4 h-4" />
                  )}
                  <span>Copiar Link</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Quem abrir este link ou escanear o QR Code vê automaticamente apenas os veículos marcados no lote acima.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleDownloadPrintableSheet}
                className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span>Baixar Cartaz de Pátio c/ QR (.html)</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadQrSvg}
                className="bg-white dark:bg-[#060f24] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-900 dark:text-white px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>Baixar QR (.svg)</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenShowcaseRoute(showcaseRelativeRoute)}
                className="bg-white dark:bg-[#060f24] hover:bg-blue-50 dark:hover:bg-white/10 border border-blue-300 dark:border-blue-500/35 text-blue-700 dark:text-[#38bdf8] px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              >
                <ExternalLink className="w-4 h-4 shrink-0" />
                <span>Visualizar Vitrine</span>
              </button>
              {canNativeShare && (
                <button
                  type="button"
                  onClick={() => void handleNativeShare()}
                  className="bg-white dark:bg-[#060f24] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-900 dark:text-white px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                >
                  <Share2 className="w-4 h-4 shrink-0" />
                  <span>Compartilhar pelo Sistema</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  registerCurrentChannel(
                    'vitrine_qr',
                    'Vitrine & QR Code',
                    `Vitrine pública do lote: ${showcaseUrl}`,
                    Math.max(recipients.length, selectedTrucks.length * 50)
                  )
                }
                className="bg-white dark:bg-[#060f24] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-700 dark:text-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              >
                <Megaphone className="w-4 h-4 shrink-0" />
                <span>Registrar no Histórico</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. PORTAIS EXTERNOS & FEEDS JSON/XML */}
      {activeTab === 'portais_externos' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'olx', label: 'OLX Autos' },
                { id: 'mercadolivre', label: 'Mercado Livre Veículos' },
                { id: 'marketplace', label: 'Facebook Marketplace' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPortalFormat(item.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer whitespace-nowrap ${
                  portalFormat === item.id
                    ? 'bg-blue-600/15 dark:bg-blue-600/30 border-blue-600 dark:border-[#38bdf8] text-blue-800 dark:text-white'
                    : 'bg-slate-50 dark:bg-[#060f24] border-slate-300 dark:border-blue-500/25 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="extra-portals-text" className="text-xs font-bold text-slate-800 dark:text-slate-200">
              Fichas Prontas para Colar em Portais de Classificados (editável)
            </label>
            <textarea
              id="extra-portals-text"
              data-testid="extra-portals-textarea"
              rows={9}
              value={classifiedsText}
              onChange={(e) =>
                setEditedText((prev) => ({ ...prev, portais_externos: e.target.value }))
              }
              className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/30 rounded-2xl p-4 text-xs text-slate-900 dark:text-slate-100 font-mono leading-relaxed focus:outline-none focus:border-blue-600 dark:focus:border-[#38bdf8]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() =>
                handleCopy(classifiedsText, 'portais', `Fichas ${portalFormat.toUpperCase()}`)
              }
              className="bg-[#1877f2] hover:bg-[#0f5fc8] text-white px-5 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
            >
              {copiedKey === 'portais' ? (
                <Check className="w-4 h-4" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>Copiar Fichas Prontas</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadJsonFeed}
              className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Exportar Feed JSON</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadXmlFeed}
              className="bg-amber-50 dark:bg-[#060f24] hover:bg-amber-100 dark:hover:bg-white/10 border border-amber-300 dark:border-blue-500/35 text-amber-800 dark:text-[#fde047] px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              <Code2 className="w-4 h-4 shrink-0" />
              <span>Exportar Feed XML</span>
            </button>
            <button
              type="button"
              onClick={() =>
                registerCurrentChannel(
                  'portais_externos',
                  `Portais (${portalFormat.toUpperCase()})`,
                  classifiedsText,
                  Math.max(recipients.length, selectedTrucks.length * 100)
                )
              }
              className="bg-white dark:bg-[#060f24] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-700 dark:text-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              <Megaphone className="w-4 h-4 shrink-0" />
              <span>Registrar no Histórico</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
