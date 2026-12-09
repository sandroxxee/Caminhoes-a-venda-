import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Camera,
  ChevronLeft,
  ChevronRight,
  Save,
  Download,
  MessageCircle,
  History,
  Eye,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  FileText,
  Sparkles,
  ShieldAlert,
  RefreshCw,
  CheckCheck,
  RotateCcw,
  Wand2,
} from 'lucide-react';
import type { TruckItem, UserProfile, UserRole } from '../types';
import {
  buildInspectionWhatsappMessage,
  computeInspectionMetrics,
  CONDITION_LABELS,
  createTiresForAxleConfig,
  detectMissingInspectionFields,
  IMPLEMENT_CATEGORY_LABELS,
  IMPLEMENT_RELEVANT_FIELDS,
  importTruckIntoInspectionDraft,
  MANDATORY_INSPECTION_DISCLAIMER,
  PHOTO_CATEGORY_LABELS,
  resolveInspectionPlanPolicy,
  validateInspectionReportForEmission,
  type AxleConfigType,
  type CommercialInspectionReport,
  type ImplementCategoryType,
  type InspectionAiSuggestion,
  type InspectionCondition,
  type InspectionPhotoCategory,
  type InspectionPhotoRecord,
  type TireConditionType,
} from '../utils/commercialInspection';
import {
  clearLocalInspectionDraftBackup,
  deleteInspectionReportApi,
  emitInspectionVersionApi,
  listInspectionReportsApi,
  loadLocalInspectionDraftBackup,
  preparePhotoPartsForVision,
  requestInspectionAiAssistApi,
  saveInspectionReportApi,
  saveLocalInspectionDraftBackup,
} from '../services/commercialInspectionService';
import {
  generateCommercialInspectionPdf,
  generateCommercialInspectionSummaryPdf,
} from '../utils/commercialInspectionPdf';
import { formatCurrencyBRL } from '../utils/bankValuation';
import { CommercialInspectionAiPanel } from './CommercialInspectionAiPanel';
import { VisualDossierLegalFooter } from './VisualDossierLegalFooter';

