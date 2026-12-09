import React, { useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  askGeminiStrategist,
  generateAiPdfBlueprint,
  generateAiSvgIcons,
} from '../services/geminiService';
import {
  DEFAULT_MANUAL_PDF_BLUEPRINT,
  PDF_TEMPLATE_PRESETS,
  buildBlueprintFromChatText,
  downloadAiStudioPdf,
  renderSvgToPngDataUrl,
  slugifyFilename,
  svgToSafeDataUri,
  type AiPdfBlueprint,
  type AiPdfLayoutFormat,
  type AssistantAttachment,
  type AssistantAttachmentMime,
  type AssistantSpecialistMode,
  type AssistantThinkingDepth,
  type GeneratedSvgIconItem,
  type GroundingSource,
  type SvgIconStyle,
} from '../utils/aiStudioFreeTools';
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  Brain,
  Check,
  Copy,
  DollarSign,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Palette,
  Paperclip,
  PenTool,
  Plus,
  RefreshCw,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
  User,
  Wand2,
  X,
} from 'lucide-react';
import { Icon3DSparklesAI } from '../components/Icons3D';

interface ChatMessageItem {
  id: string;
  sender: 'ai' | 'admin';
  text: string;
  mode?: AssistantSpecialistMode;
  thinkingLevel?: string;
  usedWebSearch?: boolean;
  attachmentName?: string;
  sources?: GroundingSource[];
}

const SPECIALIST_MODES: Array<{
  id: AssistantSpecialistMode;
  label: string;
  shortDesc: string;
}> = [
  { id: 'monetizacao', label: 'Monetização', shortDesc: 'Planos, patrocínio, AdSense e receita' },
  { id: 'textos', label: 'Textos & Copy', shortDesc: 'WhatsApp, vendas, SEO e páginas' },
  { id: 'pdf', label: 'Planejar PDFs', shortDesc: 'Estrutura de propostas e guias' },
  { id: 'icones', label: 'Ícones & Visual', shortDesc: 'Conceitos visuais, cores e UX' },
  { id: 'analise', label: 'Ler PDF / Foto', shortDesc: 'Analisa documentos e prints anexados' },
];

const QUICK_PROMPTS_BY_MODE: Record<AssistantSpecialistMode, string[]> = {
  monetizacao: [
    'Crie um plano prático de 90 dias para monetizar o Caminhões à Venda com planos para revendas, destaques e patrocínio direto.',
    'Quais preços e benefícios devo colocar em 3 planos para revendas de caminhões (Básico, Profissional e VIP) para fechar mais assinaturas?',
    'Como montar um mídia kit enxuto para vender patrocínio mensal a financeiras, seguradoras de carga e empresas de rastreamento?',
  ],
  textos: [
    'Escreva 3 mensagens curtas de WhatsApp para abordar donos de revendas de caminhões e convidá-los para testar o portal gratuitamente.',
    'Crie título, subtítulo e argumentos persuasivos para a página de Planos do portal focando em custo-benefício e zero comissão por venda.',
    'Crie um roteiro de 30 segundos para Reels divulgando o portal Caminhões à Venda para caminhoneiros e frotistas.',
  ],
  pdf: [
    'Estruture um PDF minimalista para celular apresentando o portal Caminhões à Venda para revendas parceiras fecharem plano anual.',
    'Organize o conteúdo de um PDF Guia do Anunciante com dicas para vender caminhão mais rápido.',
  ],
  icones: [
    'Sugira um sistema coeso de 8 ícones minimalistas estilo Android Material 3 para as categorias e benefícios do portal.',
    'Sugira uma paleta de cores de alto contraste para badges de Destaque, Verificado e Abaixo da FIPE.',
  ],
  analise: [
    'Analise o documento ou imagem anexada, liste os pontos fortes, o que falta melhorar e sugira ações práticas.',
    'Resuma os principais números, cláusulas ou ofertas deste PDF em tópicos objetivos.',
  ],
  geral: [
    'Quais são as 5 ações de maior impacto para crescer o portal esta semana gastando o mínimo possível?',
  ],
};

const ICON_PRESET_PROMPTS = [
  { label: 'Caminhão Minimalista', concept: 'Caminhão pesado moderno vista frontal minimalista para ícone de app' },
  { label: 'Selo Verificado', concept: 'Selo escudo de anúncio verificado e confiável com check central' },
  { label: 'Destaque VIP', concept: 'Emblema estrela coroa para anúncio em destaque premium' },
  { label: 'Financiamento', concept: 'Ícone de chave de caminhão com símbolo financeiro minimalista' },
  { label: 'Revenda Parceira', concept: 'Ícone de loja concessionária de caminhões confiável' },
  { label: 'Tabela FIPE', concept: 'Ícone de gráfico de preço justo e etiqueta de economia' },
];

