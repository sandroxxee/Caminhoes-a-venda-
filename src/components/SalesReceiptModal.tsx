import React, { useEffect, useState } from 'react';
import { FileCheck2, Download, X, User, Truck, CreditCard, AlertCircle } from 'lucide-react';
import { TruckItem } from '../types';
import { formatCurrencyBRL, numeroParaExtensoBRL } from '../utils/bankValuation';
import {
  PAYMENT_METHOD_OPTIONS,
  SETTLEMENT_TYPE_OPTIONS,
  SalesReceiptData,
  createDefaultSalesReceiptFromTruck,
  formatBrazilianDocument,
  validateSalesReceipt,
} from '../utils/salesReceipt';
import { generateSalesReceiptPdf } from '../utils/pdfDocuments';
import {
  applyFillDataToSalesReceipt,
  type DocumentFillRequest,
} from '../utils/documentFillRequest';
import { finalizeDocumentFillRequestApi } from '../services/documentFillService';
import { DocumentWhatsappFillPanel } from './DocumentWhatsappFillPanel';

interface SalesReceiptModalProps {
  truck: TruckItem;
  availableTrucks?: TruckItem[];
  onSelectTruck?: (truckId: string) => void;
  initialFillRequest?: DocumentFillRequest | null;
  onFillRequestFinalized?: (requestId: string) => void;
  siteSettings?: { phone: string; email: string };
  defaultSellerName?: string;
  onClose: () => void;
  onSuccess?: (filename: string) => void;
  onError?: (message: string) => void;
}

