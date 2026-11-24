import React, { useEffect, useState } from 'react';
import { X, Save, AlertTriangle, Tag, ShieldCheck, Star, CheckCircle2, RefreshCw } from 'lucide-react';
import type { StatusNegociacao, TruckItem } from '../types';
import { BRAZILIAN_UFS } from '../utils/accessControl';
import {
  getEffectiveNegotiationStatus,
  validateAndNormalizeTruckEdit,
} from '../utils/truckEdit';
import { estimateHeavyVehicleFipe, isBelowFipeDeal } from '../utils/fipeLookup';

export interface EditTruckModalProps {
  truck: TruckItem;
  allowAdminFlags?: boolean;
  onSave: (id: string, updates: Partial<TruckItem>) => void;
  onClose: () => void;
}

export const EditTruckModal: React.FC<EditTruckModalProps> = ({
  truck,
  allowAdminFlags = false,
  onSave,
  onClose,
}) => {
  const [titulo, setTitulo] = useState(truck.titulo);
  const [preco, setPreco] = useState(String(truck.preco));
  const [precoFipe, setPrecoFipe] = useState(
    truck.preco_fipe ? String(truck.preco_fipe) : ''
  );
  const [quilometragem, setQuilometragem] = useState(String(truck.quilometragem ?? 0));
  const [cidade, setCidade] = useState(truck.cidade);
  const [estado, setEstado] = useState(truck.estado || 'SP');
  const [whatsapp, setWhatsapp] = useState(truck.whatsapp || '');
  const [descricao, setDescricao] = useState(truck.descricao || '');
  const [statusNegociacao, setStatusNegociacao] = useState<StatusNegociacao>(() =>
    getEffectiveNegotiationStatus(truck)
  );
  const [abaixoFipe, setAbaixoFipe] = useState<boolean>(Boolean(truck.abaixo_fipe));
  const [destaque, setDestaque] = useState<boolean>(Boolean(truck.destaque));
  const [verificado, setVerificado] = useState<boolean>(Boolean(truck.verificado));
  const [error, setError] = useState<string | null>(null);
  const [loadingFipe, setLoadingFipe] = useState(false);
  const [fipeHint, setFipeHint] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const numericPrice = Number(preco) || 0;
  const numericFipe = Number(precoFipe) || 0;
  const isPriceBelowFipe = numericFipe > 0 && numericPrice > 0 && numericPrice < numericFipe;

  const handleLookupFipe = async () => {
    setLoadingFipe(true);
    setFipeHint(null);
    try {
      const qs = new URLSearchParams({
        marca: truck.marca,
        modelo: truck.modelo,
        ano: String(truck.ano_modelo || truck.ano_fabricacao),
        perfil: truck.perfil,
      });
      const resp = await fetch(`/api/fipe/estimate?${qs.toString()}`);
      const data = resp.ok
        ? await resp.json()
        : estimateHeavyVehicleFipe({
            marca: truck.marca,
            modelo: truck.modelo,
            ano: truck.ano_modelo || truck.ano_fabricacao,
            perfil: truck.perfil,
          });
      if (data?.precoFipe) {
        setPrecoFipe(String(data.precoFipe));
        if (isBelowFipeDeal(numericPrice, data.precoFipe)) {
          setAbaixoFipe(true);
        }
        setFipeHint(`${data.referenciaLabel} · ${data.matchedModel}`);
      }
    } catch {
      const est = estimateHeavyVehicleFipe({
        marca: truck.marca,
        modelo: truck.modelo,
        ano: truck.ano_modelo || truck.ano_fabricacao,
        perfil: truck.perfil,
      });
      setPrecoFipe(String(est.precoFipe));
      if (isBelowFipeDeal(numericPrice, est.precoFipe)) {
        setAbaixoFipe(true);
      }
      setFipeHint(`${est.referenciaLabel} · ${est.matchedModel}`);
    } finally {
      setLoadingFipe(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const validation = validateAndNormalizeTruckEdit(
      {
        titulo,
        preco,
        preco_fipe: precoFipe,
        quilometragem,
        cidade,
        estado,
        descricao,
        whatsapp,
        status_negociacao: statusNegociacao,
        abaixo_fipe: abaixoFipe,
        destaque,
        verificado,
      },
      truck,
      { allowAdminFlags }
    );

    if (!validation.ok) {
      setError(validation.error);
      return;
    }

    onSave(truck.id, validation.updates);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-truck-modal-title"
      data-testid="edit-truck-modal"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/35 rounded-3xl shadow-2xl p-4 sm:p-5 space-y-3.5 text-slate-900 dark:text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-2.5 border-b border-slate-200 dark:border-blue-500/20">
          <div className="space-y-0.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-blue-700 dark:text-[#38bdf8]">
              <Tag className="w-3.5 h-3.5" /> Edição Completa de Anúncio
            </span>
            <h2
              id="edit-truck-modal-title"
              className="text-base sm:text-lg font-black text-slate-900 dark:text-white text-crisp"
            >
              Editar: {truck.titulo}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de edição"
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#050c1d] dark:hover:bg-white/10 border border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <label htmlFor="edit-truck-titulo" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Título do Anúncio *
              </label>
              <input
                id="edit-truck-titulo"
                data-testid="edit-truck-titulo"
                type="text"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                required
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 focus:border-blue-500 dark:focus:border-[#38bdf8] focus:outline-none rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white font-semibold"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="edit-truck-preco" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Preço de Venda (R$) *
              </label>
              <input
                id="edit-truck-preco"
                data-testid="edit-truck-preco"
                type="number"
                min={1}
                step="1"
                value={preco}
                onChange={(e) => setPreco(e.target.value)}
                required
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 focus:border-blue-500 dark:focus:border-[#38bdf8] focus:outline-none rounded-xl px-3.5 py-2 text-sm text-slate-950 dark:text-[#fde047] font-black tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="edit-truck-preco-fipe" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Preço Tabela FIPE (R$)
                </label>
                <button
                  type="button"
                  data-testid="edit-truck-fipe-btn"
                  disabled={loadingFipe}
                  onClick={handleLookupFipe}
                  className="inline-flex items-center gap-1 text-[11px] font-extrabold text-blue-700 hover:text-blue-900 dark:text-[#38bdf8] dark:hover:text-[#fde047] cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingFipe ? 'animate-spin' : ''}`} />
                  <span>{loadingFipe ? 'Consultando...' : 'Consultar FIPE'}</span>
                </button>
              </div>
              <input
                id="edit-truck-preco-fipe"
                data-testid="edit-truck-preco-fipe"
                type="number"
                min={0}
                step="1"
                placeholder="Opcional"
                value={precoFipe}
                onChange={(e) => setPrecoFipe(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 focus:border-blue-500 dark:focus:border-[#38bdf8] focus:outline-none rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white font-semibold tabular-nums"
              />
              {fipeHint && (
                <p className="text-[11px] text-emerald-700 dark:text-[#4ade80] font-semibold truncate">{fipeHint}</p>
              )}
            </div>

            <div className="space-y-1">
              <label htmlFor="edit-truck-km" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Quilometragem (km) *
              </label>
              <input
                id="edit-truck-km"
                data-testid="edit-truck-km"
                type="number"
                min={0}
                step="1"
                value={quilometragem}
                onChange={(e) => setQuilometragem(e.target.value)}
                required
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 focus:border-blue-500 dark:focus:border-[#38bdf8] focus:outline-none rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white font-semibold tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="edit-truck-whatsapp" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                WhatsApp para Contato *
              </label>
              <input
                id="edit-truck-whatsapp"
                data-testid="edit-truck-whatsapp"
                type="text"
                placeholder="(11) 99999-9999"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                required
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 focus:border-blue-500 dark:focus:border-[#38bdf8] focus:outline-none rounded-xl px-3.5 py-2 text-sm text-emerald-700 dark:text-[#4ade80] font-semibold tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="edit-truck-cidade" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Cidade *
              </label>
              <input
                id="edit-truck-cidade"
                data-testid="edit-truck-cidade"
                type="text"
                value={cidade}
                onChange={(e) => setCidade(e.target.value)}
                required
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 focus:border-blue-500 dark:focus:border-[#38bdf8] focus:outline-none rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white font-semibold"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="edit-truck-estado" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Estado (UF) *
              </label>
              <select
                id="edit-truck-estado"
                data-testid="edit-truck-estado"
                value={estado}
                onChange={(e) => setEstado(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 focus:border-blue-500 dark:focus:border-[#38bdf8] focus:outline-none rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white font-semibold cursor-pointer"
              >
                {BRAZILIAN_UFS.map((uf) => (
                  <option key={uf} value={uf} className="bg-white text-slate-900 dark:bg-[#060f24] dark:text-white">
                    {uf}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="edit-truck-descricao" className="text-xs font-bold text-slate-700 dark:text-slate-200">
              Descrição Completa *
            </label>
            <textarea
              id="edit-truck-descricao"
              data-testid="edit-truck-descricao"
              rows={2}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              required
              className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 focus:border-blue-500 dark:focus:border-[#38bdf8] focus:outline-none rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed"
            />
          </div>

          {/* Status & Negotiation Flags */}
          <div className="bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-3.5 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-white">
                  Status e Flags de Negociação
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Controle disponibilidade, reserva, negociação em andamento ou venda concluída.
                </p>
              </div>
              {isPriceBelowFipe && !abaixoFipe && (
                <button
                  type="button"
                  onClick={() => setAbaixoFipe(true)}
                  className="text-[11px] font-bold text-emerald-700 dark:text-[#4ade80] hover:underline cursor-pointer"
                >
                  Preço abaixo da FIPE — marcar selo automaticamente
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <div className="space-y-1.5">
                <label htmlFor="edit-truck-status-negociacao" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Status de Negociação
                </label>
                <select
                  id="edit-truck-status-negociacao"
                  data-testid="edit-truck-status-negociacao"
                  value={statusNegociacao}
                  onChange={(e) => setStatusNegociacao(e.target.value as StatusNegociacao)}
                  className="w-full bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/35 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="disponivel">Disponível para Negociação</option>
                  <option value="reservado">Reservado (Sinal / Em Reserva)</option>
                  <option value="em_negociacao">Em Negociação</option>
                  <option value="vendido">Vendido</option>
                </select>
              </div>

              <div className="space-y-2.5 pt-1">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">Flags do Anúncio</span>
                <div className="flex flex-wrap gap-2.5">
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-[#09132b] border border-emerald-200 dark:border-emerald-500/35 text-xs font-bold text-emerald-800 dark:text-emerald-200 cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="edit-truck-flag-abaixo-fipe"
                      checked={abaixoFipe}
                      onChange={(e) => setAbaixoFipe(e.target.checked)}
                      className="rounded accent-emerald-600 dark:accent-emerald-500"
                    />
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Abaixo da FIPE</span>
                  </label>

                  {allowAdminFlags && (
                    <>
                      <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-[#09132b] border border-amber-200 dark:border-amber-500/35 text-xs font-bold text-amber-800 dark:text-amber-200 cursor-pointer">
                        <input
                          type="checkbox"
                          data-testid="edit-truck-flag-destaque"
                          checked={destaque}
                          onChange={(e) => setDestaque(e.target.checked)}
                          className="rounded accent-amber-500 dark:accent-amber-400"
                        />
                        <Star className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                        <span>Destaque</span>
                      </label>

                      <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-blue-50 dark:bg-[#09132b] border border-blue-200 dark:border-blue-500/35 text-xs font-bold text-blue-800 dark:text-sky-200 cursor-pointer">
                        <input
                          type="checkbox"
                          data-testid="edit-truck-flag-verificado"
                          checked={verificado}
                          onChange={(e) => setVerificado(e.target.checked)}
                          className="rounded accent-blue-600 dark:accent-sky-400"
                        />
                        <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-[#38bdf8]" />
                        <span>Verificado</span>
                      </label>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 dark:bg-red-950/70 border border-red-200 dark:border-red-500/50 px-4 py-3 text-xs text-red-700 dark:text-red-100 flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-red-500 dark:text-red-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-200 dark:border-blue-500/20">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#050c1d] dark:hover:bg-white/5 border border-slate-200 dark:border-blue-500/25 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              data-testid="edit-truck-save-btn"
              className="px-5 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-lg cursor-pointer"
            >
              <Save className="w-4 h-4" /> Salvar Alterações
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