const ALLOWED_FILE_MIMES = new Set<string>([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

function renderInlineBold(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-extrabold text-slate-950 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedAiMessage({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  return (
    <div className="space-y-1.5 text-xs sm:text-[13px] leading-relaxed">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;

        const hMatch = line.match(/^#{1,3}\s+(.+)$/);
        if (hMatch) {
          return (
            <h4
              key={idx}
              className="text-[13px] sm:text-sm font-black text-slate-950 dark:text-white pt-1.5"
            >
              {hMatch[1].replace(/\*\*/g, '')}
            </h4>
          );
        }

        const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#1877f2] dark:bg-[#38bdf8] shrink-0" />
              <span>{renderInlineBold(bulletMatch[1])}</span>
            </div>
          );
        }

        const numMatch = line.match(/^(\d+[.)])\s+(.+)$/);
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="font-extrabold text-[#1877f2] dark:text-[#38bdf8] shrink-0">
                {numMatch[1]}
              </span>
              <span>{renderInlineBold(numMatch[2])}</span>
            </div>
          );
        }

        return <p key={idx}>{renderInlineBold(line)}</p>;
      })}
    </div>
  );
}

async function readFileAsAttachment(file: File): Promise<AssistantAttachment> {
  const mime = file.type === 'image/jpg' ? 'image/jpeg' : file.type;
  if (!ALLOWED_FILE_MIMES.has(mime)) {
    throw new Error('Envie apenas PDF, PNG, JPG ou WebP.');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('O arquivo deve ter no máximo 8 MB.');
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Falha ao ler o arquivo selecionado.'));
    reader.readAsDataURL(file);
  });
  const base64 = dataUrl.includes(';base64,')
    ? dataUrl.slice(dataUrl.indexOf(';base64,') + ';base64,'.length)
    : dataUrl;

  return {
    name: file.name,
    mimeType: mime as AssistantAttachmentMime,
    dataBase64: base64,
  };
}

