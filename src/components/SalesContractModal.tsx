import React, { useEffect, useMemo, useState } from 'react';
import {
  FileSignature,
  Download,
  Save,
  FolderOpen,
  Trash2,
  X,
  Truck,
  User,
  Scale,
  AlertCircle,
  CheckCircle2,
  Plus,
} from 'lucide-react';
import { TruckItem } from '../types';
import { formatCurrencyBRL, formatDateBR } from '../utils/bankValuation';
import { formatBrazilianDocument } from '../utils/salesReceipt';
import {
  CONTRACT_LIEN_STATUS_OPTIONS,
  CONTRACT_PAYMENT_MODES,
  CONTRACT_WARRANTY_OPTIONS,
  SalesContractData,
  computeContractPaymentBreakdown,
  createDefaultSalesContractFromTruck,
  deleteSavedContract,
  loadSavedContracts,
  saveContractLocally,
  validateSalesContract,
} from '../utils/salesContract';
import { generateSalesContractPdf } from '../utils/pdfDocuments';
import {
  applyFillDataToSalesContract,
  type DocumentFillRequest,
} from '../utils/documentFillRequest';
import { finalizeDocumentFillRequestApi } from '../services/documentFillService';
import { DocumentWhatsappFillPanel } from './DocumentWhatsappFillPanel';

interface SalesContractModalProps {
  truck: TruckItem;
  availableTrucks?: TruckItem[];
  onSelectTruck?: (truckId: string) => void;
  initialFillRequest?: DocumentFillRequest | null;
  onFillRequestFinalized?: (requestId: string) => void;
  siteSettings?: { phone: string; email: string };
  defaultSellerName?: string;
  onClose: () => void;
  onSavedLocally?: (contract: SalesContractData) => void;
  onSuccess?: (filename: string) => void;
  onError?: (message: string) => void;
}

