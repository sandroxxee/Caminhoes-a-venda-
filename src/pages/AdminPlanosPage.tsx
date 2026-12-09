import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  ExternalLink,
  FileText,
  Save,
  Search,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Icon3DCreditCard } from '../components/Icons3D';
import type { PlanItem } from '../types';

type AdminPlanosTab = 'planos' | 'vips';

interface PlanDraft {
  nome: string;
  preco: string;
  duracao_dias: string;
  limite_anuncios: string;
  destaque_automatico: boolean;
  ativo: boolean;
  recursosText: string;
}

function toDraft(plan: PlanItem): PlanDraft {
  return {
    nome: plan.nome,
    preco: String(plan.preco),
    duracao_dias: String(plan.duracao_dias),
    limite_anuncios: String(plan.limite_anuncios),
    destaque_automatico: Boolean(plan.destaque_automatico),
    ativo: Boolean(plan.ativo),
    recursosText: plan.recursos.join('\n'),
  };
}

export const AdminPlanosPage: React.FC = () => {
  const { planos, updatePlan, users, vipUserIds, toggleUserVip, navigate, prefetch, showToast } =
    useApp();

  const [activeTab, setActiveTab] = useState<AdminPlanosTab>('planos');
  const [drafts, setDrafts] = useState<Record<string, PlanDraft>>(() => {
    const map: Record<string, PlanDraft> = {};
    for (const p of planos) {
      map[p.id] = toDraft(p);
    }
    return map;
  });
  const [savingId, setSavingId] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState('');

  useEffect(() => {
    setDrafts((prev) => {
      const next: Record<string, PlanDraft> = { ...prev };
      for (const p of planos) {
        if (!next[p.id]) {
          next[p.id] = toDraft(p);
        }
      }
      return next;
    });
  }, [planos]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) =>
      `${u.nome} ${u.email} ${u.empresa_nome || ''} ${u.role}`.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const updateDraftField = <K extends keyof PlanDraft>(
    planId: string,
    field: K,
    value: PlanDraft[K]
  ) => {
    setDrafts((prev) => {
      const base = prev[planId] || {
        nome: '',
        preco: '0',
        duracao_dias: '30',
        limite_anuncios: '1',
        destaque_automatico: false,
        ativo: true,
        recursosText: '',
      };
      return {
        ...prev,
        [planId]: {
          ...base,
          [field]: value,
        },
      };
    });
  };

  const handleSavePlan = async (plan: PlanItem) => {
    const d = drafts[plan.id];
    if (!d || savingId) return;

    const preco = Number(d.preco.replace(',', '.'));
    const duracao = Number(d.duracao_dias);
    const limite = Number(d.limite_anuncios);
    const recursos = d.recursosText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    if (!d.nome.trim() || d.nome.trim().length < 2) {
      showToast('Informe um nome válido para o plano.', 'error');
      return;
    }
    if (!Number.isFinite(preco) || preco < 0) {
      showToast('Informe um preço válido (0 ou maior).', 'error');
      return;
    }
    if (!Number.isInteger(duracao) || duracao < 1) {
      showToast('A duração deve ser um número inteiro de dias (>= 1).', 'error');
      return;
    }
    if (!Number.isInteger(limite) || limite < 1) {
      showToast('O limite de anúncios deve ser um número inteiro (>= 1).', 'error');
      return;
    }
    if (recursos.length === 0) {
      showToast('Inclua ao menos 1 benefício na lista do plano.', 'error');
      return;
    }

    setSavingId(plan.id);
    try {
      const res = await updatePlan(plan.id, {
        nome: d.nome.trim(),
        preco,
        duracao_dias: duracao,
        limite_anuncios: limite,
        destaque_automatico: d.destaque_automatico,
        ativo: d.ativo,
        recursos,
      });
      if (res.ok) {
        setDrafts((prev) => ({
          ...prev,
          [plan.id]: {
            ...d,
            nome: d.nome.trim(),
            preco: String(Math.round(preco * 100) / 100),
            recursosText: recursos.join('\n'),
          },
        }));
      }
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="site-container py-8 space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 flex items-center justify-center shrink-0">
            <Icon3DCreditCard className="w-13 h-13" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white text-crisp">
              Gestão de Planos, Assinaturas &amp; Selo VIP
            </h1>
            <p className="text-[13px] text-slate-600 dark:text-slate-300 font-medium">
              Edite preços, cotas de anúncios e libere o selo VIP sem anúncios para contas parceiras.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/planos')}
            onPointerEnter={() => prefetch('/planos')}
            className="px-4 py-2.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-blue-500/30 bg-slate-50 hover:bg-blue-50 dark:bg-[#060f24] dark:hover:bg-blue-950/60 text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Ver Página Pública
          </button>
          <button
            type="button"
            data-testid="admin-planos-proposta-btn"
            onClick={() => navigate('/admin/proposta-revendas')}
            className="px-4 py-2.5 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <FileText className="w-3.5 h-3.5" />
            Gerar Proposta PDF B2B
          </button>
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="admin-planos-tab-planos"
          onClick={() => setActiveTab('planos')}
          className={`px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition ${
            activeTab === 'planos'
              ? 'bg-[#1877f2] text-white shadow-sm'
              : 'bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-blue-500/25'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          Editar Planos ({planos.length})
        </button>

        <button
          type="button"
          data-testid="admin-planos-tab-vips"
          onClick={() => setActiveTab('vips')}
          className={`px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition ${
            activeTab === 'vips'
              ? 'bg-[#1877f2] text-white shadow-sm'
              : 'bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-blue-500/25'
          }`}
        >
          <Crown className="w-4 h-4" />
          Contas VIP Ativas ({vipUserIds.length})
        </button>
      </div>

      {activeTab === 'planos' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {planos.map((plan) => {
            const draft = drafts[plan.id] || toDraft(plan);
            const isSaving = savingId === plan.id;
            return (
              <div
                key={plan.id}
                data-testid={`admin-plan-card-${plan.id}`}
                className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm flex flex-col justify-between gap-4"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400">
                      ID: {plan.id}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                        draft.ativo
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {draft.ativo ? 'ATIVO' : 'PAUSADO'}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      Nome comercial
                    </label>
                    <input
                      type="text"
                      value={draft.nome}
                      onChange={(e) => updateDraftField(plan.id, 'nome', e.target.value)}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3.5 py-2 text-sm font-bold text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        Preço (R$)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={draft.preco}
                        onChange={(e) => updateDraftField(plan.id, 'preco', e.target.value)}
                        className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2 text-xs font-black text-slate-900 dark:text-white tabular-nums"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        Dias
                      </label>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={draft.duracao_dias}
                        onChange={(e) => updateDraftField(plan.id, 'duracao_dias', e.target.value)}
                        className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2 text-xs font-black text-slate-900 dark:text-white tabular-nums"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        Anúncios
                      </label>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={draft.limite_anuncios}
                        onChange={(e) =>
                          updateDraftField(plan.id, 'limite_anuncios', e.target.value)
                        }
                        className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2 text-xs font-black text-slate-900 dark:text-white tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 pt-1">
                    <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.destaque_automatico}
                        onChange={(e) =>
                          updateDraftField(plan.id, 'destaque_automatico', e.target.checked)
                        }
                        className="rounded border-slate-300 text-[#1877f2]"
                      />
                      <span>Destaque automático VIP (sem banners concorrentes)</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.ativo}
                        onChange={(e) => updateDraftField(plan.id, 'ativo', e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600"
                      />
                      <span>Plano visível e ativo na página /planos</span>
                    </label>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      Benefícios listados (1 por linha)
                    </label>
                    <textarea
                      rows={5}
                      value={draft.recursosText}
                      onChange={(e) => updateDraftField(plan.id, 'recursosText', e.target.value)}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100 leading-relaxed"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isSaving}
                  data-testid={`admin-save-plan-${plan.id}`}
                  onClick={() => void handleSavePlan(plan)}
                  className="w-full py-3 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-50 text-white text-xs font-black inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                >
                  <Save className="w-4 h-4" />
                  {isSaving ? 'Salvando no servidor...' : 'Salvar Alterações do Plano'}
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-200 dark:border-blue-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-slate-900 dark:text-white">
                Liberação Manual de Selo VIP / Sem Ads ({vipUserIds.length} ativo(s))
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Ative após confirmar PIX ou contrato B2B: remove banners externos das páginas dos anúncios da conta.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Buscar usuário ou revenda..."
                className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-blue-900/50">
            {filteredUsers.map((u) => {
              const isVip = vipUserIds.includes(u.id);
              return (
                <div
                  key={u.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-black text-slate-900 dark:text-white">
                        {u.nome}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-blue-950 text-[10px] font-bold uppercase text-slate-700 dark:text-blue-200">
                        {u.role}
                      </span>
                      {isVip && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black inline-flex items-center gap-1">
                          <Crown className="w-3 h-3" /> VIP SEM ADS
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {u.email} {u.empresa_nome ? `· ${u.empresa_nome}` : ''}
                    </p>
                  </div>

                  <button
                    type="button"
                    data-testid={`admin-toggle-vip-${u.id}`}
                    onClick={() => toggleUserVip(u.id)}
                    className={`px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition shrink-0 ${
                      isVip
                        ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-400/40'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    }`}
                  >
                    {isVip ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Remover VIP
                      </>
                    ) : (
                      <>
                        <Crown className="w-3.5 h-3.5" />
                        Ativar Selo VIP
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
