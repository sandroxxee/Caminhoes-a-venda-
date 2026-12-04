import React, { useCallback, useEffect, useState } from 'react';
import {
  Briefcase,
  Calculator,
  Shield,
  FileCheck2,
  RefreshCw,
  CheckCircle2,
  Phone,
  Copy,
  AlertCircle,
  Loader2,
  Save,
  Lock,
} from 'lucide-react';
import type { UserRole } from '../types';
import {
  formatBrazilianPhone,
  PARTNER_COVERAGE_LABELS,
  PARTNER_INSPECTION_LABELS,
  PARTNER_LEAD_SERVICE_LABELS,
  PARTNER_LEAD_STATUS_LABELS,
  PARTNER_OPERATION_LABELS,
  VALID_PARTNER_LEAD_STATUSES,
  type PartnerLeadRecord,
  type PartnerLeadServiceType,
  type PartnerLeadStatus,
  type PartnerLeadSummary,
} from '../utils/partnerLeads';
import {
  fetchPartnerLeadsApi,
  updatePartnerLeadApi,
} from '../services/partnerLeadsService';

interface PartnerLeadsPanelProps {
  userRole: UserRole;
  onNotify?: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

const SERVICE_BADGE_STYLES: Record<PartnerLeadServiceType, string> = {
  financiamento:
    'bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-400/40',
  seguro_rastreamento:
    'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-400/40',
  laudo_vistoria:
    'bg-indigo-100 text-indigo-900 border-indigo-300 dark:bg-indigo-500/20 dark:text-indigo-200 dark:border-indigo-400/40',
};

const STATUS_BADGE_STYLES: Record<PartnerLeadStatus, string> = {
  novo: 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200',
  em_contato: 'bg-blue-100 text-blue-900 dark:bg-blue-500/20 dark:text-blue-200',
  encaminhado_parceiro: 'bg-purple-100 text-purple-900 dark:bg-purple-500/20 dark:text-purple-200',
  fechado: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200',
  descartado: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300',
};

export const PartnerLeadsPanel: React.FC<PartnerLeadsPanelProps> = ({
  userRole,
  onNotify,
}) => {
  const [leads, setLeads] = useState<PartnerLeadRecord[]>([]);
  const [summary, setSummary] = useState<PartnerLeadSummary | null>(null);
  const [serviceFilter, setServiceFilter] = useState<PartnerLeadServiceType | 'todos'>('todos');
  const [statusFilter, setStatusFilter] = useState<PartnerLeadStatus | 'todos'>('todos');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});

  const loadLeads = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchPartnerLeadsApi({
      serviceType: serviceFilter,
      status: statusFilter,
    });
    setLoading(false);

    if (!res.ok) {
      setLeads([]);
      setErrorMsg(res.error || 'Não foi possível carregar os leads de parceiros.');
      return;
    }

    setLeads(res.leads);
    if (res.summary) setSummary(res.summary);
    setNotesDraft((prev) => {
      const next = { ...prev };
      for (const lead of res.leads) {
        if (next[lead.id] === undefined) {
          next[lead.id] = lead.operatorNotes || '';
        }
      }
      return next;
    });
  }, [serviceFilter, statusFilter]);

  useEffect(() => {
    void loadLeads();
  }, [loadLeads]);

  const handleStatusChange = async (leadId: string, nextStatus: PartnerLeadStatus) => {
    setSavingId(leadId);
    const res = await updatePartnerLeadApi(leadId, { status: nextStatus });
    setSavingId(null);

    if (!res.ok || !res.lead) {
      onNotify?.(res.error || 'Falha ao atualizar status do lead.', 'error');
      return;
    }

    setLeads((prev) => prev.map((item) => (item.id === leadId ? res.lead! : item)));
    onNotify?.(
      `Lead ${res.lead.protocolo} atualizado para "${PARTNER_LEAD_STATUS_LABELS[nextStatus]}".`,
      'success'
    );
    void loadLeads();
  };

  const handleSaveNotes = async (leadId: string) => {
    setSavingId(leadId);
    const res = await updatePartnerLeadApi(leadId, {
      operatorNotes: notesDraft[leadId] ?? '',
    });
    setSavingId(null);

    if (!res.ok || !res.lead) {
      onNotify?.(res.error || 'Falha ao salvar observação do lead.', 'error');
      return;
    }

    setLeads((prev) => prev.map((item) => (item.id === leadId ? res.lead! : item)));
    onNotify?.(`Observação salva no protocolo ${res.lead.protocolo}.`, 'success');
  };

  const handleCopyPhone = async (phone: string) => {
    try {
      await navigator.clipboard.writeText(formatBrazilianPhone(phone));
      onNotify?.('WhatsApp do comprador copiado.', 'info');
    } catch {
      onNotify?.('Não foi possível copiar o telefone.', 'warning');
    }
  };

  const formatMoney = (val: number) =>
    new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      maximumFractionDigits: 0,
    }).format(val || 0);

  return (
    <div data-testid="partner-leads-panel" className="space-y-5">
      {/* Scope & Storage Transparency Banner */}
      <div className="rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Lock className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8] shrink-0 mt-0.5" />
          <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            <strong>Escopo de acesso:</strong>{' '}
            {userRole === 'admin'
              ? 'Perfil Administrador visualiza todas as solicitações LGPD de financiamento, seguro/rastreador e laudo cautelar da plataforma.'
              : 'Sua conta visualiza e atualiza apenas os leads vinculados aos seus próprios anúncios/revenda.'}{' '}
            <span className="text-slate-500 dark:text-slate-400">
              Armazenamento local de desenvolvimento no servidor (sem envio automático a bancos ou
              seguradoras).
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadLeads()}
          disabled={loading}
          className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 text-xs font-extrabold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Atualizar fila</span>
        </button>
      </div>

      {/* KPI Summary Cards */}
      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="rounded-2xl bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/25 p-3.5">
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              Total de Leads
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
              {summary.total}
            </div>
          </div>
          <div className="rounded-2xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-300/70 dark:border-amber-500/30 p-3.5">
            <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
              Aguardando Contato
            </div>
            <div className="text-xl font-black text-amber-900 dark:text-[#fde047] tabular-nums mt-0.5">
              {summary.novos}
            </div>
          </div>
          <div className="rounded-2xl bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/25 p-3.5">
            <div className="text-[11px] font-bold text-sky-700 dark:text-sky-300 flex items-center gap-1">
              <Calculator className="w-3.5 h-3.5" /> Financiamento
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
              {summary.byService.financiamento}
            </div>
          </div>
          <div className="rounded-2xl bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/25 p-3.5">
            <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
              <Shield className="w-3.5 h-3.5" /> Seguro / Rastreador
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
              {summary.byService.seguro_rastreamento}
            </div>
          </div>
          <div className="rounded-2xl bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/25 p-3.5">
            <div className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 flex items-center gap-1">
              <FileCheck2 className="w-3.5 h-3.5" /> Laudo / Procedência
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
              {summary.byService.laudo_vistoria}
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['todos', 'Todos os serviços'],
              ['financiamento', 'Financiamento'],
              ['seguro_rastreamento', 'Seguro / Rastreador'],
              ['laudo_vistoria', 'Laudo / Procedência'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setServiceFilter(key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                serviceFilter === key
                  ? 'bg-[#1877f2] text-white'
                  : 'bg-slate-100 dark:bg-[#050c1d] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-2">
          <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
            Status:
          </label>
          <select
            aria-label="Filtrar leads por status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as PartnerLeadStatus | 'todos')}
            className="rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100"
          >
            <option value="todos">Todos</option>
            {VALID_PARTNER_LEAD_STATUSES.map((st) => (
              <option key={st} value={st}>
                {PARTNER_LEAD_STATUS_LABELS[st]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="rounded-3xl bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/25 p-10 flex items-center justify-center gap-2.5 text-xs font-bold text-slate-500 dark:text-slate-300">
          <Loader2 className="w-4 h-4 animate-spin text-[#1877f2]" />
          <span>Carregando fila de leads de parceiros...</span>
        </div>
      ) : errorMsg ? (
        <div
          role="alert"
          className="rounded-3xl bg-red-50 dark:bg-red-950/35 border border-red-300 dark:border-red-500/40 p-6 flex items-start gap-3 text-xs text-red-800 dark:text-red-200"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-extrabold">Não foi possível carregar os leads</div>
            <p>{errorMsg}</p>
          </div>
        </div>
      ) : leads.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/25 p-10 text-center space-y-2">
          <Briefcase className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="text-sm font-extrabold text-slate-800 dark:text-white">
            Nenhum lead de parceiro encontrado neste filtro
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Quando um comprador solicitar pré-análise de financiamento, cotação de seguro/rastreador
            ou laudo cautelar com consentimento LGPD em um anúncio, o pedido aparecerá aqui.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {leads.map((lead) => {
            const waDigits = lead.buyerPhone.startsWith('55')
              ? lead.buyerPhone
              : `55${lead.buyerPhone}`;
            const waText = encodeURIComponent(
              `Olá ${lead.buyerName}, recebemos seu pedido ${lead.protocolo} (${PARTNER_LEAD_SERVICE_LABELS[lead.serviceType]}) para o veículo ${lead.truckTitle} no Caminhões à Venda.`
            );
            return (
              <div
                key={lead.id}
                data-testid={`partner-lead-card-${lead.protocolo}`}
                className="rounded-3xl bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/25 p-4 sm:p-5 space-y-4 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-black px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100">
                        {lead.protocolo}
                      </span>
                      <span
                        className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-lg border ${SERVICE_BADGE_STYLES[lead.serviceType]}`}
                      >
                        {PARTNER_LEAD_SERVICE_LABELS[lead.serviceType]}
                      </span>
                      <span
                        className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-lg ${STATUS_BADGE_STYLES[lead.status]}`}
                      >
                        {PARTNER_LEAD_STATUS_LABELS[lead.status]}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="w-3 h-3" /> LGPD confirmado em{' '}
                        {new Date(lead.lgpdConsentAt).toLocaleString('pt-BR')}
                      </span>
                    </div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      {lead.truckTitle}{' '}
                      <span className="text-emerald-700 dark:text-emerald-300 font-extrabold">
                        • {formatMoney(lead.truckPrice)}
                      </span>
                    </h3>
                    <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span>
                        <strong>Comprador:</strong> {lead.buyerName}
                      </span>
                      <span>
                        <strong>WhatsApp:</strong> {formatBrazilianPhone(lead.buyerPhone)}
                      </span>
                      {lead.buyerCityUf && (
                        <span>
                          <strong>Local:</strong> {lead.buyerCityUf}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyPhone(lead.buyerPhone)}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#050c1d] dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" /> Copiar
                    </button>
                    <a
                      href={`https://wa.me/${waDigits}?text=${waText}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1"
                    >
                      <Phone className="w-3.5 h-3.5" /> Chamar no WhatsApp
                    </a>
                    <select
                      aria-label={`Alterar status do lead ${lead.protocolo}`}
                      value={lead.status}
                      disabled={savingId === lead.id}
                      onChange={(e) =>
                        void handleStatusChange(lead.id, e.target.value as PartnerLeadStatus)
                      }
                      className="rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white"
                    >
                      {VALID_PARTNER_LEAD_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {PARTNER_LEAD_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Service-specific structured details */}
                <div className="rounded-2xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/15 p-3 text-xs text-slate-700 dark:text-slate-300 flex flex-wrap gap-x-5 gap-y-1.5">
                  {lead.serviceType === 'financiamento' && (
                    <>
                      {lead.details.entradaInformada !== undefined && (
                        <span>
                          <strong>Entrada:</strong> {formatMoney(lead.details.entradaInformada)}
                        </span>
                      )}
                      {lead.details.prazoMeses && (
                        <span>
                          <strong>Prazo:</strong> {lead.details.prazoMeses}x
                        </span>
                      )}
                      {lead.details.parcelaEstimada !== undefined && (
                        <span>
                          <strong>Parcela simulada:</strong>{' '}
                          {formatMoney(lead.details.parcelaEstimada)}/mês
                        </span>
                      )}
                      {lead.details.tipoPessoa && (
                        <span>
                          <strong>Perfil:</strong>{' '}
                          {lead.details.tipoPessoa === 'pj' ? 'Pessoa Jurídica (CNPJ)' : 'Pessoa Física (CPF)'}
                        </span>
                      )}
                      {lead.details.possuiCaminhaoOuAntt !== undefined && (
                        <span>
                          <strong>Já possui caminhão / ANTT:</strong>{' '}
                          {lead.details.possuiCaminhaoOuAntt ? 'Sim' : 'Não'}
                        </span>
                      )}
                    </>
                  )}
                  {lead.serviceType === 'seguro_rastreamento' && (
                    <>
                      {lead.details.coberturas && lead.details.coberturas.length > 0 && (
                        <span>
                          <strong>Coberturas:</strong>{' '}
                          {lead.details.coberturas
                            .map((k) => PARTNER_COVERAGE_LABELS[k] || k)
                            .join(', ')}
                        </span>
                      )}
                      {lead.details.tipoOperacao && (
                        <span>
                          <strong>Operação:</strong>{' '}
                          {PARTNER_OPERATION_LABELS[lead.details.tipoOperacao]}
                        </span>
                      )}
                      {lead.details.cepPernoite && (
                        <span>
                          <strong>CEP Pernoite:</strong> {lead.details.cepPernoite}
                        </span>
                      )}
                    </>
                  )}
                  {lead.serviceType === 'laudo_vistoria' && (
                    <>
                      {lead.details.tipoServicoLaudo && (
                        <span>
                          <strong>Serviço:</strong>{' '}
                          {PARTNER_INSPECTION_LABELS[lead.details.tipoServicoLaudo]}
                        </span>
                      )}
                      {lead.details.urgencia && (
                        <span>
                          <strong>Urgência:</strong> {lead.details.urgencia.replace('_', ' ')}
                        </span>
                      )}
                    </>
                  )}
                  {lead.buyerNotes && (
                    <span className="w-full text-slate-600 dark:text-slate-400">
                      <strong>Mensagem do comprador:</strong> {lead.buyerNotes}
                    </span>
                  )}
                </div>

                {/* Operator Notes */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="text"
                    maxLength={600}
                    placeholder="Anotação interna (ex.: encaminhado ao correspondente / corretor em...)"
                    value={notesDraft[lead.id] ?? lead.operatorNotes ?? ''}
                    onChange={(e) =>
                      setNotesDraft((prev) => ({ ...prev, [lead.id]: e.target.value }))
                    }
                    className="flex-1 rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={savingId === lead.id}
                    onClick={() => void handleSaveNotes(lead.id)}
                    className="px-3.5 py-2 rounded-xl bg-[#1877f2] hover:bg-blue-600 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Salvar nota</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
