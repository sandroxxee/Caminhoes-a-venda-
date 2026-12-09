import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import {
  ArrowLeft,
  Download,
  Upload,
  Building2,
  Sparkles,
  Flame,
  BarChart3,
  Landmark,
  ShieldCheck,
  CheckCircle2,
  RefreshCw,
  FileText,
  Phone,
  MapPin,
  Layers,
  Trash2,
  RotateCcw,
  Megaphone,
  MessageSquare,
  Database,
  Store,
  Copy,
  Check,
  Printer,
  ExternalLink,
  Tag,
} from 'lucide-react';
import { type BillingCycle } from '../utils/pixCheckout';
import { formatCurrencyBRL, formatDateBR } from '../utils/bankValuation';
import { generateDealerCommercialProposalPdf } from '../utils/dealerCommercialProposalPdf';
import { generateDynamicDealerProposalPdf } from '../utils/dealerDynamicProposalPdf';
import {
  buildDealerProposalWhatsAppUrl,
  buildProposalWhatsAppPitch,
  calculateCommercialProposalPricing,
  clampCommercialDiscountPct,
  clampProposalValidityDays,
  clampTrialDays,
  COMMERCIAL_PROPOSAL_PRESETS,
  type CommercialPresetId,
} from '../utils/dealerProposalPricing';
import { BrandTruckGraphic } from '../components/Header';
import { Icon3DCreditCard } from '../components/Icons3D';

export interface DealerProposalFormState {
  protocolo: string;
  dataEmissao: string;
  validadeDias: number;
  presetId: CommercialPresetId;
  revendaNome: string;
  revendaCnpj: string;
  responsavelNome: string;
  cidadeUf: string;
  revendaWhatsapp: string;
  revendaLogoUrl: string;
  estoqueEstimado: number;
  planoRecomendadoId: string;
  billingCycle: BillingCycle;
  extraDiscountPct: number;
  trialDays: number;
  destaqueVitrineBlindada: boolean;
  destaqueEstoqueFipeIa: boolean;
  destaqueEstudioIa: boolean;
  destaqueFeiraoVip: boolean;
  destaqueCentralMulticanal: boolean;
  destaqueLaudoXml: boolean;
  destaqueChatOpenGraph: boolean;
  destaqueAnalytics: boolean;
  condicaoEspecial: string;
  observacaoCotas: string;
  consultorNome: string;
  consultorWhatsapp: string;
  consultorEmail: string;
}

function buildProposalProtocol(): string {
  const now = new Date();
  const ymd = now.toISOString().slice(0, 10).replace(/-/g, '');
  const rand = String(Math.floor(100 + Math.random() * 900));
  return `PROP-B2B-${ymd}-${rand}`;
}

function createCleanInitialProposalState(): DealerProposalFormState {
  const defaultPreset = COMMERCIAL_PROPOSAL_PRESETS[0];
  return {
    protocolo: buildProposalProtocol(),
    dataEmissao: new Date().toISOString().slice(0, 10),
    validadeDias: defaultPreset.validadeDias,
    presetId: defaultPreset.id,
    revendaNome: '',
    revendaCnpj: '',
    responsavelNome: '',
    cidadeUf: '',
    revendaWhatsapp: '',
    revendaLogoUrl: '',
    estoqueEstimado: 25,
    planoRecomendadoId: defaultPreset.planoRecomendadoId,
    billingCycle: defaultPreset.billingCycle,
    extraDiscountPct: defaultPreset.extraDiscountPct,
    trialDays: defaultPreset.trialDays,
    destaqueVitrineBlindada: true,
    destaqueEstoqueFipeIa: true,
    destaqueEstudioIa: true,
    destaqueFeiraoVip: true,
    destaqueCentralMulticanal: true,
    destaqueLaudoXml: true,
    destaqueChatOpenGraph: true,
    destaqueAnalytics: true,
    condicaoEspecial: defaultPreset.condicaoEspecial,
    observacaoCotas: defaultPreset.observacaoCotas,
    consultorNome: '',
    consultorWhatsapp: '',
    consultorEmail: '',
  };
}