export const SalesReceiptModal: React.FC<SalesReceiptModalProps> = ({
  truck,
  availableTrucks,
  onSelectTruck,
  initialFillRequest,
  onFillRequestFinalized,
  siteSettings,
  defaultSellerName,
  onClose,
  onSuccess,
  onError,
}) => {
  const [activeFillRequestId, setActiveFillRequestId] = useState<string | null>(
    initialFillRequest?.id || null
  );
  const [appliedClientLabel, setAppliedClientLabel] = useState<string | null>(
    initialFillRequest?.submittedData?.nomeCompleto || null
  );
  const [form, setForm] = useState<SalesReceiptData>(() => {
    const base = createDefaultSalesReceiptFromTruck(truck, { sellerName: defaultSellerName });
    return initialFillRequest?.submittedData
      ? applyFillDataToSalesReceipt(base, initialFillRequest.submittedData)
      : base;
  });
  const [isGenerating, setIsGenerating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const base = createDefaultSalesReceiptFromTruck(truck, { sellerName: defaultSellerName });
    if (initialFillRequest?.submittedData && initialFillRequest.anuncioId === truck.id) {
      setForm(applyFillDataToSalesReceipt(base, initialFillRequest.submittedData));
      setActiveFillRequestId(initialFillRequest.id);
      setAppliedClientLabel(initialFillRequest.submittedData.nomeCompleto);
    } else {
      setForm(base);
      setActiveFillRequestId(null);
      setAppliedClientLabel(null);
    }
    setFormError(null);
  }, [truck.id, defaultSellerName, initialFillRequest?.id]);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const updateField = <K extends keyof SalesReceiptData>(key: K, value: SalesReceiptData[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (formError) setFormError(null);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateSalesReceipt(form);
    if (!validation.ok) {
      setFormError(validation.error);
      return;
    }

    setIsGenerating(true);
    setFormError(null);
    try {
      const normalized: SalesReceiptData = {
        ...form,
        vendedorDocumento: formatBrazilianDocument(form.vendedorDocumento),
        compradorDocumento: formatBrazilianDocument(form.compradorDocumento),
        placa: form.placa.trim().toUpperCase(),
        chassi: form.chassi.trim().toUpperCase(),
      };
      const filename = await generateSalesReceiptPdf(normalized, siteSettings);
      if (activeFillRequestId) {
        void finalizeDocumentFillRequestApi(activeFillRequestId);
        onFillRequestFinalized?.(activeFillRequestId);
      }
      onSuccess?.(filename);
      onClose();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Não foi possível gerar o Recibo de Compra e Venda.';
      setFormError(msg);
      onError?.(msg);
    } finally {
      setIsGenerating(false);
    }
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
      aria-labelledby="sales-receipt-modal-title"
      data-testid="sales-receipt-modal"
    >
      <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#071127] text-white border-b border-blue-500/25 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-400 flex items-center justify-center shrink-0">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="sales-receipt-modal-title" className="text-sm sm:text-base font-black truncate">
                Recibo de Compra e Venda (PDF)
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                Modelo A4 preenchido com os dados do anúncio · Recibo {form.numeroRecibo}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar gerador de recibo"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form onSubmit={handleGenerate} className="flex flex-col flex-1 min-h-0">
          <div className="p-5 overflow-y-auto space-y-5 flex-1">
            {/* Selected Listing Summary */}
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
                  · {truck.cidade}/{truck.estado}
                </div>
                <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-bold mt-1">
                  {formatCurrencyBRL(form.valorNegociado)} — ({numeroParaExtensoBRL(form.valorNegociado)})
                </div>
              </div>
              {availableTrucks && availableTrucks.length > 1 && onSelectTruck && (
                <div className="sm:w-52 shrink-0">
                  <label htmlFor="receipt-switch-truck" className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                    Trocar anúncio puxado
                  </label>
                  <select
                    id="receipt-switch-truck"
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
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-emerald-800 dark:text-emerald-300 text-xs font-bold">
                Dados recebidos via WhatsApp de <strong>{appliedClientLabel}</strong> aplicados no recibo. Revise e gere o PDF final.
              </div>
            )}

            <DocumentWhatsappFillPanel
              variant="modal"
              truck={truck}
              lockedDocumentType="recibo"
              sellerName={form.vendedorNome || defaultSellerName}
              sellerWhatsapp={form.vendedorTelefone || siteSettings?.phone}
              onApplyReceivedRequest={(req) => {
                if (!req.submittedData) return;
                setForm((prev) => applyFillDataToSalesReceipt(prev, req.submittedData!));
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

            {/* Section 1: Dados do Veículo */}
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-sky-300">
                <Truck className="w-3.5 h-3.5" /> 1. Dados do Veículo (Preenchidos do Anúncio)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="receipt-marca" className={labelCls}>
                    Marca
                  </label>
                  <input
                    id="receipt-marca"
                    type="text"
                    value={form.marca}
                    onChange={(e) => updateField('marca', e.target.value)}
                    className={inputCls}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="receipt-modelo" className={labelCls}>
                    Modelo
                  </label>
                  <input
                    id="receipt-modelo"
                    type="text"
                    value={form.modelo}
                    onChange={(e) => updateField('modelo', e.target.value)}
                    className={inputCls}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="receipt-valor" className={labelCls}>
                    Valor Negociado (R$)
                  </label>
                  <input
                    id="receipt-valor"
                    type="number"
                    min={1}
                    step="0.01"
                    value={form.valorNegociado}
                    onChange={(e) => updateField('valorNegociado', Number(e.target.value))}
                    className={inputCls}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="receipt-placa" className={labelCls}>
                    Placa (opcional)
                  </label>
                  <input
                    id="receipt-placa"
                    type="text"
                    placeholder="Ex: ABC1D23 (ou deixe em branco)"
                    value={form.placa}
                    onChange={(e) => updateField('placa', e.target.value.toUpperCase())}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="receipt-renavam" className={labelCls}>
                    RENAVAM (opcional)
                  </label>
                  <input
                    id="receipt-renavam"
                    type="text"
                    placeholder="Ex: 01234567890"
                    value={form.renavam}
                    onChange={(e) => updateField('renavam', e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="receipt-chassi" className={labelCls}>
                    Chassi (opcional)
                  </label>
                  <input
                    id="receipt-chassi"
                    type="text"
                    placeholder="Ex: 9BM963424LB189402"
                    value={form.chassi}
                    onChange={(e) => updateField('chassi', e.target.value.toUpperCase())}
                    className={inputCls}
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Vendedor & Comprador */}
            <div className="space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-1">
                <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-sky-300">
                  <User className="w-3.5 h-3.5" /> 2. Vendedor &amp; Comprador
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Campos em branco saem com linha para preenchimento manual no PDF
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Vendedor */}
                <div className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 space-y-2.5">
                  <div className="text-[11px] font-black uppercase text-slate-800 dark:text-white">
                    Vendedor (Outorgante)
                  </div>
                  <div>
                    <label htmlFor="receipt-vendedor-nome" className={labelCls}>
                      Nome Completo / Razão Social
                    </label>
                    <input
                      id="receipt-vendedor-nome"
                      type="text"
                      placeholder="Nome do vendedor ou revenda"
                      value={form.vendedorNome}
                      onChange={(e) => updateField('vendedorNome', e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="receipt-vendedor-doc" className={labelCls}>
                        CPF ou CNPJ
                      </label>
                      <input
                        id="receipt-vendedor-doc"
                        type="text"
                        placeholder="000.000.000-00"
                        value={form.vendedorDocumento}
                        onChange={(e) => updateField('vendedorDocumento', e.target.value)}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label htmlFor="receipt-vendedor-tel" className={labelCls}>
                        Telefone / WhatsApp
                      </label>
                      <input
                        id="receipt-vendedor-tel"
                        type="text"
                        value={form.vendedorTelefone}
                        onChange={(e) => updateField('vendedorTelefone', e.target.value)}
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="receipt-vendedor-end" className={labelCls}>
                      Endereço / Cidade-UF
                    </label>
                    <input
                      id="receipt-vendedor-end"
                      type="text"
                      value={form.vendedorEndereco}
                      onChange={(e) => updateField('vendedorEndereco', e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>

                {/* Comprador */}
                <div className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 space-y-2.5">
                  <div className="text-[11px] font-black uppercase text-slate-800 dark:text-white">
                    Comprador (Outorgado)
                  </div>
                  <div>
                    <label htmlFor="receipt-comprador-nome" className={labelCls}>
                      Nome Completo / Razão Social
                    </label>
                    <input
                      id="receipt-comprador-nome"
                      type="text"
                      placeholder="Nome do comprador ou empresa"
                      value={form.compradorNome}
                      onChange={(e) => updateField('compradorNome', e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="receipt-comprador-doc" className={labelCls}>
                        CPF ou CNPJ
                      </label>
                      <input
                        id="receipt-comprador-doc"
                        type="text"
                        placeholder="000.000.000-00"
                        value={form.compradorDocumento}
                        onChange={(e) => updateField('compradorDocumento', e.target.value)}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label htmlFor="receipt-comprador-tel" className={labelCls}>
                        Telefone / WhatsApp
                      </label>
                      <input
                        id="receipt-comprador-tel"
                        type="text"
                        placeholder="(00) 00000-0000"
                        value={form.compradorTelefone}
                        onChange={(e) => updateField('compradorTelefone', e.target.value)}
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="receipt-comprador-end" className={labelCls}>
                      Endereço / Cidade-UF
                    </label>
                    <input
                      id="receipt-comprador-end"
                      type="text"
                      placeholder="Rua, número, cidade/UF"
                      value={form.compradorEndereco}
                      onChange={(e) => updateField('compradorEndereco', e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Section 3: Pagamento, Data e Cláusulas */}
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-sky-300">
                <CreditCard className="w-3.5 h-3.5" /> 3. Pagamento, Local e Cláusulas
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="receipt-pagamento" className={labelCls}>
                    Forma de Pagamento
                  </label>
                  <select
                    id="receipt-pagamento"
                    value={form.formaPagamento}
                    onChange={(e) =>
                      updateField(
                        'formaPagamento',
                        e.target.value as SalesReceiptData['formaPagamento']
                      )
                    }
                    className={inputCls}
                  >
                    {PAYMENT_METHOD_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="receipt-quitacao" className={labelCls}>
                    Tipo de Quitação
                  </label>
                  <select
                    id="receipt-quitacao"
                    value={form.tipoQuitacao}
                    onChange={(e) =>
                      updateField('tipoQuitacao', e.target.value as SalesReceiptData['tipoQuitacao'])
                    }
                    className={inputCls}
                  >
                    {SETTLEMENT_TYPE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="receipt-data" className={labelCls}>
                    Data da Negociação
                  </label>
                  <input
                    id="receipt-data"
                    type="date"
                    value={form.dataNegociacao}
                    onChange={(e) => updateField('dataNegociacao', e.target.value)}
                    className={inputCls}
                    required
                  />
                </div>

                <div>
                  <label htmlFor="receipt-local" className={labelCls}>
                    Cidade / UF de Emissão
                  </label>
                  <input
                    id="receipt-local"
                    type="text"
                    value={form.localNegociacao}
                    onChange={(e) => updateField('localNegociacao', e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="receipt-obs" className={labelCls}>
                  Cláusulas e Observações Complementares
                </label>
                <textarea
                  id="receipt-obs"
                  rows={3}
                  value={form.observacoes}
                  onChange={(e) => updateField('observacoes', e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          {/* Sticky Footer Actions */}
          <div className="px-5 py-3.5 bg-slate-50 dark:bg-[#071127] border-t border-slate-200 dark:border-blue-500/25 flex items-center justify-between gap-3 shrink-0">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:inline">
              Minuta auxiliar preenchida por comprador e vendedor. A plataforma não é parte da venda, não recebe pagamentos nem atesta titularidade ou quitação.
            </span>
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
                data-testid="download-sales-receipt-btn"
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-black flex items-center gap-2 shadow-md cursor-pointer transition"
              >
                <Download className="w-4 h-4" />
                <span>{isGenerating ? 'Gerando PDF...' : 'Gerar e Baixar Recibo PDF'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
