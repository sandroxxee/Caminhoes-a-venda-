import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  ArrowLeft,
  Download,
  Printer,
  FileText,
  Landmark,
  Save,
  Trash2,
  RefreshCw,
  CheckSquare,
  Square,
  FileCheck2,
  FileSignature,
  BookOpen,
  RotateCcw,
} from 'lucide-react';
import { BankValuationLetter, TruckItem } from '../types';
import { SalesReceiptModal } from '../components/SalesReceiptModal';
import { SalesContractModal } from '../components/SalesContractModal';
import {
  BANK_PRESETS,
  PURPOSE_PRESETS,
  addDaysIso,
  computeValuationMetrics,
  createDefaultValuationFromTruck,
  formatCurrencyBRL,
  formatDateBR,
  generateValuationProtocol,
} from '../utils/bankValuation';
import {
  generateBankValuationPdf,
  generateCatalogListingsPdf,
  generateTruckListingPdf,
} from '../utils/pdfDocuments';
import { Icon3DAdminShield } from '../components/Icons3D';
import { applyFillDataToBankValuation } from '../utils/documentFillRequest';
import {
  finalizeDocumentFillRequestApi,
  listDocumentFillRequestsApi,
} from '../services/documentFillService';

export const AdminCartaAvaliacao: React.FC = () => {
  const {
    trucks,
    siteSettings,
    valuationLetters,
    saveValuationLetter,
    deleteValuationLetter,
    activeRoute,
    navigate,
    showToast,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'carta' | 'anuncios_pdf'>('carta');
  const [generatingPdf, setGeneratingPdf] = useState(false);

  // Extract optional ?truckId=... and ?fillRequestId=... from URL
  const { initialTruckId, initialFillRequestId } = useMemo(() => {
    const query = activeRoute.split('?')[1] || '';
    const params = new URLSearchParams(query);
    return {
      initialTruckId: params.get('truckId') || '',
      initialFillRequestId: params.get('fillRequestId') || '',
    };
  }, [activeRoute]);

  const [form, setForm] = useState<Omit<BankValuationLetter, 'id' | 'created_at'>>(() => {
    const target = trucks.find((t) => t.id === initialTruckId) || trucks[0];
    return createDefaultValuationFromTruck(target, siteSettings, valuationLetters.length + 1);
  });

  useEffect(() => {
    if (!initialTruckId) return;
    const matched = trucks.find((t) => t.id === initialTruckId);
    if (matched) {
      setForm(createDefaultValuationFromTruck(matched, siteSettings, valuationLetters.length + 1));
      setActiveTab('carta');
    }
  }, [initialTruckId]);

  useEffect(() => {
    if (!initialFillRequestId) return;
    let active = true;
    void listDocumentFillRequestsApi({ documentType: 'carta_bancaria' }).then((res) => {
      if (!active || !res.ok) return;
      const found = res.requests.find((r) => r.id === initialFillRequestId);
      if (found?.submittedData) {
        setForm((prev) => applyFillDataToBankValuation(prev, found.submittedData!));
        setActiveTab('carta');
        showToast(
          `Dados recebidos via WhatsApp de ${found.submittedData.nomeCompleto} carregados na Carta Bancária.`,
          'success'
        );
        if (found.status === 'preenchido') {
          void finalizeDocumentFillRequestApi(found.id);
        }
      }
    });
    return () => {
      active = false;
    };
  }, [initialFillRequestId]);

  // Tab 2 state: multi-select trucks for PDF Catalog / Individual Listing PDF
  const [selectedPdfIds, setSelectedPdfIds] = useState<string[]>(() =>
    trucks.slice(0, 4).map((t) => t.id)
  );
  const [catalogTitle, setCatalogTitle] = useState('Vitrine de Veículos Disponíveis');
  const [pdfBusyId, setPdfBusyId] = useState<string | null>(null);
  const [receiptTruck, setReceiptTruck] = useState<TruckItem | null>(null);
  const [contractTruck, setContractTruck] = useState<TruckItem | null>(null);

  const metrics = useMemo(
    () => computeValuationMetrics(form.valorMercado, form.valorFipe, form.percentualLiquidacao),
    [form.valorMercado, form.valorFipe, form.percentualLiquidacao]
  );

  const validadeData = useMemo(
    () => formatDateBR(addDaysIso(form.dataEmissao, form.validadeDias)),
    [form.dataEmissao, form.validadeDias]
  );

  const handleLoadFromTruck = (truckId: string) => {
    if (!truckId) return;
    const truck = trucks.find((t) => t.id === truckId);
    if (!truck) return;
    const next = createDefaultValuationFromTruck(truck, siteSettings, valuationLetters.length + 1);
    setForm((prev) => ({
      ...next,
      bancoDestinatario: prev.bancoDestinatario,
      agenciaGerente: prev.agenciaGerente,
      finalidade: prev.finalidade,
      avaliadoraNome: prev.avaliadoraNome,
      avaliadoraCnpj: prev.avaliadoraCnpj,
      avaliadoraEndereco: prev.avaliadoraEndereco,
      responsavelNome: prev.responsavelNome,
      responsavelCargo: prev.responsavelCargo,
      responsavelRegistro: prev.responsavelRegistro,
    }));
    showToast(`Dados preenchidos com ${truck.titulo}.`, 'info');
  };

  const handleDownloadValuationPdf = async () => {
    if (!form.marca.trim() || !form.modelo.trim() || !form.proponenteNome.trim()) {
      showToast('Preencha marca, modelo e nome do proponente antes de gerar o PDF.', 'warning');
      return;
    }
    setGeneratingPdf(true);
    try {
      const letterObj: BankValuationLetter = {
        ...form,
        id: 'preview',
        created_at: new Date().toISOString(),
      };
      await generateBankValuationPdf(letterObj);
      showToast(`PDF da Carta de Avaliação (${form.protocolo}) baixado!`, 'success');
    } catch (err) {
      console.error('Erro ao gerar PDF da carta:', err);
      showToast('Erro ao gerar o PDF da carta de avaliação.', 'error');
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleSaveAndDownload = async () => {
    if (!form.marca.trim() || !form.modelo.trim() || !form.proponenteNome.trim()) {
      showToast('Preencha marca, modelo e nome do proponente.', 'warning');
      return;
    }
    const saved = saveValuationLetter(form);
    setGeneratingPdf(true);
    try {
      await generateBankValuationPdf(saved);
    } finally {
      setGeneratingPdf(false);
    }
    setForm((prev) => ({
      ...prev,
      protocolo: generateValuationProtocol(new Date(), valuationLetters.length + 2),
    }));
  };

  const handlePrint = () => {
    window.print();
  };

  const handleLoadSavedLetter = (letter: BankValuationLetter) => {
    const { id: _id, created_at: _createdAt, ...rest } = letter;
    setForm(rest);
    setActiveTab('carta');
    showToast(`Carta ${letter.protocolo} carregada no editor.`, 'info');
  };

  const togglePdfTruck = (id: string) => {
    setSelectedPdfIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleDownloadSingleAdPdf = async (truckId: string) => {
    const truck = trucks.find((t) => t.id === truckId);
    if (!truck) return;
    setPdfBusyId(truckId);
    try {
      await generateTruckListingPdf(truck, siteSettings);
      showToast(`PDF do anúncio "${truck.titulo}" baixado!`, 'success');
    } catch {
      showToast('Não foi possível gerar o PDF do anúncio.', 'error');
    } finally {
      setPdfBusyId(null);
    }
  };

  const handleDownloadCatalogPdf = async () => {
    const selected = trucks.filter((t) => selectedPdfIds.includes(t.id));
    if (selected.length === 0) {
      showToast('Selecione ao menos 1 anúncio para gerar a vitrine em PDF.', 'warning');
      return;
    }
    setPdfBusyId('catalog');
    try {
      await generateCatalogListingsPdf(selected, siteSettings, catalogTitle);
      showToast(`Vitrine PDF com ${selected.length} anúncio(s) baixada!`, 'success');
    } catch {
      showToast('Não foi possível gerar a vitrine em PDF.', 'error');
    } finally {
      setPdfBusyId(null);
    }
  };

  return (
    <div className="site-container py-8 space-y-6">
      {/* Header (Hidden when printing) */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm dark:shadow-none">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 flex items-center justify-center shrink-0">
            <Icon3DAdminShield className="w-13 h-13" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white text-crisp">
              Carta de Avaliação Bancária & PDF de Anúncios
            </h1>
            <p className="text-[13px] text-slate-600 dark:text-slate-200 font-medium max-w-2xl">
              Gere minutas comerciais de avaliação em PDF/Impressão para preenchimento e assinatura por avaliador responsável (aceitação sujeita aos critérios e vistoria de cada instituição financeira), além de fichas informativas dos anúncios.
            </p>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Tipo de documento PDF"
          className="flex items-center gap-1.5 bg-slate-100 dark:bg-[#060f24] p-1.5 rounded-2xl border border-slate-200 dark:border-blue-500/25 shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'carta'}
            onClick={() => setActiveTab('carta')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              activeTab === 'carta'
                ? 'bg-[#1877f2] text-white shadow'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Landmark className="w-4 h-4" />
            <span>Carta Bancária</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'anuncios_pdf'}
            onClick={() => setActiveTab('anuncios_pdf')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              activeTab === 'anuncios_pdf'
                ? 'bg-[#1877f2] text-white shadow'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>PDF de Anúncios ({trucks.length})</span>
          </button>
          <button
            type="button"
            data-testid="goto-admin-proposta-revendas-btn"
            onClick={() => navigate('/admin/proposta-revendas')}
            className="px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 transition cursor-pointer whitespace-nowrap shadow-xs"
          >
            <FileSignature className="w-4 h-4" />
            <span>Proposta Revendas (PDF)</span>
          </button>
        </div>
      </div>

      {/* =====================================================================
          TAB 1: BANK VALUATION LETTER GENERATOR & PRINTABLE A4 PREVIEW
         ===================================================================== */}
      {activeTab === 'carta' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* LEFT FORM (6 cols, hidden on print) */}
            <section
              aria-label="Formulário da carta de avaliação bancária"
              className="no-print xl:col-span-6 bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/25 p-5 sm:p-6 space-y-5 shadow-sm dark:shadow-none"
            >
              {/* Auto-fill from catalog truck */}
              <div className="bg-slate-50 dark:bg-[#060f24] p-4 rounded-2xl border border-slate-200 dark:border-blue-500/25 space-y-2">
                <label htmlFor="prefill-truck" className="text-xs font-extrabold text-[#1877f2] dark:text-[#38bdf8] block">
                  Preencher automaticamente a partir de um anúncio cadastrado
                </label>
                <div className="flex gap-2">
                  <select
                    id="prefill-truck"
                    value={form.truckId || ''}
                    onChange={(e) => handleLoadFromTruck(e.target.value)}
                    className="flex-1 bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white cursor-pointer"
                  >
                    <option value="">Selecionar veículo do catálogo...</option>
                    {trucks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.titulo} — {t.cidade}/{t.estado} ({formatCurrencyBRL(t.preco)})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        protocolo: generateValuationProtocol(new Date(), valuationLetters.length + 1),
                      }))
                    }
                    title="Gerar novo protocolo"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#0b162f] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/30 text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Section A: Bank & Protocol */}
              <div className="space-y-3">
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white border-b border-slate-200 dark:border-blue-900/60 pb-2">
                  1. Instituição Financeira & Protocolo
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="lav-protocolo" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      Nº do Laudo / Protocolo
                    </label>
                    <input
                      id="lav-protocolo"
                      type="text"
                      value={form.protocolo}
                      onChange={(e) => setForm({ ...form, protocolo: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="lav-data" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      Data de Emissão
                    </label>
                    <input
                      id="lav-data"
                      type="date"
                      value={form.dataEmissao}
                      onChange={(e) => setForm({ ...form, dataEmissao: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="lav-validade" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      Validade (dias)
                    </label>
                    <input
                      id="lav-validade"
                      type="number"
                      min={5}
                      max={180}
                      value={form.validadeDias}
                      onChange={(e) => setForm({ ...form, validadeDias: Number(e.target.value) })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="lav-banco-preset" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      Banco / Financeira Destinatária
                    </label>
                    <select
                      id="lav-banco-preset"
                      value={BANK_PRESETS.includes(form.bancoDestinatario) ? form.bancoDestinatario : '__custom__'}
                      onChange={(e) => {
                        if (e.target.value !== '__custom__') {
                          setForm({ ...form, bancoDestinatario: e.target.value });
                        }
                      }}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white cursor-pointer"
                    >
                      {BANK_PRESETS.map((bank) => (
                        <option key={bank} value={bank}>
                          {bank}
                        </option>
                      ))}
                      <option value="__custom__">Outro banco (digitar abaixo)</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="lav-banco-text" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      Nome do Banco no Documento
                    </label>
                    <input
                      id="lav-banco-text"
                      type="text"
                      value={form.bancoDestinatario}
                      onChange={(e) => setForm({ ...form, bancoDestinatario: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="lav-agencia" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      A/C Agência / Gerente
                    </label>
                    <input
                      id="lav-agencia"
                      type="text"
                      value={form.agenciaGerente}
                      onChange={(e) => setForm({ ...form, agenciaGerente: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="lav-finalidade" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      Finalidade da Carta
                    </label>
                    <select
                      id="lav-finalidade"
                      value={form.finalidade}
                      onChange={(e) => setForm({ ...form, finalidade: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white cursor-pointer"
                    >
                      {PURPOSE_PRESETS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Section B: Evaluator & Proponent */}
              <div className="space-y-3">
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white border-b border-slate-200 dark:border-blue-900/60 pb-2">
                  2. Empresa Avaliadora & Proponente / Proprietário
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2 space-y-1">
                    <label htmlFor="lav-aval-nome" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      Razão Social Avaliadora
                    </label>
                    <input
                      id="lav-aval-nome"
                      type="text"
                      value={form.avaliadoraNome}
                      onChange={(e) => setForm({ ...form, avaliadoraNome: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="lav-aval-cnpj" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      CNPJ Avaliadora
                    </label>
                    <input
                      id="lav-aval-cnpj"
                      type="text"
                      value={form.avaliadoraCnpj}
                      onChange={(e) => setForm({ ...form, avaliadoraCnpj: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="lav-prop-nome" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      Nome / Razão Social Proponente *
                    </label>
                    <input
                      id="lav-prop-nome"
                      type="text"
                      value={form.proponenteNome}
                      onChange={(e) => setForm({ ...form, proponenteNome: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="lav-prop-doc" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      CPF / CNPJ Proponente
                    </label>
                    <input
                      id="lav-prop-doc"
                      type="text"
                      value={form.proponenteDocumento}
                      onChange={(e) => setForm({ ...form, proponenteDocumento: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="lav-prop-cidade" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      Cidade / UF
                    </label>
                    <input
                      id="lav-prop-cidade"
                      type="text"
                      value={form.proponenteCidadeUf}
                      onChange={(e) => setForm({ ...form, proponenteCidadeUf: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Section C: Vehicle Full Specs */}
              <div className="space-y-3">
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white border-b border-slate-200 dark:border-blue-900/60 pb-2">
                  3. Identificação Documental do Veículo
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="lav-marca" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">Marca *</label>
                    <input
                      id="lav-marca"
                      type="text"
                      value={form.marca}
                      onChange={(e) => setForm({ ...form, marca: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="lav-modelo" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">Modelo *</label>
                    <input
                      id="lav-modelo"
                      type="text"
                      value={form.modelo}
                      onChange={(e) => setForm({ ...form, modelo: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="lav-placa" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">Placa (Mercosul)</label>
                    <input
                      id="lav-placa"
                      type="text"
                      value={form.placa}
                      onChange={(e) => setForm({ ...form, placa: e.target.value.toUpperCase() })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-mono uppercase"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="lav-renavam" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">RENAVAM</label>
                    <input
                      id="lav-renavam"
                      type="text"
                      value={form.renavam}
                      onChange={(e) => setForm({ ...form, renavam: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label htmlFor="lav-chassi" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">Chassi (VIN — 17 dígitos)</label>
                    <input
                      id="lav-chassi"
                      type="text"
                      value={form.chassi}
                      onChange={(e) => setForm({ ...form, chassi: e.target.value.toUpperCase() })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-mono uppercase"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="lav-ano-fab" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">Ano Fab.</label>
                    <input
                      id="lav-ano-fab"
                      type="number"
                      value={form.anoFabricacao}
                      onChange={(e) => setForm({ ...form, anoFabricacao: Number(e.target.value) })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="lav-ano-mod" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">Ano Mod.</label>
                    <input
                      id="lav-ano-mod"
                      type="number"
                      value={form.anoModelo}
                      onChange={(e) => setForm({ ...form, anoModelo: Number(e.target.value) })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="lav-km" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">Quilometragem</label>
                    <input
                      id="lav-km"
                      type="number"
                      value={form.quilometragem}
                      onChange={(e) => setForm({ ...form, quilometragem: Number(e.target.value) })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {/* Section D: Economic Valuation & Inspection */}
              <div className="space-y-3">
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white border-b border-slate-200 dark:border-blue-900/60 pb-2">
                  4. Avaliação Econômica (FIPE & Valor de Mercado) & Vistoria
                </h2>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="lav-cod-fipe" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">Código FIPE</label>
                    <input
                      id="lav-cod-fipe"
                      type="text"
                      value={form.codigoFipe}
                      onChange={(e) => setForm({ ...form, codigoFipe: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="lav-valor-fipe" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">Valor FIPE (R$)</label>
                    <input
                      id="lav-valor-fipe"
                      type="number"
                      value={form.valorFipe}
                      onChange={(e) => setForm({ ...form, valorFipe: Number(e.target.value) })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="lav-valor-mercado" className="text-[11px] font-bold text-emerald-700 dark:text-[#4ade80]">Valor Avaliado (R$) *</label>
                    <input
                      id="lav-valor-mercado"
                      type="number"
                      value={form.valorMercado}
                      onChange={(e) => setForm({ ...form, valorMercado: Number(e.target.value) })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-emerald-500 dark:border-emerald-400/50 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-bold tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="lav-liq" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">Garantia / Liq. (%)</label>
                    <input
                      id="lav-liq"
                      type="number"
                      min={50}
                      max={100}
                      value={form.percentualLiquidacao}
                      onChange={(e) => setForm({ ...form, percentualLiquidacao: Number(e.target.value) })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white tabular-nums"
                    />
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-[#060f24] px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-blue-500/25 text-xs text-slate-700 dark:text-slate-200">
                  <span className="text-slate-500 dark:text-slate-400">Por extenso automático: </span>
                  <span className="font-bold text-emerald-700 dark:text-[#4ade80]">{metrics.valorPorExtenso}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="lav-estado-geral" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">Estado Geral</label>
                    <select
                      id="lav-estado-geral"
                      value={form.estadoGeral}
                      onChange={(e) => setForm({ ...form, estadoGeral: e.target.value as BankValuationLetter['estadoGeral'] })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white cursor-pointer"
                    >
                      <option value="Excelente">Excelente</option>
                      <option value="Ótimo">Ótimo</option>
                      <option value="Bom">Bom</option>
                      <option value="Regular">Regular</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="lav-pneus" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">Pneus</label>
                    <input
                      id="lav-pneus"
                      type="text"
                      value={form.pneusEstado}
                      onChange={(e) => setForm({ ...form, pneusEstado: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="lav-doc" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">Situação Documental</label>
                    <input
                      id="lav-doc"
                      type="text"
                      value={form.documentacaoStatus}
                      onChange={(e) => setForm({ ...form, documentacaoStatus: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="lav-sinistro" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">Sinistros / Leilão</label>
                    <input
                      id="lav-sinistro"
                      type="text"
                      value={form.historicoSinistro}
                      onChange={(e) => setForm({ ...form, historicoSinistro: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="lav-obs" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">Observações Técnicas do Perito</label>
                  <textarea
                    id="lav-obs"
                    rows={2}
                    value={form.observacoesTecnicas}
                    onChange={(e) => setForm({ ...form, observacoesTecnicas: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl p-3 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Section E: Signatory & Photo Toggle */}
              <div className="space-y-3">
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white border-b border-slate-200 dark:border-blue-900/60 pb-2">
                  5. Responsável Técnico & Assinatura
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="lav-resp-nome" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">Nome do Avaliador</label>
                    <input
                      id="lav-resp-nome"
                      type="text"
                      value={form.responsavelNome}
                      onChange={(e) => setForm({ ...form, responsavelNome: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="lav-resp-cargo" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">Cargo / Função</label>
                    <input
                      id="lav-resp-cargo"
                      type="text"
                      value={form.responsavelCargo}
                      onChange={(e) => setForm({ ...form, responsavelCargo: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="lav-resp-reg" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">CPF / Registro</label>
                    <input
                      id="lav-resp-reg"
                      type="text"
                      value={form.responsavelRegistro}
                      onChange={(e) => setForm({ ...form, responsavelRegistro: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={form.incluirFoto}
                    onChange={(e) => setForm({ ...form, incluirFoto: e.target.checked })}
                    className="w-4 h-4 accent-[#1877f2] dark:accent-[#38bdf8] cursor-pointer"
                  />
                  <span>Incluir registro fotográfico do veículo no laudo PDF</span>
                </label>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-200 dark:border-blue-900/60">
                <button
                  type="button"
                  onClick={handleSaveAndDownload}
                  disabled={generatingPdf}
                  className="bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-60 text-white px-5 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer shadow"
                >
                  {generatingPdf ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                  <span>Salvar & Baixar PDF Bancário</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadValuationPdf}
                  disabled={generatingPdf}
                  className="bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-60 text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <FileCheck2 className="w-4 h-4" />
                  <span>Apenas Baixar PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-800 dark:text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Imprimir</span>
                </button>
              </div>
            </section>

            {/* RIGHT LIVE A4 PAPER PREVIEW (6 cols — printed directly on window.print()) */}
            <section
              aria-label="Pré-visualização A4 da carta de avaliação bancária"
              className="xl:col-span-6"
            >
              <div className="print-sheet bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-300 overflow-hidden">
                {/* Paper Letterhead */}
                <div className="bg-[#0a1633] text-white px-6 py-5 border-b-4 border-amber-500 flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1 max-w-md">
                    <div className="text-base font-black tracking-wide">CARTA DE AVALIAÇÃO VEICULAR</div>
                    <div className="text-[11px] font-semibold text-slate-200">{form.avaliadoraNome}</div>
                    <div className="text-[10px] text-slate-300 tabular-nums">
                      CNPJ: {form.avaliadoraCnpj} · {form.avaliadoraTelefone} · {form.avaliadoraEmail}
                    </div>
                  </div>
                  <div className="bg-[#122652] border border-amber-400/70 rounded-xl px-3.5 py-2 text-center shrink-0">
                    <div className="text-[9px] font-extrabold text-amber-300 tracking-wider">PROTOCOLO / LAUDO</div>
                    <div className="text-xs font-black font-mono text-white">{form.protocolo}</div>
                    <div className="text-[10px] text-slate-200 tabular-nums">
                      Emissão: {formatDateBR(form.dataEmissao)} · Validade: {validadeData}
                    </div>
                  </div>
                </div>

                {/* Paper Body */}
                <div className="p-6 space-y-4 text-[11px] leading-relaxed">
                  {/* Addressing */}
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1">
                    <div>
                      <strong className="text-[#0a1633]">DESTINATÁRIO: </strong>
                      <span>{form.bancoDestinatario}</span>
                    </div>
                    <div>
                      <strong className="text-[#0a1633]">A/C: </strong>
                      <span>{form.agenciaGerente}</span>
                      <span className="mx-2 text-slate-400">·</span>
                      <strong className="text-[#0a1633]">FINALIDADE: </strong>
                      <span>{form.finalidade}</span>
                    </div>
                    <div>
                      <strong className="text-[#0a1633]">PROPONENTE: </strong>
                      <span>
                        {form.proponenteNome} · CPF/CNPJ: {form.proponenteDocumento} · {form.proponenteCidadeUf}
                      </span>
                    </div>
                  </div>

                  {/* Section 1: Vehicle */}
                  <div className="space-y-2">
                    <div className="bg-[#0a1633] text-white font-extrabold text-[10px] tracking-wide px-3 py-1.5 border-l-4 border-amber-500">
                      1. IDENTIFICAÇÃO DO VEÍCULO AVALIADO
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-stretch">
                      <div className={`${form.incluirFoto && form.fotoUrl ? 'sm:col-span-2' : 'sm:col-span-3'} grid grid-cols-2 border border-slate-200 rounded-lg overflow-hidden text-[10.5px]`}>
                        {[
                          ['Marca/Modelo', `${form.marca} ${form.modelo}`],
                          ['Ano Fab/Mod', `${form.anoFabricacao}/${form.anoModelo}`],
                          ['Placa', form.placa || 'N/I'],
                          ['RENAVAM', form.renavam || 'N/I'],
                          ['Chassi (VIN)', form.chassi || 'N/I'],
                          ['Quilometragem', `${form.quilometragem.toLocaleString('pt-BR')} km`],
                          ['Categoria', form.categoria],
                          ['Tração / Câmbio', `${form.tracao} · ${form.cambio}`],
                        ].map(([label, val], idx) => (
                          <div
                            key={label}
                            className={`px-2.5 py-1.5 border-b border-r border-slate-200 ${idx % 4 < 2 ? 'bg-slate-50' : 'bg-white'}`}
                          >
                            <span className="text-slate-500 font-semibold">{label}: </span>
                            <span className="font-bold text-slate-900 tabular-nums">{val}</span>
                          </div>
                        ))}
                      </div>
                      {form.incluirFoto && form.fotoUrl && (
                        <div className="border border-slate-200 rounded-lg overflow-hidden flex flex-col bg-slate-100">
                          <img
                            src={form.fotoUrl}
                            alt={`${form.marca} ${form.modelo}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-32 object-cover"
                          />
                          <div className="text-[9px] text-center text-slate-500 py-1 italic bg-white">
                            Registro fotográfico
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Section 2: Inspection */}
                  <div className="space-y-1.5">
                    <div className="bg-[#0a1633] text-white font-extrabold text-[10px] tracking-wide px-3 py-1.5 border-l-4 border-amber-500">
                      2. VISTORIA TÉCNICA E ESTADO DE CONSERVAÇÃO
                    </div>
                    <div className="border border-slate-200 rounded-lg divide-y divide-slate-200 text-[10.5px]">
                      {[
                        ['Estado Geral', form.estadoGeral.toUpperCase()],
                        ['Motor / Câmbio', form.motorCambio],
                        ['Cabine / Pintura', form.cabinePintura],
                        ['Chassi / Estrutura', form.chassiEstrutura],
                        ['Pneus', form.pneusEstado],
                        ['Documentação', form.documentacaoStatus],
                        ['Sinistros / Leilão', form.historicoSinistro],
                      ].map(([k, v], i) => (
                        <div key={k} className={`px-3 py-1.5 flex gap-2 ${i % 2 === 0 ? 'bg-slate-50' : 'bg-white'}`}>
                          <strong className="w-32 shrink-0 text-[#0a1633]">{k}:</strong>
                          <span className="text-slate-800">{v}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Section 3: Valuation Highlight */}
                  <div className="space-y-1.5">
                    <div className="bg-[#0a1633] text-white font-extrabold text-[10px] tracking-wide px-3 py-1.5 border-l-4 border-amber-500">
                      3. PARECER ECONÔMICO E VALOR DE AVALIAÇÃO
                    </div>
                    <div className="bg-sky-50 border-2 border-[#1877f2] rounded-xl p-3.5 space-y-1.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="font-extrabold text-[#0a1633]">VALOR DE MERCADO AVALIADO:</span>
                        <span className="text-lg font-black text-emerald-700 tabular-nums">
                          {formatCurrencyBRL(metrics.valorMercado)}
                        </span>
                      </div>
                      <div className="italic font-semibold text-slate-800">
                        ({metrics.valorPorExtenso})
                      </div>
                      <div className="pt-2 border-t border-sky-200 text-[10.5px] text-slate-700 space-y-0.5 tabular-nums">
                        <div>
                          <strong>Ref. Tabela FIPE ({form.codigoFipe || 'N/I'}):</strong>{' '}
                          {form.valorFipe > 0 ? formatCurrencyBRL(form.valorFipe) : 'Não informada'} ·{' '}
                          {metrics.classificacaoFipe}
                        </div>
                        <div>
                          <strong>Valor de Liquidação Forçada / Garantia ({form.percentualLiquidacao}%):</strong>{' '}
                          {formatCurrencyBRL(metrics.valorLiquidacao)} ({metrics.valorLiquidacaoPorExtenso})
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Section 4: Declaration & Signatures */}
                  <div className="space-y-3 pt-1">
                    <p className="text-[10.5px] text-slate-700 text-justify">
                      O avaliador identificado ({form.avaliadoraNome}) declara, sob sua responsabilidade, que os valores de referência acima foram estimados com base em pesquisa de mercado regional, tabela FIPE vigente e informações/vistoria realizadas pelo signatário, com validade de referência de {form.validadeDias} dias, sujeitos aos critérios, análise de crédito e vistoria própria da instituição destinatária. O portal Caminhões à Venda atua apenas como ferramenta de formatação e divulgação de anúncios, sem assumir responsabilidade técnica, documental ou financeira. {form.observacoesTecnicas}
                    </p>
                    <div className="font-bold text-slate-900">
                      {form.localEmissao}, {formatDateBR(form.dataEmissao)}.
                    </div>
                    <div className="grid grid-cols-2 gap-6 pt-6 text-center text-[10px]">
                      <div className="border-t border-slate-800 pt-1.5">
                        <div className="font-extrabold text-[#0a1633]">{form.responsavelNome}</div>
                        <div className="text-slate-600">{form.responsavelCargo}</div>
                        <div className="text-slate-500">{form.responsavelRegistro} · Carimbo CNPJ</div>
                      </div>
                      <div className="border-t border-slate-800 pt-1.5">
                        <div className="font-extrabold text-[#0a1633]">{form.proponenteNome}</div>
                        <div className="text-slate-600">Ciente — Proprietário / Proponente</div>
                        <div className="text-slate-500">CPF/CNPJ: {form.proponenteDocumento}</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* Saved Valuation Letters History (hidden on print) */}
          <section
            aria-label="Histórico de cartas de avaliação emitidas"
            className="no-print bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/25 overflow-hidden shadow-sm dark:shadow-none"
          >
            <div className="p-5 border-b border-slate-200 dark:border-blue-900/60 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Cartas de Avaliação Emitidas ({valuationLetters.length})
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Reabra, imprima ou baixe novamente o PDF de qualquer minuta de avaliação salva
                </p>
              </div>
              <button
                type="button"
                onClick={() => saveValuationLetter(form)}
                className="bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/30 text-slate-800 dark:text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" /> Salvar Rascunho Atual
              </button>
            </div>

            {valuationLetters.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-300">
                Nenhuma carta salva ainda. Clique em <strong>Salvar &amp; Baixar PDF Bancário</strong> para registrar seu primeiro laudo.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-blue-900/50">
                {valuationLetters.map((item) => (
                  <div
                    key={item.id}
                    className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-extrabold text-amber-600 dark:text-[#facc15]">{item.protocolo}</span>
                        <span className="text-slate-400 dark:text-slate-500" aria-hidden="true">·</span>
                        <span className="font-extrabold text-slate-900 dark:text-white">
                          {item.marca} {item.modelo} ({item.anoFabricacao}/{item.anoModelo})
                        </span>
                        <span className="text-slate-400 dark:text-slate-500" aria-hidden="true">·</span>
                        <span className="font-bold text-emerald-700 dark:text-[#4ade80] tabular-nums">
                          {formatCurrencyBRL(item.valorMercado)}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        {item.bancoDestinatario} · Proponente: {item.proponenteNome} · Placa: {item.placa}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleLoadSavedLetter(item)}
                        className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/30 text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer"
                      >
                        Abrir
                      </button>
                      <button
                        type="button"
                        onClick={() => generateBankValuationPdf(item)}
                        className="px-3 py-2 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-xs font-bold text-white flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteValuationLetter(item.id)}
                        aria-label={`Excluir carta ${item.protocolo}`}
                        className="p-2 rounded-xl bg-red-50 dark:bg-red-500/10 hover:bg-red-100 dark:hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/25 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* =====================================================================
          TAB 2: INDIVIDUAL LISTING PDF & MULTI-VEHICLE CATALOG PDF GENERATOR
         ===================================================================== */}
      {activeTab === 'anuncios_pdf' && (
        <section
          aria-label="Gerador de PDF de anúncios e vitrine de estoque"
          className="bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/25 p-6 space-y-5 shadow-sm dark:shadow-none"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-blue-900/60">
            <div className="space-y-1.5 flex-1 max-w-xl">
              <label htmlFor="catalog-pdf-title" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Título da Vitrine em PDF (para envio a clientes, revendas ou bancos)
              </label>
              <input
                id="catalog-pdf-title"
                type="text"
                value={catalogTitle}
                onChange={(e) => setCatalogTitle(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-4 py-2.5 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setSelectedPdfIds(trucks.map((t) => t.id))}
                className="px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/30 text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                Selecionar Todos ({trucks.length})
              </button>
              <button
                type="button"
                onClick={handleDownloadCatalogPdf}
                disabled={pdfBusyId === 'catalog' || selectedPdfIds.length === 0}
                className="bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer shadow"
              >
                {pdfBusyId === 'catalog' ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <BookOpen className="w-4 h-4" />
                )}
                <span>Gerar Vitrine PDF ({selectedPdfIds.length} selecionados)</span>
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-blue-900/50">
            {trucks.map((truck) => {
              const checked = selectedPdfIds.includes(truck.id);
              const thumb =
                truck.imagens?.[0]?.image_url ||
                '/src/assets/images/truck_actros_white_1794670547112.jpg';

              return (
                <div
                  key={truck.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-white/[0.02] px-2 rounded-xl"
                >
                  <label className="flex items-center gap-3.5 cursor-pointer flex-1 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePdfTruck(truck.id)}
                      className="sr-only"
                    />
                    <span className="shrink-0" aria-hidden="true">
                      {checked ? (
                        <CheckSquare className="w-5 h-5 text-emerald-600 dark:text-[#4ade80]" />
                      ) : (
                        <Square className="w-5 h-5 text-slate-400" />
                      )}
                    </span>
                    <img
                      src={thumb}
                      alt={truck.titulo}
                      referrerPolicy="no-referrer"
                      className="w-20 h-14 rounded-xl object-cover shrink-0 bg-slate-100 dark:bg-slate-900"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">{truck.titulo}</div>
                      <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                        {truck.ano_fabricacao}/{truck.ano_modelo} · {truck.quilometragem.toLocaleString('pt-BR')} km ·{' '}
                        {truck.cidade}/{truck.estado} ·{' '}
                        <span className="text-emerald-700 dark:text-[#4ade80] font-bold">{formatCurrencyBRL(truck.preco)}</span>
                      </div>
                    </div>
                  </label>

                  <div className="flex items-center gap-2 shrink-0 justify-end">
                    <button
                      type="button"
                      onClick={() => handleDownloadSingleAdPdf(truck.id)}
                      disabled={pdfBusyId === truck.id}
                      className="px-3.5 py-2 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                    >
                      {pdfBusyId === truck.id ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span>Baixar Ficha PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setReceiptTruck(truck)}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                    >
                      <FileCheck2 className="w-3.5 h-3.5" />
                      <span>Recibo PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setContractTruck(truck)}
                      className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                    >
                      <FileSignature className="w-3.5 h-3.5" />
                      <span>Contrato PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleLoadFromTruck(truck.id);
                        setActiveTab('carta');
                      }}
                      className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                    >
                      <Landmark className="w-3.5 h-3.5" />
                      <span>Carta Bancária</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {receiptTruck && (
        <SalesReceiptModal
          truck={receiptTruck}
          siteSettings={siteSettings}
          onClose={() => setReceiptTruck(null)}
          onSuccess={(filename) =>
            showToast(`Recibo de Compra e Venda (${filename}) baixado em PDF!`, 'success')
          }
          onError={(msg) => showToast(msg, 'error')}
        />
      )}

      {contractTruck && (
        <SalesContractModal
          truck={contractTruck}
          siteSettings={siteSettings}
          onClose={() => setContractTruck(null)}
          onSavedLocally={(contract) =>
            showToast(`Contrato ${contract.numeroContrato} salvo localmente no navegador!`, 'success')
          }
          onSuccess={(filename) =>
            showToast(`Contrato de Compra e Venda (${filename}) salvo e baixado em PDF!`, 'success')
          }
          onError={(msg) => showToast(msg, 'error')}
        />
      )}
    </div>
  );
};