export const AdminPropostaRevendas: React.FC = () => {
  const { partners, planos, trucks, siteSettings, navigate, showToast } = useApp();
  const proposalSheetRef = useRef<HTMLDivElement | null>(null);

  const [form, setForm] = useState<DealerProposalFormState>(() => createCleanInitialProposalState());
  const [selectedPartnerId, setSelectedPartnerId] = useState<string>('');
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const [generatingCanvasPdf, setGeneratingCanvasPdf] = useState(false);
  const [generatingDossierPdf, setGeneratingDossierPdf] = useState(false);
  const [generatingDynamicPdf, setGeneratingDynamicPdf] = useState(false);
  const [copiedPitch, setCopiedPitch] = useState(false);

  // Generate QR code pointing either to the consultant's WhatsApp (if filled) or the portal's plans page
  useEffect(() => {
    const cleanPhone = form.consultorWhatsapp.replace(/\D/g, '');
    const targetLabel = form.revendaNome.trim() || 'Revenda Parceira';
    const qrTargetUrl = cleanPhone
      ? `https://wa.me/${cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`}?text=${encodeURIComponent(
          `Olá! Recebi a Proposta Comercial ${form.protocolo} (${targetLabel}) do portal Caminhões à Venda e gostaria de ativar o plano.`
        )}`
      : `${typeof window !== 'undefined' ? window.location.origin : 'https://caminhoesavenda.com.br'}/planos`;

    let cancelled = false;
    void import('qrcode')
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(qrTargetUrl, {
          width: 220,
          margin: 1,
          color: { dark: '#040a18', light: '#ffffff' },
        })
      )
      .then((url) => {
        if (!cancelled) setQrCodeDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrCodeDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [form.consultorWhatsapp, form.protocolo, form.revendaNome]);

  const handleSelectExistingPartner = (partnerId: string) => {
    setSelectedPartnerId(partnerId);
    if (!partnerId) {
      setForm(createCleanInitialProposalState());
      showToast('Campos limpos (sem dados default).', 'info');
      return;
    }
    const partner = partners.find((p) => p.id === partnerId);
    if (!partner) return;

    const partnerStock = trucks.filter((t) => t.revenda_id === partner.id && !t.vendido).length;
    setForm((prev) => ({
      ...prev,
      revendaNome: partner.nome,
      cidadeUf: `${partner.cidade}/${partner.estado}`,
      revendaWhatsapp: partner.whatsapp || partner.telefone || '',
      revendaLogoUrl: partner.logo || '',
      estoqueEstimado: Math.max(10, partnerStock || 25),
    }));
    showToast(`Dados preenchidos com a revenda "${partner.nome}".`, 'info');
  };

  const handleResetCleanTemplate = () => {
    setSelectedPartnerId('');
    setForm(createCleanInitialProposalState());
    showToast('Proposta redefinida para o modelo limpo (sem dados default).', 'info');
  };

  const handleLogoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('A imagem da logo deve ter no máximo 5 MB.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, revendaLogoUrl: reader.result as string }));
        showToast('Logo da revenda carregada na proposta!', 'success');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleApplyCommercialPreset = (presetId: CommercialPresetId) => {
    const preset = COMMERCIAL_PROPOSAL_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setForm((prev) => ({
      ...prev,
      presetId: preset.id,
      planoRecomendadoId: preset.planoRecomendadoId,
      billingCycle: preset.billingCycle,
      extraDiscountPct: preset.extraDiscountPct,
      trialDays: preset.trialDays,
      validadeDias: preset.validadeDias,
      condicaoEspecial: preset.condicaoEspecial,
      observacaoCotas: preset.observacaoCotas,
    }));
    showToast(`Preset "${preset.label}" aplicado na proposta.`, 'info');
  };

  const planRows = useMemo(() => {
    return planos.map((plano) => {
      const monthly = calculateCommercialProposalPricing({
        baseMonthlyPrice: plano.preco,
        billingCycle: 'mensal',
        extraDiscountPct: form.extraDiscountPct,
        stockCount: form.estoqueEstimado,
        slotLimit: plano.limite_anuncios,
      });
      const annual = calculateCommercialProposalPricing({
        baseMonthlyPrice: plano.preco,
        billingCycle: 'anual',
        extraDiscountPct: form.extraDiscountPct,
        stockCount: form.estoqueEstimado,
        slotLimit: plano.limite_anuncios,
      });
      const activePricing = form.billingCycle === 'anual' ? annual : monthly;
      const isRecommended = plano.id === form.planoRecomendadoId;
      return {
        ...plano,
        monthly,
        annual,
        activePricing,
        isRecommended,
      };
    });
  }, [planos, form.billingCycle, form.planoRecomendadoId, form.extraDiscountPct, form.estoqueEstimado]);

  const recommendedPlan = useMemo(
    () => planRows.find((p) => p.isRecommended) || planRows[planRows.length - 1],
    [planRows]
  );

  const costPerTruckSlot = recommendedPlan?.activePricing.costPerTruckSlot ?? 0;

  const whatsappPitchText = useMemo(() => {
    if (!recommendedPlan) return '';
    return buildProposalWhatsAppPitch({
      protocolo: form.protocolo,
      revendaNome: form.revendaNome,
      responsavelNome: form.responsavelNome,
      cidadeUf: form.cidadeUf,
      planName: recommendedPlan.nome,
      slotLimit: recommendedPlan.limite_anuncios,
      billingCycle: form.billingCycle,
      pricing: recommendedPlan.activePricing,
      trialDays: form.trialDays,
      validadeDias: form.validadeDias,
      consultorNome: form.consultorNome,
      consultorWhatsapp: form.consultorWhatsapp,
    });
  }, [
    recommendedPlan,
    form.protocolo,
    form.revendaNome,
    form.responsavelNome,
    form.cidadeUf,
    form.billingCycle,
    form.trialDays,
    form.validadeDias,
    form.consultorNome,
    form.consultorWhatsapp,
  ]);

  const dealerWhatsAppUrl = useMemo(
    () => buildDealerProposalWhatsAppUrl(form.revendaWhatsapp, whatsappPitchText),
    [form.revendaWhatsapp, whatsappPitchText]
  );

  const handleCopyWhatsAppPitch = async () => {
    if (!whatsappPitchText) return;
    try {
      await navigator.clipboard.writeText(whatsappPitchText);
      setCopiedPitch(true);
      showToast('Texto comercial para WhatsApp copiado!', 'success');
      setTimeout(() => setCopiedPitch(false), 2000);
    } catch {
      showToast('Não foi possível copiar o resumo para a área de transferência.', 'warning');
    }
  };

  const revendaInitials = useMemo(() => {
    const words = form.revendaNome.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return 'LOGO';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }, [form.revendaNome]);

  /**
   * Captures the visual A4 proposal DOM element using html2canvas and exports a high-resolution A4 PDF via jsPDF.
   */
  const handleDownloadHtml2CanvasPdf = async () => {
    if (!proposalSheetRef.current) return;

    setGeneratingCanvasPdf(true);
    try {
      const element = proposalSheetRef.current;

      // Convert modern CSS color functions (oklch / oklab / color-mix) generated by Tailwind v4
      // into standard rgb()/rgba() strings that html2canvas 1.4.1 parses cleanly.
      const colorProbeCanvas = document.createElement('canvas');
      colorProbeCanvas.width = 1;
      colorProbeCanvas.height = 1;
      const probeCtx = colorProbeCanvas.getContext('2d', { willReadFrequently: true });
      const colorCache = new Map<string, string>();

      const toRgbColor = (rawToken: string): string => {
        const cached = colorCache.get(rawToken);
        if (cached) return cached;
        if (!probeCtx) return 'rgb(15, 23, 42)';
        try {
          probeCtx.clearRect(0, 0, 1, 1);
          probeCtx.fillStyle = 'rgba(0,0,0,0)';
          probeCtx.fillStyle = rawToken;
          probeCtx.fillRect(0, 0, 1, 1);
          const data = probeCtx.getImageData(0, 0, 1, 1).data;
          const r = data[0];
          const g = data[1];
          const b = data[2];
          const a = data[3];
          const resolved =
            a === 0
              ? 'rgba(0, 0, 0, 0)'
              : a < 255
                ? `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})`
                : `rgb(${r}, ${g}, ${b})`;
          colorCache.set(rawToken, resolved);
          return resolved;
        } catch {
          return 'rgb(15, 23, 42)';
        }
      };

      const sanitizeCssValue = (val: string): string => {
        if (!val) return val;
        let next = val.replace(/\s+in\s+(?:oklab|oklch|srgb|srgb-linear|hsl)\b/gi, '');
        if (next.includes('oklch') || next.includes('oklab')) {
          next = next.replace(/(?:oklch|oklab)\([^()]+\)/gi, (match) => toRgbColor(match));
        }
        if (next.includes('color-mix')) {
          next = next.replace(/color-mix\([^()]+\)/gi, (match) => toRgbColor(match));
        }
        if (next.includes('color(')) {
          next = next.replace(/color\([^()]+\)/gi, (match) => toRgbColor(match));
        }
        return next;
      };

      const sanitizeClonedDom = (clonedDoc: Document, clonedElement: HTMLElement) => {
        const styleNodes = clonedDoc.querySelectorAll('style');
        styleNodes.forEach((styleNode) => {
          if (styleNode.textContent) {
            styleNode.textContent = sanitizeCssValue(styleNode.textContent);
          }
        });

        const win = clonedDoc.defaultView;
        if (!win) return;

        const colorProps = [
          'background-color',
          'background-image',
          'border-top-color',
          'border-right-color',
          'border-bottom-color',
          'border-left-color',
          'box-shadow',
          'color',
          'text-decoration-color',
          'text-shadow',
          '-webkit-text-stroke-color',
          'outline-color',
        ] as const;

        const nodesToClean = new Set<HTMLElement>();
        if (clonedDoc.documentElement) nodesToClean.add(clonedDoc.documentElement);
        if (clonedDoc.body) nodesToClean.add(clonedDoc.body);

        let parent: HTMLElement | null = clonedElement;
        while (parent) {
          nodesToClean.add(parent);
          parent = parent.parentElement;
        }
        clonedElement.querySelectorAll<HTMLElement>('*').forEach((child) => {
          nodesToClean.add(child);
        });

        nodesToClean.forEach((node) => {
          const computed = win.getComputedStyle(node);
          for (const prop of colorProps) {
            const currentVal = computed.getPropertyValue(prop);
            if (
              currentVal &&
              (currentVal.includes('oklch') ||
                currentVal.includes('oklab') ||
                currentVal.includes('color-mix') ||
                currentVal.includes('color('))
            ) {
              node.style.setProperty(prop, sanitizeCssValue(currentVal), 'important');
            }
          }
        });
      };

      const pageElements = Array.from(
        element.querySelectorAll<HTMLElement>('[data-pdf-page]')
      );
      const targets = pageElements.length > 0 ? pageElements : [element];

      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import('html2canvas'),
        import('jspdf'),
      ]);

      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true,
      });

      const pdfW = pdf.internal.pageSize.getWidth(); // 210mm
      const pdfH = pdf.internal.pageSize.getHeight(); // 297mm

      for (let i = 0; i < targets.length; i++) {
        const pageNode = targets[i];
        const canvas = await html2canvas(pageNode, {
          scale: 2,
          useCORS: true,
          allowTaint: true,
          backgroundColor: '#ffffff',
          logging: false,
          windowWidth: 1024,
          onclone: sanitizeClonedDom,
        });

        const imgData = canvas.toDataURL('image/jpeg', 0.95);
        if (i > 0) {
          pdf.addPage();
        }
        const imgHeightMm = (canvas.height * pdfW) / canvas.width;
        pdf.addImage(imgData, 'JPEG', 0, 0, pdfW, Math.min(pdfH, imgHeightMm));
      }

      const rawName = form.revendaNome.trim();
      const slug = rawName
        ? rawName
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 32)
        : 'revendas-caminhoes-a-venda';

      const filename = `proposta-comercial-${slug}.pdf`;
      pdf.save(filename);
      showToast(`PDF Comercial (${filename}) gerado via html2canvas + jsPDF!`, 'success');
    } catch (err) {
      console.error('Erro ao gerar PDF com html2canvas + jsPDF:', err);
      showToast('Erro ao renderizar o PDF comercial. Tente novamente.', 'error');
    } finally {
      setGeneratingCanvasPdf(false);
    }
  };

  const handleDownloadFull3PageDossier = async () => {
    setGeneratingDossierPdf(true);
    try {
      const filename = await generateDealerCommercialProposalPdf(
        trucks,
        partners,
        planos,
        siteSettings,
        {
          targetDealerName: form.revendaNome.trim(),
          targetDealerCityUf: form.cidadeUf.trim(),
          consultantName: form.consultorNome.trim(),
          consultantWhatsapp: form.consultorWhatsapp.trim(),
          consultantEmail: form.consultorEmail.trim(),
          billingCycle: form.billingCycle,
          extraDiscountPct: form.extraDiscountPct,
          trialDays: form.trialDays,
          customNotes: [form.condicaoEspecial.trim(), form.observacaoCotas.trim()]
            .filter(Boolean)
            .join(' '),
        }
      );
      showToast(`Dossiê Técnico B2B de 3 páginas (${filename}) baixado!`, 'success');
    } catch (err) {
      console.error('Erro ao gerar dossiê 3 páginas:', err);
      showToast('Não foi possível gerar o dossiê de 3 páginas.', 'error');
    } finally {
      setGeneratingDossierPdf(false);
    }
  };

  const handleDownloadDynamicProposalPdf = async () => {
    setGeneratingDynamicPdf(true);
    try {
      const { filename, data } = await generateDynamicDealerProposalPdf(
        {
          protocolo: form.protocolo,
          dataEmissao: form.dataEmissao,
          validadeDias: form.validadeDias,
          revendaNome: form.revendaNome,
          revendaCnpj: form.revendaCnpj,
          responsavelNome: form.responsavelNome,
          cidadeUf: form.cidadeUf,
          revendaWhatsapp: form.revendaWhatsapp,
          revendaLogoUrl: form.revendaLogoUrl,
          estoqueEstimado: form.estoqueEstimado,
          planoRecomendadoId: form.planoRecomendadoId,
          billingCycle: form.billingCycle,
          extraDiscountPct: form.extraDiscountPct,
          trialDays: form.trialDays,
          condicaoEspecial: form.condicaoEspecial,
          observacaoCotas: form.observacaoCotas,
          consultorNome: form.consultorNome,
          consultorWhatsapp: form.consultorWhatsapp,
          consultorEmail: form.consultorEmail,
          modules: {
            destaqueVitrineBlindada: form.destaqueVitrineBlindada,
            destaqueEstoqueFipeIa: form.destaqueEstoqueFipeIa,
            destaqueEstudioIa: form.destaqueEstudioIa,
            destaqueFeiraoVip: form.destaqueFeiraoVip,
            destaqueCentralMulticanal: form.destaqueCentralMulticanal,
            destaqueLaudoXml: form.destaqueLaudoXml,
            destaqueChatOpenGraph: form.destaqueChatOpenGraph,
            destaqueAnalytics: form.destaqueAnalytics,
          },
          siteContact: {
            phone: siteSettings.phone,
            email: siteSettings.email,
          },
        },
        planos
      );
      showToast(
        `PDF Dinâmico (${filename}) gerado para ${data.revendaNome} — ${data.selectedPlan.nome}!`,
        'success'
      );
    } catch (err) {
      console.error('Erro ao gerar PDF dinâmico da revenda:', err);
      showToast('Não foi possível gerar o PDF dinâmico. Tente novamente.', 'error');
    } finally {
      setGeneratingDynamicPdf(false);
    }
  };

  return (
    <div className="site-container py-8 space-y-6">
      {/* Top Admin Header */}
      <div className="no-print bg-gradient-to-r from-[#040a18] via-[#0b162f] to-[#091530] text-white p-6 rounded-3xl border border-blue-500/35 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 flex items-center justify-center shrink-0">
            <Icon3DCreditCard className="w-13 h-13" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-500/20 text-[#38bdf8] border border-blue-400/35">
                Módulo Administrativo B2B • Proposta Visual 2p + Dossiê Vetorial 3p
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-white mt-0.5">
              Gerador de Proposta Comercial &amp; Planos em PDF para Revendas
            </h1>
            <p className="text-xs sm:text-[13px] text-slate-200 max-w-3xl">
              Personalize planos, condição Fundador/Piloto, desconto negociado, 23 posicionamentos multicanal e Captação de Leads LGPD (Financiamento, Seguro e Laudo), com exportação PDF e resumo pronto para WhatsApp.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleResetCleanTemplate}
            className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Limpar Dados (Modelo Limpo)</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/admin')}
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Painel Admin</span>
          </button>

          <button
            type="button"
            data-testid="download-html2canvas-proposal-btn"
            onClick={handleDownloadHtml2CanvasPdf}
            disabled={generatingCanvasPdf}
            className="px-5 py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-60 text-white text-xs font-extrabold shadow-lg flex items-center gap-2 transition cursor-pointer"
          >
            {generatingCanvasPdf ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>
              {generatingCanvasPdf
                ? 'Renderizando PDF (html2canvas)...'
                : 'Baixar PDF Comercial da Revenda'}
            </span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace: Left Form (5 cols) | Right Live A4 Canvas Preview (7 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: DEALER CUSTOMIZATION FORM */}
        <section
          aria-label="Formulário de personalização da proposta comercial"
          className="no-print xl:col-span-5 bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/25 p-5 sm:p-6 space-y-5 shadow-sm"
        >
          {/* Quick Commercial Presets */}
          <div className="space-y-2">
            <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <Tag className="w-4 h-4 text-amber-500" />
              <span>Modelos Rápidos de Negociação</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {COMMERCIAL_PROPOSAL_PRESETS.map((preset) => {
                const active = form.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`proposal-preset-${preset.id}`}
                    onClick={() => handleApplyCommercialPreset(preset.id)}
                    className={`p-2.5 rounded-2xl border text-left transition cursor-pointer ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-500/20 border-[#1877f2] dark:border-[#38bdf8]'
                        : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-blue-500/25 hover:border-blue-400'
                    }`}
                  >
                    <div className="text-[11px] font-black text-slate-900 dark:text-white leading-tight">
                      {preset.label}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      {preset.extraDiscountPct > 0
                        ? `-${preset.extraDiscountPct}% comercial${preset.trialDays > 0 ? ` • ${preset.trialDays}d piloto` : ''}`
                        : 'Tabela padrão'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Prefill from Registered Dealerships */}
          <div className="bg-slate-50 dark:bg-[#060f24] p-4 rounded-2xl border border-slate-200 dark:border-blue-500/25 space-y-2">
            <label
              htmlFor="select-registered-partner"
              className="text-xs font-extrabold text-[#1877f2] dark:text-[#38bdf8] flex items-center gap-1.5"
            >
              <Building2 className="w-4 h-4" />
              <span>Modelo Limpo (Sem Dados Default) ou Carregar Loja</span>
            </label>
            <div className="flex gap-2">
              <select
                id="select-registered-partner"
                data-testid="proposal-partner-select"
                value={selectedPartnerId}
                onChange={(e) => handleSelectExistingPartner(e.target.value)}
                className="flex-1 bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
              >
                <option value="">Modelo Institucional Limpo (Sem dados pré-preenchidos)</option>
                {partners.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome} — {p.cidade}/{p.estado}
                  </option>
                ))}
              </select>
              <button
                type="button"
                title="Gerar novo código de protocolo"
                onClick={() =>
                  setForm((prev) => ({ ...prev, protocolo: buildProposalProtocol() }))
                }
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#0b162f] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/30 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 1. Dados da Revenda & Upload de Logo */}
          <div className="space-y-3">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white border-b border-slate-200 dark:border-blue-900/60 pb-2">
              1. Identificação &amp; Logo da Revenda (Opcional)
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <label htmlFor="prop-revenda-nome" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Nome da Revenda / Concessionária (em branco = modelo institucional limpo)
                </label>
                <input
                  id="prop-revenda-nome"
                  data-testid="proposal-revenda-nome-input"
                  type="text"
                  value={form.revendaNome}
                  onChange={(e) => setForm({ ...form, revendaNome: e.target.value })}
                  placeholder="Deixe em branco ou digite o nome da revenda..."
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prop-revenda-cnpj" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  CNPJ da Revenda
                </label>
                <input
                  id="prop-revenda-cnpj"
                  data-testid="proposal-revenda-cnpj-input"
                  type="text"
                  value={form.revendaCnpj}
                  onChange={(e) => setForm({ ...form, revendaCnpj: e.target.value })}
                  placeholder="Opcional"
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-mono"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prop-cidade-uf" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Cidade / UF
                </label>
                <input
                  id="prop-cidade-uf"
                  data-testid="proposal-cidade-uf-input"
                  type="text"
                  value={form.cidadeUf}
                  onChange={(e) => setForm({ ...form, cidadeUf: e.target.value })}
                  placeholder="Opcional"
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prop-responsavel" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  A/C Responsável / Sócio
                </label>
                <input
                  id="prop-responsavel"
                  data-testid="proposal-responsavel-input"
                  type="text"
                  value={form.responsavelNome}
                  onChange={(e) => setForm({ ...form, responsavelNome: e.target.value })}
                  placeholder="Opcional"
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prop-whatsapp-loja" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  WhatsApp / Telefone da Loja
                </label>
                <input
                  id="prop-whatsapp-loja"
                  type="text"
                  value={form.revendaWhatsapp}
                  onChange={(e) => setForm({ ...form, revendaWhatsapp: e.target.value })}
                  placeholder="Opcional"
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* Dealer Logo Upload & URL */}
            <div className="bg-slate-50 dark:bg-[#060f24] p-3.5 rounded-2xl border border-slate-200 dark:border-blue-500/25 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-200">
                  Espaço para Logo da Revenda no Cabeçalho do PDF
                </span>
                {form.revendaLogoUrl && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, revendaLogoUrl: '' })}
                    className="text-[11px] font-bold text-red-600 dark:text-red-400 flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> Remover Logo
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <label className="px-3.5 py-2 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Enviar Logo (PNG/JPG)</span>
                  <input
                    type="file"
                    accept="image/*"
                    data-testid="proposal-logo-file-input"
                    onChange={handleLogoFileUpload}
                    className="sr-only"
                  />
                </label>
                <input
                  type="text"
                  aria-label="URL da logo da revenda"
                  data-testid="proposal-logo-url-input"
                  value={form.revendaLogoUrl}
                  onChange={(e) => setForm({ ...form, revendaLogoUrl: e.target.value })}
                  placeholder="Ou cole a URL da logo da revenda..."
                  className="flex-1 bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* 2. Configuração do Plano Recomendado e Ciclo */}
          <div className="space-y-3">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white border-b border-slate-200 dark:border-blue-900/60 pb-2">
              2. Plano Recomendado, Ciclo &amp; Pátio
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label htmlFor="prop-plano-rec" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Plano em Destaque
                </label>
                <select
                  id="prop-plano-rec"
                  data-testid="proposal-recommended-plan-select"
                  value={form.planoRecomendadoId}
                  onChange={(e) => setForm({ ...form, planoRecomendadoId: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
                >
                  {planos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="prop-ciclo" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Ciclo Principal na Tabela
                </label>
                <select
                  id="prop-ciclo"
                  data-testid="proposal-billing-cycle-select"
                  value={form.billingCycle}
                  onChange={(e) =>
                    setForm({ ...form, billingCycle: e.target.value as BillingCycle })
                  }
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="anual">Anual (20% OFF no PIX)</option>
                  <option value="mensal">Mensal</option>
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="prop-estoque" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Estoque Estimado (Caminhões)
                </label>
                <input
                  id="prop-estoque"
                  data-testid="proposal-stock-count-input"
                  type="number"
                  min={1}
                  max={500}
                  value={form.estoqueEstimado}
                  onChange={(e) =>
                    setForm({ ...form, estoqueEstimado: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label htmlFor="prop-desconto-extra" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Desconto Negociado (%)
                </label>
                <input
                  id="prop-desconto-extra"
                  data-testid="proposal-discount-input"
                  type="number"
                  min={0}
                  max={50}
                  value={form.extraDiscountPct}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      extraDiscountPct: clampCommercialDiscountPct(Number(e.target.value) || 0),
                    })
                  }
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prop-trial-days" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Implantação / Piloto (dias)
                </label>
                <input
                  id="prop-trial-days"
                  data-testid="proposal-trial-days-input"
                  type="number"
                  min={0}
                  max={60}
                  value={form.trialDays}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      trialDays: clampTrialDays(Number(e.target.value) || 0),
                    })
                  }
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prop-validade" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Validade da Proposta (dias)
                </label>
                <input
                  id="prop-validade"
                  data-testid="proposal-validity-days-input"
                  type="number"
                  min={1}
                  max={90}
                  value={form.validadeDias}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      validadeDias: clampProposalValidityDays(Number(e.target.value) || 15),
                    })
                  }
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* 3. Os 8 Módulos Reais do Portal Exibidos no PDF */}
          <div className="space-y-3">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white border-b border-slate-200 dark:border-blue-900/60 pb-2">
              3. Módulos do Ecossistema Exibidos no PDF (8 Pilares)
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 cursor-pointer font-bold text-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={form.destaqueVitrineBlindada}
                  onChange={(e) => setForm({ ...form, destaqueVitrineBlindada: e.target.checked })}
                  className="w-4 h-4 accent-[#1877f2]"
                />
                <span>01. Vitrine Blindada &amp; Mapa 27 UFs</span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 cursor-pointer font-bold text-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={form.destaqueEstoqueFipeIa}
                  onChange={(e) => setForm({ ...form, destaqueEstoqueFipeIa: e.target.checked })}
                  className="w-4 h-4 accent-[#1877f2]"
                />
                <span>02. Estoque Supabase, FIPE &amp; Blur Placa</span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 cursor-pointer font-bold text-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={form.destaqueEstudioIa}
                  onChange={(e) => setForm({ ...form, destaqueEstudioIa: e.target.checked })}
                  className="w-4 h-4 accent-[#1877f2]"
                />
                <span>03. Estúdio Artes IA 2x Retina &amp; Reels</span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 cursor-pointer font-bold text-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={form.destaqueFeiraoVip}
                  onChange={(e) => setForm({ ...form, destaqueFeiraoVip: e.target.checked })}
                  className="w-4 h-4 accent-[#1877f2]"
                />
                <span>04. Feirão Grade 2×2 &amp; Vídeo MP4 30fps</span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 cursor-pointer font-bold text-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={form.destaqueCentralMulticanal}
                  onChange={(e) => setForm({ ...form, destaqueCentralMulticanal: e.target.checked })}
                  className="w-4 h-4 accent-[#1877f2]"
                />
                <span>05. Central Multicanal (23 Destinos)</span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 cursor-pointer font-bold text-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={form.destaqueLaudoXml}
                  onChange={(e) => setForm({ ...form, destaqueLaudoXml: e.target.checked })}
                  className="w-4 h-4 accent-[#1877f2]"
                />
                <span>06. Laudos Bancários, Recibo &amp; Contrato</span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 cursor-pointer font-bold text-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={form.destaqueChatOpenGraph}
                  onChange={(e) => setForm({ ...form, destaqueChatOpenGraph: e.target.checked })}
                  className="w-4 h-4 accent-[#1877f2]"
                />
                <span>07. Chat Interno &amp; Leads LGPD (Crédito/Seguro)</span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 cursor-pointer font-bold text-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={form.destaqueAnalytics}
                  onChange={(e) => setForm({ ...form, destaqueAnalytics: e.target.checked })}
                  className="w-4 h-4 accent-[#1877f2]"
                />
                <span>08. Analytics UTM, RBAC &amp; PWA Offline</span>
              </label>
            </div>
          </div>

          {/* 4. Condição Especial e Consultor */}
          <div className="space-y-3">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white border-b border-slate-200 dark:border-blue-900/60 pb-2">
              4. Condição Comercial &amp; Contato do Emitente (Opcional)
            </h2>

            <div className="space-y-1">
              <label htmlFor="prop-condicao" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                Condição Especial / Escopo da Parceria
              </label>
              <textarea
                id="prop-condicao"
                data-testid="proposal-condicao-textarea"
                rows={2}
                value={form.condicaoEspecial}
                onChange={(e) => setForm({ ...form, condicaoEspecial: e.target.value })}
                className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl p-2.5 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="prop-cotas" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                Nota de Transparência / Serviços de Terceiros
              </label>
              <textarea
                id="prop-cotas"
                data-testid="proposal-quotas-textarea"
                rows={2}
                value={form.observacaoCotas}
                onChange={(e) => setForm({ ...form, observacaoCotas: e.target.value })}
                className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl p-2.5 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="space-y-1">
                <label htmlFor="prop-consultor-nome" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Consultor / Emitente
                </label>
                <input
                  id="prop-consultor-nome"
                  type="text"
                  value={form.consultorNome}
                  onChange={(e) => setForm({ ...form, consultorNome: e.target.value })}
                  placeholder="Opcional"
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prop-consultor-wa" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  WhatsApp Ativação
                </label>
                <input
                  id="prop-consultor-wa"
                  type="text"
                  value={form.consultorWhatsapp}
                  onChange={(e) => setForm({ ...form, consultorWhatsapp: e.target.value })}
                  placeholder="Opcional"
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prop-consultor-email" className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  E-mail Comercial
                </label>
                <input
                  id="prop-consultor-email"
                  data-testid="proposal-consultant-email-input"
                  type="email"
                  value={form.consultorEmail}
                  onChange={(e) => setForm({ ...form, consultorEmail: e.target.value })}
                  placeholder="Opcional"
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* Primary & Secondary Download Triggers + WhatsApp Pitch */}
          <div className="pt-2 border-t border-slate-200 dark:border-blue-900/60 space-y-2.5">
            <button
              type="button"
              onClick={handleDownloadHtml2CanvasPdf}
              disabled={generatingCanvasPdf}
              className="w-full py-3.5 px-4 rounded-2xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-60 text-white text-xs font-black shadow-lg flex items-center justify-center gap-2 transition cursor-pointer"
            >
              {generatingCanvasPdf ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>
                {generatingCanvasPdf
                  ? 'Capturando Layout A4 com html2canvas...'
                  : 'Baixar Proposta Comercial Visual (2 Páginas PDF)'}
              </span>
            </button>

            <button
              type="button"
              data-testid="download-dynamic-proposal-pdf-btn"
              onClick={handleDownloadDynamicProposalPdf}
              disabled={generatingDynamicPdf}
              className="w-full py-3 px-4 rounded-2xl bg-[#1877f2] hover:bg-[#1d4ed8] disabled:opacity-60 text-white text-xs font-black shadow-md flex items-center justify-center gap-2 transition cursor-pointer"
            >
              {generatingDynamicPdf ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>
                {generatingDynamicPdf
                  ? 'Gerando PDF Dinâmico...'
                  : 'Exportar PDF Dinâmico (Revenda + Plano)'}
              </span>
            </button>

            <button
              type="button"
              data-testid="download-vector-3page-proposal-btn"
              onClick={handleDownloadFull3PageDossier}
              disabled={generatingDossierPdf}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              {generatingDossierPdf ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileText className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
              )}
              <span>Baixar Dossiê Técnico Vetorial (3 Páginas A4)</span>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="copy-proposal-whatsapp-btn"
                onClick={() => void handleCopyWhatsAppPitch()}
                className="py-2.5 px-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedPitch ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedPitch ? 'Resumo Copiado!' : 'Copiar Texto WhatsApp'}</span>
              </button>

              {dealerWhatsAppUrl ? (
                <a
                  href={dealerWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="send-proposal-whatsapp-link"
                  className="py-2.5 px-3 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Abrir WhatsApp da Loja</span>
                </a>
              ) : (
                <button
                  type="button"
                  data-testid="print-proposal-native-btn"
                  onClick={() => window.print()}
                  className="py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir / PDF Nativo</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: LIVE 2-PAGE A4 COMMERCIAL PROPOSAL SHEETS CAPTURED BY HTML2CANVAS */}
        <section
          aria-label="Pré-visualização A4 da Proposta Comercial para Revenda"
          className="xl:col-span-7 overflow-x-auto"
        >
          <div
            ref={proposalSheetRef}
            data-testid="dealer-proposal-a4-canvas"
            className="w-[794px] mx-auto space-y-6"
          >
            {/* ===================================================================== */}
            {/* PÁGINA 1 DE 2: ARQUITETURA COMERCIAL & OS 8 MÓDULOS REAIS DO PORTAL   */}
            {/* ===================================================================== */}
            <div
              data-pdf-page="1"
              className="w-[794px] h-[1123px] bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-300 overflow-hidden flex flex-col justify-between"
            >
              <div>
                {/* 1. EXECUTIVE CO-BRANDED MASTHEAD FOLLOWING EXACT SITE VISUAL IDENTITY */}
                <div className="bg-gradient-to-r from-[#040a18] via-[#0b162f] to-[#040a18] text-white px-7 py-5 border-b-4 border-[#1d4ed8]">
                  <div className="flex items-center justify-between gap-4">
                    {/* Official Site Brand Wordmark + 3D Truck Emblem */}
                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-500/20 border border-blue-400/40 text-[#38bdf8] text-[9.5px] font-black uppercase tracking-wider">
                        DOSSIÊ COMERCIAL B2B • ECOSSISTEMA DE VEÍCULOS PESADOS
                      </div>
                      <div className="flex items-center gap-2.5">
                        <BrandTruckGraphic className="w-11 h-9 shrink-0" />
                        <div>
                          <div className="font-display italic font-black tracking-tight text-2xl leading-none">
                            <span className="text-white">CAMINHÕES </span>
                            <span className="text-[#38bdf8]">À VENDA</span>
                          </div>
                          <div className="text-[11px] text-slate-300 font-medium mt-0.5">
                            Marketplace Nacional, Estúdio IA, Central Multicanal &amp; Documentos Bancários para Revendas
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Dealership Logo & Identification Space (Zero text clipping) */}
                    <div
                      data-testid="proposal-dealer-logo-box"
                      className="bg-[#091530] text-white rounded-2xl px-4 py-3 border-2 border-amber-400/80 shadow-lg flex items-center gap-3 min-w-[260px] max-w-[300px]"
                    >
                      {form.revendaLogoUrl ? (
                        <img
                          src={form.revendaLogoUrl}
                          alt={`Logo ${form.revendaNome || 'Revenda'}`}
                          crossOrigin="anonymous"
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-xl object-contain bg-white border border-slate-200 p-1 shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-[#040a18] text-amber-400 font-black text-[10px] flex flex-col items-center justify-center shrink-0 border border-dashed border-amber-400/60 leading-tight text-center px-1">
                          <Store className="w-4 h-4 mb-0.5 text-[#38bdf8]" />
                          <span>{revendaInitials}</span>
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-[8.5px] font-black uppercase tracking-wider text-amber-300 leading-tight">
                          ESPAÇO DA REVENDA PARCEIRA
                        </div>
                        <div
                          data-testid="proposal-preview-dealer-name"
                          className="text-[11.5px] font-black text-white leading-snug break-words mt-0.5"
                        >
                          {form.revendaNome.trim() || '[ Nome / Logo da Revenda ]'}
                        </div>
                        <div className="text-[10px] text-slate-300 leading-snug mt-0.5">
                          {form.cidadeUf.trim() || 'Cobertura Nacional • 27 UFs'}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Clean Institutional Metadata Strip (Zero Fake Defaults) */}
                  <div className="mt-3.5 pt-2.5 border-t border-blue-400/20 grid grid-cols-4 gap-3 text-[10px]">
                    <div>
                      <span className="text-slate-400 block text-[8.5px] font-bold uppercase">PROTOCOLO</span>
                      <span className="font-mono font-bold text-[#fde047]">{form.protocolo}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[8.5px] font-bold uppercase">A/C RESPONSÁVEL</span>
                      <span className="font-bold text-white">
                        {form.responsavelNome.trim() || '______________________'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[8.5px] font-bold uppercase">CNPJ DA LOJA</span>
                      <span className="font-mono font-semibold text-slate-200">
                        {form.revendaCnpj.trim() || '__.___.___/____-__'}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-400 block text-[8.5px] font-bold uppercase">EMISSÃO / VALIDADE</span>
                      <span className="font-semibold text-slate-200">
                        {formatDateBR(form.dataEmissao)} ({form.validadeDias} dias)
                      </span>
                    </div>
                  </div>
                </div>

                {/* PAGE 1 BODY */}
                <div className="px-7 py-3.5 space-y-3">
                  {/* 2. EXECUTIVE VALUE PROPOSITION & ROI BANNER */}
                  <div className="bg-gradient-to-r from-[#040a18] via-[#0b162f] to-[#091530] text-white rounded-2xl p-3.5 flex items-center justify-between gap-4 border border-blue-500/30">
                    <div className="space-y-1">
                      <div className="text-[9px] font-black uppercase tracking-wider text-[#38bdf8]">
                        ARQUITETURA COMERCIAL &amp; OPERACIONAL PARA{' '}
                        {form.revendaNome.trim()
                          ? form.revendaNome.trim().toUpperCase()
                          : 'REVENDAS & CONCESSIONÁRIAS DE PESADOS'}
                      </div>
                      <div className="text-[13.5px] font-black text-white leading-snug">
                        Vitrine Blindada + Estúdio de Artes + Central Multicanal + Mesa Bancária para Pátios de até{' '}
                        {recommendedPlan?.limite_anuncios || 50} Veículos
                      </div>
                      <p className="text-[10px] text-slate-300 leading-snug">
                        Enquanto classificados tradicionais exibem anúncios de concorrentes dentro da página do seu caminhão, o portal blinda o estoque da sua loja, gera criativos prontos (Feed/Stories), distribui em 23 canais, capta leads LGPD (crédito, seguro e laudo) e emite documentos A4 em PDF.
                      </p>
                    </div>
                    <div className="bg-white/10 border border-amber-400/50 rounded-xl px-3.5 py-2 text-center shrink-0 min-w-[156px]">
                      <div className="text-[8.5px] font-extrabold uppercase text-amber-300">
                        CUSTO / VEÍCULO ({recommendedPlan?.activePricing.effectiveSlotCount || form.estoqueEstimado} NO PÁTIO)
                      </div>
                      <div className="text-lg font-black text-[#4ade80] tabular-nums">
                        {costPerTruckSlot > 0 ? `${formatCurrencyBRL(costPerTruckSlot)}/mês` : 'Gratuito'}
                      </div>
                      <div className="text-[8.5px] text-slate-300">
                        {form.extraDiscountPct > 0
                          ? `Inclui ${form.extraDiscountPct}% desc. negociado`
                          : 'Menos de 0,15% de 1 caminhão'}
                      </div>
                    </div>
                  </div>

                  {/* 4 EXECUTIVE PILLAR METRICS STRIP */}
                  <div className="grid grid-cols-4 gap-2.5">
                    <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                      <div className="text-[8px] font-black uppercase text-slate-500">MODELO DE NEGÓCIO</div>
                      <div className="text-xs font-black text-emerald-700 mt-0.5">0% Comissão</div>
                      <div className="text-[8.5px] text-slate-600">Negociação 100% direta da loja</div>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                      <div className="text-[8px] font-black uppercase text-slate-500">BLINDAGEM &amp; LGPD</div>
                      <div className="text-xs font-black text-[#1d4ed8] mt-0.5">Zero Concorrentes</div>
                      <div className="text-[8.5px] text-slate-600">Vitrine blindada + fila de leads</div>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                      <div className="text-[8px] font-black uppercase text-slate-500">DISTRIBUIÇÃO &amp; ARTES</div>
                      <div className="text-xs font-black text-[#040a18] mt-0.5">23 Canais + Kits</div>
                      <div className="text-[8.5px] text-slate-600">Artes Feed/Stories e Feirão 2×2</div>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                      <div className="text-[8px] font-black uppercase text-slate-500">MESA DE FECHAMENTO</div>
                      <div className="text-xs font-black text-amber-600 mt-0.5">5 Documentos A4</div>
                      <div className="text-[8.5px] text-slate-600">Laudo Banco, Ficha, Recibo e Contrato</div>
                    </div>
                  </div>

                  {/* 3. OS 8 PILARES FUNCIONAIS REAIS DO PORTAL */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between border-b-2 border-[#040a18] pb-1">
                      <h2 className="text-[11px] font-black uppercase tracking-wider text-[#040a18] flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-[#1d4ed8]" />
                        <span>1. Ecossistema Completo de Funções do Portal para Revendas (8 Módulos Integrados)</span>
                      </h2>
                      <span className="text-[9px] font-extrabold text-[#1d4ed8]">
                        Tecnologia Nativa • Sem Dependência de Terceiros
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      {form.destaqueVitrineBlindada && (
                        <div
                          data-testid="differential-card-vitrine"
                          className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-1"
                        >
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-lg bg-[#040a18] text-[#38bdf8] flex items-center justify-center shrink-0">
                              <Store className="w-3.5 h-3.5" />
                            </div>
                            <div>
                              <span className="text-[8px] font-black uppercase text-[#1d4ed8] block">
                                MÓDULO 01 • VITRINE &amp; CATÁLOGO NACIONAL
                              </span>
                              <h3 className="text-[11px] font-black text-slate-950 leading-tight">
                                Vitrine Exclusiva 100% Sem Concorrentes &amp; Mapa 27 UFs
                              </h3>
                            </div>
                          </div>
                          <p className="text-[9.5px] text-slate-700 leading-snug">
                            Página exclusiva da loja (<code>/caminhoes?revenda=...</code>), zero banners de outras lojas nos seus anúncios, Mapa Interativo das 5 Regiões e 27 UFs, Comparador de 3 veículos e Ficha Técnica Expandida.
                          </p>
                        </div>
                      )}

                      {form.destaqueEstoqueFipeIa && (
                        <div
                          data-testid="differential-card-estoque-fipe"
                          className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-1"
                        >
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-lg bg-[#040a18] text-emerald-400 flex items-center justify-center shrink-0">
                              <Database className="w-3.5 h-3.5" />
                            </div>
                            <div>
                              <span className="text-[8px] font-black uppercase text-emerald-700 block">
                                MÓDULO 02 • ESTOQUE SUPABASE &amp; TABELA FIPE
                              </span>
                              <h3 className="text-[11px] font-black text-slate-950 leading-tight">
                                Gestão de Pátio, Consulta FIPE, Extrator IA &amp; Blur de Placa
                              </h3>
                            </div>
                          </div>
                          <p className="text-[9.5px] text-slate-700 leading-snug">
                            Status em 1 clique (<em>Disponível, Em Negociação, Reservado, Vendido</em>), consulta FIPE com selo &ldquo;Abaixo da FIPE&rdquo;, Extrator de Anúncios (WhatsApp/OLX/Facebook/Print) e desfoque de placas (<code>PhotoBlurEditor</code>).
                          </p>
                        </div>
                      )}

                      {form.destaqueEstudioIa && (
                        <div
                          data-testid="differential-card-estudio-ia"
                          className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-1"
                        >
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-lg bg-[#040a18] text-amber-400 flex items-center justify-center shrink-0">
                              <Sparkles className="w-3.5 h-3.5" />
                            </div>
                            <div>
                              <span className="text-[8px] font-black uppercase text-[#1d4ed8] block">
                                MÓDULO 03 • ESTÚDIO CRIATIVO IA &amp; 2X RETINA
                              </span>
                              <h3 className="text-[11px] font-black text-slate-950 leading-tight">
                                Estúdio de Artes, Status, Reels IA &amp; Emblemas Vetoriais
                              </h3>
                            </div>
                          </div>
                          <p className="text-[9.5px] text-slate-700 leading-snug">
                            4 formatos (9:16 Status/Reels com Safe Zones, 1:1 Feed, 4:5 Retrato e 16:9 Banner), 4 temas (<em>Concessionária Ouro, Supremo 2026, Anúncio Oficial, Vitrine Clara</em>), logo da loja, fontes <code>.ttf/.otf</code> e realce IA.
                          </p>
                        </div>
                      )}

                      {form.destaqueFeiraoVip && (
                        <div
                          data-testid="differential-card-feirao"
                          className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-1"
                        >
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-lg bg-[#040a18] text-amber-400 flex items-center justify-center shrink-0">
                              <Flame className="w-3.5 h-3.5" />
                            </div>
                            <div>
                              <span className="text-[8px] font-black uppercase text-emerald-700 block">
                                MÓDULO 04 • FEIRÃO 2×2 &amp; VÍDEO CINEMA 30FPS
                              </span>
                              <h3 className="text-[11px] font-black text-slate-950 leading-tight">
                                Feirão do Dia (Grade 2×2 de 4 Caminhões) &amp; Vídeo MP4 H.264
                              </h3>
                            </div>
                          </div>
                          <p className="text-[9.5px] text-slate-700 leading-snug">
                            Cartaz e vídeo animado de Feirão com 4 caminhões e cálculo de economia FIPE do lote, mais 4 motores de vídeo Full HD 30fps (<em>Orbit 3D, Drone, Turbo, Showroom</em>) com foto 100% íntegra e áudio procedural.
                          </p>
                        </div>
                      )}

                      {form.destaqueCentralMulticanal && (
                        <div
                          data-testid="differential-card-multicanal"
                          className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-1"
                        >
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-lg bg-[#040a18] text-[#38bdf8] flex items-center justify-center shrink-0">
                              <Megaphone className="w-3.5 h-3.5" />
                            </div>
                            <div>
                              <span className="text-[8px] font-black uppercase text-[#1d4ed8] block">
                                MÓDULO 05 • CENTRAL DE DIVULGAÇÃO MULTICANAL
                              </span>
                              <h3 className="text-[11px] font-black text-slate-950 leading-tight">
                                23 Posicionamentos, Fila de 8 Status &amp; Criptografia AES-256
                              </h3>
                            </div>
                          </div>
                          <p className="text-[9.5px] text-slate-700 leading-snug">
                            Adaptação automática para Facebook, Instagram, YouTube/Shorts, Google Ads (RSA/Display/PMax), Mercado Livre (<code>MLB1743</code>), OLX, Webmotors, WhatsApp (Card, Direto e Status), TikTok, Kwai, Telegram e Newsletter HTML.
                          </p>
                        </div>
                      )}

                      {form.destaqueLaudoXml && (
                        <div
                          data-testid="differential-card-laudos-xml"
                          className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-1"
                        >
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-lg bg-[#040a18] text-amber-400 flex items-center justify-center shrink-0">
                              <Landmark className="w-3.5 h-3.5" />
                            </div>
                            <div>
                              <span className="text-[8px] font-black uppercase text-emerald-700 block">
                                MÓDULO 06 • MESA BANCÁRIA &amp; DOCUMENTOS JURÍDICOS
                              </span>
                              <h3 className="text-[11px] font-black text-slate-950 leading-tight">
                                Carta de Avaliação Bancária A4, Recibo, Contrato &amp; Financiamento
                              </h3>
                            </div>
                          </div>
                          <p className="text-[9.5px] text-slate-700 leading-snug">
                            Laudo Bancário A4 com protocolo e liquidação forçada (CDC, BNDES Finame, Consórcio), Recibo PDF, Contrato Formal de 7 cláusulas, Ficha Técnica PDF sem links externos e Simulador PRICE/SAC.
                          </p>
                        </div>
                      )}

                      {form.destaqueChatOpenGraph && (
                        <div
                          data-testid="differential-card-chat-og"
                          className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-1"
                        >
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-lg bg-[#040a18] text-emerald-400 flex items-center justify-center shrink-0">
                              <MessageSquare className="w-3.5 h-3.5" />
                            </div>
                            <div>
                              <span className="text-[8px] font-black uppercase text-[#1d4ed8] block">
                                MÓDULO 07 • ATENDIMENTO &amp; LEADS DE PARCEIROS LGPD
                              </span>
                              <h3 className="text-[11px] font-black text-slate-950 leading-tight">
                                Fila LGPD (Crédito, Seguro &amp; Laudo), Chat Rápido &amp; Open Graph
                              </h3>
                            </div>
                          </div>
                          <p className="text-[9.5px] text-slate-700 leading-snug">
                            Captação estruturada com consentimento LGPD no anúncio para pré-análise de financiamento, seguro/rastreador e laudo cautelar, com fila isolada por revenda em <code>/painel/mensagens</code>, chat interno e Cartão OG <code>1200×630</code>.
                          </p>
                        </div>
                      )}

                      {form.destaqueAnalytics && (
                        <div
                          data-testid="differential-card-analytics"
                          className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-1"
                        >
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-lg bg-[#040a18] text-amber-400 flex items-center justify-center shrink-0">
                              <BarChart3 className="w-3.5 h-3.5" />
                            </div>
                            <div>
                              <span className="text-[8px] font-black uppercase text-emerald-700 block">
                                MÓDULO 08 • INTELIGÊNCIA DE DADOS &amp; SEGURANÇA
                              </span>
                              <h3 className="text-[11px] font-black text-slate-950 leading-tight">
                                Analytics Transparente, Atribuição UTM, RBAC &amp; PWA Offline
                              </h3>
                            </div>
                          </div>
                          <p className="text-[9.5px] text-slate-700 leading-snug">
                            Rastreamento UTM por canal/campanha, métricas separadas para visualizações, cliques no WhatsApp, mensagens e vendidos, isolamento de estoque por perfil RBAC + RLS Supabase e catálogo PWA offline.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* PAGE 1 INSTITUTIONAL FOOTER */}
              <div className="px-7 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[9.5px] text-slate-600">
                <div className="font-bold text-[#040a18]">
                  Caminhões à Venda • Dossiê Comercial &amp; Técnico para Revendas de Veículos Pesados
                </div>
                <div className="font-mono font-bold text-[#1d4ed8]">
                  Protocolo {form.protocolo} • Página 1 de 2
                </div>
              </div>
            </div>

            {/* ===================================================================== */}
            {/* PÁGINA 2 DE 2: TABELA DE PLANOS, MATRIZ COMPARATIVA, ROI & ATIVAÇÃO   */}
            {/* ===================================================================== */}
            <div
              data-pdf-page="2"
              className="w-[794px] h-[1123px] bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-300 overflow-hidden flex flex-col justify-between"
            >
              <div>
                {/* PAGE 2 EXECUTIVE HEADER */}
                <div className="bg-gradient-to-r from-[#040a18] via-[#0b162f] to-[#040a18] text-white px-7 py-3.5 border-b-4 border-[#1d4ed8] flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <BrandTruckGraphic className="w-10 h-8 shrink-0" />
                    <div>
                      <div className="font-display italic font-black tracking-tight text-xl leading-none">
                        <span className="text-white">CAMINHÕES </span>
                        <span className="text-[#38bdf8]">À VENDA</span>
                      </div>
                      <div className="text-[9.5px] text-amber-300 font-extrabold uppercase tracking-wider mt-0.5">
                        TABELA OFICIAL DE PLANOS, MATRIZ COMPARATIVA DE RECURSOS &amp; ATIVAÇÃO B2B
                      </div>
                    </div>
                  </div>

                  <div className="bg-[#091530] border border-blue-400/35 rounded-xl px-3.5 py-1.5 text-right shrink-0">
                    <div className="text-[8.5px] font-black uppercase text-[#38bdf8] whitespace-nowrap">
                      DESTINATÁRIO: {form.revendaNome.trim() || '[ Nome / Logo da Revenda ]'}
                    </div>
                    <div className="text-[9.5px] font-mono font-bold text-[#fde047] whitespace-nowrap">
                      {form.protocolo} • Página 2 de 2
                    </div>
                  </div>
                </div>

                {/* PAGE 2 BODY */}
                <div className="px-7 py-3.5 space-y-3.5">
                  {/* 2. PLAN PRICING CARDS (100% UNBROKEN ON PAGE 2) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between border-b-2 border-[#040a18] pb-1">
                      <h2 className="text-[11px] font-black uppercase tracking-wider text-[#040a18]">
                        2. Tabela Oficial de Planos &amp; Investimento (
                        {form.billingCycle === 'anual' ? 'Ciclo Anual -20%' : 'Ciclo Mensal'}
                        {form.extraDiscountPct > 0 ? ` + ${form.extraDiscountPct}% Negociação` : ''}
                        {form.trialDays > 0 ? ` • ${form.trialDays}d Piloto` : ''})
                      </h2>
                      <span className="text-[9px] font-extrabold text-emerald-700">
                        Transparência Total • Sem Comissão sobre Vendas de Caminhões
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      {planRows.map((plano) => (
                        <div
                          key={plano.id}
                          data-testid={`proposal-plan-card-${plano.id}`}
                          className={`rounded-2xl p-3 border flex flex-col justify-between relative ${
                            plano.isRecommended
                              ? 'bg-gradient-to-b from-[#040a18] to-[#0b162f] text-white border-2 border-amber-400 shadow-lg'
                              : 'bg-white text-slate-900 border-slate-200'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1 mb-1">
                              <span
                                className={`text-[8px] font-black uppercase px-2 py-0.5 rounded-full ${
                                  plano.isRecommended
                                    ? 'bg-amber-400 text-slate-950'
                                    : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {plano.isRecommended
                                  ? form.presetId === 'fundador_piloto'
                                    ? 'CONDIÇÃO FUNDADOR / PILOTO'
                                    : 'RECOMENDADO PARA REVENDAS'
                                  : `ATÉ ${plano.limite_anuncios} ANÚNCIO(S)`}
                              </span>
                            </div>

                            <h3
                              className={`text-[13px] font-black ${
                                plano.isRecommended ? 'text-white' : 'text-slate-950'
                              }`}
                            >
                              {plano.nome}
                            </h3>

                            <div className="mt-1 mb-2 pb-2 border-b border-slate-200/20">
                              {plano.preco === 0 ? (
                                <>
                                  <div className="text-lg font-black text-emerald-600">Gratuito</div>
                                  <div className="text-[9px] text-slate-500 font-medium">
                                    Para testar com 1 caminhão ativo por 30 dias
                                  </div>
                                </>
                              ) : (
                                <>
                                  {plano.activePricing.finalMonthlyPrice < plano.preco && (
                                    <div
                                      className={`text-[9px] line-through tabular-nums ${
                                        plano.isRecommended ? 'text-slate-400' : 'text-slate-400'
                                      }`}
                                    >
                                      De {formatCurrencyBRL(plano.preco)}/mês
                                    </div>
                                  )}
                                  <div
                                    className={`text-lg font-black tabular-nums ${
                                      plano.isRecommended ? 'text-amber-300' : 'text-slate-950'
                                    }`}
                                  >
                                    {formatCurrencyBRL(plano.activePricing.finalMonthlyPrice)}
                                    <span
                                      className={`text-[9.5px] font-normal ${
                                        plano.isRecommended ? 'text-slate-300' : 'text-slate-500'
                                      }`}
                                    >
                                      /mês
                                    </span>
                                  </div>
                                  <div
                                    className={`text-[9px] font-bold tabular-nums ${
                                      plano.isRecommended ? 'text-[#4ade80]' : 'text-emerald-700'
                                    }`}
                                  >
                                    {form.billingCycle === 'anual'
                                      ? `Anual: ${formatCurrencyBRL(plano.annual.finalTotalPayable)} (Economia ${formatCurrencyBRL(plano.annual.totalSavingsVsMonthly)})`
                                      : form.extraDiscountPct > 0
                                        ? `${form.extraDiscountPct}% OFF aplicado • Anual: ${formatCurrencyBRL(plano.annual.finalMonthlyPrice)}/mês`
                                        : `No anual: ${formatCurrencyBRL(plano.annual.finalMonthlyPrice)}/mês (-20%)`}
                                  </div>
                                </>
                              )}
                            </div>

                            <ul className="space-y-1 text-[9.5px]">
                              {plano.recursos.map((rec, i) => (
                                <li key={i} className="flex items-start gap-1.5">
                                  <CheckCircle2
                                    className={`w-3 h-3 shrink-0 mt-0.5 ${
                                      plano.isRecommended ? 'text-[#4ade80]' : 'text-emerald-600'
                                    }`}
                                  />
                                  <span className={plano.isRecommended ? 'text-slate-200' : 'text-slate-700'}>
                                    {rec}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 3. COMPLETE 8-ROW COMPARATIVE MATRIX */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between border-b-2 border-[#040a18] pb-1">
                      <h2 className="text-[11px] font-black uppercase tracking-wider text-[#040a18]">
                        3. Matriz Comparativa Completa de Ferramentas Operacionais por Plano
                      </h2>
                      <span className="text-[9px] font-extrabold text-[#1d4ed8]">
                        Comparativo Técnico &amp; Comercial • 8 Dimensões
                      </span>
                    </div>

                    <div className="border border-slate-200 rounded-xl overflow-hidden text-[9.5px]">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-[#040a18] text-white">
                            <th className="py-1.5 px-2.5 font-extrabold">Recurso / Ferramenta Operacional</th>
                            <th className="py-1.5 px-2 font-extrabold text-center">Anúncio Padrão</th>
                            <th className="py-1.5 px-2 font-extrabold text-center text-[#38bdf8]">
                              Destaque VIP Ouro
                            </th>
                            <th className="py-1.5 px-2 font-extrabold text-center text-amber-300">
                              Plano Revenda Pro
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          <tr className="bg-slate-50">
                            <td className="py-1.5 px-2.5 font-bold text-slate-900">
                              Investimento Mensal / Anual (-20%
                              {form.extraDiscountPct > 0 ? ` + ${form.extraDiscountPct}% OFF` : ''})
                            </td>
                            <td className="py-1.5 px-2 text-center font-semibold text-slate-700 tabular-nums">
                              R$ 0,00
                            </td>
                            <td className="py-1.5 px-2 text-center font-bold text-slate-900 tabular-nums">
                              {planRows[1]
                                ? `${formatCurrencyBRL(planRows[1].monthly.finalMonthlyPrice)}/mês (ou ${formatCurrencyBRL(planRows[1].annual.finalMonthlyPrice)}/mês anual)`
                                : 'R$ 149,90/mês (ou R$ 119,92/mês anual)'}
                            </td>
                            <td className="py-1.5 px-2 text-center font-extrabold text-emerald-700 tabular-nums">
                              {planRows[2]
                                ? `${formatCurrencyBRL(planRows[2].monthly.finalMonthlyPrice)}/mês (ou ${formatCurrencyBRL(planRows[2].annual.finalMonthlyPrice)}/mês anual)`
                                : 'R$ 599,90/mês (ou R$ 479,92/mês anual)'}
                            </td>
                          </tr>
                          <tr className="bg-white">
                            <td className="py-1.5 px-2.5 font-bold text-slate-900">
                              Capacidade de Estoque Ativo Simultâneo
                            </td>
                            <td className="py-1.5 px-2 text-center text-slate-600">1 veículo (30 dias)</td>
                            <td className="py-1.5 px-2 text-center font-semibold text-[#1d4ed8]">
                              Até 5 veículos com selo VIP
                            </td>
                            <td className="py-1.5 px-2 text-center font-extrabold text-emerald-700">
                              Até 50 veículos + Vitrine Exclusiva
                            </td>
                          </tr>
                          <tr className="bg-slate-50">
                            <td className="py-1.5 px-2.5 font-bold text-slate-900">
                              Blindagem VIP (Zero Anúncios de Concorrentes)
                            </td>
                            <td className="py-1.5 px-2 text-center text-slate-400">Não incluso</td>
                            <td className="py-1.5 px-2 text-center font-semibold text-[#1d4ed8]">
                              100% Blindado no anúncio
                            </td>
                            <td className="py-1.5 px-2 text-center font-extrabold text-emerald-700">
                              100% Blindado (Vitrine + Anúncios)
                            </td>
                          </tr>
                          <tr className="bg-white">
                            <td className="py-1.5 px-2.5 font-bold text-slate-900">
                              Consulta FIPE Pesados, Extrator IA &amp; Blur de Placa
                            </td>
                            <td className="py-1.5 px-2 text-center text-slate-600">Incluso no cadastro</td>
                            <td className="py-1.5 px-2 text-center font-semibold text-[#1d4ed8]">
                              Incluso + Selo Abaixo da FIPE
                            </td>
                            <td className="py-1.5 px-2 text-center font-extrabold text-emerald-700">
                              Completo + Extração em Lote
                            </td>
                          </tr>
                          <tr className="bg-slate-50">
                            <td className="py-1.5 px-2.5 font-bold text-slate-900">
                              Estúdio IA 2x Retina (4 Formatos) &amp; Vídeo MP4 30fps
                            </td>
                            <td className="py-1.5 px-2 text-center text-slate-600">Cartão básico</td>
                            <td className="py-1.5 px-2 text-center font-semibold text-[#1d4ed8]">
                              Estúdio IA + Reels Full HD
                            </td>
                            <td className="py-1.5 px-2 text-center font-extrabold text-emerald-700">
                              Estúdio Completo + Logo &amp; Fontes da Loja
                            </td>
                          </tr>
                          <tr className="bg-white">
                            <td className="py-1.5 px-2.5 font-bold text-slate-900">
                              Feirão do Dia (Grade 2×2 com 4 Caminhões) &amp; Carrossel
                            </td>
                            <td className="py-1.5 px-2 text-center text-slate-400">Não aplicável (1 vaga)</td>
                            <td className="py-1.5 px-2 text-center font-semibold text-[#1d4ed8]">
                              Grade 2×2 + Vídeo de Feirão
                            </td>
                            <td className="py-1.5 px-2 text-center font-extrabold text-emerald-700">
                              Ilimitado + Seleção Automática de Lotes
                            </td>
                          </tr>
                          <tr className="bg-slate-50">
                            <td className="py-1.5 px-2.5 font-bold text-slate-900">
                              Central Multicanal (23 Destinos) &amp; Fila de Leads LGPD
                            </td>
                            <td className="py-1.5 px-2 text-center text-slate-600">Compartilhamento manual</td>
                            <td className="py-1.5 px-2 text-center font-semibold text-[#1d4ed8]">
                              Kit 4 Formatos + Leads LGPD
                            </td>
                            <td className="py-1.5 px-2 text-center font-extrabold text-emerald-700">
                              23 Posicionamentos + Fila LGPD Isolada
                            </td>
                          </tr>
                          <tr className="bg-white">
                            <td className="py-1.5 px-2.5 font-bold text-slate-900">
                              Laudo Bancário A4 PDF, Recibo, Contrato &amp; Ficha PDF
                            </td>
                            <td className="py-1.5 px-2 text-center text-slate-600">Ficha PDF individual</td>
                            <td className="py-1.5 px-2 text-center font-semibold text-[#1d4ed8]">
                              Ficha + Recibo + Contrato PDF
                            </td>
                            <td className="py-1.5 px-2 text-center font-extrabold text-emerald-700">
                              Laudo Bancário A4 + Catálogo Frota PDF
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* 4. SIMULAÇÃO DE ROI PARA O PÁTIO DA REVENDA */}
                  <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 grid grid-cols-3 gap-3 items-center">
                    <div className="col-span-2 space-y-0.5">
                      <div className="text-[9px] font-black uppercase tracking-wider text-emerald-800">
                        4. INTELIGÊNCIA DE RETORNO SOBRE O INVESTIMENTO (ROI DA LOJA)
                      </div>
                      <p className="text-[10px] text-slate-800 leading-snug">
                        No <strong>{recommendedPlan?.nome || 'Plano Revenda Pro'}</strong> (
                        {formatCurrencyBRL(recommendedPlan?.activePricing.finalMonthlyPrice ?? 479.92)}/mês no ciclo {form.billingCycle}
                        {form.extraDiscountPct > 0 ? ` com ${form.extraDiscountPct}% OFF comercial` : ''}), para um pátio estimado de{' '}
                        <strong>{form.estoqueEstimado} veículos pesados</strong>, o investimento por caminhão anunciado é de apenas{' '}
                        <strong>{costPerTruckSlot > 0 ? `${formatCurrencyBRL(costPerTruckSlot)}/mês` : 'R$ 0,00'}</strong> — cerca de{' '}
                        <strong>
                          {(recommendedPlan?.activePricing.costShareOfReferenceTruckPct ?? 0.14).toFixed(2).replace('.', ',')}%
                        </strong>{' '}
                        do valor médio de 1 caminhão.
                      </p>
                    </div>
                    <div className="bg-white border border-emerald-300 rounded-xl p-2.5 text-center">
                      <div className="text-[8px] font-black uppercase text-emerald-700">
                        {form.trialDays > 0
                          ? `ECONOMIA ANUAL + ${form.trialDays}D PILOTO`
                          : 'ECONOMIA ANUAL COMBINADA'}
                      </div>
                      <div className="text-base font-black text-emerald-700 tabular-nums">
                        {formatCurrencyBRL(recommendedPlan?.annual.totalSavingsVsMonthly ?? 1439.76)}/ano
                      </div>
                      <div className="text-[8.5px] text-slate-600">
                        Contratação direta • 0% comissão
                      </div>
                    </div>
                  </div>

                  {/* 5. SPECIAL DEALER CONDITION & QR CODE FOOTER */}
                  <div className="bg-[#040a18] text-white border-2 border-[#1d4ed8] rounded-2xl p-3 flex items-center justify-between gap-4">
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center gap-1.5 text-[9.5px] font-black uppercase tracking-wider text-amber-300">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#38bdf8]" />
                        <span>
                          ESCOPO DE ATIVAÇÃO &amp; CONDIÇÃO COMERCIAL{' '}
                          {form.revendaNome.trim() ? `— ${form.revendaNome.trim().toUpperCase()}` : ''}
                        </span>
                      </div>
                      <p className="text-[9.5px] font-medium text-slate-200 leading-snug">
                        {form.condicaoEspecial}
                      </p>
                      {form.observacaoCotas.trim() && (
                        <p className="text-[8.5px] text-slate-300 leading-snug">
                          {form.observacaoCotas}
                        </p>
                      )}
                      <div className="pt-0.5 flex flex-wrap items-center gap-4 text-[9.5px] font-bold text-[#38bdf8]">
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3 h-3 text-emerald-400" />
                          {form.consultorWhatsapp.trim()
                            ? `Contato Comercial: ${form.consultorWhatsapp.trim()}`
                            : 'Canal Comercial Direto • Portal Caminhões à Venda'}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-amber-300" />
                          {form.consultorNome.trim()
                            ? `${form.consultorNome.trim()}${form.consultorEmail.trim() ? ` (${form.consultorEmail.trim()})` : ''}`
                            : form.consultorEmail.trim() || 'Cobertura Nacional • 27 Estados (UFs)'}
                        </span>
                      </div>
                    </div>

                    {qrCodeDataUrl && (
                      <div className="bg-white border border-blue-200 rounded-xl p-1.5 text-center shrink-0 shadow-xs">
                        <img
                          src={qrCodeDataUrl}
                          alt="QR Code da Proposta Comercial"
                          className="w-14 h-14 object-contain mx-auto"
                        />
                        <span className="text-[7px] font-black uppercase text-[#040a18] block mt-0.5">
                          Acessar Planos
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* PAGE 2 INSTITUTIONAL FOOTER */}
              <div className="px-7 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[9.5px] text-slate-600">
                <div className="font-bold text-[#040a18]">
                  Caminhões à Venda • Proposta Comercial Oficial para Revendas &amp; Concessionárias
                </div>
                <div className="font-mono font-bold text-[#1d4ed8]">
                  Protocolo {form.protocolo} • Página 2 de 2
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export default AdminPropostaRevendas;
