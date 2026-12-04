import React, { useMemo, useState } from 'react';
import { Copy, Check, Trash2, Search, RotateCcw, Clock } from 'lucide-react';
import type { AudienceSegment, BroadcastCampaign, BroadcastChannel } from '../types';

interface BroadcastHistoryPanelProps {
  campaigns: BroadcastCampaign[];
  channelLabels: Record<BroadcastChannel, string>;
  segmentLabels: Record<AudienceSegment, string>;
  copiedField: string | null;
  onCopy: (text: string, fieldKey: string, label: string) => void;
  onDelete: (id: string) => void;
  onReuseSelection?: (vehicleIds: string[]) => void;
}

const STATUS_META: Record<
  BroadcastCampaign['status'],
  { label: string; className: string }
> = {
  enviada: {
    label: 'Envio confirmado',
    className:
      'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-[#4ade80] border-emerald-200 dark:border-emerald-500/30',
  },
  ativa: {
    label: 'Preparada / Fila',
    className:
      'bg-blue-50 dark:bg-blue-500/15 text-[#1877f2] dark:text-[#38bdf8] border-blue-200 dark:border-blue-500/30',
  },
  agendada: {
    label: 'Agendada',
    className:
      'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-[#fde047] border-amber-200 dark:border-amber-500/30',
  },
};

export const BroadcastHistoryPanel: React.FC<BroadcastHistoryPanelProps> = ({
  campaigns,
  channelLabels,
  segmentLabels,
  copiedField,
  onCopy,
  onDelete,
  onReuseSelection,
}) => {
  const [query, setQuery] = useState('');
  const [channelFilter, setChannelFilter] = useState<string>('todos');
  const [statusFilter, setStatusFilter] = useState<string>('todos');

  const availableChannels = useMemo(() => {
    const set = new Set<BroadcastChannel>();
    campaigns.forEach((c) => set.add(c.canal));
    return Array.from(set);
  }, [campaigns]);

  const filteredCampaigns = useMemo(() => {
    const q = query.trim().toLowerCase();
    return campaigns.filter((c) => {
      if (channelFilter !== 'todos' && c.canal !== channelFilter) return false;
      if (statusFilter !== 'todos' && c.status !== statusFilter) return false;
      if (q) {
        const hay = `${c.nome} ${c.mensagem} ${channelLabels[c.canal] || c.canal}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [campaigns, channelFilter, statusFilter, query, channelLabels]);

  const totalTrucks = useMemo(
    () => filteredCampaigns.reduce((sum, c) => sum + c.veiculos_count, 0),
    [filteredCampaigns]
  );
  const totalContacts = useMemo(
    () => filteredCampaigns.reduce((sum, c) => sum + c.destinatarios_count, 0),
    [filteredCampaigns]
  );

  return (
    <section
      aria-label="Histórico de campanhas de divulgação"
      className="bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/25 overflow-hidden shadow-sm dark:shadow-none"
    >
      <div className="p-5 border-b border-slate-200 dark:border-blue-900/60 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8]" />
              <span>Histórico de Campanhas ({filteredCampaigns.length})</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Registro de campanhas preparadas e disparos realizados, com distinção entre envio confirmado e fila/material pronto.
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
            {totalTrucks} anúncio(s) · {totalContacts.toLocaleString('pt-BR')} contato(s) em fila/envio
          </span>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-6 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
            <input
              type="text"
              aria-label="Filtrar histórico por nome ou texto"
              placeholder="Buscar por nome da campanha ou mensagem..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-3.5 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
            />
          </div>
          <select
            aria-label="Filtrar histórico por canal"
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            className="sm:col-span-3 bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
          >
            <option value="todos">Todos os canais</option>
            {availableChannels.map((ch) => (
              <option key={ch} value={ch}>
                {channelLabels[ch] || ch}
              </option>
            ))}
          </select>
          <select
            aria-label="Filtrar histórico por status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="sm:col-span-3 bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
          >
            <option value="todos">Todos os status</option>
            <option value="enviada">Envio confirmado</option>
            <option value="ativa">Preparada / Fila</option>
            <option value="agendada">Agendada</option>
          </select>
        </div>
      </div>

      {filteredCampaigns.length === 0 ? (
        <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-300">
          {campaigns.length === 0
            ? 'Nenhuma campanha registrada ainda. Selecione seus anúncios e monte sua primeira divulgação nas abas acima.'
            : 'Nenhuma campanha encontrada com os filtros atuais.'}
        </div>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-blue-900/50">
          {filteredCampaigns.map((camp) => {
            const statusMeta = STATUS_META[camp.status] || STATUS_META.ativa;
            return (
              <div
                key={camp.id}
                className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-white/[0.03] transition"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-extrabold text-slate-900 dark:text-white">
                      {camp.nome}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${statusMeta.className}`}
                    >
                      {statusMeta.label}
                    </span>
                    <span className="font-bold text-[#1877f2] dark:text-[#38bdf8]">
                      {channelLabels[camp.canal] || camp.canal}
                    </span>
                    <span className="text-slate-400 dark:text-slate-500" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-slate-600 dark:text-slate-300">
                      {segmentLabels[camp.segmento] || camp.segmento}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1">
                    {camp.mensagem}
                  </p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <div className="text-right text-xs tabular-nums mr-1.5">
                    <div className="font-bold text-slate-900 dark:text-white">
                      {camp.veiculos_count} veículo(s) ·{' '}
                      {camp.destinatarios_count > 0
                        ? `${camp.destinatarios_count.toLocaleString('pt-BR')} contato(s)`
                        : 'Material / Orgânico'}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {new Date(camp.created_at).toLocaleString('pt-BR')}
                    </div>
                  </div>
                  {onReuseSelection && camp.veiculo_ids.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onReuseSelection(camp.veiculo_ids)}
                      title="Recarregar veículos desta campanha"
                      aria-label={`Recarregar veículos da campanha ${camp.nome}`}
                      className="p-2 rounded-xl bg-slate-100 dark:bg-[#060f24] hover:bg-blue-50 dark:hover:bg-white/10 border border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 hover:text-[#1877f2] dark:hover:text-[#38bdf8] cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onCopy(camp.mensagem, `hist-${camp.id}`, 'Texto da campanha')}
                    aria-label={`Copiar texto da campanha ${camp.nome}`}
                    className="p-2 rounded-xl bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    {copiedField === `hist-${camp.id}` ? (
                      <Check className="w-4 h-4 text-emerald-600 dark:text-[#4ade80]" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(camp.id)}
                    aria-label={`Excluir campanha ${camp.nome}`}
                    className="p-2 rounded-xl bg-red-50 dark:bg-red-500/10 hover:bg-red-100 dark:hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/25 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
