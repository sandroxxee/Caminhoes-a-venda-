import React, { useEffect, useState } from 'react';
import {
  Handshake,
  Download,
  X,
  User,
  Truck,
  CreditCard,
  Star,
  Info,
  FileSignature,
  AlertCircle,
  Loader2,
  RotateCcw,
  Eraser,
  Save,
  Trash2,
  MapPin,
  Check,
} from 'lucide-react';
import type { TruckItem } from '../types';
import {
  ExclusividadeTipo,
  IntermediationAuthData,
  createBlankIntermediationAuth,
  createDefaultIntermediationAuthFromTruck,
  deleteSavedIntermediationAuth,
  formatIsoDateToBr,
  formatMoneyInputDisplay,
  loadSavedIntermediationAuths,
  normalizeIntermediationAuthForPdf,
  saveIntermediationAuthLocally,
  validateIntermediationAuth,
} from '../utils/intermediationAuth';
import { generateIntermediationAuthPdf } from '../utils/intermediationAuthPdf';
import {
  applyFillDataToIntermediationAuth,
  type DocumentFillRequest,
} from '../utils/documentFillRequest';
import { finalizeDocumentFillRequestApi } from '../services/documentFillService';
import { DocumentWhatsappFillPanel } from './DocumentWhatsappFillPanel';

interface IntermediationAuthModalProps {
  truck?: TruckItem | null;
  availableTrucks?: TruckItem[];
  onSelectTruck?: (truckId: string) => void;
  initialFillRequest?: DocumentFillRequest | null;
  onFillRequestFinalized?: (requestId: string) => void;
  defaultEmpresaName?: string;
  defaultOwnerName?: string;
  defaultOwnerPhone?: string;
  onClose: () => void;
  onSavedLocally?: (count: number) => void;
  onSuccess?: (filename: string) => void;
  onError?: (message: string) => void;
}

