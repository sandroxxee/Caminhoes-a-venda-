import React, { useState } from 'react';
import {
  BarChart3,
  Inbox,
  Info,
  MessageCircle,
  MousePointerClick,
  RefreshCw,
} from 'lucide-react';
import type {
  AttributionPeriod,
  ChannelAttributionSummary,
} from '../utils/channelAttribution';
import { fetchChannelAttributionSummaryApi } from '../services/multichannelService';

interface ChannelAttributionPanelProps {
  summary: ChannelAttributionSummary | null;
  onSummaryChange: (next: ChannelAttributionSummary) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info' | 'warning') => void;
}

const PERIOD_OPTIONS: Array<{ id: AttributionPeriod; label: string }> = [
  { id: '7d', label: '7 dias' },
  { id: '30d', label: '30 dias' },
  { id: 'all', label: 'Tudo' },
];

export const ChannelAttributionPanel: React.FC<ChannelAttributionPanelProps> = ({
  summary,
  onSummaryChange,
  onNotify,
}) => {
  const [period, setPeriod] = useState<AttributionPeriod>(summary?.period || '30d');
  const [loading, setLoading] = useState(false);

  const handleLoadPeriod = async (nextPeriod: AttributionPeriod) => {
    setPeriod(nextPeriod);
    setLoading(true);
    try {
      const res = await fetchChannelAttributionSummaryApi(nextPeriod);
      if (!res.ok || !res.summary) {
        onNotify(res.error || 'Não foi possível atualizar o rastreamento por canal.', 'error');
        return;
      }
      onSummaryChange(res.summary);
    } finally {
      setLoading(false);
    }
  };

  const totals = summary?.totals || {
    utmVisits: 0,
    whatsappClicks: 0,
    leadsSubmitted: 0,
    uniqueChannels: 0,
  };
  const rows = summary?.byChannel || [];
  const topVehicles = summary?.topVehicles || [];

  return (
    <div
      data-testid="mc-attribution-panel"
      className="bg-slate-50 dark:bg-[#060f24] rounded-2xl border border-slate-200 dark:border-blue-500/25 p-4 space-y-3"
    >
      {/* Header + Period Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#1877f2]/15 text-[#1877f2] dark:text-[#38bdf8] flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
              Rastreamento Real por Canal (Links UTM)
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              {summary?.periodLabel || 'Últimos 30 dias'} · Origem verificada no servidor (cliques, WhatsApp e mensagens separados).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="inline-flex rounded-lg bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 p-0.5 text-[11px] font-bold">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`mc-attr-period-${opt.id}`}
                onClick={() => void handleLoadPeriod(opt.id)}
                disabled={loading}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                  period === opt.id
                    ? 'bg-[#1877f2] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            data-testid="mc-attr-refresh-btn"
            disabled={loading}
            onClick={() => void handleLoadPeriod(period)}
            aria-label="Atualizar rastreamento por canal"
            className="p-1.5 rounded-lg bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 3 Honest Separated KPI Counters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 px-3 py-2.5 flex items-center justify-between">
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Acessos UTM (Cliques)
            </div>
            <div
              data-testid="mc-attr-total-visits"
              className="text-lg font-black text-[#1877f2] dark:text-[#38bdf8] leading-tight"
            >
              {totals.utmVisits}
            </div>
          </div>
          <MousePointerClick className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
        </div>

        <div className="rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 px-3 py-2.5 flex items-center justify-between">
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Cliques WhatsApp (UTM)
            </div>
            <div
              data-testid="mc-attr-total-whatsapp"
              className="text-lg font-black text-amber-600 dark:text-amber-400 leading-tight"
            >
              {totals.whatsappClicks}
            </div>
          </div>
          <MessageCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
        </div>

        <div className="rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 px-3 py-2.5 flex items-center justify-between">
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Mensagens / Leads (UTM)
            </div>
            <div
              data-testid="mc-attr-total-leads"
              className="text-lg font-black text-emerald-600 dark:text-[#4ade80] leading-tight"
            >
              {totals.leadsSubmitted}
            </div>
          </div>
          <Inbox className="w-4 h-4 text-emerald-600 dark:text-[#4ade80] shrink-0" />
        </div>
      </div>

      {/* Channel Breakdown Table */}
      {rows.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-[#0b162f] border border-dashed border-slate-300 dark:border-blue-500/30 p-4 text-center text-xs text-slate-500 dark:text-slate-400">
          Ainda não há acessos reais com parâmetros UTM registrados neste período. Assim que visitantes clicarem nos links divulgados (Telegram, Meta, Fila Manual ou Google Ads), a origem aparece aqui automaticamente.
        </div>
      ) : (
        <div className="rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-blue-900/50 text-[10px] font-black uppercase text-slate-500 dark:text-slate-400">
                <th className="py-2 px-3">Canal / Origem</th>
                <th className="py-2 px-3 text-right">Acessos UTM</th>
                <th className="py-2 px-3 text-right">Cliques WhatsApp</th>
                <th className="py-2 px-3 text-right">Mensagens / Leads</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-blue-900/40">
              {rows.map((row) => (
                <tr key={row.channelKey} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                  <td className="py-2 px-3">
                    <div className="font-extrabold text-slate-900 dark:text-white">
                      {row.displayName}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500">
                      {row.utmSource} / {row.utmMedium}
                    </div>
                  </td>
                  <td className="py-2 px-3 text-right font-black text-[#1877f2] dark:text-[#38bdf8]">
                    {row.utmVisits}
                  </td>
                  <td className="py-2 px-3 text-right font-black text-amber-600 dark:text-amber-400">
                    {row.whatsappClicks}
                  </td>
                  <td className="py-2 px-3 text-right font-black text-emerald-600 dark:text-[#4ade80]">
                    {row.leadsSubmitted}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Top Vehicles (Compact) */}
      {topVehicles.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="font-extrabold text-slate-600 dark:text-slate-300">
            Veículos com cliques UTM:
          </span>
          {topVehicles.slice(0, 4).map((v) => (
            <span
              key={v.truckId}
              className="px-2 py-0.5 rounded-md bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 font-semibold"
            >
              {v.truckTitle} ({v.utmVisits} acesso{v.utmVisits === 1 ? '' : 's'}
              {v.whatsappClicks > 0 ? ` · ${v.whatsappClicks} WA` : ''}
              {v.leadsSubmitted > 0 ? ` · ${v.leadsSubmitted} msg` : ''})
            </span>
          ))}
        </div>
      )}

      {/* Honest Methodology Footer */}
      <div className="flex items-start gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
        <span>
          {summary?.methodologyNote ||
            'Somente acessos e ações reais com parâmetros UTM registrados no servidor. Cliques no WhatsApp são exibidos separadamente e nunca contados como leads confirmados.'}
        </span>
      </div>
    </div>
  );
};
