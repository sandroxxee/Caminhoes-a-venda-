import React, { useState, useRef } from 'react';
import {
  Facebook,
  Link2,
  ClipboardPaste,
  Camera,
  Sparkles,
  Wand2,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Upload,
  Trash2,
  PlusCircle,
  MapPin,
  Phone,
  Gauge,
  Calendar,
  Layers,
  X,
  ArrowRight,
} from 'lucide-react';
import {
  extractFacebookAdByUrl,
  extractFacebookAdsByText,
  extractFacebookAdByScreenshot,
} from '../services/facebookExtractorService';
import {
  buildTruckPayloadFromFacebookAd,
  type ExtractedFacebookAd,
} from '../utils/facebookAdExtractor';
import { compressImageFileToDataUrl } from '../utils/memoryOptimization';
import { formatBRL } from '../utils/massBroadcast';
import { useApp } from '../context/AppContext';

export type FacebookExtractorTab = 'url' | 'text' | 'screenshot';

interface FacebookAdExtractorProps {
  /** Called when user clicks "Preencher Formulário" (used inside PublishPage) */
  onFillForm?: (ad: ExtractedFacebookAd) => void;
  /** Optional modal mode with close button */
  isModal?: boolean;
  onClose?: () => void;
  /** Default active tab */
  initialTab?: FacebookExtractorTab;
}

const SAMPLE_FACEBOOK_BATCH = `Marketplace
Publicado há 2 h
Scania R450 Highline 6x2 2021/2022
R$ 685.000
Curitiba, PR
Localização aproximada
Cavalo mecânico, câmbio Opticruise, 290.000 km originais, diesel S10, único dono, pneus novos.
Chamar no WhatsApp (41) 99988-7766
Enviar mensagem ao vendedor
Curtir
Comentar
Compartilhar
Volvo FH 540 6x4 2022/2023 I-Shift
R$ 745.000
Campinas, SP
215.000 km, cavalo mecânico diesel S10, completo com ar digital e geladeira.
Contato WhatsApp (19) 98877-6655
Ver mais`;