export const AdminAssistente: React.FC = () => {
  const { activeRoute, navigate, showToast } = useApp();
  const resolveTabFromRoute = (route: string): 'consultor' | 'pdf' | 'icones' => {
    const query = route.includes('?') ? route.split('?')[1] : '';
    const tab = new URLSearchParams(query).get('tab');
    if (tab === 'pdf' || tab === 'icones') return tab;
    return 'consultor';
  };
  const [activeTab, setActiveTab] = useState<'consultor' | 'pdf' | 'icones'>(() =>
    resolveTabFromRoute(activeRoute)
  );

  React.useEffect(() => {
    const nextTab = resolveTabFromRoute(activeRoute);
    if (activeRoute.includes('tab=')) {
      setActiveTab(nextTab);
    }
  }, [activeRoute]);

  // --- Tab 1: Consultor IA & Monetização (100% Free-Tier Gemini 4 Flash) ---
  const [specialistMode, setSpecialistMode] = useState<AssistantSpecialistMode>('monetizacao');
  const [thinkingDepth, setThinkingDepth] = useState<AssistantThinkingDepth>('XHIGH');
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [question, setQuestion] = useState('');
  const [chatAttachment, setChatAttachment] = useState<AssistantAttachment | null>(null);
  const chatFileInputRef = useRef<HTMLInputElement | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([
    {
      id: 'welcome',
      sender: 'ai',
      text:
        'Olá! Esta é a **Central de Inteligência Gratuita** do Caminhões à Venda (modelo **gemini-4-hydrogen**, sem uso de API paga).\n\n- Escolha um modo especialista acima (**Monetização**, **Textos & Copy**, **Planejar PDFs**, **Ícones & Visual** ou **Ler PDF/Foto**)\n- Ative **Máxima Inteligência (XHIGH)** para planos profundos e **Pesquisa Web** para buscar referências atualizadas\n- Envie qualquer **PDF ou imagem** para análise ou clique em **Virar PDF** em qualquer resposta.',
    },
  ]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  // --- Tab 2: Criador de PDFs (IA + jsPDF Local) ---
  const [pdfTopic, setPdfTopic] = useState(PDF_TEMPLATE_PRESETS[0].topic);
  const [pdfAudience, setPdfAudience] = useState(PDF_TEMPLATE_PRESETS[0].audience);
  const [pdfFormat, setPdfFormat] = useState<AiPdfLayoutFormat>('a4');
  const [pdfAccent, setPdfAccent] = useState('#1d4ed8');
  const [pdfDeepReasoning, setPdfDeepReasoning] = useState(true);
  const [pdfAttachment, setPdfAttachment] = useState<AssistantAttachment | null>(null);
  const pdfFileInputRef = useRef<HTMLInputElement | null>(null);
  const [blueprint, setBlueprint] = useState<AiPdfBlueprint>(DEFAULT_MANUAL_PDF_BLUEPRINT);
  const [pdfGeneratingAi, setPdfGeneratingAi] = useState(false);
  const [pdfExporting, setPdfExporting] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  // --- Tab 3: Estúdio de Ícones Vetoriais (SVG + PNG HD local, sem API de imagem paga) ---
  const [iconConcept, setIconConcept] = useState('Caminhão pesado moderno vista frontal minimalista para ícone de app');
  const [iconStyle, setIconStyle] = useState<SvgIconStyle>('material-minimal');
  const [iconPrimary, setIconPrimary] = useState('#1d4ed8');
  const [iconSecondary, setIconSecondary] = useState('#0ea5e9');
  const [iconPreviewDark, setIconPreviewDark] = useState(false);
  const [generatedIcons, setGeneratedIcons] = useState<GeneratedSvgIconItem[]>([]);
  const [iconsLoading, setIconsLoading] = useState(false);
  const [iconsError, setIconsError] = useState<string | null>(null);
  const [copiedIconId, setCopiedIconId] = useState<string | null>(null);

  const handleChatFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const att = await readFileAsAttachment(file);
      setChatAttachment(att);
      setChatError(null);
      showToast(`Arquivo "${att.name}" anexado para análise.`, 'success');
    } catch (err: any) {
      setChatError(err?.message || 'Não foi possível anexar este arquivo.');
    }
  };

  const handlePdfFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const att = await readFileAsAttachment(file);
      setPdfAttachment(att);
      setPdfError(null);
      showToast(`Referência "${att.name}" anexada ao Criador de PDFs.`, 'success');
    } catch (err: any) {
      setPdfError(err?.message || 'Não foi possível anexar este arquivo.');
    }
  };

  const handleSendChat = async (e?: React.FormEvent, overridePrompt?: string) => {
    if (e) e.preventDefault();
    const promptText = (overridePrompt ?? question).trim();
    if (!promptText || chatLoading) return;

    const currentAttachment = chatAttachment;
    setQuestion('');
    setChatAttachment(null);
    setChatError(null);

    const userMsg: ChatMessageItem = {
      id: `u-${Date.now()}`,
      sender: 'admin',
      text: promptText,
      mode: specialistMode,
      attachmentName: currentAttachment?.name,
    };

    const historyForApi = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-8)
      .map((m) => ({
        role: (m.sender === 'ai' ? 'model' : 'user') as 'user' | 'model',
        text: m.text,
      }));

    setMessages((prev) => [...prev, userMsg]);
    setChatLoading(true);

    const res = await askGeminiStrategist({
      question: promptText,
      mode: specialistMode,
      thinkingLevel: thinkingDepth,
      useWebSearch,
      history: historyForApi,
      attachment: currentAttachment,
    });

    setChatLoading(false);

    if (!res.ok || !res.text) {
      setChatError(res.error || 'Não foi possível consultar a Central de Inteligência agora.');
      return;
    }

    setMessages((prev) => [
      ...prev,
      {
        id: `a-${Date.now()}`,
        sender: 'ai',
        text: res.text!,
        mode: specialistMode,
        thinkingLevel: res.thinkingLevel,
        usedWebSearch: res.usedWebSearch,
        sources: res.sources,
      },
    ]);
  };

  const handleCopyText = async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMsgId(id);
      showToast('Texto copiado!', 'success');
      setTimeout(() => setCopiedMsgId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      showToast('Não foi possível copiar automaticamente.', 'error');
    }
  };

  const handleTurnChatReplyIntoPdf = (msg: ChatMessageItem) => {
    const modeLabel = SPECIALIST_MODES.find((m) => m.id === msg.mode)?.label || 'Estratégia';
    const bp = buildBlueprintFromChatText(
      `Plano ${modeLabel} — Caminhões à Venda`,
      msg.text,
      modeLabel.toUpperCase()
    );
    setBlueprint(bp);
    setActiveTab('pdf');
    showToast('Conteúdo enviado para o Criador de PDFs! Ajuste se quiser e clique em Baixar PDF.', 'success');
  };

  const handleStructurePdfWithAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdfTopic.trim() || pdfGeneratingAi) return;

    setPdfGeneratingAi(true);
    setPdfError(null);

    const res = await generateAiPdfBlueprint({
      topic: pdfTopic,
      audience: pdfAudience,
      format: pdfFormat,
      accentColor: pdfAccent,
      deepReasoning: pdfDeepReasoning,
      attachment: pdfAttachment,
    });

    setPdfGeneratingAi(false);

    if (!res.ok || !res.blueprint) {
      setPdfError(res.error || 'Não foi possível estruturar o PDF com a IA.');
      return;
    }

    setBlueprint(res.blueprint);
    showToast('Estrutura do PDF criada pela IA! Revise abaixo e baixe em A4 ou Mobile.', 'success');
  };

  const handleExportPdfNow = async (overrideFormat?: AiPdfLayoutFormat) => {
    if (pdfExporting) return;
    const fmt = overrideFormat ?? pdfFormat;
    setPdfExporting(true);
    try {
      const filename = await downloadAiStudioPdf(blueprint, fmt);
      showToast(`PDF "${filename}" gerado e baixado localmente!`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Erro ao exportar o PDF.', 'error');
    } finally {
      setPdfExporting(false);
    }
  };

  const handleGenerateIcons = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!iconConcept.trim() || iconsLoading) return;

    setIconsLoading(true);
    setIconsError(null);

    const res = await generateAiSvgIcons({
      concept: iconConcept,
      style: iconStyle,
      primaryColor: iconPrimary,
      secondaryColor: iconSecondary,
    });

    setIconsLoading(false);

    if (!res.ok || !res.icons || res.icons.length === 0) {
      setIconsError(res.error || 'Não foi possível gerar os ícones vetoriais agora.');
      return;
    }

    setGeneratedIcons((prev) => [...res.icons!, ...prev]);
    showToast(`${res.icons.length} ícones vetoriais SVG criados gratuitamente!`, 'success');
  };

  const handleDownloadSvgFile = (icon: GeneratedSvgIconItem) => {
    const blob = new Blob([icon.svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slugifyFilename(icon.name, 'icone')}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPngFile = async (icon: GeneratedSvgIconItem) => {
    try {
      const pngUrl = await renderSvgToPngDataUrl(icon.svg, 512);
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = `${slugifyFilename(icon.name, 'icone')}-512px.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast('PNG 512×512 baixado!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Erro ao exportar PNG.', 'error');
    }
  };

  const handleCopySvgCode = async (icon: GeneratedSvgIconItem) => {
    try {
      await navigator.clipboard.writeText(icon.svg);
      setCopiedIconId(icon.id);
      showToast('Código SVG copiado!', 'success');
      setTimeout(() => setCopiedIconId((prev) => (prev === icon.id ? null : prev)), 2000);
    } catch {
      showToast('Não foi possível copiar o SVG.', 'error');
    }
  };

  const updateSectionField = (index: number, field: 'heading' | 'summary', value: string) => {
    setBlueprint((prev) => ({
      ...prev,
      sections: prev.sections.map((s, i) => (i === index ? { ...s, [field]: value } : s)),
    }));
  };

  const updateSectionBullets = (index: number, rawMultiline: string) => {
    const bullets = rawMultiline
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    setBlueprint((prev) => ({
      ...prev,
      sections: prev.sections.map((s, i) => (i === index ? { ...s, bullets } : s)),
    }));
  };

  const addManualSection = () => {
    setBlueprint((prev) => ({
      ...prev,
      sections: [
        ...prev.sections,
        {
          heading: `${prev.sections.length + 1}. Nova Seção`,
          summary: 'Resumo objetivo desta seção.',
          bullets: ['Ponto prático 1', 'Ponto prático 2'],
        },
      ],
    }));
  };

  const removeManualSection = (index: number) => {
    setBlueprint((prev) => ({
      ...prev,
      sections: prev.sections.filter((_, i) => i !== index),
    }));
  };

  return (
    <div className="site-container py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between lg:items-center gap-4 bg-white dark:bg-[#0b162f] p-6 rounded-3xl shadow-sm border border-slate-200 dark:border-blue-500/25">
        <div className="flex items-start sm:items-center gap-4">
          <button
            type="button"
            onClick={() => navigate('/admin')}
            aria-label="Voltar ao painel administrativo"
            className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#060f24] dark:hover:bg-blue-900/40 border border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="w-13 h-13 flex items-center justify-center shrink-0">
            <Icon3DSparklesAI className="w-12 h-12" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white text-crisp">
                Central de Inteligência IA
              </h1>
              <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                100% Modo Gratuito · Sem API Paga
              </span>
            </div>
            <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 font-medium mt-0.5">
              Gemini 4 Flash (`gemini-4-hydrogen`) com raciocínio profundo XHIGH, Pesquisa Web, leitura de PDFs, Criador de PDFs e Ícones SVG/PNG
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap bg-slate-100 dark:bg-[#060f24] p-1 rounded-2xl border border-slate-200 dark:border-blue-500/25 gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('consultor')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'consultor'
                ? 'bg-[#1877f2] text-white shadow'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Brain className="w-4 h-4" /> Consultor & Monetização
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('pdf')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'pdf'
                ? 'bg-[#1877f2] text-white shadow'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FileText className="w-4 h-4" /> Criador de PDFs
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('icones')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'icones'
                ? 'bg-[#1877f2] text-white shadow'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Palette className="w-4 h-4" /> Estúdio de Ícones SVG
          </button>
        </div>
      </div>

      {/* =================================================================== */}
      {/* TAB 1: CONSULTOR IA, MONETIZAÇÃO, TEXTOS & ANÁLISE DE PDF/IMAGEM     */}
      {/* =================================================================== */}
      {activeTab === 'consultor' && (
        <div className="space-y-4">
          {/* Controls bar */}
          <div className="bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/25 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap gap-2">
              {SPECIALIST_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSpecialistMode(m.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer text-left ${
                    specialistMode === m.id
                      ? 'bg-[#1877f2] text-white border-[#1877f2] shadow-sm'
                      : 'bg-slate-50 dark:bg-[#060f24] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-[#1877f2]/50'
                  }`}
                >
                  <div>{m.label}</div>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/70 dark:border-blue-900/40">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Nível de Inteligência:
                </span>
                {(
                  [
                    { id: 'LOW', label: 'Rápido' },
                    { id: 'HIGH', label: 'Estratégico' },
                    { id: 'XHIGH', label: 'Máximo (XHIGH)' },
                  ] as const
                ).map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => setThinkingDepth(lvl.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      thinkingDepth === lvl.id
                        ? 'bg-purple-600 text-white'
                        : 'bg-slate-100 dark:bg-[#060f24] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-blue-500/25'
                    }`}
                  >
                    {lvl.label}
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={useWebSearch}
                  onChange={(e) => setUseWebSearch(e.target.checked)}
                  className="rounded border-slate-300 text-[#1877f2] focus:ring-[#1877f2]"
                />
                <Globe className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
                <span>Pesquisa Web em Tempo Real (Google Search)</span>
              </label>
            </div>

            {/* Quick prompt chips */}
            <div className="flex flex-wrap gap-2">
              {(QUICK_PROMPTS_BY_MODE[specialistMode] || []).map((prompt, i) => (
                <button
                  key={i}
                  type="button"
                  disabled={chatLoading}
                  onClick={() => void handleSendChat(undefined, prompt)}
                  className="text-left text-[11px] font-semibold px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 dark:hover:bg-blue-900/60 text-blue-900 dark:text-blue-200 border border-blue-200/80 dark:border-blue-500/30 transition cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3 h-3 inline mr-1 -mt-0.5" />
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          {/* Chat Thread */}
          <div className="bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm p-5 sm:p-6 flex flex-col justify-between min-h-[460px]">
            <div className="flex-1 overflow-y-auto space-y-4 pb-4 max-h-[540px]">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex items-start gap-3 ${m.sender === 'admin' ? 'flex-row-reverse' : ''}`}
                >
                  <div
                    className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${
                      m.sender === 'admin' ? 'bg-[#1877f2] text-white' : 'bg-purple-600 text-white'
                    }`}
                  >
                    {m.sender === 'admin' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                  </div>

                  <div className="max-w-3xl space-y-2">
                    <div
                      className={`p-4 rounded-2xl ${
                        m.sender === 'admin'
                          ? 'bg-[#1877f2] text-white rounded-br-xs text-xs sm:text-sm'
                          : 'bg-slate-50 dark:bg-[#060f24] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-blue-500/20 rounded-bl-xs'
                      }`}
                    >
                      {m.attachmentName && (
                        <div className="mb-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/15 text-[11px] font-bold">
                          <Paperclip className="w-3 h-3" /> {m.attachmentName}
                        </div>
                      )}
                      {m.sender === 'ai' ? (
                        <FormattedAiMessage text={m.text} />
                      ) : (
                        <p className="whitespace-pre-wrap">{m.text}</p>
                      )}
                    </div>

                    {/* Grounding sources */}
                    {m.sources && m.sources.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {m.sources.slice(0, 5).map((src, sIdx) => (
                          <a
                            key={sIdx}
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 dark:bg-[#060f24] dark:hover:bg-blue-950/60 text-slate-700 dark:text-blue-300 border border-slate-200 dark:border-blue-500/25"
                          >
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            <span className="truncate max-w-[200px]">{src.title}</span>
                          </a>
                        ))}
                      </div>
                    )}

                    {/* Action buttons on AI replies */}
                    {m.sender === 'ai' && m.id !== 'welcome' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopyText(m.id, m.text)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#060f24] dark:hover:bg-blue-900/40 text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          {copiedMsgId === m.id ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          {copiedMsgId === m.id ? 'Copiado' : 'Copiar texto'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTurnChatReplyIntoPdf(m)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/70 text-[#1877f2] dark:text-[#38bdf8] cursor-pointer"
                        >
                          <FileText className="w-3 h-3" /> Transformar em PDF
                        </button>
                        {m.thinkingLevel && (
                          <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                            gemini-4-hydrogen · {m.thinkingLevel}
                            {m.usedWebSearch ? ' · Web' : ''}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {chatLoading && (
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-2xl bg-purple-600 text-white flex items-center justify-center">
                    <Bot className="w-4 h-4 animate-pulse" />
                  </div>
                  <div className="bg-slate-100 dark:bg-[#060f24] text-slate-600 dark:text-slate-300 p-3.5 rounded-2xl text-xs flex items-center gap-2">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-purple-600" />
                    <span>
                      Raciocinando em modo {thinkingDepth}
                      {useWebSearch ? ' com Pesquisa Web...' : '...'}
                    </span>
                  </div>
                </div>
              )}

              {chatError && (
                <div
                  role="alert"
                  className="rounded-2xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/40 p-3.5 text-xs text-red-900 dark:text-red-100 flex items-start justify-between gap-2"
                >
                  <div className="flex items-center gap-2 font-bold">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
                    <span>{chatError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setChatError(null)}
                    aria-label="Fechar aviso"
                    className="p-1 rounded hover:bg-red-100 dark:hover:bg-red-900/50 cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Attachment chip + composer */}
            <form
              onSubmit={(e) => void handleSendChat(e)}
              className="pt-4 border-t border-slate-200 dark:border-blue-900/50 space-y-2.5"
            >
              {chatAttachment && (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-500/30 text-xs font-bold text-blue-900 dark:text-blue-200">
                  <Paperclip className="w-3.5 h-3.5" />
                  <span className="truncate max-w-[260px]">{chatAttachment.name}</span>
                  <button
                    type="button"
                    onClick={() => setChatAttachment(null)}
                    aria-label="Remover anexo"
                    className="p-0.5 rounded hover:bg-blue-200/60 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  ref={chatFileInputRef}
                  type="file"
                  accept="application/pdf,image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleChatFileChange(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => chatFileInputRef.current?.click()}
                  title="Anexar PDF ou imagem para a IA analisar"
                  className="px-3.5 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#060f24] dark:hover:bg-blue-900/40 border border-slate-200 dark:border-blue-500/25 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Paperclip className="w-4 h-4" />
                  <span>Anexar PDF/Foto</span>
                </button>
                <input
                  type="text"
                  placeholder="Ex.: Crie uma estratégia para vender 15 planos de revenda este mês..."
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  className="flex-1 bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-4 py-3 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  disabled={chatLoading || !question.trim()}
                  className="bg-[#1877f2] hover:bg-blue-600 disabled:opacity-50 text-white px-6 py-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shadow cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" /> Enviar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: CRIADOR DE PDFs (ESTRUTURA COM IA GRATUITA + EXPORT jsPDF)    */}
      {/* =================================================================== */}
      {activeTab === 'pdf' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left: AI Briefing & Presets */}
          <div className="xl:col-span-5 bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/25 p-5 sm:p-6 space-y-5">
            <div className="space-y-1">
              <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-[#1877f2]" />
                1. Gerar Estrutura do PDF com IA
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Escolha um modelo pronto ou descreva qualquer PDF. A geração do arquivo final acontece no navegador via jsPDF (custo zero).
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {PDF_TEMPLATE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setPdfTopic(preset.topic);
                    setPdfAudience(preset.audience);
                    setPdfFormat(preset.defaultLayout);
                    setPdfAccent(preset.accentColor);
                  }}
                  className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-slate-100 hover:bg-blue-50 dark:bg-[#060f24] dark:hover:bg-blue-950/60 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-blue-500/25 cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <form onSubmit={(e) => void handleStructurePdfWithAi(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  O que deve ter neste PDF?
                </label>
                <textarea
                  rows={4}
                  value={pdfTopic}
                  onChange={(e) => setPdfTopic(e.target.value)}
                  placeholder="Descreva o objetivo, preços, serviços ou ideias do PDF..."
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl p-3.5 text-xs text-slate-900 dark:text-white"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Público-alvo
                  </label>
                  <input
                    type="text"
                    value={pdfAudience}
                    onChange={(e) => setPdfAudience(e.target.value)}
                    placeholder="Ex.: Revendas, patrocinadores..."
                    className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Cor de destaque
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={pdfAccent}
                      onChange={(e) => {
                        setPdfAccent(e.target.value);
                        setBlueprint((prev) => ({ ...prev, accentColor: e.target.value }));
                      }}
                      className="h-9 w-12 rounded-lg border border-slate-200 dark:border-blue-500/25 cursor-pointer bg-transparent"
                    />
                    <span className="text-xs font-mono text-slate-600 dark:text-slate-300">
                      {pdfAccent}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPdfFormat('a4')}
                  className={`p-3 rounded-2xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${
                    pdfFormat === 'a4'
                      ? 'bg-blue-50 dark:bg-blue-950/60 border-[#1877f2] text-[#1877f2] dark:text-[#38bdf8]'
                      : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-blue-500/25 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <FileText className="w-4 h-4" /> A4 Executivo
                </button>
                <button
                  type="button"
                  onClick={() => setPdfFormat('mobile')}
                  className={`p-3 rounded-2xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${
                    pdfFormat === 'mobile'
                      ? 'bg-blue-50 dark:bg-blue-950/60 border-[#1877f2] text-[#1877f2] dark:text-[#38bdf8]'
                      : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-blue-500/25 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Smartphone className="w-4 h-4" /> Mobile Android
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pdfDeepReasoning}
                    onChange={(e) => setPdfDeepReasoning(e.target.checked)}
                    className="rounded border-slate-300 text-purple-600"
                  />
                  <span>Raciocínio profundo (XHIGH)</span>
                </label>

                <input
                  ref={pdfFileInputRef}
                  type="file"
                  accept="application/pdf,image/png,image/jpeg,image/webp"
                  onChange={(e) => void handlePdfFileChange(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => pdfFileInputRef.current?.click()}
                  className="text-xs font-bold text-[#1877f2] dark:text-[#38bdf8] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  {pdfAttachment ? pdfAttachment.name.slice(0, 18) : 'Usar PDF/foto como base'}
                </button>
              </div>

              {pdfError && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs text-amber-900 dark:text-amber-100 flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{pdfError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={pdfGeneratingAi}
                className="w-full bg-purple-600 hover:bg-purple-500 disabled:opacity-60 text-white font-bold py-3 rounded-2xl text-xs shadow transition flex items-center justify-center gap-2 cursor-pointer"
              >
                {pdfGeneratingAi ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Estruturando conteúdo com Gemini...</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="w-4 h-4" />
                    <span>Criar Conteúdo do PDF com IA (Gratuito)</span>
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Right: Live Editable Blueprint + Instant Download */}
          <div className="xl:col-span-7 bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/25 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-blue-900/50">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white">
                  2. Revisar, Editar e Baixar PDF
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Funciona mesmo sem API: edite qualquer texto abaixo e gere o PDF na hora.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={pdfExporting}
                  onClick={() => void handleExportPdfNow('a4')}
                  className="px-4 py-2.5 rounded-xl bg-[#1877f2] hover:bg-blue-600 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5 shadow cursor-pointer"
                >
                  <Download className="w-4 h-4" /> Baixar PDF A4
                </button>
                <button
                  type="button"
                  disabled={pdfExporting}
                  onClick={() => void handleExportPdfNow('mobile')}
                  className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5 shadow cursor-pointer"
                >
                  <Smartphone className="w-4 h-4" /> Baixar PDF Mobile
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    Título da Capa
                  </label>
                  <input
                    type="text"
                    value={blueprint.title}
                    onChange={(e) => setBlueprint((prev) => ({ ...prev, title: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    Selo / Etiqueta
                  </label>
                  <input
                    type="text"
                    value={blueprint.badge}
                    onChange={(e) => setBlueprint((prev) => ({ ...prev, badge: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Subtítulo
                </label>
                <input
                  type="text"
                  value={blueprint.subtitle}
                  onChange={(e) => setBlueprint((prev) => ({ ...prev, subtitle: e.target.value }))}
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Resumo Executivo
                </label>
                <textarea
                  rows={2}
                  value={blueprint.executiveSummary}
                  onChange={(e) =>
                    setBlueprint((prev) => ({ ...prev, executiveSummary: e.target.value }))
                  }
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl p-3 text-xs text-slate-900 dark:text-white"
                />
              </div>

              {/* Editable sections */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-slate-800 dark:text-slate-100">
                    Seções do Documento ({blueprint.sections.length})
                  </span>
                  <button
                    type="button"
                    onClick={addManualSection}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#060f24] text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Adicionar seção
                  </button>
                </div>

                <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
                  {blueprint.sections.map((sec, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={sec.heading}
                          onChange={(e) => updateSectionField(idx, 'heading', e.target.value)}
                          className="flex-1 bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white"
                        />
                        {blueprint.sections.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeManualSection(idx)}
                            aria-label="Remover seção"
                            className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        value={sec.summary}
                        onChange={(e) => updateSectionField(idx, 'summary', e.target.value)}
                        placeholder="Resumo da seção"
                        className="w-full bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
                      />
                      <textarea
                        rows={3}
                        value={sec.bullets.join('\n')}
                        onChange={(e) => updateSectionBullets(idx, e.target.value)}
                        placeholder="Um tópico por linha..."
                        className="w-full bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-lg p-2.5 text-[11px] text-slate-700 dark:text-slate-200"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: ESTÚDIO DE ÍCONES VETORIAIS SVG / PNG HD (SEM API PAGA)       */}
      {/* =================================================================== */}
      {activeTab === 'icones' && (
        <div className="bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <PenTool className="w-4 h-4 text-[#1877f2]" />
                Estúdio de Ícones Vetoriais (SVG + PNG 512px · 100% Gratuito)
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                Gera 3 variações vetoriais limpas usando `gemini-4-hydrogen` sem precisar de API paga de imagem. Baixe em `.SVG` ou `.PNG` transparente em alta definição.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={iconPreviewDark}
                onChange={(e) => setIconPreviewDark(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Testar em fundo escuro</span>
            </label>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {ICON_PRESET_PROMPTS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setIconConcept(p.concept)}
                className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-slate-100 hover:bg-blue-50 dark:bg-[#060f24] dark:hover:bg-blue-950/60 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-blue-500/25 cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>

          <form onSubmit={(e) => void handleGenerateIcons(e)} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="md:col-span-2 space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Descreva o ícone ou selo
                </label>
                <input
                  type="text"
                  value={iconConcept}
                  onChange={(e) => setIconConcept(e.target.value)}
                  placeholder="Ex.: Caminhão bitrem minimalista, selo parceiro verificado..."
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Estilo Visual
                </label>
                <select
                  value={iconStyle}
                  onChange={(e) => setIconStyle(e.target.value as SvgIconStyle)}
                  className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3.5 py-3 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="material-minimal">Android Material Minimalista</option>
                  <option value="duotone">Duotone Moderno</option>
                  <option value="gradiente-3d">3D Gradiente Premium</option>
                  <option value="selo-badge">Selo / Emblema Comercial</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Cores (Primária / Secundária)
                </label>
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="color"
                    value={iconPrimary}
                    onChange={(e) => setIconPrimary(e.target.value)}
                    aria-label="Cor primária do ícone"
                    className="h-10 w-14 rounded-lg border border-slate-200 dark:border-blue-500/25 cursor-pointer bg-transparent"
                  />
                  <input
                    type="color"
                    value={iconSecondary}
                    onChange={(e) => setIconSecondary(e.target.value)}
                    aria-label="Cor secundária do ícone"
                    className="h-10 w-14 rounded-lg border border-slate-200 dark:border-blue-500/25 cursor-pointer bg-transparent"
                  />
                </div>
              </div>
            </div>

            {iconsError && (
              <div
                role="alert"
                className="rounded-2xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/40 p-3.5 text-xs text-red-900 dark:text-red-100 flex items-center gap-2 font-bold"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{iconsError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={iconsLoading}
              className="w-full bg-[#1877f2] hover:bg-blue-600 disabled:opacity-60 text-white font-bold py-3.5 rounded-2xl text-xs shadow-lg transition flex items-center justify-center gap-2 cursor-pointer"
            >
              {iconsLoading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Desenhando 3 ícones vetoriais SVG com Gemini...</span>
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4" />
                  <span>Gerar 3 Ícones Vetoriais (SVG + PNG HD)</span>
                </>
              )}
            </button>
          </form>

          <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-blue-900/50">
            <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              Ícones Criados Nesta Sessão ({generatedIcons.length})
            </h3>

            {generatedIcons.length === 0 ? (
              <div className="text-center py-12 bg-slate-50 dark:bg-[#060f24] rounded-2xl border border-dashed border-slate-200 dark:border-blue-500/25">
                <Palette className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Escolha um modelo acima ou descreva seu ícone para gerar 3 opções vetoriais prontas para usar no site ou em PDFs.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {generatedIcons.map((icon) => (
                  <div
                    key={icon.id}
                    className="rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-slate-50 dark:bg-[#060f24] overflow-hidden flex flex-col"
                  >
                    <div
                      className={`h-44 flex items-center justify-center p-6 transition-colors ${
                        iconPreviewDark ? 'bg-[#071024]' : 'bg-white'
                      }`}
                    >
                      <img
                        src={svgToSafeDataUri(icon.svg)}
                        alt={icon.name}
                        referrerPolicy="no-referrer"
                        className="w-28 h-28 object-contain drop-shadow-sm"
                      />
                    </div>
                    <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                      <div>
                        <h4 className="text-sm font-black text-slate-900 dark:text-white">
                          {icon.name}
                        </h4>
                        {icon.description && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                            {icon.description}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-200/70 dark:border-blue-900/40">
                        <button
                          type="button"
                          onClick={() => handleDownloadSvgFile(icon)}
                          className="flex-1 px-2.5 py-2 rounded-xl bg-[#1877f2] hover:bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" /> .SVG
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownloadPngFile(icon)}
                          className="flex-1 px-2.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" /> .PNG HD
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopySvgCode(icon)}
                          className="px-2.5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                          title="Copiar código SVG"
                        >
                          {copiedIconId === icon.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