interface CommercialInspectionModalProps {
  truck: TruckItem;
  currentUser: UserProfile | null;
  userRole: UserRole;
  sellerProfile?: UserProfile | null;
  isVipPro?: boolean;
  onClose: () => void;
  onNotify?: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

type StepId = 'PHOTOS' | 'DETAILS' | 'PREVIEW' | 'HISTORY';
type ChecklistSubTab = 'cabine' | 'pneus' | 'implemento' | 'mecanica';

const WIZARD_STEPS: ReadonlyArray<{ id: StepId; label: string }> = [
  { id: 'PHOTOS', label: '1. Fotos e Análise IA' },
  { id: 'DETAILS', label: '2. Dados e Conferência' },
  { id: 'PREVIEW', label: '3. Prévia & PDF' },
  { id: 'HISTORY', label: 'Histórico' },
];

const SHORT_CONDITIONS: ReadonlyArray<{
  value: InspectionCondition;
  short: string;
  activeClass: string;
}> = [
  { value: 'bom', short: 'Bom', activeClass: 'bg-emerald-600 text-white border-emerald-600' },
  { value: 'regular', short: 'Reg.', activeClass: 'bg-amber-500 text-white border-amber-500' },
  { value: 'ruim', short: 'Ruim', activeClass: 'bg-red-600 text-white border-red-600' },
  { value: 'nao_verificado', short: 'N/V', activeClass: 'bg-slate-600 text-white border-slate-600' },
  { value: 'nao_aplicavel', short: 'N/A', activeClass: 'bg-slate-400 text-white border-slate-400' },
];

const TIRE_CONDITIONS: ReadonlyArray<{
  value: TireConditionType;
  short: string;
  activeClass: string;
}> = [
  { value: 'bom', short: 'Bom', activeClass: 'bg-emerald-600 text-white border-emerald-600' },
  { value: 'regular', short: 'Reg.', activeClass: 'bg-amber-500 text-white border-amber-500' },
  { value: 'ruim', short: 'Ruim', activeClass: 'bg-red-600 text-white border-red-600' },
  { value: 'nao_verificado', short: 'N/V', activeClass: 'bg-slate-600 text-white border-slate-600' },
];

const AXLE_OPTIONS: AxleConfigType[] = ['4x2', '6x2', '6x4', '8x2', '8x4', 'outros'];

const IMPLEMENT_OPTIONS: ImplementCategoryType[] = [
  'nenhum',
  'basculante',
  'graneleira',
  'sider',
  'bau',
  'tanque',
  'prancha',
  'plataforma',
  'outros',
];

function formatBrDate(iso?: string): string {
  const m = (iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso || 'Não informado';
}

export const CommercialInspectionModal: React.FC<CommercialInspectionModalProps> = ({
  truck,
  currentUser,
  userRole,
  sellerProfile,
  isVipPro = false,
  onClose,
  onNotify,
}) => {
  const actorUserId = currentUser?.id || 'anon';
  const planPolicy = useMemo(
    () => resolveInspectionPlanPolicy(userRole, { isVipPro }),
    [userRole, isVipPro]
  );

  const [report, setReport] = useState<CommercialInspectionReport>(() => {
    const recovered = loadLocalInspectionDraftBackup(actorUserId, truck.id);
    if (recovered) return recovered;
    return importTruckIntoInspectionDraft(truck, {
      actorUser: currentUser,
      sellerProfile,
      isVipPro,
    });
  });

  const [activeStep, setActiveStep] = useState<StepId>('PHOTOS');
  const [checklistTab, setChecklistTab] = useState<ChecklistSubTab>('cabine');
  const [showDetailedAiSuggestions, setShowDetailedAiSuggestions] = useState(false);

  const [historyList, setHistoryList] = useState<CommercialInspectionReport[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [autosaveStatus, setAutosaveStatus] = useState<'idle' | 'saving' | 'saved' | 'local'>('idle');
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [isGeneratingSummaryPdf, setIsGeneratingSummaryPdf] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [newPhotoCategory, setNewPhotoCategory] = useState<InspectionPhotoCategory>('frente');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const autosaveTimerRef = useRef<number | null>(null);
  const initialMountRef = useRef(true);

  const metrics = useMemo(() => computeInspectionMetrics(report), [report]);
  const missingFields = useMemo(() => detectMissingInspectionFields(report), [report]);
  const includedPhotos = useMemo(
    () => report.fotografias.filter((p) => p.incluirNoLaudo),
    [report.fotografias]
  );

  const cabineCheckedCount = useMemo(
    () => report.cabineEstrutura.filter((i) => i.status !== 'nao_verificado').length,
    [report.cabineEstrutura]
  );
  const mecanicaCheckedCount = useMemo(
    () => report.inspecaoMecanica.filter((i) => i.status !== 'nao_verificado').length,
    [report.inspecaoMecanica]
  );

  const refreshHistory = async () => {
    setLoadingHistory(true);
    const res = await listInspectionReportsApi(truck.id);
    setLoadingHistory(false);
    if (res.ok) setHistoryList(res.reports);
  };

  useEffect(() => {
    void refreshHistory();
  }, [truck.id]);

  // Debounced autosave
  useEffect(() => {
    if (initialMountRef.current) {
      initialMountRef.current = false;
      return;
    }
    saveLocalInspectionDraftBackup(actorUserId, truck.id, report);
    setAutosaveStatus('saving');

    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);

    autosaveTimerRef.current = window.setTimeout(async () => {
      const saved = await saveInspectionReportApi(report);
      setAutosaveStatus(saved.ok && saved.report ? 'saved' : 'local');
    }, 1800);

    return () => {
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    };
  }, [report, actorUserId, truck.id]);

  const updateIdent = (field: keyof CommercialInspectionReport['identificacao'], value: string) => {
    setReport((prev) => ({
      ...prev,
      identificacao: {
        ...prev.identificacao,
        [field]: value,
        fieldOrigins: { ...prev.identificacao.fieldOrigins, [field]: 'manual' },
      },
      updatedAtIso: new Date().toISOString(),
    }));
  };

  const updateChecklist = (
    section: 'inspecaoMecanica' | 'cabineEstrutura',
    itemId: string,
    patch: { status?: InspectionCondition; observacao?: string }
  ) => {
    setReport((prev) => ({
      ...prev,
      [section]: prev[section].map((item) => {
        if (item.id !== itemId) return item;
        const nextObs = patch.observacao !== undefined ? patch.observacao : item.observacao;
        return {
          ...item,
          status: patch.status ?? item.status,
          observacao: nextObs,
          observacaoOriginal: patch.observacao !== undefined ? nextObs : item.observacaoOriginal,
          origin: 'manual',
        };
      }),
      observacoesOriginais:
        patch.observacao !== undefined
          ? { ...prev.observacoesOriginais, [`${section}:${itemId}`]: patch.observacao }
          : prev.observacoesOriginais,
      updatedAtIso: new Date().toISOString(),
    }));
  };

  const handleBulkChecklistStatus = (
    section: 'inspecaoMecanica' | 'cabineEstrutura',
    status: InspectionCondition
  ) => {
    setReport((prev) => ({
      ...prev,
      [section]: prev[section].map((item) => ({ ...item, status, origin: 'manual' })),
      updatedAtIso: new Date().toISOString(),
    }));
  };

  const handleBulkTiresGood = () => {
    setReport((prev) => ({
      ...prev,
      pneusEixos: {
        ...prev.pneusEixos,
        pneus: prev.pneusEixos.pneus.map((tire) => ({
          ...tire,
          condicao: 'bom',
          necessitaSubstituicao: 'nao',
        })),
      },
      updatedAtIso: new Date().toISOString(),
    }));
  };

  const handleAxleConfigChange = (nextConfig: AxleConfigType) => {
    setReport((prev) => ({
      ...prev,
      pneusEixos: {
        ...prev.pneusEixos,
        configuracao: nextConfig,
        pneus: createTiresForAxleConfig(nextConfig),
      },
      updatedAtIso: new Date().toISOString(),
    }));
  };

  const handleAddCustomTire = () => {
    setReport((prev) => ({
      ...prev,
      pneusEixos: {
        ...prev.pneusEixos,
        pneus: [
          ...prev.pneusEixos.pneus,
          {
            id: `tire-custom-${Date.now()}`,
            posicao: `Posição ${prev.pneusEixos.pneus.length + 1}`,
            marca: '',
            medida: '',
            sulcoMm: '',
            condicao: 'nao_verificado',
            tipoVida: 'nao_informado',
            estadoRoda: '',
            necessitaSubstituicao: 'nao_verificado',
            observacoes: '',
          },
        ],
      },
    }));
  };

  const handleUploadComplementaryPhoto = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (files.length === 0) return;

    files.slice(0, 6).forEach((file) => {
      if (!file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (!result) return;
        const newPhoto: InspectionPhotoRecord = {
          id: `photo-extra-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          url: result,
          categoria: newPhotoCategory,
          legenda: '',
          origem: 'complementar',
          incluirNoLaudo: true,
        };
        setReport((prev) => ({
          ...prev,
          fotografias: [...prev.fotografias, newPhoto],
        }));
      };
      reader.readAsDataURL(file);
    });
    onNotify?.('Foto(s) adicionada(s) ao dossiê visual.', 'success');
  };

  const handleRunPhotoAiAnalysis = async () => {
    if (includedPhotos.length === 0) {
      onNotify?.('Marque ao menos uma foto do anúncio para a IA analisar.', 'warning');
      return;
    }
    setIsAiLoading(true);
    setAiError(null);
    try {
      const photoParts = await preparePhotoPartsForVision(report.fotografias);
      const res = await requestInspectionAiAssistApi(report, photoParts);
      if (!res.ok || !res.review) {
        setAiError(res.error || 'Não foi possível analisar as fotos com IA agora.');
        return;
      }
      setReport((prev) => ({
        ...prev,
        aiReview: res.review!,
        updatedAtIso: new Date().toISOString(),
      }));
      const count = res.review.analyzedPhotoCount ?? photoParts.length;
      onNotify?.(
        count > 0
          ? `IA analisou ${count} foto(s)! Revise e clique em "Aplicar leitura das fotos".`
          : 'Revisão por IA concluída. Revise as sugestões abaixo.',
        'success'
      );
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleApplyPhotoAiResults = () => {
    const review = report.aiReview;
    if (!review) return;

    setReport((prev) => {
      const photoObsMap = new Map(
        (review.photoObservations || []).map((po) => [po.photoId, po])
      );
      const nextPhotos = prev.fotografias.map((p) => {
        const obs = photoObsMap.get(p.id);
        if (!obs) return p;
        return {
          ...p,
          categoria: obs.categoria || p.categoria,
          legenda: obs.visualNote,
        };
      });

      const cabinUpdates = new Map(
        (review.checklistUpdates || [])
          .filter((u) => u.section === 'cabine')
          .map((u) => [u.itemId, u])
      );
      const mechUpdates = new Map(
        (review.checklistUpdates || [])
          .filter((u) => u.section === 'mecanica')
          .map((u) => [u.itemId, u])
      );

      const nextCabin = prev.cabineEstrutura.map((item) => {
        const upd = cabinUpdates.get(item.id);
        if (!upd) return item;
        return {
          ...item,
          status: upd.suggestedStatus,
          observacao: upd.observation,
          origin: 'confirmado_responsavel' as const,
        };
      });

      const nextMech = prev.inspecaoMecanica.map((item) => {
        const upd = mechUpdates.get(item.id);
        if (!upd) return item;
        return {
          ...item,
          status: upd.suggestedStatus,
          observacao: upd.observation,
          origin: 'confirmado_responsavel' as const,
        };
      });

      return {
        ...prev,
        fotografias: nextPhotos,
        cabineEstrutura: nextCabin,
        inspecaoMecanica: nextMech,
        conclusao: {
          ...prev.conclusao,
          pontosPositivos:
            review.pontosPositivosSugeridos || prev.conclusao.pontosPositivos,
          problemasIdentificados:
            review.pontosAtencaoSugeridos || prev.conclusao.problemasIdentificados,
          conclusaoComercial:
            review.conclusaoSugerida || review.summaryText || prev.conclusao.conclusaoComercial,
          conclusaoOrigin: 'confirmado_responsavel',
        },
        updatedAtIso: new Date().toISOString(),
      };
    });

    onNotify?.('Leitura visual das fotos aplicada ao dossiê! Você pode ajustar o que quiser.', 'success');
  };

  const handleQuickConclusionFill = () => {
    const photoNotes = includedPhotos
      .map((p) => p.legenda.trim())
      .filter(Boolean)
      .slice(0, 4);
    const goodItems = [...report.cabineEstrutura, ...report.inspecaoMecanica]
      .filter((i) => i.status === 'bom')
      .map((i) => i.label);
    const attentionItems = [...report.cabineEstrutura, ...report.inspecaoMecanica]
      .filter((i) => i.status === 'regular' || i.status === 'ruim')
      .map((i) => `${i.label} (${CONDITION_LABELS[i.status]})`);

    const vehicleName = `${report.identificacao.marca} ${report.identificacao.modelo}`.trim();
    const ano = [report.identificacao.anoFabricacao, report.identificacao.anoModelo]
      .filter(Boolean)
      .join('/');

    setReport((prev) => ({
      ...prev,
      conclusao: {
        ...prev.conclusao,
        pontosPositivos:
          prev.conclusao.pontosPositivos.trim() ||
          (goodItems.length > 0
            ? `Itens observados em boa condição visual: ${goodItems.slice(0, 8).join(', ')}.`
            : photoNotes.join(' · ')),
        problemasIdentificados:
          prev.conclusao.problemasIdentificados.trim() ||
          (attentionItems.length > 0
            ? `Pontos observados com atenção: ${attentionItems.join(', ')}.`
            : prev.conclusao.problemasIdentificados),
        conclusaoComercial:
          `${vehicleName}${ano ? ` (${ano})` : ''} apresentado com ${includedPhotos.length} foto(s) reais do anúncio para negociação comercial. ` +
          `Recomenda-se conferência presencial pelo comprador antes do fechamento.`,
        conclusaoOrigin: 'manual',
      },
      updatedAtIso: new Date().toISOString(),
    }));
    onNotify?.('Resumo preenchido automaticamente.', 'success');
  };

  const handleApplyAiSuggestion = (
    suggestion: InspectionAiSuggestion,
    textToApply: string,
    mode: 'aceita' | 'editada'
  ) => {
    const decidedAtIso = new Date().toISOString();
    setReport((prev) => {
      const next: CommercialInspectionReport = {
        ...prev,
        updatedAtIso: decidedAtIso,
        aiReview: prev.aiReview
          ? {
              ...prev.aiReview,
              suggestions: prev.aiReview.suggestions.map((s) =>
                s.id === suggestion.id
                  ? { ...s, decision: mode, editedText: textToApply, decidedAtIso }
                  : s
              ),
            }
          : null,
      };

      if (suggestion.targetSection === 'mecanica' && suggestion.targetItemId) {
        next.inspecaoMecanica = prev.inspecaoMecanica.map((item) =>
          item.id === suggestion.targetItemId
            ? {
                ...item,
                observacaoOriginal: item.observacaoOriginal ?? item.observacao,
                observacao: textToApply,
                origin: 'confirmado_responsavel',
              }
            : item
        );
      } else if (suggestion.targetSection === 'cabine' && suggestion.targetItemId) {
        next.cabineEstrutura = prev.cabineEstrutura.map((item) =>
          item.id === suggestion.targetItemId
            ? {
                ...item,
                observacaoOriginal: item.observacaoOriginal ?? item.observacao,
                observacao: textToApply,
                origin: 'confirmado_responsavel',
              }
            : item
        );
      } else if (suggestion.targetSection === 'implemento') {
        next.implemento = { ...prev.implemento, observacoes: textToApply };
      } else if (suggestion.targetSection === 'pontos_positivos') {
        next.conclusao = { ...prev.conclusao, pontosPositivos: textToApply };
      } else if (suggestion.targetSection === 'problemas') {
        next.conclusao = { ...prev.conclusao, problemasIdentificados: textToApply };
      } else if (suggestion.targetSection === 'reparos') {
        next.conclusao = { ...prev.conclusao, itensReparo: textToApply };
      } else if (suggestion.targetSection === 'observacoes_gerais' || suggestion.targetSection === 'resumo') {
        next.conclusao = { ...prev.conclusao, observacoesGerais: textToApply };
      } else if (suggestion.targetSection === 'conclusao') {
        next.conclusao = {
          ...prev.conclusao,
          conclusaoComercial: textToApply,
          conclusaoOrigin: 'confirmado_responsavel',
        };
      }

      return next;
    });
    onNotify?.('Sugestão aplicada.', 'success');
  };

  const handleRejectAiSuggestion = (suggestionId: string) => {
    setReport((prev) => ({
      ...prev,
      aiReview: prev.aiReview
        ? {
            ...prev.aiReview,
            suggestions: prev.aiReview.suggestions.map((s) =>
              s.id === suggestionId
                ? { ...s, decision: 'rejeitada', decidedAtIso: new Date().toISOString() }
                : s
            ),
          }
        : null,
    }));
  };

  const handleSaveManual = async () => {
    setIsSaving(true);
    setValidationError(null);
    saveLocalInspectionDraftBackup(actorUserId, truck.id, report);
    const res = await saveInspectionReportApi(report);
    setIsSaving(false);
    if (res.ok && res.report) {
      setReport(res.report);
      setAutosaveStatus('saved');
      void refreshHistory();
      onNotify?.('Rascunho do Dossiê Visual salvo.', 'success');
    } else {
      setAutosaveStatus('local');
      onNotify?.(res.error || 'Rascunho mantido localmente.', 'warning');
    }
  };

  const handleEmitAndDownloadPdf = async (mode: 'completo' | 'resumo') => {
    const check = validateInspectionReportForEmission(report);
    if (!check.ok) {
      setValidationError(check.error);
      onNotify?.(check.error, 'error');
      return;
    }
    setValidationError(null);
    if (mode === 'completo') setIsGeneratingPdf(true);
    else setIsGeneratingSummaryPdf(true);

    try {
      let reportToExport = report;
      const emitRes = await emitInspectionVersionApi(
        report,
        currentUser?.nome || report.identificacao.responsavelPreenchimento
      );
      if (emitRes.ok && emitRes.report) {
        reportToExport = emitRes.report;
        setReport(emitRes.report);
        clearLocalInspectionDraftBackup(actorUserId, truck.id);
        void refreshHistory();
      }

      const filename =
        mode === 'completo'
          ? await generateCommercialInspectionPdf(reportToExport)
          : await generateCommercialInspectionSummaryPdf(reportToExport);

      onNotify?.(
        mode === 'completo'
          ? `PDF baixado com sucesso (${filename}).`
          : `Resumo WhatsApp baixado (${filename}).`,
        'success'
      );
    } catch (err: any) {
      onNotify?.(err?.message || 'Erro ao gerar o PDF.', 'error');
    } finally {
      setIsGeneratingPdf(false);
      setIsGeneratingSummaryPdf(false);
    }
  };

  const handleShareWhatsapp = async () => {
    const msg = buildInspectionWhatsappMessage(report);
    const rawDigits = (report.identificacao.revendaTelefone || truck.whatsapp || '').replace(/\D/g, '');
    const waUrl = rawDigits
      ? `https://wa.me/${rawDigits.length <= 11 ? `55${rawDigits}` : rawDigits}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(msg);
    } catch {
      // ignore clipboard errors
    }
    const anchor = document.createElement('a');
    anchor.href = waUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.click();
    onNotify?.('Texto copiado e WhatsApp aberto. Anexe o PDF baixado na conversa.', 'info');
  };

  const handleLoadFromHistory = (saved: CommercialInspectionReport) => {
    setReport(saved);
    setActiveStep('PHOTOS');
    onNotify?.(`Dossiê ${saved.codigoDocumento} (v${saved.versaoAtual}) carregado.`, 'info');
  };

  const handleDeleteHistoryReport = async (reportId: string) => {
    const res = await deleteInspectionReportApi(reportId);
    if (res.ok) {
      setHistoryList((prev) => prev.filter((r) => r.id !== reportId));
      onNotify?.('Dossiê excluído do histórico.', 'success');
    } else {
      onNotify?.(res.error || 'Erro ao excluir dossiê.', 'error');
    }
  };

  const handleResetFromListing = () => {
    const fresh = importTruckIntoInspectionDraft(truck, {
      actorUser: currentUser,
      sellerProfile,
      isVipPro,
    });
    setReport(fresh);
    clearLocalInspectionDraftBackup(actorUserId, truck.id);
    onNotify?.('Fotos e dados reimportados do anúncio.', 'info');
  };

  const currentStepIdx = WIZARD_STEPS.findIndex((s) => s.id === activeStep);
  const goPrev = () => {
    if (currentStepIdx > 0) setActiveStep(WIZARD_STEPS[currentStepIdx - 1].id);
  };
  const goNext = () => {
    if (currentStepIdx < WIZARD_STEPS.length - 2) {
      setActiveStep(WIZARD_STEPS[currentStepIdx + 1].id);
    }
  };

  const renderCompactChecklist = (section: 'inspecaoMecanica' | 'cabineEstrutura') => {
    const items = report[section];
    return (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
          <span className="text-xs text-slate-600 font-medium">
            Marque apenas o que foi observado nas fotos ou presencialmente:
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleBulkChecklistStatus(section, 'bom')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Marcar tudo Bom
            </button>
            <button
              type="button"
              onClick={() => handleBulkChecklistStatus(section, 'nao_verificado')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-semibold"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Limpar
            </button>
          </div>
        </div>

        <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden bg-white">
          {items.map((item) => (
            <div
              key={item.id}
              className="px-3 py-1.5 flex flex-col lg:flex-row lg:items-center gap-2 hover:bg-slate-50/70"
            >
              <div className="flex flex-wrap items-center justify-between lg:justify-start gap-2 lg:w-[410px] shrink-0">
                <span className="text-xs font-semibold text-slate-800 min-w-[144px]">
                  {item.label}
                </span>
                <div className="inline-flex items-center gap-1">
                  {SHORT_CONDITIONS.map((opt) => {
                    const active = item.status === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        title={CONDITION_LABELS[opt.value]}
                        onClick={() => updateChecklist(section, item.id, { status: opt.value })}
                        className={`px-2 py-1 rounded-md text-[11px] font-bold border transition-colors ${
                          active
                            ? opt.activeClass
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {opt.short}
                      </button>
                    );
                  })}
                </div>
              </div>

              <input
                type="text"
                value={item.observacao}
                onChange={(e) => updateChecklist(section, item.id, { observacao: e.target.value })}
                placeholder="Obs. visual (opcional)..."
                className="flex-1 min-w-0 px-2.5 py-1 text-xs rounded-lg border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-blue-500 focus:outline-none"
              />
            </div>
          ))}
        </div>
      </div>
    );
  };

  const evaluatedItemsForPreview = useMemo(
    () => [
      ...report.cabineEstrutura.filter((i) => i.status !== 'nao_verificado'),
      ...report.inspecaoMecanica.filter((i) => i.status !== 'nao_verificado'),
    ],
    [report.cabineEstrutura, report.inspecaoMecanica]
  );

  const anoDisplay =
    [report.identificacao.anoFabricacao, report.identificacao.anoModelo].filter(Boolean).join('/') ||
    'N/I';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white w-full max-w-5xl max-h-[94vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Compact Header */}
        <div className="bg-[#040f26] text-white px-4 py-3 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-400/30 flex items-center justify-center shrink-0">
              <Camera className="w-5 h-5 text-amber-400" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-bold tracking-tight truncate">
                  Dossiê Visual do Veículo
                </h2>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-white/10 text-amber-300">
                  {report.codigoDocumento} · v{report.versaoAtual}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 truncate">
                {report.identificacao.marca} {report.identificacao.modelo}{' '}
                {report.identificacao.anoModelo ? `· ${report.identificacao.anoModelo}` : ''} ·{' '}
                {planPolicy.tierLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Compact 4-Tab Bar */}
        <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {WIZARD_STEPS.map((step) => {
              const active = activeStep === step.id;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setActiveStep(step.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    active
                      ? 'bg-[#0c204a] text-white shadow-sm'
                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {step.id === 'PHOTOS' && <Camera className="w-3.5 h-3.5" />}
                  {step.id === 'PREVIEW' && <Eye className="w-3.5 h-3.5" />}
                  {step.id === 'HISTORY' && <History className="w-3.5 h-3.5" />}
                  <span>{step.label}</span>
                  {step.id === 'HISTORY' && historyList.length > 0 && (
                    <span className="px-1.5 rounded-full bg-amber-400 text-[#040f26] text-[10px]">
                      {historyList.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 text-[11px] font-semibold">
            <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800">
              {includedPhotos.length} fotos
            </span>
            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
              {metrics.bom} Bom
            </span>
            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800">
              {metrics.regular} Reg.
            </span>
            <span className="px-2 py-0.5 rounded bg-red-100 text-red-800">
              {metrics.ruim} Atenção
            </span>
          </div>
        </div>

        {/* Validation Alert */}
        {validationError && (
          <div className="mx-4 mt-3 px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2 shrink-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        {/* Main Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* ============================================================== */}
          {/* ETAPA 1 — FOTOS DO ANÚNCIO E ANÁLISE VISUAL POR IA             */}
          {/* ============================================================== */}
          {activeStep === 'PHOTOS' && (
            <div className="space-y-4">
              {/* Explicit Commercial Non-Inspection Justification Banner */}
              <div className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 flex items-start gap-2.5">
                <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-950 leading-relaxed">
                  <strong className="font-bold">
                    Dossiê Visual baseado nas fotos — NÃO é vistoria veicular oficial:
                  </strong>{' '}
                  este documento descreve o veículo a partir das fotografias reais do anúncio e da
                  observação visual comercial. Ele{' '}
                  <strong>não substitui vistoria oficial, laudo cautelar nem consulta documental</strong>{' '}
                  — por isso não pedimos RENAVAM, chassi ou documentos.
                </div>
              </div>

              {/* Tight Action Strip: Analyze Photos with AI + Add Photos */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isAiLoading || includedPhotos.length === 0}
                    onClick={() => void handleRunPhotoAiAnalysis()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm disabled:opacity-60"
                  >
                    {isAiLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    {isAiLoading ? 'Analisando fotos...' : 'Analisar Fotos com IA'}
                  </button>

                  <select
                    value={newPhotoCategory}
                    onChange={(e) => setNewPhotoCategory(e.target.value as InspectionPhotoCategory)}
                    className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white font-medium"
                  >
                    {Object.entries(PHOTO_CATEGORY_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-xs font-bold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Adicionar Fotos
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleUploadComplementaryPhoto}
                    className="hidden"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleResetFromListing}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Reimportar do anúncio
                </button>
              </div>

              {aiError && (
                <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{aiError}</span>
                </div>
              )}

              {/* Gemini Vision Photo Review Card (when available) */}
              {report.aiReview && (
                <div className="rounded-xl bg-indigo-50/80 border border-indigo-200 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Wand2 className="w-4 h-4 text-indigo-700" />
                      <span className="text-xs font-extrabold text-indigo-950">
                        Leitura Visual da IA
                        {typeof report.aiReview.analyzedPhotoCount === 'number' &&
                        report.aiReview.analyzedPhotoCount > 0
                          ? ` (${report.aiReview.analyzedPhotoCount} foto(s) analisada(s))`
                          : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleApplyPhotoAiResults}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Aplicar leitura das fotos no Dossiê
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowDetailedAiSuggestions((v) => !v)}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-indigo-200 text-indigo-800 text-xs font-semibold hover:bg-indigo-100"
                      >
                        {showDetailedAiSuggestions ? 'Ocultar detalhes' : 'Ver detalhes'}
                      </button>
                    </div>
                  </div>

                  {report.aiReview.summaryText && (
                    <p className="text-xs text-slate-800 leading-relaxed bg-white/80 rounded-lg p-2.5 border border-indigo-100">
                      {report.aiReview.summaryText}
                    </p>
                  )}

                  {report.aiReview.checklistUpdates && report.aiReview.checklistUpdates.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {report.aiReview.checklistUpdates.map((upd) => (
                        <span
                          key={`${upd.section}-${upd.itemId}`}
                          className="text-[11px] px-2 py-0.5 rounded-md bg-white border border-indigo-200 text-slate-700"
                        >
                          <strong>{upd.label}:</strong> {CONDITION_LABELS[upd.suggestedStatus]}
                        </span>
                      ))}
                    </div>
                  )}

                  {showDetailedAiSuggestions && (
                    <CommercialInspectionAiPanel
                      review={report.aiReview}
                      isLoading={isAiLoading}
                      errorMessage={aiError}
                      onRunAiAnalysis={handleRunPhotoAiAnalysis}
                      onApplySuggestion={handleApplyAiSuggestion}
                      onRejectSuggestion={handleRejectAiSuggestion}
                    />
                  )}
                </div>
              )}

              {/* Photo Cards Grid — each photo has angle selector + editable visual note */}
              {report.fotografias.length === 0 ? (
                <div className="py-10 text-center bg-slate-50 border border-dashed border-slate-300 rounded-xl space-y-2">
                  <Camera className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-xs text-slate-600 font-semibold">
                    Nenhuma foto encontrada neste anúncio. Adicione fotos para montar o Dossiê Visual.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {report.fotografias.map((photo, index) => (
                    <div
                      key={photo.id}
                      className={`rounded-xl border overflow-hidden bg-white flex flex-col transition-all ${
                        photo.incluirNoLaudo
                          ? 'border-blue-500 ring-1 ring-blue-500/40 shadow-sm'
                          : 'border-slate-200 opacity-60'
                      }`}
                    >
                      <div className="relative h-36 bg-slate-100">
                        <img
                          src={photo.url}
                          alt={photo.legenda || `Foto ${index + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute top-2 left-2 flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setReport((prev) => ({
                                ...prev,
                                fotografias: prev.fotografias.map((p) =>
                                  p.id === photo.id
                                    ? { ...p, incluirNoLaudo: !p.incluirNoLaudo }
                                    : p
                                ),
                              }))
                            }
                            className={`px-2 py-0.5 rounded-md text-[11px] font-bold shadow-sm ${
                              photo.incluirNoLaudo
                                ? 'bg-blue-600 text-white'
                                : 'bg-slate-800/80 text-white'
                            }`}
                          >
                            {photo.incluirNoLaudo ? (index === 0 ? 'Capa · Incluída' : 'Incluída') : 'Oculta'}
                          </button>
                        </div>
                        {photo.origem === 'complementar' && (
                          <button
                            type="button"
                            onClick={() =>
                              setReport((prev) => ({
                                ...prev,
                                fotografias: prev.fotografias.filter((p) => p.id !== photo.id),
                              }))
                            }
                            className="absolute top-2 right-2 p-1 rounded-md bg-red-600 text-white hover:bg-red-700"
                            title="Remover foto"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="p-2.5 space-y-1.5 flex-1 flex flex-col">
                        <select
                          value={photo.categoria}
                          onChange={(e) =>
                            setReport((prev) => ({
                              ...prev,
                              fotografias: prev.fotografias.map((p) =>
                                p.id === photo.id
                                  ? { ...p, categoria: e.target.value as InspectionPhotoCategory }
                                  : p
                              ),
                            }))
                          }
                          className="w-full px-2 py-1 text-xs font-bold rounded-lg border border-slate-200 bg-slate-50 text-slate-800"
                        >
                          {Object.entries(PHOTO_CATEGORY_LABELS).map(([k, lbl]) => (
                            <option key={k} value={k}>
                              {lbl}
                            </option>
                          ))}
                        </select>
                        <textarea
                          rows={2}
                          value={photo.legenda}
                          onChange={(e) =>
                            setReport((prev) => ({
                              ...prev,
                              fotografias: prev.fotografias.map((p) =>
                                p.id === photo.id ? { ...p, legenda: e.target.value } : p
                              ),
                            }))
                          }
                          placeholder="O que aparece nesta foto? (ou clique em 'Analisar Fotos com IA')"
                          className="w-full px-2 py-1 text-xs rounded-lg border border-slate-200 focus:border-blue-500 focus:outline-none resize-none"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* ETAPA 2 — DADOS BÁSICOS, CONFERÊNCIA RÁPIDA E CONCLUSÃO        */}
          {/* ============================================================== */}
          {activeStep === 'DETAILS' && (
            <div className="space-y-4">
              {/* Compact Basic Vehicle Data (NO RENAVAM / Chassi / Docs) */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
                  Dados básicos do anúncio (sem documentação)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                      Marca *
                    </label>
                    <input
                      type="text"
                      value={report.identificacao.marca}
                      onChange={(e) => updateIdent('marca', e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                      Modelo *
                    </label>
                    <input
                      type="text"
                      value={report.identificacao.modelo}
                      onChange={(e) => updateIdent('modelo', e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                      Ano Fab. / Mod.
                    </label>
                    <div className="grid grid-cols-2 gap-1">
                      <input
                        type="text"
                        value={report.identificacao.anoFabricacao}
                        onChange={(e) => updateIdent('anoFabricacao', e.target.value)}
                        placeholder="Fab"
                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                      />
                      <input
                        type="text"
                        value={report.identificacao.anoModelo}
                        onChange={(e) => updateIdent('anoModelo', e.target.value)}
                        placeholder="Mod"
                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                      Placa (opcional)
                    </label>
                    <input
                      type="text"
                      value={report.identificacao.placa}
                      onChange={(e) => updateIdent('placa', e.target.value.toUpperCase())}
                      placeholder="ABC1D23"
                      className="w-full px-2.5 py-1.5 text-xs uppercase rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                      KM Indicado
                    </label>
                    <input
                      type="text"
                      value={report.identificacao.quilometragemIndicada}
                      onChange={(e) => updateIdent('quilometragemIndicada', e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                      Tração / Câmbio
                    </label>
                    <div className="grid grid-cols-2 gap-1">
                      <input
                        type="text"
                        value={report.identificacao.tracao}
                        onChange={(e) => updateIdent('tracao', e.target.value)}
                        placeholder="6x2"
                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                      />
                      <input
                        type="text"
                        value={report.identificacao.cambio}
                        onChange={(e) => updateIdent('cambio', e.target.value)}
                        placeholder="Câmbio"
                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                      Local / Data
                    </label>
                    <div className="grid grid-cols-2 gap-1">
                      <input
                        type="text"
                        value={report.identificacao.localInspecao}
                        onChange={(e) => updateIdent('localInspecao', e.target.value)}
                        placeholder="Cidade/UF"
                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                      />
                      <input
                        type="date"
                        value={report.identificacao.dataInspecao}
                        onChange={(e) => updateIdent('dataInspecao', e.target.value)}
                        className="w-full px-1.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                      Responsável *
                    </label>
                    <input
                      type="text"
                      value={report.identificacao.responsavelPreenchimento}
                      onChange={(e) => updateIdent('responsavelPreenchimento', e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Compact Visual Checklist Sub-tabs */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      {
                        id: 'cabine' as ChecklistSubTab,
                        label: `Cabine e Lataria (${cabineCheckedCount}/${report.cabineEstrutura.length})`,
                      },
                      {
                        id: 'pneus' as ChecklistSubTab,
                        label: `Pneus (${report.pneusEixos.configuracao.toUpperCase()})`,
                      },
                      {
                        id: 'implemento' as ChecklistSubTab,
                        label:
                          report.implemento.categoria === 'nenhum'
                            ? 'Implemento (Opcional)'
                            : `Implemento: ${IMPLEMENT_CATEGORY_LABELS[report.implemento.categoria]}`,
                      },
                      {
                        id: 'mecanica' as ChecklistSubTab,
                        label: `Mecânica Aparente (${mecanicaCheckedCount}/${report.inspecaoMecanica.length})`,
                      },
                    ] as const
                  ).map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setChecklistTab(sub.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                        checklistTab === sub.id
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>

                {checklistTab === 'cabine' && renderCompactChecklist('cabineEstrutura')}
                {checklistTab === 'mecanica' && renderCompactChecklist('inspecaoMecanica')}

                {checklistTab === 'pneus' && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-xs font-bold text-slate-700 mr-1">Eixos:</span>
                        {AXLE_OPTIONS.map((cfg) => (
                          <button
                            key={cfg}
                            type="button"
                            onClick={() => handleAxleConfigChange(cfg)}
                            className={`px-2 py-1 rounded-md text-xs font-bold border ${
                              report.pneusEixos.configuracao === cfg
                                ? 'bg-[#0c204a] text-white border-[#0c204a]'
                                : 'bg-white text-slate-700 border-slate-200'
                            }`}
                          >
                            {cfg.toUpperCase()}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleBulkTiresGood}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                          Todos Bom
                        </button>
                        <button
                          type="button"
                          onClick={handleAddCustomTire}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Posição
                        </button>
                      </div>
                    </div>

                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white overflow-hidden">
                      {report.pneusEixos.pneus.map((tire, idx) => (
                        <div
                          key={tire.id}
                          className="p-2 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                        >
                          <div className="sm:col-span-3 text-xs font-bold text-slate-800">
                            {tire.posicao}
                          </div>
                          <div className="sm:col-span-4 flex items-center gap-1">
                            {TIRE_CONDITIONS.map((opt) => (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() =>
                                  setReport((prev) => ({
                                    ...prev,
                                    pneusEixos: {
                                      ...prev.pneusEixos,
                                      pneus: prev.pneusEixos.pneus.map((t, i) =>
                                        i === idx ? { ...t, condicao: opt.value } : t
                                      ),
                                    },
                                  }))
                                }
                                className={`px-2 py-1 rounded text-[11px] font-bold border ${
                                  tire.condicao === opt.value
                                    ? opt.activeClass
                                    : 'bg-white text-slate-600 border-slate-200'
                                }`}
                              >
                                {opt.short}
                              </button>
                            ))}
                          </div>
                          <input
                            type="text"
                            value={tire.marca}
                            onChange={(e) =>
                              setReport((prev) => ({
                                ...prev,
                                pneusEixos: {
                                  ...prev.pneusEixos,
                                  pneus: prev.pneusEixos.pneus.map((t, i) =>
                                    i === idx ? { ...t, marca: e.target.value } : t
                                  ),
                                },
                              }))
                            }
                            placeholder="Marca / medida"
                            className="sm:col-span-3 px-2 py-1 text-xs rounded border border-slate-200"
                          />
                          <input
                            type="text"
                            value={tire.sulcoMm}
                            onChange={(e) =>
                              setReport((prev) => ({
                                ...prev,
                                pneusEixos: {
                                  ...prev.pneusEixos,
                                  pneus: prev.pneusEixos.pneus.map((t, i) =>
                                    i === idx ? { ...t, sulcoMm: e.target.value } : t
                                  ),
                                },
                              }))
                            }
                            placeholder="Sulco mm"
                            className="sm:col-span-2 px-2 py-1 text-xs rounded border border-slate-200"
                          />
                        </div>
                      ))}
                    </div>

                    <input
                      type="text"
                      value={report.pneusEixos.observacoesGerais}
                      onChange={(e) =>
                        setReport((prev) => ({
                          ...prev,
                          pneusEixos: { ...prev.pneusEixos, observacoesGerais: e.target.value },
                        }))
                      }
                      placeholder="Observação geral sobre pneus (ex: dianteiros bons nas fotos, tração meia-vida)..."
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300"
                    />
                  </div>
                )}

                {checklistTab === 'implemento' && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {IMPLEMENT_OPTIONS.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() =>
                            setReport((prev) => ({
                              ...prev,
                              implemento: { ...prev.implemento, categoria: cat },
                            }))
                          }
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border ${
                            report.implemento.categoria === cat
                              ? 'bg-[#0c204a] text-white border-[#0c204a]'
                              : 'bg-white text-slate-700 border-slate-200'
                          }`}
                        >
                          {IMPLEMENT_CATEGORY_LABELS[cat]}
                        </button>
                      ))}
                    </div>

                    {report.implemento.categoria !== 'nenhum' && (
                      <div className="space-y-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={report.implemento.fabricante}
                            onChange={(e) =>
                              setReport((prev) => ({
                                ...prev,
                                implemento: { ...prev.implemento, fabricante: e.target.value },
                              }))
                            }
                            placeholder="Fabricante (ex: Randon)"
                            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                          />
                          <input
                            type="text"
                            value={report.implemento.ano}
                            onChange={(e) =>
                              setReport((prev) => ({
                                ...prev,
                                implemento: { ...prev.implemento, ano: e.target.value },
                              }))
                            }
                            placeholder="Ano"
                            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                          />
                          <input
                            type="text"
                            value={report.implemento.capacidadeVolumetrica}
                            onChange={(e) =>
                              setReport((prev) => ({
                                ...prev,
                                implemento: {
                                  ...prev.implemento,
                                  capacidadeVolumetrica: e.target.value,
                                },
                              }))
                            }
                            placeholder="Capacidade / Comprimento"
                            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {(
                            [
                              { key: 'estadoEstrutural', label: 'Estado estrutural' },
                              ...(IMPLEMENT_RELEVANT_FIELDS[report.implemento.categoria] || []).map(
                                (k) => ({ key: k, label: k })
                              ),
                            ] as Array<{
                              key: keyof CommercialInspectionReport['implemento'];
                              label: string;
                            }>
                          ).map((field) => {
                            const currentVal = report.implemento[field.key] as InspectionCondition;
                            return (
                              <div
                                key={field.key}
                                className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5"
                              >
                                <span className="text-xs font-semibold text-slate-700">
                                  {field.label}
                                </span>
                                <div className="flex items-center gap-1">
                                  {SHORT_CONDITIONS.slice(0, 4).map((opt) => (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      onClick={() =>
                                        setReport((prev) => ({
                                          ...prev,
                                          implemento: { ...prev.implemento, [field.key]: opt.value },
                                        }))
                                      }
                                      className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                                        currentVal === opt.value
                                          ? opt.activeClass
                                          : 'bg-white text-slate-600 border-slate-200'
                                      }`}
                                    >
                                      {opt.short}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Compact Conclusion Box */}
              <div className="space-y-2.5 border-t border-slate-200 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-800">
                    Resumo e Conclusão Comercial
                  </h3>
                  <button
                    type="button"
                    onClick={handleQuickConclusionFill}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Montar resumo automático
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  <textarea
                    rows={2}
                    value={report.conclusao.pontosPositivos}
                    onChange={(e) =>
                      setReport((prev) => ({
                        ...prev,
                        conclusao: { ...prev.conclusao, pontosPositivos: e.target.value },
                      }))
                    }
                    placeholder="Destaques visuais positivos observados nas fotos..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                  />
                  <textarea
                    rows={2}
                    value={report.conclusao.problemasIdentificados}
                    onChange={(e) =>
                      setReport((prev) => ({
                        ...prev,
                        conclusao: { ...prev.conclusao, problemasIdentificados: e.target.value },
                      }))
                    }
                    placeholder="Pontos de atenção / detalhes visíveis (opcional)..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                  />
                </div>
                <textarea
                  rows={2}
                  value={report.conclusao.conclusaoComercial}
                  onChange={(e) =>
                    setReport((prev) => ({
                      ...prev,
                      conclusao: {
                        ...prev.conclusao,
                        conclusaoComercial: e.target.value,
                        conclusaoOrigin: 'manual',
                      },
                    }))
                  }
                  placeholder="Conclusão comercial final (ex: Veículo disponível para visita presencial e conferência)..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                />
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* ETAPA 3 — PRÉVIA NATIVA HTML (NUNCA BLOQUEADA PELO NAVEGADOR)  */}
          {/* ============================================================== */}
          {activeStep === 'PREVIEW' && (
            <div className="space-y-3">
              {/* Tight PDF Download & Share Action Strip */}
              <div className="flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                <button
                  type="button"
                  disabled={isGeneratingPdf}
                  onClick={() => void handleEmitAndDownloadPdf('completo')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0c204a] hover:bg-[#14306d] text-white text-xs font-bold disabled:opacity-60"
                >
                  {isGeneratingPdf ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  Baixar PDF Completo
                </button>
                <button
                  type="button"
                  disabled={isGeneratingSummaryPdf}
                  onClick={() => void handleEmitAndDownloadPdf('resumo')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold disabled:opacity-60"
                >
                  {isGeneratingSummaryPdf ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileText className="w-4 h-4" />
                  )}
                  Resumo 1 Pág. WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareWhatsapp()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  <MessageCircle className="w-4 h-4" />
                  Enviar no WhatsApp
                </button>
              </div>

              {/* Native HTML A4 Document Preview Sheet (zero iframe/blob blocking!) */}
              <div className="bg-slate-200/70 p-3 sm:p-5 rounded-xl border border-slate-300">
                <div className="bg-white max-w-3xl mx-auto rounded-xl shadow-lg border border-slate-200 overflow-hidden">
                  {/* Sheet Masthead */}
                  <div className="bg-[#040f26] text-white px-5 py-4 border-b-4 border-amber-400 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-bold tracking-widest text-slate-300 uppercase">
                        CAMINHÕES À VENDA
                      </div>
                      <div className="text-lg font-black text-amber-400 tracking-tight">
                        DOSSIÊ VISUAL DO VEÍCULO
                      </div>
                      <div className="text-[11px] text-slate-300">
                        Apresentação fotográfica e conferência visual — não é vistoria oficial
                      </div>
                    </div>
                    <div className="bg-[#0c204a] border border-amber-400/50 rounded-lg px-3 py-1.5 text-right">
                      <div className="text-[10px] text-slate-300 uppercase font-bold">Código</div>
                      <div className="text-xs font-mono font-bold text-amber-300">
                        {report.codigoDocumento}
                      </div>
                      <div className="text-[10px] text-slate-200">
                        v{report.versaoAtual} · {formatBrDate(report.identificacao.dataInspecao)}
                      </div>
                    </div>
                  </div>

                  <div className="p-5 space-y-4">
                    {/* Upfront Amber Notice */}
                    <div className="rounded-lg bg-amber-50 border border-amber-300 px-3 py-2 text-[11px] text-amber-950 leading-relaxed">
                      <strong>AVISO IMPORTANTE:</strong> {MANDATORY_INSPECTION_DISCLAIMER}
                    </div>

                    {/* Vehicle Headline + Price */}
                    <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-base font-black text-[#040f26]">
                          {report.identificacao.marca} {report.identificacao.modelo}{' '}
                          {report.identificacao.versao}
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          Ano {anoDisplay} · Tração {report.identificacao.tracao || 'N/I'} · KM{' '}
                          {report.identificacao.quilometragemIndicada || 'N/I'} · Placa{' '}
                          {report.identificacao.placa || 'Não informada'}
                        </div>
                      </div>
                      {report.identificacao.precoAnunciado && report.identificacao.precoAnunciado > 0 && (
                        <div className="bg-blue-600 text-white px-3 py-1.5 rounded-lg text-right">
                          <div className="text-[9px] uppercase font-bold text-blue-100">
                            Valor Anunciado
                          </div>
                          <div className="text-sm font-black">
                            {formatCurrencyBRL(report.identificacao.precoAnunciado)}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Photo Gallery Preview */}
                    <div className="space-y-2">
                      <div className="bg-[#0c204a] text-white px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wide">
                        Galeria Fotográfica e Anotações Visuais ({includedPhotos.length} fotos)
                      </div>
                      {includedPhotos.length === 0 ? (
                        <p className="text-xs text-slate-500">Nenhuma foto selecionada.</p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {includedPhotos.map((photo, idx) => (
                            <div
                              key={photo.id}
                              className="rounded-lg border border-slate-200 overflow-hidden bg-slate-50"
                            >
                              <img
                                src={photo.url}
                                alt={photo.legenda || `Foto ${idx + 1}`}
                                className="w-full h-40 object-cover"
                              />
                              <div className="p-2">
                                <div className="text-[10px] font-extrabold uppercase text-[#0c204a]">
                                  {PHOTO_CATEGORY_LABELS[photo.categoria] || photo.categoria}
                                </div>
                                <p className="text-xs text-slate-700 mt-0.5">
                                  {photo.legenda.trim() || 'Registro fotográfico do anúncio.'}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Evaluated Visual Checklist Items */}
                    {evaluatedItemsForPreview.length > 0 && (
                      <div className="space-y-2">
                        <div className="bg-[#0c204a] text-white px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wide">
                          Conferência Visual ({evaluatedItemsForPreview.length} itens avaliados)
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {evaluatedItemsForPreview.map((item) => (
                            <div
                              key={item.id}
                              className="flex items-start justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/70 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-slate-800">{item.label}</div>
                                {item.observacao && (
                                  <div className="text-[11px] text-slate-600">{item.observacao}</div>
                                )}
                              </div>
                              <span
                                className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-bold ${
                                  item.status === 'bom'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : item.status === 'regular'
                                      ? 'bg-amber-100 text-amber-800'
                                      : item.status === 'ruim'
                                        ? 'bg-red-100 text-red-800'
                                        : 'bg-slate-200 text-slate-700'
                                }`}
                              >
                                {CONDITION_LABELS[item.status]}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Conclusion */}
                    <div className="space-y-2">
                      <div className="bg-[#0c204a] text-white px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wide">
                        Conclusão Comercial
                      </div>
                      {report.conclusao.pontosPositivos.trim() && (
                        <div className="p-2.5 rounded-lg bg-emerald-50/60 border-l-4 border-emerald-600 text-xs text-slate-800">
                          <div className="font-bold text-emerald-800 text-[11px] uppercase mb-0.5">
                            Destaques Visuais
                          </div>
                          {report.conclusao.pontosPositivos}
                        </div>
                      )}
                      {report.conclusao.problemasIdentificados.trim() && (
                        <div className="p-2.5 rounded-lg bg-amber-50/70 border-l-4 border-amber-500 text-xs text-slate-800">
                          <div className="font-bold text-amber-800 text-[11px] uppercase mb-0.5">
                            Pontos de Atenção
                          </div>
                          {report.conclusao.problemasIdentificados}
                        </div>
                      )}
                      <div className="p-2.5 rounded-lg bg-blue-50/70 border-l-4 border-blue-600 text-xs text-slate-800">
                        <div className="font-bold text-blue-800 text-[11px] uppercase mb-0.5">
                          Conclusão
                        </div>
                        {report.conclusao.conclusaoComercial.trim() ||
                          'Veículo apresentado para negociação comercial com base nas fotos do anúncio e conferência visual registrada nesta data.'}
                      </div>
                    </div>

                    {/* Signatures Preview */}
                    <div className="grid grid-cols-2 gap-4 pt-3 border-t border-slate-200 text-center text-[11px] text-slate-600">
                      <div className="pt-5 border-t border-slate-300">
                        <strong className="text-slate-800 block">Responsável pelo Dossiê</strong>
                        {report.identificacao.responsavelPreenchimento || 'Não informado'}
                      </div>
                      <div className="pt-5 border-t border-slate-300">
                        <strong className="text-slate-800 block">Revenda / Anunciante</strong>
                        {report.identificacao.revendaResponsavel || 'Não informado'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* ABA HISTÓRICO                                                  */}
          {/* ============================================================== */}
          {activeStep === 'HISTORY' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  Dossiês salvos deste anúncio
                </h3>
                <button
                  type="button"
                  onClick={() => void refreshHistory()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Atualizar
                </button>
              </div>

              {loadingHistory ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Carregando histórico...
                </div>
              ) : historyList.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
                  Nenhum dossiê salvo ainda para este anúncio.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white overflow-hidden">
                  {historyList.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900 font-mono">
                            {item.codigoDocumento}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                            v{item.versaoAtual} · {item.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {item.identificacao.marca} {item.identificacao.modelo} · Responsável:{' '}
                          {item.identificacao.responsavelPreenchimento || 'N/I'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleLoadFromHistory(item)}
                          className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                        >
                          Abrir
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteHistoryReport(item.id)}
                          className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 border border-red-200"
                          title="Excluir"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Persistent Legal Disclaimer Footer + Informational Modal */}
        <VisualDossierLegalFooter />

        {/* Compact Footer with tightly grouped buttons */}
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 text-[11px] text-slate-600">
            <span>
              {autosaveStatus === 'saving'
                ? 'Salvando...'
                : autosaveStatus === 'saved'
                  ? 'Salvo automaticamente'
                  : autosaveStatus === 'local'
                    ? 'Salvo localmente'
                    : 'Pronto'}
            </span>
            {missingFields.length > 0 && (
              <span className="hidden sm:inline text-amber-700">
                · Opcional: {missingFields.slice(0, 2).join(', ')}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {currentStepIdx > 0 && activeStep !== 'HISTORY' && (
              <button
                type="button"
                onClick={goPrev}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Voltar
              </button>
            )}
            {activeStep !== 'PREVIEW' && activeStep !== 'HISTORY' && (
              <button
                type="button"
                onClick={goNext}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
              >
                Avançar
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void handleSaveManual()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-800 disabled:opacity-60"
            >
              {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Salvar
            </button>
            {activeStep !== 'PREVIEW' ? (
              <button
                type="button"
                onClick={() => setActiveStep('PREVIEW')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0c204a] hover:bg-[#14306d] text-white text-xs font-bold"
              >
                <Eye className="w-3.5 h-3.5" />
                Ver Prévia &amp; PDF
              </button>
            ) : (
              <button
                type="button"
                disabled={isGeneratingPdf}
                onClick={() => void handleEmitAndDownloadPdf('completo')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0c204a] hover:bg-[#14306d] text-white text-xs font-bold disabled:opacity-60"
              >
                {isGeneratingPdf ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                Baixar PDF
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