export const FacebookAdExtractor: React.FC<FacebookAdExtractorProps> = ({
  onFillForm,
  isModal = false,
  onClose,
  initialTab = 'url',
}) => {
  const { currentUser, userRole, addTruck, showToast, navigate } = useApp();

  const [activeTab, setActiveTab] = useState<FacebookExtractorTab>(initialTab);
  const [fbUrl, setFbUrl] = useState('');
  const [useAiForUrl, setUseAiForUrl] = useState(true);
  const [rawText, setRawText] = useState('');
  const [screenshotDataUrl, setScreenshotDataUrl] = useState<string | null>(null);
  const [screenshotNotes, setScreenshotNotes] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);
  const [isLoginWall, setIsLoginWall] = useState(false);
  const [extractedAds, setExtractedAds] = useState<ExtractedFacebookAd[]>([]);
  const [importedIds, setImportedIds] = useState<string[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetFeedback = () => {
    setErrorMsg(null);
    setWarningMsg(null);
    setIsLoginWall(false);
  };

  const handleExtractUrl = async () => {
    resetFeedback();
    if (!fbUrl.trim()) {
      setErrorMsg('Cole o link do anúncio do Facebook (Marketplace, Grupo ou Página).');
      return;
    }

    setIsLoading(true);
    const res = await extractFacebookAdByUrl(fbUrl.trim(), useAiForUrl);
    setIsLoading(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'Não foi possível extrair os dados do link informado.');
      return;
    }

    if (res.loginWall || res.ads.length === 0) {
      setIsLoginWall(true);
      setWarningMsg(
        res.warning ||
          'O Facebook solicitou login para abrir este link. Copie o texto do anúncio ou envie um print na aba ao lado para extrair todos os dados.'
      );
      return;
    }

    setExtractedAds(res.ads);
    setImportedIds([]);
    if (res.warning) setWarningMsg(res.warning);
    showToast(
      `Anúncio do Facebook extraído (${res.ads[0].filledFieldKeys.length} campos identificados)!`,
      'success'
    );
  };

  const handleExtractText = async (useAi: boolean) => {
    resetFeedback();
    if (rawText.trim().length < 10) {
      setErrorMsg('Cole o texto de pelo menos um anúncio copiado do Facebook.');
      return;
    }

    setIsLoading(true);
    const res = await extractFacebookAdsByText(rawText, useAi);
    setIsLoading(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'Não foi possível extrair os dados do texto colado.');
      return;
    }

    if (res.ads.length === 0) {
      setErrorMsg('Nenhum anúncio válido foi identificado no texto colado.');
      return;
    }

    setExtractedAds(res.ads);
    setImportedIds([]);
    if (res.warning) setWarningMsg(res.warning);
    showToast(
      res.ads.length > 1
        ? `${res.ads.length} anúncios do Facebook extraídos em lote!`
        : `Anúncio do Facebook extraído com ${res.ads[0].filledFieldKeys.length} campos!`,
      'success'
    );
  };

  const handleScreenshotFile = async (file: File | null | undefined) => {
    if (!file) return;
    resetFeedback();
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Selecione um arquivo de imagem válido (PNG, JPG ou WebP).');
      return;
    }
    const compressed = await compressImageFileToDataUrl(file, 1400, 0.85);
    if (!compressed) {
      setErrorMsg('Não foi possível processar a imagem enviada.');
      return;
    }
    setScreenshotDataUrl(compressed);
  };

  const handlePasteScreenshot = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void handleScreenshotFile(file);
          return;
        }
      }
    }
  };

  const handleExtractScreenshot = async () => {
    resetFeedback();
    if (!screenshotDataUrl) {
      setErrorMsg('Envie ou cole (Ctrl+V) um print do anúncio do Facebook primeiro.');
      return;
    }

    setIsLoading(true);
    const res = await extractFacebookAdByScreenshot(screenshotDataUrl, screenshotNotes);
    setIsLoading(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'Não foi possível ler o print do anúncio.');
      return;
    }

    if (res.ads.length === 0) {
      setErrorMsg('Não identificamos um anúncio de veículo neste print.');
      return;
    }

    setExtractedAds(res.ads);
    setImportedIds([]);
    showToast(
      `Print lido com IA! ${res.ads[0].filledFieldKeys.length} campos extraídos.`,
      'success'
    );
  };

  const handleImportSingleAd = (ad: ExtractedFacebookAd) => {
    if (!currentUser) {
      showToast('Faça login com uma conta de vendedor, revenda ou admin para importar anúncios.', 'warning');
      return;
    }
    if (importedIds.includes(ad.id)) return;

    const payload = buildTruckPayloadFromFacebookAd(ad, {
      userId: currentUser.id,
      defaultWhatsapp: currentUser.whatsapp || currentUser.telefone || '5511999990000',
      defaultCity: currentUser.cidade || 'São Paulo',
      defaultState: currentUser.estado || 'SP',
      approveDirectly: userRole === 'admin' || userRole === 'revenda',
    });

    addTruck(payload);
    setImportedIds((prev) => [...prev, ad.id]);
    showToast(`Anúncio "${ad.titulo}" importado para o catálogo!`, 'success');
  };

  const handleImportAllAds = () => {
    if (!currentUser) {
      showToast('Faça login com uma conta autorizada para importar anúncios em lote.', 'warning');
      return;
    }
    const pending = extractedAds.filter((ad) => !importedIds.includes(ad.id));
    if (pending.length === 0) return;

    for (const ad of pending) {
      const payload = buildTruckPayloadFromFacebookAd(ad, {
        userId: currentUser.id,
        defaultWhatsapp: currentUser.whatsapp || currentUser.telefone || '5511999990000',
        defaultCity: currentUser.cidade || 'São Paulo',
        defaultState: currentUser.estado || 'SP',
        approveDirectly: userRole === 'admin' || userRole === 'revenda',
      });
      addTruck(payload);
    }

    setImportedIds(extractedAds.map((ad) => ad.id));
    showToast(`${pending.length} anúncio(s) importado(s) do Facebook com sucesso!`, 'success');
  };

  const handleRemoveExtracted = (id: string) => {
    setExtractedAds((prev) => prev.filter((item) => item.id !== id));
    setImportedIds((prev) => prev.filter((itemId) => itemId !== id));
  };

  const pendingImportCount = extractedAds.filter((ad) => !importedIds.includes(ad.id)).length;

  const content = (
    <div
      data-testid="facebook-ad-extractor"
      className={`${
        isModal
          ? 'bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/35 rounded-3xl w-full max-w-4xl max-h-[90vh] overflow-y-auto shadow-2xl'
          : 'bg-white dark:bg-[#060f24] border border-blue-200 dark:border-[#1877f2]/40 rounded-2xl shadow-sm dark:shadow-none'
      } p-5 sm:p-6 space-y-5`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#1877f2]/10 dark:bg-[#1877f2]/20 border border-[#1877f2]/30 dark:border-[#1877f2]/45 flex items-center justify-center shrink-0">
            <Facebook className="w-5 h-5 text-[#1877f2] dark:text-[#60a5fa]" />
          </div>
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                Extrair Anúncios do Facebook
              </h2>
              <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-50 dark:bg-[#1877f2]/20 border border-blue-200 dark:border-[#1877f2]/40 text-blue-700 dark:text-blue-200">
                Marketplace · Grupos · Páginas
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Extraia veículos de links públicos, textos copiados (1 ou vários em lote) ou prints do Facebook e preencha ou importe em 1 clique.
            </p>
          </div>
        </div>

        {isModal && onClose && (
          <button
            type="button"
            data-testid="fb-extractor-close"
            onClick={onClose}
            aria-label="Fechar extrator do Facebook"
            className="p-2 rounded-xl bg-slate-100 dark:bg-[#0b1836] hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Mode Tabs */}
      <div
        role="tablist"
        aria-label="Modo de extração do Facebook"
        className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-slate-100 dark:bg-[#040a18] p-1.5 rounded-2xl border border-slate-200 dark:border-blue-500/20"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'url'}
          data-testid="fb-tab-url"
          onClick={() => {
            setActiveTab('url');
            resetFeedback();
          }}
          className={`px-3 py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition cursor-pointer ${
            activeTab === 'url'
              ? 'bg-[#1877f2] text-white shadow'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-white/5'
          }`}
        >
          <Link2 className="w-4 h-4 shrink-0" />
          <span>Por Link do Facebook</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'text'}
          data-testid="fb-tab-text"
          onClick={() => {
            setActiveTab('text');
            resetFeedback();
          }}
          className={`px-3 py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition cursor-pointer ${
            activeTab === 'text'
              ? 'bg-[#1877f2] text-white shadow'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-white/5'
          }`}
        >
          <ClipboardPaste className="w-4 h-4 shrink-0" />
          <span>Colar Texto / Lote</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'screenshot'}
          data-testid="fb-tab-screenshot"
          onClick={() => {
            setActiveTab('screenshot');
            resetFeedback();
          }}
          className={`px-3 py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition cursor-pointer ${
            activeTab === 'screenshot'
              ? 'bg-[#1877f2] text-white shadow'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-white/5'
          }`}
        >
          <Camera className="w-4 h-4 shrink-0" />
          <span>Print / Foto (IA)</span>
        </button>
      </div>

      {/* Tab 1: URL Extraction */}
      {activeTab === 'url' && (
        <div className="space-y-3" data-testid="fb-panel-url">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="url"
              data-testid="fb-url-input"
              value={fbUrl}
              onChange={(e) => setFbUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleExtractUrl();
                }
              }}
              placeholder="https://www.facebook.com/marketplace/item/123456789... ou link de grupo/página"
              className="flex-1 bg-slate-50 dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/35 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-600 dark:focus:border-[#38bdf8]"
            />
            <button
              type="button"
              data-testid="fb-btn-extract-url"
              disabled={isLoading}
              onClick={() => void handleExtractUrl()}
              className="px-5 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap shadow"
            >
              {isLoading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Facebook className="w-4 h-4" />
              )}
              <span>{isLoading ? 'Extraindo...' : 'Extrair pelo Link'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={useAiForUrl}
                onChange={(e) => setUseAiForUrl(e.target.checked)}
                className="rounded border-slate-300 dark:border-blue-500/40 bg-white dark:bg-[#0b162f] accent-[#1877f2]"
              />
              <span>Refinar campos e descrição com IA quando disponível</span>
            </label>
            <span className="text-slate-500 dark:text-slate-400">
              Aceita apenas domínios oficiais: facebook.com, fb.com, fb.watch
            </span>
          </div>
        </div>
      )}

      {/* Tab 2: Text / Batch Extraction */}
      {activeTab === 'text' && (
        <div className="space-y-3" data-testid="fb-panel-text">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Copie direto do Facebook Marketplace ou Grupo (pode incluir &quot;Curtir&quot;, &quot;Comentar&quot;, &quot;Compartilhar&quot;) — nós limpamos o ruído e separamos até <strong>10 anúncios</strong> por vez.
            </p>
            <button
              type="button"
              data-testid="fb-btn-load-sample"
              onClick={() => {
                setRawText(SAMPLE_FACEBOOK_BATCH);
                resetFeedback();
              }}
              className="text-[11px] font-extrabold text-blue-700 dark:text-[#38bdf8] hover:text-blue-900 dark:hover:text-blue-200 underline underline-offset-2 cursor-pointer"
            >
              Carregar exemplo real (2 anúncios)
            </button>
          </div>

          <textarea
            data-testid="fb-text-input"
            rows={5}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder={`Cole 1 ou vários posts do Facebook aqui (separe múltiplos anúncios com "---" ou copie direto do feed)...\n\nEx:\nScania R450 Highline 6x2 2021/2022\nR$ 685.000 · Curitiba/PR · 290.000 km\nWhatsApp (41) 99988-7766`}
            className="w-full bg-slate-50 dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/35 rounded-xl p-3.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-600 dark:focus:border-[#38bdf8]"
          />

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-testid="fb-btn-extract-text-instant"
              disabled={isLoading}
              onClick={() => void handleExtractText(false)}
              className="px-4 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-2 transition cursor-pointer shadow"
            >
              {isLoading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Wand2 className="w-4 h-4" />
              )}
              <span>Extrair Anúncios (Instantâneo)</span>
            </button>

            <button
              type="button"
              data-testid="fb-btn-extract-text-ai"
              disabled={isLoading}
              onClick={() => void handleExtractText(true)}
              className="px-4 py-2.5 rounded-xl bg-purple-50 dark:bg-[#0b162f] hover:bg-purple-100 dark:hover:bg-white/10 disabled:opacity-50 border border-purple-300 dark:border-purple-400/45 text-purple-800 dark:text-purple-200 text-xs font-extrabold inline-flex items-center gap-2 transition cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-purple-600 dark:text-purple-300" />
              <span>Extrair e Limpar com IA</span>
            </button>

            {rawText.trim() && (
              <button
                type="button"
                onClick={() => {
                  setRawText('');
                  resetFeedback();
                }}
                className="px-3 py-2.5 rounded-xl text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Limpar texto
              </button>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Screenshot Vision Extraction */}
      {activeTab === 'screenshot' && (
        <div
          className="space-y-3"
          data-testid="fb-panel-screenshot"
          onPaste={handlePasteScreenshot}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => void handleScreenshotFile(e.target.files?.[0])}
          />

          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-slate-300 dark:border-blue-500/35 hover:border-blue-500 dark:hover:border-[#38bdf8]/70 rounded-2xl p-5 bg-slate-50 dark:bg-[#0b162f]/70 transition cursor-pointer text-center space-y-2"
          >
            {screenshotDataUrl ? (
              <div className="space-y-3">
                <img
                  src={screenshotDataUrl}
                  alt="Prévia do print do anúncio do Facebook"
                  className="max-h-56 mx-auto rounded-xl border border-slate-200 dark:border-blue-500/30 object-contain"
                />
                <div className="text-xs font-bold text-emerald-700 dark:text-[#4ade80]">
                  Print carregado! Clique novamente para trocar ou pressione Ctrl+V para substituir.
                </div>
              </div>
            ) : (
              <>
                <div className="w-11 h-11 rounded-2xl bg-[#1877f2]/10 dark:bg-[#1877f2]/15 border border-[#1877f2]/30 dark:border-[#1877f2]/35 flex items-center justify-center mx-auto">
                  <Upload className="w-5 h-5 text-[#1877f2] dark:text-[#60a5fa]" />
                </div>
                <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                  Clique para enviar o print do anúncio ou pressione Ctrl+V aqui
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Ideal para anúncios privados do Facebook Marketplace ou grupos fechados (PNG, JPG ou WebP até 6 MB).
                </p>
              </>
            )}
          </div>

          <input
            type="text"
            value={screenshotNotes}
            onChange={(e) => setScreenshotNotes(e.target.value)}
            placeholder="Observação opcional (ex: WhatsApp do vendedor ou cidade que não apareceu no print)"
            className="w-full bg-slate-50 dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3.5 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-600 dark:focus:border-[#38bdf8]"
          />

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-testid="fb-btn-extract-screenshot"
              disabled={isLoading || !screenshotDataUrl}
              onClick={() => void handleExtractScreenshot()}
              className="px-4 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-2 transition cursor-pointer shadow"
            >
              {isLoading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>{isLoading ? 'Lendo print com IA...' : 'Ler Print do Facebook com IA'}</span>
            </button>

            {screenshotDataUrl && (
              <button
                type="button"
                onClick={() => setScreenshotDataUrl(null)}
                className="px-3 py-2 rounded-xl text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Remover print
              </button>
            )}
          </div>
        </div>
      )}

      {/* Error Message */}
      {errorMsg && (
        <div
          role="alert"
          data-testid="fb-extractor-error"
          className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-300 dark:border-red-500/40 text-red-800 dark:text-red-200 text-xs flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Login Wall / Warning Callout */}
      {warningMsg && (
        <div
          data-testid="fb-extractor-warning"
          className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-400/40 text-amber-900 dark:text-amber-100 text-xs space-y-2.5"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-extrabold text-amber-900 dark:text-amber-200">
                {isLoginWall
                  ? 'Facebook bloqueou leitura direta deste link'
                  : 'Aviso da extração'}
              </div>
              <p className="text-amber-800 dark:text-amber-100/90 leading-relaxed">{warningMsg}</p>
            </div>
          </div>

          {isLoginWall && (
            <div className="flex flex-wrap items-center gap-2 pl-6">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('text');
                  resetFeedback();
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-100 dark:bg-amber-400/20 hover:bg-amber-200 dark:hover:bg-amber-400/30 border border-amber-300 dark:border-amber-300/40 text-amber-900 dark:text-amber-100 text-[11px] font-extrabold cursor-pointer"
              >
                Ir para Colar Texto / Lote
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('screenshot');
                  resetFeedback();
                }}
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#0b162f] hover:bg-blue-50 dark:hover:bg-white/10 border border-blue-300 dark:border-blue-500/35 text-blue-700 dark:text-blue-200 text-[11px] font-extrabold cursor-pointer"
              >
                Enviar Print do Anúncio (IA)
              </button>
            </div>
          )}
        </div>
      )}

      {/* Extracted Results */}
      {extractedAds.length > 0 && (
        <div data-testid="fb-extracted-results" className="space-y-3.5 pt-2 border-t border-slate-200 dark:border-blue-500/20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-700 dark:text-[#4ade80]" />
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                {extractedAds.length === 1
                  ? '1 anúncio extraído do Facebook'
                  : `${extractedAds.length} anúncios extraídos do Facebook`}
              </h3>
            </div>

            {extractedAds.length > 1 && pendingImportCount > 0 && (
              <button
                type="button"
                data-testid="fb-btn-import-all"
                onClick={handleImportAllAds}
                className="px-4 py-2 rounded-xl bg-gradient-to-b from-[#25d366] to-[#15803d] hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Importar Todos ({pendingImportCount})</span>
              </button>
            )}
          </div>

          <div className="space-y-3">
            {extractedAds.map((ad, index) => {
              const isImported = importedIds.includes(ad.id);
              const badgeColor =
                ad.completeness === 'alta'
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-400/40 text-emerald-800 dark:text-[#4ade80]'
                  : ad.completeness === 'media'
                  ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-400/40 text-amber-800 dark:text-amber-200'
                  : 'bg-slate-100 dark:bg-slate-500/20 border-slate-300 dark:border-slate-400/35 text-slate-700 dark:text-slate-300';

              return (
                <article
                  key={ad.id}
                  data-testid={`fb-extracted-card-${index}`}
                  className="rounded-2xl bg-slate-50 dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 p-4 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row gap-3.5">
                    {ad.imagens.length > 0 && (
                      <img
                        src={ad.imagens[0]}
                        alt={ad.titulo}
                        className="w-full sm:w-28 h-24 rounded-xl object-cover border border-slate-200 dark:border-blue-500/25 shrink-0"
                      />
                    )}

                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded border ${badgeColor}`}>
                              {ad.completeness === 'alta'
                                ? 'Extração Completa'
                                : ad.completeness === 'media'
                                ? 'Extração Parcial'
                                : 'Extração Básica'}
                            </span>
                            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                              {ad.filledFieldKeys.length} campo(s)
                            </span>
                            {ad.aiEnhanced && (
                              <span className="text-[10px] font-extrabold text-purple-800 dark:text-purple-200 bg-purple-50 dark:bg-purple-500/20 border border-purple-300 dark:border-purple-400/35 px-2 py-0.5 rounded">
                                IA
                              </span>
                            )}
                          </div>
                          <h4 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
                            {ad.titulo}
                          </h4>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveExtracted(ad.id)}
                          aria-label="Remover anúncio extraído"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-500/10 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Key metrics row */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                        {ad.fields.preco ? (
                          <span className="font-black text-emerald-700 dark:text-[#4ade80] text-sm">
                            {formatBRL(ad.fields.preco)}
                          </span>
                        ) : (
                          <span className="text-amber-700 dark:text-amber-300 font-bold">Preço a revisar</span>
                        )}

                        {(ad.fields.anoFabricacao || ad.fields.anoModelo) && (
                          <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 font-semibold">
                            <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-[#38bdf8]" />
                            {ad.fields.anoFabricacao || ad.fields.anoModelo}
                            {ad.fields.anoModelo && ad.fields.anoModelo !== ad.fields.anoFabricacao
                              ? `/${ad.fields.anoModelo}`
                              : ''}
                          </span>
                        )}

                        {ad.fields.quilometragem !== undefined && (
                          <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 font-semibold">
                            <Gauge className="w-3.5 h-3.5 text-blue-600 dark:text-[#38bdf8]" />
                            {ad.fields.quilometragem.toLocaleString('pt-BR')} km
                          </span>
                        )}

                        {(ad.fields.cidade || ad.fields.estado) && (
                          <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 font-semibold">
                            <MapPin className="w-3.5 h-3.5 text-blue-600 dark:text-[#38bdf8]" />
                            {[ad.fields.cidade, ad.fields.estado].filter(Boolean).join('/')}
                          </span>
                        )}

                        {ad.fields.whatsapp && (
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-[#4ade80] font-semibold">
                            <Phone className="w-3.5 h-3.5" />
                            {ad.fields.whatsapp}
                          </span>
                        )}
                      </div>

                      {/* Tech spec tags */}
                      <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-700 dark:text-slate-300">
                        {ad.fields.carroceria && (
                          <span className="px-2 py-0.5 rounded bg-white dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20">
                            {ad.fields.carroceria}
                          </span>
                        )}
                        {ad.fields.tracao && (
                          <span className="px-2 py-0.5 rounded bg-white dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20">
                            Tração {ad.fields.tracao}
                          </span>
                        )}
                        {ad.fields.cambio && (
                          <span className="px-2 py-0.5 rounded bg-white dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20">
                            Câmbio {ad.fields.cambio}
                          </span>
                        )}
                        {ad.fields.combustivel && (
                          <span className="px-2 py-0.5 rounded bg-white dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20">
                            {ad.fields.combustivel}
                          </span>
                        )}
                      </div>

                      {ad.descricaoLimpa && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                          {ad.descricaoLimpa}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-blue-900/60">
                    {onFillForm && (
                      <button
                        type="button"
                        data-testid={`fb-btn-fill-form-${index}`}
                        onClick={() => onFillForm(ad)}
                        className="px-3.5 py-2 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition"
                      >
                        <Wand2 className="w-3.5 h-3.5" />
                        <span>Preencher Formulário</span>
                      </button>
                    )}

                    {isImported ? (
                      <span
                        data-testid={`fb-imported-badge-${index}`}
                        className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-400/40 text-emerald-800 dark:text-[#4ade80] text-xs font-extrabold inline-flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Importado no Catálogo</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        data-testid={`fb-btn-import-single-${index}`}
                        onClick={() => handleImportSingleAd(ad)}
                        className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-600/25 hover:bg-emerald-100 dark:hover:bg-emerald-600/40 border border-emerald-300 dark:border-emerald-400/45 text-emerald-800 dark:text-[#4ade80] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        <span>Importar Direto</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {importedIds.length > 0 && isModal && (
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  navigate('/caminhoes');
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#0b1836] hover:bg-blue-50 dark:hover:bg-blue-950/70 border border-blue-200 dark:border-blue-500/35 text-blue-700 dark:text-[#38bdf8] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>Ver Anúncios no Catálogo</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (isModal) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Extrair Anúncios do Facebook"
        className="fixed inset-0 z-50 bg-slate-950/70 dark:bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose?.();
        }}
      >
        {content}
      </div>
    );
  }

  return content;
};