export const SalesContractModal: React.FC<SalesContractModalProps> = ({
  truck,
  availableTrucks,
  onSelectTruck,
  initialFillRequest,
  onFillRequestFinalized,
  siteSettings,
  defaultSellerName,
  onClose,
  onSavedLocally,
  onSuccess,
  onError,
}) => {
  const [savedContracts, setSavedContracts] = useState<SalesContractData[]>(() =>
    loadSavedContracts()
  );
  const [activeTab, setActiveTab] = useState<'editor' | 'saved'>('editor');
  const [activeFillRequestId, setActiveFillRequestId] = useState<string | null>(
    initialFillRequest?.id || null
  );
  const [appliedClientLabel, setAppliedClientLabel] = useState<string | null>(
    initialFillRequest?.submittedData?.nomeCompleto || null
  );
  const [form, setForm] = useState<SalesContractData>(() => {
    const base = createDefaultSalesContractFromTruck(truck, {
      sellerName: defaultSellerName,
      sequence: loadSavedContracts().length + 1,
    });
    return initialFillRequest?.submittedData
      ? applyFillDataToSalesContract(base, initialFillRequest.submittedData)
      : base;
  });
  const [isGenerating, setIsGenerating] = useState(false);
  const [busySavedId, setBusySavedId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [localSavedFeedback, setLocalSavedFeedback] = useState(false);

  useEffect(() => {
    const existing = loadSavedContracts();
    setSavedContracts(existing);
    const base = createDefaultSalesContractFromTruck(truck, {
      sellerName: defaultSellerName,
      sequence: existing.length + 1,
    });
    if (
      initialFillRequest?.submittedData &&
      initialFillRequest.anuncioId === truck.id
    ) {
      setForm(applyFillDataToSalesContract(base, initialFillRequest.submittedData));
      setActiveFillRequestId(initialFillRequest.id);
      setAppliedClientLabel(initialFillRequest.submittedData.nomeCompleto);
    } else {
      setForm(base);
      setActiveFillRequestId(null);
      setAppliedClientLabel(null);
    }
    setFormError(null);
    setLocalSavedFeedback(false);
  }, [truck.id, defaultSellerName, initialFillRequest?.id]);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const breakdown = useMemo(
    () =>
      computeContractPaymentBreakdown(form.valorTotal, form.valorEntrada, form.numeroParcelas),
    [form.valorTotal, form.valorEntrada, form.numeroParcelas]
  );

  const updateField = <K extends keyof SalesContractData>(key: K, value: SalesContractData[K]) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'modalidadePagamento' && value === 'À Vista (PIX / Transferência Bancária)') {
        next.valorEntrada = prev.valorTotal;
        next.numeroParcelas = 1;
      }
      if (key === 'valorTotal' && prev.modalidadePagamento === 'À Vista (PIX / Transferência Bancária)') {
        next.valorEntrada = Number(value) || 0;
      }
      return next;
    });
    if (formError) setFormError(null);
    if (localSavedFeedback) setLocalSavedFeedback(false);
  };

  const buildNormalizedContract = (): SalesContractData => ({
    ...form,
    vendedorDocumento: formatBrazilianDocument(form.vendedorDocumento),
    compradorDocumento: formatBrazilianDocument(form.compradorDocumento),
    placa: form.placa.trim().toUpperCase(),
    chassi: form.chassi.trim().toUpperCase(),
  });

  const handleSaveDraftLocally = () => {
    const validation = validateSalesContract(form);
    if (!validation.ok) {
      setFormError(validation.error);
      return;
    }
    const normalized = buildNormalizedContract();
    const updated = saveContractLocally(normalized);
    setSavedContracts(updated);
    setForm(normalized);
    setLocalSavedFeedback(true);
    onSavedLocally?.(normalized);
  };

  const handleGenerateAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateSalesContract(form);
    if (!validation.ok) {
      setFormError(validation.error);
      return;
    }

    setIsGenerating(true);
    setFormError(null);
    try {
      const normalized = buildNormalizedContract();
      const updated = saveContractLocally(normalized);
      setSavedContracts(updated);
      const filename = await generateSalesContractPdf(normalized, siteSettings);
      if (activeFillRequestId) {
        void finalizeDocumentFillRequestApi(activeFillRequestId);
        onFillRequestFinalized?.(activeFillRequestId);
      }
      onSuccess?.(filename);
      onClose();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível gerar o Contrato de Compra e Venda em PDF.';
      setFormError(msg);
      onError?.(msg);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleReDownloadSaved = async (saved: SalesContractData) => {
    setBusySavedId(saved.id);
    try {
      const filename = await generateSalesContractPdf(saved, siteSettings);
      onSuccess?.(filename);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao baixar contrato salvo.';
      onError?.(msg);
    } finally {
      setBusySavedId(null);
    }
  };

  const handleDeleteSaved = (id: string) => {
    const updated = deleteSavedContract(id);
    setSavedContracts(updated);
  };

  const handleNewContract = () => {
    setForm(
      createDefaultSalesContractFromTruck(truck, {
        sellerName: defaultSellerName,
        sequence: savedContracts.length + 1,
      })
    );
    setActiveTab('editor');
    setFormError(null);
    setLocalSavedFeedback(false);
  };

  const thumbUrl = truck.imagens?.[0]?.image_url;
  const inputCls =
    'w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-lg px-3 py-2 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2]';
  const labelCls = 'block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sales-contract-modal-title"
      data-testid="sales-contract-modal"
    >
      <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#071127] text-white border-b border-blue-500/25 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/35 text-amber-400 flex items-center justify-center shrink-0">
              <FileSignature className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="sales-contract-modal-title" className="text-sm sm:text-base font-black truncate">
                Contrato de Compra e Venda — Veículos Pesados (PDF)
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                Padrão formal com 7 cláusulas (Código Civil, CTB/ATPV-e, ANTT) · {form.numeroContrato}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div
              role="tablist"
              aria-label="Modo do gerador de contrato"
              className="flex items-center bg-[#040a18] p-1 rounded-xl border border-blue-500/25"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'editor'}
                onClick={() => setActiveTab('editor')}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                  activeTab === 'editor'
                    ? 'bg-[#1877f2] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Preencher Contrato
              </button>
              <button
                type="button"
                role="tab"
                data-testid="saved-contracts-tab"
                aria-selected={activeTab === 'saved'}
                onClick={() => setActiveTab('saved')}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold flex items-center gap-1 transition cursor-pointer ${
                  activeTab === 'saved'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Salvos ({savedContracts.length})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar gerador de contrato"
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {activeTab === 'saved' ? (
          <div className="p-5 overflow-y-auto flex-1 space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Contratos Salvos Localmente no Navegador
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Seus contratos ficam salvos apenas neste dispositivo para editar ou baixar o PDF novamente quando precisar.
                </p>
              </div>
              <button
                type="button"
                onClick={handleNewContract}
                className="px-3.5 py-2 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition"
              >
                <Plus className="w-3.5 h-3.5" /> Novo Contrato
              </button>
            </div>

            {savedContracts.length === 0 ? (
              <div className="p-10 rounded-2xl border border-dashed border-slate-300 dark:border-blue-500/25 text-center space-y-2">
                <FolderOpen className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Nenhum contrato salvo localmente ainda.
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Preencha um contrato e clique em <strong>Salvar Localmente</strong> ou <strong>Salvar e Baixar PDF</strong>.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5" data-testid="saved-contracts-list">
                {savedContracts.map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-black px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30">
                          {item.numeroContrato}
                        </span>
                        <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                          {item.marca} {item.modelo} ({item.anoFabricacao}/{item.anoModelo})
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                        {formatCurrencyBRL(item.valorTotal)} · {item.modalidadePagamento} ·{' '}
                        {formatDateBR(item.dataContrato)}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                        Vendedor: {item.vendedorNome || 'Em branco'} · Comprador:{' '}
                        {item.compradorNome || 'Em branco'}
                        {item.placa ? ` · Placa ${item.placa}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setForm(item);
                          setActiveTab('editor');
                          setLocalSavedFeedback(false);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-[11px] font-bold cursor-pointer transition"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        disabled={busySavedId === item.id}
                        onClick={() => handleReDownloadSaved(item)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{busySavedId === item.id ? 'Gerando...' : 'PDF'}</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Excluir contrato ${item.numeroContrato}`}
                        onClick={() => handleDeleteSaved(item.id)}
                        className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10 cursor-pointer transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleGenerateAndSave} className="flex flex-col flex-1 min-h-0">
            <div className="p-5 overflow-y-auto space-y-5 flex-1">
              {/* Listing Banner + Financial Breakdown */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 p-3.5 rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20">
                {thumbUrl && (
                  <img
                    src={thumbUrl}
                    alt={truck.titulo}
                    className="w-24 h-16 rounded-lg object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                    {truck.titulo}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {truck.ano_fabricacao}/{truck.ano_modelo} ·{' '}
                    {truck.quilometragem > 0
                      ? `${truck.quilometragem.toLocaleString('pt-BR')} km`
                      : 'Zero km'}{' '}
                    · {truck.tracao || 'N/I'} · {truck.cidade}/{truck.estado}
                  </div>
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-bold mt-1">
                    Total: {formatCurrencyBRL(breakdown.valorTotal)} ({breakdown.valorTotalExtenso})
                    {breakdown.saldoRestante > 0 && (
                      <span className="text-amber-600 dark:text-amber-300">
                        {' '}
                        · Saldo: {breakdown.numeroParcelas}x {formatCurrencyBRL(breakdown.valorParcela)}
                      </span>
                    )}
                  </div>
                </div>
                {availableTrucks && availableTrucks.length > 1 && onSelectTruck && (
                  <div className="sm:w-56 shrink-0">
                    <label htmlFor="contract-switch-truck" className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                      Trocar anúncio puxado
                    </label>
                    <select
                      id="contract-switch-truck"
                      value={truck.id}
                      onChange={(e) => onSelectTruck(e.target.value)}
                      className={inputCls}
                    >
                      {availableTrucks.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.marca} {t.modelo} ({t.ano_fabricacao}/{t.ano_modelo})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {appliedClientLabel && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-emerald-800 dark:text-emerald-300 text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Dados recebidos via WhatsApp de <strong>{appliedClientLabel}</strong> foram preenchidos automaticamente abaixo. Confira e clique em <strong>Salvar e Baixar PDF</strong> para gerar a versão final.
                  </span>
                </div>
              )}

              <DocumentWhatsappFillPanel
                variant="modal"
                truck={truck}
                lockedDocumentType="contrato"
                sellerName={form.vendedorNome || defaultSellerName}
                sellerWhatsapp={form.vendedorTelefone || siteSettings?.phone}
                onApplyReceivedRequest={(req) => {
                  if (!req.submittedData) return;
                  setForm((prev) => applyFillDataToSalesContract(prev, req.submittedData!));
                  setActiveFillRequestId(req.id);
                  setAppliedClientLabel(req.submittedData.nomeCompleto);
                }}
              />

              {formError && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-300 text-xs font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {localSavedFeedback && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Contrato {form.numeroContrato} salvo localmente na aba Salvos ({savedContracts.length}).
                  </span>
                </div>
              )}

              {/* Section 1: Veículo Pesado */}
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-sky-300">
                  <Truck className="w-3.5 h-3.5" /> 1. Objeto — Veículo Pesado (Preenchido do Anúncio)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="contract-marca" className={labelCls}>
                      Marca
                    </label>
                    <input
                      id="contract-marca"
                      type="text"
                      value={form.marca}
                      onChange={(e) => updateField('marca', e.target.value)}
                      className={inputCls}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="contract-modelo" className={labelCls}>
                      Modelo
                    </label>
                    <input
                      id="contract-modelo"
                      type="text"
                      value={form.modelo}
                      onChange={(e) => updateField('modelo', e.target.value)}
                      className={inputCls}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="contract-motor" className={labelCls}>
                      Motor / Potência
                    </label>
                    <input
                      id="contract-motor"
                      type="text"
                      placeholder="Ex: 510 cv Euro 5"
                      value={form.motorPotencia}
                      onChange={(e) => updateField('motorPotencia', e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="contract-placa" className={labelCls}>
                      Placa
                    </label>
                    <input
                      id="contract-placa"
                      type="text"
                      placeholder="Ex: RHJ4E82"
                      value={form.placa}
                      onChange={(e) => updateField('placa', e.target.value.toUpperCase())}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="contract-renavam" className={labelCls}>
                      RENAVAM
                    </label>
                    <input
                      id="contract-renavam"
                      type="text"
                      placeholder="Ex: 01248596321"
                      value={form.renavam}
                      onChange={(e) => updateField('renavam', e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="contract-chassi" className={labelCls}>
                      Chassi
                    </label>
                    <input
                      id="contract-chassi"
                      type="text"
                      placeholder="Ex: 9BM963424LB189402"
                      value={form.chassi}
                      onChange={(e) => updateField('chassi', e.target.value.toUpperCase())}
                      className={inputCls}
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="contract-acessorios" className={labelCls}>
                    Implementos, Equipamentos e Acessórios Inclusos
                  </label>
                  <input
                    id="contract-acessorios"
                    type="text"
                    value={form.acessoriosInclusos}
                    onChange={(e) => updateField('acessoriosInclusos', e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>

              {/* Section 2: Partes */}
              <div className="space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-1">
                  <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-sky-300">
                    <User className="w-3.5 h-3.5" /> 2. Qualificação das Partes
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Campos vazios saem prontos para preenchimento manual no PDF
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Vendedor */}
                  <div className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 space-y-2.5">
                    <div className="text-[11px] font-black uppercase text-slate-800 dark:text-white">
                      Vendedor (Outorgante)
                    </div>
                    <div>
                      <label htmlFor="contract-vendedor-nome" className={labelCls}>
                        Nome / Razão Social
                      </label>
                      <input
                        id="contract-vendedor-nome"
                        type="text"
                        placeholder="Nome do vendedor ou revenda"
                        value={form.vendedorNome}
                        onChange={(e) => updateField('vendedorNome', e.target.value)}
                        className={inputCls}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="contract-vendedor-doc" className={labelCls}>
                          CPF ou CNPJ
                        </label>
                        <input
                          id="contract-vendedor-doc"
                          type="text"
                          placeholder="00.000.000/0001-00"
                          value={form.vendedorDocumento}
                          onChange={(e) => updateField('vendedorDocumento', e.target.value)}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label htmlFor="contract-vendedor-rg" className={labelCls}>
                          RG / Inscrição Estadual
                        </label>
                        <input
                          id="contract-vendedor-rg"
                          type="text"
                          placeholder="Opcional"
                          value={form.vendedorRgIe}
                          onChange={(e) => updateField('vendedorRgIe', e.target.value)}
                          className={inputCls}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="contract-vendedor-tel" className={labelCls}>
                          Telefone / WhatsApp
                        </label>
                        <input
                          id="contract-vendedor-tel"
                          type="text"
                          value={form.vendedorTelefone}
                          onChange={(e) => updateField('vendedorTelefone', e.target.value)}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label htmlFor="contract-vendedor-end" className={labelCls}>
                          Endereço / Cidade-UF
                        </label>
                        <input
                          id="contract-vendedor-end"
                          type="text"
                          value={form.vendedorEndereco}
                          onChange={(e) => updateField('vendedorEndereco', e.target.value)}
                          className={inputCls}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Comprador */}
                  <div className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 space-y-2.5">
                    <div className="text-[11px] font-black uppercase text-slate-800 dark:text-white">
                      Comprador (Outorgado)
                    </div>
                    <div>
                      <label htmlFor="contract-comprador-nome" className={labelCls}>
                        Nome / Razão Social
                      </label>
                      <input
                        id="contract-comprador-nome"
                        type="text"
                        placeholder="Nome do comprador ou transportadora"
                        value={form.compradorNome}
                        onChange={(e) => updateField('compradorNome', e.target.value)}
                        className={inputCls}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="contract-comprador-doc" className={labelCls}>
                          CPF ou CNPJ
                        </label>
                        <input
                          id="contract-comprador-doc"
                          type="text"
                          placeholder="000.000.000-00"
                          value={form.compradorDocumento}
                          onChange={(e) => updateField('compradorDocumento', e.target.value)}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label htmlFor="contract-comprador-rg" className={labelCls}>
                          RG / Inscrição Estadual
                        </label>
                        <input
                          id="contract-comprador-rg"
                          type="text"
                          placeholder="Opcional"
                          value={form.compradorRgIe}
                          onChange={(e) => updateField('compradorRgIe', e.target.value)}
                          className={inputCls}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="contract-comprador-tel" className={labelCls}>
                          Telefone / WhatsApp
                        </label>
                        <input
                          id="contract-comprador-tel"
                          type="text"
                          placeholder="(00) 00000-0000"
                          value={form.compradorTelefone}
                          onChange={(e) => updateField('compradorTelefone', e.target.value)}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label htmlFor="contract-comprador-end" className={labelCls}>
                          Endereço / Cidade-UF
                        </label>
                        <input
                          id="contract-comprador-end"
                          type="text"
                          placeholder="Rua, nº, cidade/UF"
                          value={form.compradorEndereco}
                          onChange={(e) => updateField('compradorEndereco', e.target.value)}
                          className={inputCls}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 3: Pagamento, Cláusulas Legais & Foro */}
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-sky-300">
                  <Scale className="w-3.5 h-3.5" /> 3. Condições Financeiras, Garantia, Gravames &amp; Foro
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="contract-valor-total" className={labelCls}>
                      Valor Total (R$)
                    </label>
                    <input
                      id="contract-valor-total"
                      type="number"
                      min={1}
                      step="0.01"
                      value={form.valorTotal}
                      onChange={(e) => updateField('valorTotal', Number(e.target.value))}
                      className={inputCls}
                      required
                    />
                  </div>
                  <div className="sm:col-span-1 lg:col-span-2">
                    <label htmlFor="contract-modalidade" className={labelCls}>
                      Modalidade de Pagamento
                    </label>
                    <select
                      id="contract-modalidade"
                      value={form.modalidadePagamento}
                      onChange={(e) =>
                        updateField(
                          'modalidadePagamento',
                          e.target.value as SalesContractData['modalidadePagamento']
                        )
                      }
                      className={inputCls}
                    >
                      {CONTRACT_PAYMENT_MODES.map((mode) => (
                        <option key={mode} value={mode}>
                          {mode}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="contract-data" className={labelCls}>
                      Data do Contrato
                    </label>
                    <input
                      id="contract-data"
                      type="date"
                      value={form.dataContrato}
                      onChange={(e) => updateField('dataContrato', e.target.value)}
                      className={inputCls}
                      required
                    />
                  </div>
                </div>

                {form.modalidadePagamento !== 'À Vista (PIX / Transferência Bancária)' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-amber-500/5 border border-amber-500/25">
                    <div>
                      <label htmlFor="contract-entrada" className={labelCls}>
                        Valor de Entrada / Sinal (R$)
                      </label>
                      <input
                        id="contract-entrada"
                        type="number"
                        min={0}
                        max={form.valorTotal}
                        step="0.01"
                        value={form.valorEntrada}
                        onChange={(e) => updateField('valorEntrada', Number(e.target.value))}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label htmlFor="contract-parcelas" className={labelCls}>
                        Nº de Parcelas do Saldo
                      </label>
                      <input
                        id="contract-parcelas"
                        type="number"
                        min={1}
                        max={120}
                        value={form.numeroParcelas}
                        onChange={(e) => updateField('numeroParcelas', Number(e.target.value))}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label htmlFor="contract-vencimento" className={labelCls}>
                        Dia de Vencimento Mensal
                      </label>
                      <input
                        id="contract-vencimento"
                        type="number"
                        min={1}
                        max={31}
                        value={form.diaVencimento}
                        onChange={(e) => updateField('diaVencimento', Number(e.target.value))}
                        className={inputCls}
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="contract-gravames" className={labelCls}>
                      Situação de Ônus e Gravames
                    </label>
                    <select
                      id="contract-gravames"
                      value={form.situacaoGravames}
                      onChange={(e) =>
                        updateField(
                          'situacaoGravames',
                          e.target.value as SalesContractData['situacaoGravames']
                        )
                      }
                      className={inputCls}
                    >
                      {CONTRACT_LIEN_STATUS_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="contract-garantia" className={labelCls}>
                      Regime de Vistoria e Garantia
                    </label>
                    <select
                      id="contract-garantia"
                      value={form.regimeGarantia}
                      onChange={(e) =>
                        updateField(
                          'regimeGarantia',
                          e.target.value as SalesContractData['regimeGarantia']
                        )
                      }
                      className={inputCls}
                    >
                      {CONTRACT_WARRANTY_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="contract-entrega-data" className={labelCls}>
                      Data de Entrega
                    </label>
                    <input
                      id="contract-entrega-data"
                      type="date"
                      value={form.dataEntrega}
                      onChange={(e) => updateField('dataEntrega', e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="contract-prazo-atpv" className={labelCls}>
                      Prazo Transferência (dias)
                    </label>
                    <input
                      id="contract-prazo-atpv"
                      type="number"
                      min={1}
                      max={90}
                      value={form.prazoTransferenciaDias}
                      onChange={(e) => updateField('prazoTransferenciaDias', Number(e.target.value))}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="contract-multa" className={labelCls}>
                      Multa Rescisória (%)
                    </label>
                    <input
                      id="contract-multa"
                      type="number"
                      min={0}
                      max={50}
                      value={form.multaRescisoriaPercent}
                      onChange={(e) => updateField('multaRescisoriaPercent', Number(e.target.value))}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="contract-foro" className={labelCls}>
                      Foro / Comarca Eleita
                    </label>
                    <input
                      id="contract-foro"
                      type="text"
                      value={form.foroComarca}
                      onChange={(e) => updateField('foroComarca', e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="contract-banco" className={labelCls}>
                      Chave PIX / Dados Bancários do Vendedor (opcional)
                    </label>
                    <input
                      id="contract-banco"
                      type="text"
                      placeholder="Ex: PIX CNPJ 00.000.000/0001-00 — Banco do Vendedor"
                      value={form.dadosBancariosVendedor}
                      onChange={(e) => updateField('dadosBancariosVendedor', e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="contract-permuta" className={labelCls}>
                      Veículo na Troca / Permuta (opcional)
                    </label>
                    <input
                      id="contract-permuta"
                      type="text"
                      placeholder="Ex: Volvo FH 460 2017 placa XXX-0000 avaliado em R$ 280.000"
                      value={form.descricaoPermuta}
                      onChange={(e) => updateField('descricaoPermuta', e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="contract-clausulas" className={labelCls}>
                    Cláusulas Complementares Personalizadas (opcional)
                  </label>
                  <textarea
                    id="contract-clausulas"
                    rows={2}
                    placeholder="Ex: Veículo será entregue com revisão de óleo/filtros e 6 pneus novos na tração..."
                    value={form.clausulasAdicionais}
                    onChange={(e) => updateField('clausulasAdicionais', e.target.value)}
                    className={inputCls}
                  />
                </div>

                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-[11px] text-amber-900 dark:text-amber-100 leading-relaxed">
                  <strong>Aviso importante:</strong> esta minuta é um modelo auxiliar preenchido sob responsabilidade exclusiva de comprador e vendedor. A plataforma Caminhões à Venda atua apenas na divulgação de anúncios, não é parte da compra e venda, não recebe pagamentos nem atesta titularidade, estado mecânico ou quitação do bem. Recomenda-se revisão jurídica independente quando aplicável.
                </div>
              </div>
            </div>

            {/* Sticky Footer */}
            <div className="px-5 py-3.5 bg-slate-50 dark:bg-[#071127] border-t border-slate-200 dark:border-blue-500/25 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
              <button
                type="button"
                data-testid="save-contract-local-btn"
                onClick={handleSaveDraftLocally}
                className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition"
              >
                <Save className="w-3.5 h-3.5 text-amber-500" />
                <span>Salvar Localmente</span>
              </button>

              <div className="flex items-center gap-2.5 ml-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isGenerating}
                  data-testid="download-sales-contract-btn"
                  className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 text-xs font-black flex items-center gap-2 shadow-md cursor-pointer transition"
                >
                  <Download className="w-4 h-4" />
                  <span>{isGenerating ? 'Gerando Contrato...' : 'Salvar e Baixar Contrato PDF'}</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