export const IntermediationAuthModal: React.FC<IntermediationAuthModalProps> = ({
  truck,
  availableTrucks,
  onSelectTruck,
  initialFillRequest,
  onFillRequestFinalized,
  defaultEmpresaName = 'Caminhões à Venda',
  defaultOwnerName,
  defaultOwnerPhone,
  onClose,
  onSavedLocally,
  onSuccess,
  onError,
}) => {
  const [activeFillRequestId, setActiveFillRequestId] = useState<string | null>(
    initialFillRequest?.id || null
  );
  const [appliedClientLabel, setAppliedClientLabel] = useState<string | null>(
    initialFillRequest?.submittedData?.nomeCompleto || null
  );
  const [form, setForm] = useState<IntermediationAuthData>(() => {
    const base = createDefaultIntermediationAuthFromTruck(truck, {
      empresaIntermediadora: defaultEmpresaName,
      ownerName: defaultOwnerName,
      ownerPhone: defaultOwnerPhone,
    });
    return initialFillRequest?.submittedData
      ? applyFillDataToIntermediationAuth(base, initialFillRequest.submittedData)
      : base;
  });
  const [savedDrafts, setSavedDrafts] = useState<IntermediationAuthData[]>(() =>
    loadSavedIntermediationAuths()
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const base = createDefaultIntermediationAuthFromTruck(truck, {
      empresaIntermediadora: defaultEmpresaName,
      ownerName: defaultOwnerName,
      ownerPhone: defaultOwnerPhone,
    });
    if (
      initialFillRequest?.submittedData &&
      (!truck || initialFillRequest.anuncioId === truck.id)
    ) {
      setForm(applyFillDataToIntermediationAuth(base, initialFillRequest.submittedData));
      setActiveFillRequestId(initialFillRequest.id);
      setAppliedClientLabel(initialFillRequest.submittedData.nomeCompleto);
    } else if (truck) {
      setForm(base);
    }
  }, [truck?.id, initialFillRequest?.id]);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const updateField = <K extends keyof IntermediationAuthData>(
    key: K,
    value: IntermediationAuthData[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (formError) setFormError(null);
  };

  const updateChannel = (
    key: keyof IntermediationAuthData['canais'],
    value: boolean | string
  ) => {
    setForm((prev) => ({
      ...prev,
      canais: {
        ...prev.canais,
        [key]: value,
      },
    }));
  };

  const handleLoadFromTruck = () => {
    setForm(
      createDefaultIntermediationAuthFromTruck(truck, {
        empresaIntermediadora: form.empresaIntermediadora || defaultEmpresaName,
        ownerName: defaultOwnerName,
        ownerPhone: defaultOwnerPhone,
      })
    );
    setFormError(null);
  };

  const handleClearBlankForm = () => {
    setForm(createBlankIntermediationAuth(form.empresaIntermediadora || defaultEmpresaName));
    setFormError(null);
  };

  const handleSaveDraft = () => {
    const validation = validateIntermediationAuth(form);
    if (!validation.ok) {
      setFormError(validation.error);
      return;
    }
    const updated = saveIntermediationAuthLocally(form);
    setSavedDrafts(updated);
    onSavedLocally?.(updated.length);
  };

  const handleDeleteDraft = (id: string) => {
    const updated = deleteSavedIntermediationAuth(id);
    setSavedDrafts(updated);
    onSavedLocally?.(updated.length);
  };

  const handleGeneratePdf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGenerating) return;

    const validation = validateIntermediationAuth(form);
    if (!validation.ok) {
      setFormError(validation.error);
      return;
    }

    setIsGenerating(true);
    setFormError(null);
    try {
      const normalized = normalizeIntermediationAuthForPdf(form);
      const filename = await generateIntermediationAuthPdf(normalized);
      if (activeFillRequestId) {
        void finalizeDocumentFillRequestApi(activeFillRequestId);
        onFillRequestFinalized?.(activeFillRequestId);
      }
      onSuccess?.(filename);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível gerar a Autorização de Intermediação em PDF.';
      setFormError(msg);
      onError?.(msg);
    } finally {
      setIsGenerating(false);
    }
  };

  const inputCls =
    'w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2]';
  const labelCls = 'block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1';
  const empresaDisplay = form.empresaIntermediadora.trim() || 'Caminhões à Venda';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="intermediation-auth-modal-title"
      data-testid="intermediation-auth-modal"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-3xl shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 py-4 bg-[#040b1a] text-white border-b border-amber-400/30 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0a1f4e] border-2 border-[#facc15] text-[#facc15] flex items-center justify-center shrink-0">
              <Handshake className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="intermediation-auth-modal-title"
                className="text-sm sm:text-base font-black font-display truncate"
              >
                Autorização de Divulgação e Intermediação de Veículo (PDF A4)
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                Preencha digitalmente ou limpe os campos para imprimir o formulário em branco · Sem ID interno
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de autorização"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form
          onSubmit={handleGeneratePdf}
          className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-6"
        >
          {/* Left Column: Configurable Form */}
          <div className="lg:col-span-6 space-y-4">
            {/* Quick Mode Toolbar */}
            <div className="flex flex-wrap items-center gap-2">
              {availableTrucks && availableTrucks.length > 1 && onSelectTruck && (
                <select
                  aria-label="Selecionar anúncio para puxar dados"
                  value={truck?.id || ''}
                  onChange={(e) => onSelectTruck(e.target.value)}
                  className="h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 text-[11px] font-bold text-slate-800 dark:text-white max-w-[230px]"
                >
                  {availableTrucks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.marca} {t.modelo} ({t.ano_fabricacao}/{t.ano_modelo})
                    </option>
                  ))}
                </select>
              )}
              {truck && (
                <button
                  type="button"
                  onClick={handleLoadFromTruck}
                  className="px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-400/30 text-blue-700 dark:text-sky-300 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer hover:bg-blue-100 dark:hover:bg-blue-500/25"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Preencher com veículo
                </button>
              )}
              <button
                type="button"
                onClick={handleClearBlankForm}
                data-testid="intermediation-auth-blank-btn"
                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer hover:bg-slate-200 dark:hover:bg-white/10"
              >
                <Eraser className="w-3.5 h-3.5" />
                Limpar (Formulário em Branco)
              </button>
              <button
                type="button"
                onClick={handleSaveDraft}
                className="px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-400/30 text-amber-800 dark:text-amber-300 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer hover:bg-amber-100 dark:hover:bg-amber-500/25"
              >
                <Save className="w-3.5 h-3.5" />
                Salvar rascunho local
              </button>
            </div>

            {appliedClientLabel && (
              <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold">
                Dados recebidos via WhatsApp de <strong>{appliedClientLabel}</strong> aplicados na autorização. Revise e gere o PDF final.
              </div>
            )}

            <DocumentWhatsappFillPanel
              variant="modal"
              truck={truck || null}
              lockedDocumentType="autorizacao"
              sellerEmpresa={form.empresaIntermediadora || defaultEmpresaName}
              sellerWhatsapp={defaultOwnerPhone}
              onApplyReceivedRequest={(req) => {
                if (!req.submittedData) return;
                setForm((prev) => applyFillDataToIntermediationAuth(prev, req.submittedData!));
                setActiveFillRequestId(req.id);
                setAppliedClientLabel(req.submittedData.nomeCompleto);
              }}
            />

            {/* Intermediary Name */}
            <div className="rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 p-3.5 space-y-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#38bdf8]">
                Empresa / Intermediadora Autorizada
              </h3>
              <div>
                <label htmlFor="auth-empresa" className={labelCls}>
                  Nome da Empresa / Revenda / Intermediadora
                </label>
                <input
                  id="auth-empresa"
                  type="text"
                  value={form.empresaIntermediadora}
                  onChange={(e) => updateField('empresaIntermediadora', e.target.value)}
                  placeholder="Caminhões à Venda"
                  className={inputCls}
                />
              </div>
            </div>

            {/* 1. Dados do Proprietário */}
            <div className="rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 p-3.5 space-y-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#38bdf8] flex items-center gap-1.5">
                <User className="w-3.5 h-3.5" />
                1. Dados do Proprietário
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="auth-owner-name" className={labelCls}>
                    Nome Completo
                  </label>
                  <input
                    id="auth-owner-name"
                    type="text"
                    value={form.proprietarioNome}
                    onChange={(e) => updateField('proprietarioNome', e.target.value)}
                    placeholder="Nome completo do proprietário"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="auth-owner-doc" className={labelCls}>
                    CPF / CNPJ
                  </label>
                  <input
                    id="auth-owner-doc"
                    type="text"
                    value={form.proprietarioCpfCnpj}
                    onChange={(e) => updateField('proprietarioCpfCnpj', e.target.value)}
                    placeholder="000.000.000-00"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="auth-owner-rg" className={labelCls}>
                    RG / CNH
                  </label>
                  <input
                    id="auth-owner-rg"
                    type="text"
                    value={form.proprietarioRgCnh}
                    onChange={(e) => updateField('proprietarioRgCnh', e.target.value)}
                    placeholder="Número do RG ou CNH"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="auth-owner-phone" className={labelCls}>
                    Telefone / WhatsApp
                  </label>
                  <input
                    id="auth-owner-phone"
                    type="text"
                    value={form.proprietarioTelefone}
                    onChange={(e) => updateField('proprietarioTelefone', e.target.value)}
                    placeholder="(49) 99999-0000"
                    className={inputCls}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="auth-owner-address" className={labelCls}>
                  Endereço Completo
                </label>
                <input
                  id="auth-owner-address"
                  type="text"
                  value={form.proprietarioEndereco}
                  onChange={(e) => updateField('proprietarioEndereco', e.target.value)}
                  placeholder="Rua, número, bairro, cidade - UF"
                  className={inputCls}
                />
              </div>
            </div>

            {/* 2. Dados do Veículo */}
            <div className="rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 p-3.5 space-y-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#38bdf8] flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5" />
                2. Dados do Veículo
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label htmlFor="auth-marca" className={labelCls}>
                    Marca
                  </label>
                  <input
                    id="auth-marca"
                    type="text"
                    value={form.marca}
                    onChange={(e) => updateField('marca', e.target.value)}
                    placeholder="Ex: Volvo"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="auth-modelo" className={labelCls}>
                    Modelo
                  </label>
                  <input
                    id="auth-modelo"
                    type="text"
                    value={form.modelo}
                    onChange={(e) => updateField('modelo', e.target.value)}
                    placeholder="Ex: FH 540"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="auth-ano" className={labelCls}>
                    Ano
                  </label>
                  <input
                    id="auth-ano"
                    type="text"
                    value={form.ano}
                    onChange={(e) => updateField('ano', e.target.value)}
                    placeholder="2021/2022"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="auth-placa" className={labelCls}>
                    Placa
                  </label>
                  <input
                    id="auth-placa"
                    type="text"
                    value={form.placa}
                    onChange={(e) => updateField('placa', e.target.value)}
                    placeholder="ABC1D23"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="auth-chassi" className={labelCls}>
                    Chassi
                  </label>
                  <input
                    id="auth-chassi"
                    type="text"
                    value={form.chassi}
                    onChange={(e) => updateField('chassi', e.target.value)}
                    placeholder="17 caracteres"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="auth-renavam" className={labelCls}>
                    RENAVAM
                  </label>
                  <input
                    id="auth-renavam"
                    type="text"
                    value={form.renavam}
                    onChange={(e) => updateField('renavam', e.target.value)}
                    placeholder="Código RENAVAM"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="auth-eixos" className={labelCls}>
                    Eixos
                  </label>
                  <input
                    id="auth-eixos"
                    type="text"
                    value={form.eixos}
                    onChange={(e) => updateField('eixos', e.target.value)}
                    placeholder="Ex: 3 eixos"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="auth-implemento" className={labelCls}>
                    Implemento
                  </label>
                  <input
                    id="auth-implemento"
                    type="text"
                    value={form.implemento}
                    onChange={(e) => updateField('implemento', e.target.value)}
                    placeholder="Ex: Tanque Inox / Baú"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="auth-config" className={labelCls}>
                    Configuração
                  </label>
                  <input
                    id="auth-config"
                    type="text"
                    value={form.configuracao}
                    onChange={(e) => updateField('configuracao', e.target.value)}
                    placeholder="6x4 · Automático"
                    className={inputCls}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="auth-acessorios" className={labelCls}>
                  Acessórios
                </label>
                <input
                  id="auth-acessorios"
                  type="text"
                  value={form.acessorios}
                  onChange={(e) => updateField('acessorios', e.target.value)}
                  placeholder="Ex: Ar-condicionado, climatizador, geladeira, pneus Michelin, rastreador"
                  className={inputCls}
                />
              </div>
            </div>

            {/* 3. Valores */}
            <div className="rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 p-3.5 space-y-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#38bdf8] flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5" />
                3. Valores &amp; Remuneração
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label htmlFor="auth-valor-anunciado" className={labelCls}>
                    Valor Anunciado (R$)
                  </label>
                  <input
                    id="auth-valor-anunciado"
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.valorAnunciado ?? ''}
                    onChange={(e) =>
                      updateField(
                        'valorAnunciado',
                        e.target.value === '' ? null : Number(e.target.value)
                      )
                    }
                    placeholder="Ex: 520000"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="auth-valor-minimo" className={labelCls}>
                    Valor Mínimo Autorizado (R$)
                  </label>
                  <input
                    id="auth-valor-minimo"
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.valorMinimoAutorizado ?? ''}
                    onChange={(e) =>
                      updateField(
                        'valorMinimoAutorizado',
                        e.target.value === '' ? null : Number(e.target.value)
                      )
                    }
                    placeholder="Ex: 495000"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="auth-comissao" className={labelCls}>
                    Comissão / Remuneração
                  </label>
                  <input
                    id="auth-comissao"
                    type="text"
                    value={form.comissaoTexto}
                    onChange={(e) => updateField('comissaoTexto', e.target.value)}
                    placeholder="Ex: 5% ou 15.000,00"
                    className={inputCls}
                  />
                </div>
              </div>
            </div>

            {/* 4. Condições & Canais */}
            <div className="rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 p-3.5 space-y-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#38bdf8] flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5" />
                4. Condições da Autorização
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                <div>
                  <span className={labelCls}>Exclusividade</span>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'exclusiva', label: 'Exclusiva' },
                        { id: 'nao_exclusiva', label: 'Não Exclusiva' },
                        { id: 'indefinido', label: 'Em branco' },
                      ] as { id: ExclusividadeTipo; label: string }[]
                    ).map((opt) => {
                      const active = form.exclusividade === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateField('exclusividade', opt.id)}
                          aria-pressed={active}
                          className={`py-1.5 px-1.5 rounded-lg border text-[10px] font-bold transition cursor-pointer ${
                            active
                              ? 'bg-[#1877f2] border-[#1877f2] text-white'
                              : 'bg-white dark:bg-[#0b162f] border-slate-200 dark:border-blue-500/20 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label htmlFor="auth-prazo" className={labelCls}>
                    Prazo de Autorização (até)
                  </label>
                  <input
                    id="auth-prazo"
                    type="date"
                    value={form.prazoAutorizacao}
                    onChange={(e) => updateField('prazoAutorizacao', e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <span className={labelCls}>Canais de Divulgação Autorizados</span>
                <div className="flex flex-wrap items-center gap-3 pt-0.5">
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.canais.site}
                      onChange={(e) => updateChannel('site', e.target.checked)}
                      className="rounded border-slate-300 text-[#1877f2]"
                    />
                    Site
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.canais.redesSociais}
                      onChange={(e) => updateChannel('redesSociais', e.target.checked)}
                      className="rounded border-slate-300 text-[#1877f2]"
                    />
                    Redes Sociais
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.canais.whatsapp}
                      onChange={(e) => updateChannel('whatsapp', e.target.checked)}
                      className="rounded border-slate-300 text-[#1877f2]"
                    />
                    WhatsApp
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.canais.outros}
                      onChange={(e) => updateChannel('outros', e.target.checked)}
                      className="rounded border-slate-300 text-[#1877f2]"
                    />
                    Outros
                  </label>
                </div>
                {form.canais.outros && (
                  <input
                    type="text"
                    value={form.canais.outrosTexto}
                    onChange={(e) => updateChannel('outrosTexto', e.target.value)}
                    placeholder="Especifique outros canais (ex: OLX, Webmotors, YouTube)"
                    className={`${inputCls} mt-2`}
                  />
                )}
              </div>
            </div>

            {/* 5. Declarações, Pendências, Local e Data */}
            <div className="rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 p-3.5 space-y-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#38bdf8] flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5" />
                5. Pendências Conhecidas, Local e Data
              </h3>
              <div>
                <label htmlFor="auth-pendencias" className={labelCls}>
                  Pendências, gravames ou multas conhecidas (opcional)
                </label>
                <textarea
                  id="auth-pendencias"
                  rows={2}
                  value={form.pendenciasConhecidas}
                  onChange={(e) => updateField('pendenciasConhecidas', e.target.value)}
                  placeholder="Deixe em branco para usar a cláusula padrão ou informe financiamento/alienação existente."
                  className={inputCls}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="auth-local" className={labelCls}>
                    Local (Cidade - UF)
                  </label>
                  <input
                    id="auth-local"
                    type="text"
                    value={form.localAssinatura}
                    onChange={(e) => updateField('localAssinatura', e.target.value)}
                    placeholder="Ex: Chapecó - SC"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="auth-data" className={labelCls}>
                    Data da Assinatura
                  </label>
                  <input
                    id="auth-data"
                    type="date"
                    value={form.dataAssinatura}
                    onChange={(e) => updateField('dataAssinatura', e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>
            </div>

            {/* Saved local drafts */}
            {savedDrafts.length > 0 && (
              <div className="rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 p-3.5 space-y-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Rascunhos salvos neste navegador ({savedDrafts.length})
                </h3>
                <div className="space-y-1.5 max-h-32 overflow-y-auto">
                  {savedDrafts.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 rounded-lg px-2.5 py-1.5 text-[11px]"
                    >
                      <button
                        type="button"
                        onClick={() => setForm(item)}
                        className="text-left flex-1 truncate font-semibold text-slate-800 dark:text-slate-100 hover:text-[#1877f2] cursor-pointer"
                      >
                        {item.proprietarioNome || 'Proprietário em branco'} ·{' '}
                        {`${item.marca} ${item.modelo}`.trim() || 'Veículo em branco'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDraft(item.id)}
                        aria-label="Excluir rascunho"
                        className="text-slate-400 hover:text-red-500 cursor-pointer p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {formError && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-500/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-200 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}
          </div>

          {/* Right Column: Live 1-to-1 Visual A4 Preview */}
          <div className="lg:col-span-6 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                Pré-visualização A4 Retrato (Fiel ao PDF)
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-400/30 text-amber-800 dark:text-amber-300">
                1 Página A4 · Sem ID de anúncio
              </span>
            </div>

            <div
              data-testid="intermediation-auth-preview"
              className="rounded-2xl border border-slate-300 shadow-xl overflow-hidden bg-white text-slate-900 text-[10px]"
            >
              {/* Top Navy + Gold Header Preview */}
              <div className="bg-gradient-to-r from-[#071535] via-[#041236] to-[#020b22] px-4 py-3 text-white flex items-center justify-between gap-2 border-b-4 border-[#facc15]">
                <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/30 flex items-center justify-center shrink-0">
                  <Truck className="w-6 h-6 text-white" />
                </div>
                <div className="text-center leading-none">
                  <div className="text-sm sm:text-base font-black italic tracking-tight">
                    CAMINHÕES
                  </div>
                  <div className="text-sm sm:text-base font-black italic text-[#facc15] tracking-tight">
                    EM OFERTA
                  </div>
                  <div className="text-[7px] font-bold tracking-widest text-slate-200 mt-0.5">
                    COMPRAR · VENDER · INTERMEDIAR
                  </div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-blue-700/40 border border-sky-400/50 flex items-center justify-center shrink-0">
                  <MapPin className="w-5 h-5 text-[#facc15]" />
                </div>
              </div>

              <div className="p-3.5 space-y-2.5">
                {/* Title Capsule */}
                <div className="rounded-xl bg-[#051230] border-2 border-[#facc15] px-3 py-2 flex items-center gap-2.5 text-white">
                  <div className="w-9 h-9 rounded-full bg-[#0a1f4e] border-2 border-[#facc15] flex items-center justify-center shrink-0">
                    <Handshake className="w-5 h-5 text-white" />
                  </div>
                  <div className="h-7 w-[1.5px] bg-[#facc15] shrink-0" />
                  <div className="text-center flex-1 leading-tight">
                    <div className="text-[11px] sm:text-xs font-black italic uppercase">
                      AUTORIZAÇÃO DE DIVULGAÇÃO
                    </div>
                    <div className="text-[11px] sm:text-xs font-black italic uppercase text-[#facc15]">
                      E INTERMEDIAÇÃO DE VEÍCULO
                    </div>
                  </div>
                </div>

                {/* Intro text */}
                <p className="text-[9.5px] leading-snug text-slate-800">
                  Pelo presente instrumento, o proprietário do veículo abaixo qualificado autoriza a{' '}
                  <strong>{empresaDisplay}</strong> a divulgar e intermediar a venda do referido
                  veículo, nos termos e condições estabelecidos neste documento.
                </p>

                {/* Preview Section 1: Proprietário */}
                <div className="space-y-1.5">
                  <div className="rounded-md bg-[#0a1f4e] text-white px-2.5 py-1 font-extrabold text-[9.5px] flex items-center gap-1.5 uppercase">
                    <User className="w-3 h-3 text-[#facc15]" />
                    DADOS DO PROPRIETÁRIO
                  </div>
                  <div className="grid grid-cols-12 gap-1.5">
                    <div className="col-span-7 flex items-center gap-1">
                      <span className="font-bold shrink-0">Nome:</span>
                      <div className="flex-1 h-5 rounded bg-slate-100 border border-slate-400 px-1.5 flex items-center truncate">
                        {form.proprietarioNome}
                      </div>
                    </div>
                    <div className="col-span-5 flex items-center gap-1">
                      <span className="font-bold shrink-0">CPF/CNPJ:</span>
                      <div className="flex-1 h-5 rounded bg-slate-100 border border-slate-400 px-1.5 flex items-center truncate">
                        {form.proprietarioCpfCnpj}
                      </div>
                    </div>
                    <div className="col-span-6 flex items-center gap-1">
                      <span className="font-bold shrink-0">RG/CNH:</span>
                      <div className="flex-1 h-5 rounded bg-slate-100 border border-slate-400 px-1.5 flex items-center truncate">
                        {form.proprietarioRgCnh}
                      </div>
                    </div>
                    <div className="col-span-6 flex items-center gap-1">
                      <span className="font-bold shrink-0">Telefone:</span>
                      <div className="flex-1 h-5 rounded bg-slate-100 border border-slate-400 px-1.5 flex items-center truncate">
                        {form.proprietarioTelefone}
                      </div>
                    </div>
                    <div className="col-span-12 flex items-center gap-1">
                      <span className="font-bold shrink-0">Endereço:</span>
                      <div className="flex-1 h-5 rounded bg-slate-100 border border-slate-400 px-1.5 flex items-center truncate">
                        {form.proprietarioEndereco}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Preview Section 2: Veículo */}
                <div className="space-y-1.5">
                  <div className="rounded-md bg-[#0a1f4e] text-white px-2.5 py-1 font-extrabold text-[9.5px] flex items-center gap-1.5 uppercase">
                    <Truck className="w-3 h-3 text-[#facc15]" />
                    DADOS DO VEÍCULO
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { l: 'Marca:', v: form.marca },
                      { l: 'Modelo:', v: form.modelo },
                      { l: 'Ano:', v: form.ano },
                      { l: 'Placa:', v: form.placa.toUpperCase() },
                      { l: 'Chassi:', v: form.chassi.toUpperCase() },
                      { l: 'RENAVAM:', v: form.renavam },
                      { l: 'Eixos:', v: form.eixos },
                      { l: 'Implemento:', v: form.implemento },
                      { l: 'Config.:', v: form.configuracao },
                    ].map((f) => (
                      <div key={f.l} className="flex items-center gap-1 min-w-0">
                        <span className="font-bold shrink-0">{f.l}</span>
                        <div className="flex-1 h-5 rounded bg-slate-100 border border-slate-400 px-1.5 flex items-center truncate">
                          {f.v}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="font-bold shrink-0">Acessórios:</span>
                    <div className="flex-1 h-5 rounded bg-slate-100 border border-slate-400 px-1.5 flex items-center truncate">
                      {form.acessorios}
                    </div>
                  </div>
                </div>

                {/* Preview Section 3: Valores */}
                <div className="space-y-1.5">
                  <div className="rounded-md bg-[#0a1f4e] text-white px-2.5 py-1 font-extrabold text-[9.5px] flex items-center gap-1.5 uppercase">
                    <CreditCard className="w-3 h-3 text-[#facc15]" />
                    VALORES
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="font-bold shrink-0">Anunciado:</span>
                      <div className="flex-1 h-5 rounded bg-slate-100 border border-slate-400 px-1.5 flex items-center truncate">
                        R$ {formatMoneyInputDisplay(form.valorAnunciado)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="font-bold shrink-0">Mínimo:</span>
                      <div className="flex-1 h-5 rounded bg-slate-100 border border-slate-400 px-1.5 flex items-center truncate">
                        R$ {formatMoneyInputDisplay(form.valorMinimoAutorizado)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="font-bold shrink-0">Comissão:</span>
                      <div className="flex-1 h-5 rounded bg-slate-100 border border-slate-400 px-1.5 flex items-center truncate">
                        {form.comissaoTexto || 'R$'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Preview Section 4: Condições */}
                <div className="space-y-1.5">
                  <div className="rounded-md bg-[#0a1f4e] text-white px-2.5 py-1 font-extrabold text-[9.5px] flex items-center gap-1.5 uppercase">
                    <Star className="w-3 h-3 text-[#facc15]" />
                    CONDIÇÕES DA AUTORIZAÇÃO
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1 font-bold">
                        <span className="w-3.5 h-3.5 rounded bg-slate-100 border border-slate-500 inline-flex items-center justify-center">
                          {form.exclusividade === 'exclusiva' && <Check className="w-2.5 h-2.5 text-[#051230]" />}
                        </span>
                        Exclusiva
                      </span>
                      <span className="inline-flex items-center gap-1 font-bold">
                        <span className="w-3.5 h-3.5 rounded bg-slate-100 border border-slate-500 inline-flex items-center justify-center">
                          {form.exclusividade === 'nao_exclusiva' && <Check className="w-2.5 h-2.5 text-[#051230]" />}
                        </span>
                        Não Exclusiva
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="font-bold">Prazo:</span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-400 font-semibold">
                        {formatIsoDateToBr(form.prazoAutorizacao) || '__ / __ / ____'}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-bold">Canais:</span>
                    {[
                      { k: 'Site', v: form.canais.site },
                      { k: 'Redes Sociais', v: form.canais.redesSociais },
                      { k: 'WhatsApp', v: form.canais.whatsapp },
                      { k: `Outros${form.canais.outrosTexto ? `: ${form.canais.outrosTexto}` : ''}`, v: form.canais.outros },
                    ].map((c) => (
                      <span key={c.k} className="inline-flex items-center gap-1 font-semibold">
                        <span className="w-3.5 h-3.5 rounded bg-slate-100 border border-slate-500 inline-flex items-center justify-center">
                          {c.v && <Check className="w-2.5 h-2.5 text-[#051230]" />}
                        </span>
                        {c.k}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Preview Section 5: Declarações */}
                <div className="space-y-1">
                  <div className="rounded-md bg-[#0a1f4e] text-white px-2.5 py-1 font-extrabold text-[9.5px] flex items-center gap-1.5 uppercase">
                    <Info className="w-3 h-3 text-[#facc15]" />
                    DECLARAÇÕES
                  </div>
                  <p className="text-[9px] leading-snug text-slate-700">
                    O proprietário declara ser o legítimo dono do veículo, autorizando sua divulgação e intermediação, ciente de que a <strong>{empresaDisplay}</strong> atuará como intermediadora, sem assumir a posse do bem.{' '}
                    {form.pendenciasConhecidas.trim()
                      ? `Pendências informadas: ${form.pendenciasConhecidas.trim()}.`
                      : 'Declara ainda estar ciente de eventuais pendências, multas, débitos ou restrições que possam existir sobre o veículo.'}
                  </p>
                </div>

                {/* Preview Section 6: Assinaturas */}
                <div className="space-y-1.5">
                  <div className="rounded-md bg-[#0a1f4e] text-white px-2.5 py-1 font-extrabold text-[9.5px] flex items-center gap-1.5 uppercase">
                    <FileSignature className="w-3 h-3 text-[#facc15]" />
                    ASSINATURAS
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg border border-slate-400 p-2 text-center space-y-1">
                      <div className="h-4 border-b border-slate-500" />
                      <div className="font-bold text-[8.5px]">Assinatura do Proprietário</div>
                      <div className="text-[8px] text-slate-600 truncate">
                        Nome: {form.proprietarioNome || '________________'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-400 p-2 text-center space-y-1">
                      <div className="h-4 border-b border-slate-500" />
                      <div className="font-bold text-[8.5px]">Assinatura da Empresa / Intermediadora</div>
                      <div className="text-[8.5px] font-black text-[#051230] truncate">
                        {empresaDisplay}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[9px] font-bold pt-0.5">
                    <span>Local: {form.localAssinatura || '______________________'}</span>
                    <span>Data: {formatIsoDateToBr(form.dataAssinatura) || '____ / ____ / ______'}</span>
                  </div>
                </div>
              </div>

              {/* Bottom Footer Preview */}
              <div className="bg-[#051230] border-t-4 border-[#facc15] px-4 py-2 text-white flex items-center justify-between">
                <div className="text-xs font-black italic uppercase">
                  SEU VEÍCULO EM <span className="text-[#facc15]">BOAS MÃOS!</span>
                </div>
                <div className="text-right leading-none font-black italic text-[10px]">
                  <div>CAMINHÕES</div>
                  <div className="text-[#facc15]">EM OFERTA</div>
                </div>
              </div>
            </div>
          </div>

          {/* Sticky Footer Actions */}
          <div className="lg:col-span-12 pt-3 border-t border-slate-200 dark:border-blue-500/20 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Minuta documental configurável (gerada localmente sem custo de API). Revisão jurídica recomendada antes de uso definitivo em operações comerciais.
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-200 dark:border-blue-500/25 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="submit"
                disabled={isGenerating}
                data-testid="intermediation-auth-download-btn"
                className="px-5 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Gerando PDF...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>Baixar Autorização (PDF)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
