import React, { useRef, useState, lazy, Suspense } from 'react';
import { useApp } from '../context/AppContext';
import {
  Sparkles,
  PlusCircle,
  Upload,
  EyeOff,
  RotateCcw,
  Trash2,
  Star,
  Film,
  Wand2,
  CheckCircle2,
  Undo2,
  RefreshCw,
  Facebook,
} from 'lucide-react';
import {
  Icon3DCaminhoes,
  Icon3DImplementos,
  Icon3DMaquinas,
  Icon3DPecas,
  Icon3DUtilitarios,
} from '../components/Icons3D';
import { CategoriaVeiculo } from '../types';
import {
  generateTruckDescription,
  extractListingFromDescriptionWithAi,
} from '../services/geminiService';
import { BlurRegion } from '../utils/imageBlur';
import { compressImageFileToDataUrl } from '../utils/memoryOptimization';
import {
  ALL_BRAZIL_UFS,
  CAMBIO_OPTIONS,
  CARROCERIA_OPTIONS,
  COMBUSTIVEL_OPTIONS,
  TRACAO_OPTIONS,
  ParsedListingFields,
  mergeParsedListingFields,
  parseListingDescription,
  sanitizeExtractedListingFields,
} from '../utils/listingDescriptionParser';

import { FacebookAdExtractor } from '../components/FacebookAdExtractor';
import type { ExtractedFacebookAd } from '../utils/facebookAdExtractor';
import { estimateHeavyVehicleFipe, isBelowFipeDeal } from '../utils/fipeLookup';

const PhotoBlurEditor = lazy(() =>
  import('../components/PhotoBlurEditor').then((m) => ({ default: m.PhotoBlurEditor }))
);

interface AdPhotoDraft {
  id: string;
  originalUrl: string;
  displayUrl: string;
  regions: BlurRegion[];
  principal: boolean;
}

const DEFAULT_SAMPLE_PHOTO = '/src/assets/images/truck_actros_white_1794670547112.jpg';

export const PublishPage: React.FC = () => {
  const { currentUser, addTruck, showToast, navigate } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [perfil, setPerfil] = useState<CategoriaVeiculo>('caminhoes');
  const [marca, setMarca] = useState('');
  const [modelo, setModelo] = useState('');
  const [anoFabricacao, setAnoFabricacao] = useState(2023);
  const [anoModelo, setAnoModelo] = useState(2023);
  const [preco, setPreco] = useState(500000);
  const [precoFipe, setPrecoFipe] = useState<string>('');
  const [loadingFipe, setLoadingFipe] = useState(false);
  const [fipeHint, setFipeHint] = useState<string | null>(null);
  const [quilometragem, setQuilometragem] = useState(150000);
  const [cidade, setCidade] = useState(currentUser?.cidade || '');
  const [estado, setEstado] = useState(currentUser?.estado || 'SP');
  const [carroceria, setCarroceria] = useState('Cavalo Mecânico');
  const [tracao, setTracao] = useState('6x2');
  const [cambio, setCambio] = useState('Automático');
  const [combustivel, setCombustivel] = useState('Diesel S10');
  const [whatsapp, setWhatsapp] = useState(currentUser?.whatsapp || currentUser?.telefone || '');
  const [descricao, setDescricao] = useState('');
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [isExtractingAI, setIsExtractingAI] = useState(false);
  const [lastAutoFilledKeys, setLastAutoFilledKeys] = useState<Array<keyof ParsedListingFields>>([]);
  const [lastAutoFillSummary, setLastAutoFillSummary] = useState<{
    labels: string[];
    source: 'instant' | 'ia';
  } | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<{
    perfil: CategoriaVeiculo;
    marca: string;
    modelo: string;
    anoFabricacao: number;
    anoModelo: number;
    preco: number;
    quilometragem: number;
    cidade: string;
    estado: string;
    carroceria: string;
    tracao: string;
    cambio: string;
    combustivel: string;
    whatsapp: string;
  } | null>(null);
  const [showFacebookExtractor, setShowFacebookExtractor] = useState(false);

  const captureFormSnapshot = () => ({
    perfil,
    marca,
    modelo,
    anoFabricacao,
    anoModelo,
    preco,
    quilometragem,
    cidade,
    estado,
    carroceria,
    tracao,
    cambio,
    combustivel,
    whatsapp,
  });

  const applyExtractedFields = (
    fields: ParsedListingFields,
    keys: Array<keyof ParsedListingFields>,
    labels: string[],
    source: 'instant' | 'ia'
  ) => {
    if (keys.length === 0) {
      showToast(
        'Não identificamos dados estruturados no texto. Informe marca, modelo, ano, preço ou cidade na descrição.',
        'warning'
      );
      return;
    }

    setUndoSnapshot(captureFormSnapshot());
    if (fields.perfil) setPerfil(fields.perfil);
    if (fields.marca) setMarca(fields.marca);
    if (fields.modelo) setModelo(fields.modelo);
    if (fields.anoFabricacao !== undefined) setAnoFabricacao(fields.anoFabricacao);
    if (fields.anoModelo !== undefined) setAnoModelo(fields.anoModelo);
    if (fields.preco !== undefined) setPreco(fields.preco);
    if (fields.quilometragem !== undefined) setQuilometragem(fields.quilometragem);
    if (fields.cidade) setCidade(fields.cidade);
    if (fields.estado) setEstado(fields.estado);
    if (fields.carroceria) setCarroceria(fields.carroceria);
    if (fields.tracao) setTracao(fields.tracao);
    if (fields.cambio) setCambio(fields.cambio);
    if (fields.combustivel) setCombustivel(fields.combustivel);
    if (fields.whatsapp) setWhatsapp(fields.whatsapp);

    setLastAutoFilledKeys(keys);
    setLastAutoFillSummary({ labels, source });
    showToast(
      `${keys.length} campo(s) preenchido(s) automaticamente pela descrição! Revise antes de publicar.`,
      'success'
    );
  };

  const handleInstantAutoFill = () => {
    if (descricao.trim().length < 6) {
      showToast('Cole ou digite a descrição do veículo para preencher os campos.', 'warning');
      return;
    }
    const parsed = parseListingDescription(descricao);
    applyExtractedFields(parsed.fields, parsed.filledFieldKeys, parsed.filledLabels, 'instant');
  };

  const handleAiAutoFill = async () => {
    if (descricao.trim().length < 8) {
      showToast('Cole ou digite uma descrição mais completa para extrair com IA.', 'warning');
      return;
    }
    setIsExtractingAI(true);
    const localParsed = parseListingDescription(descricao);
    const aiRes = await extractListingFromDescriptionWithAi(descricao);
    setIsExtractingAI(false);

    if (aiRes.error || !aiRes.fields) {
      showToast(aiRes.error || 'Não foi possível consultar a IA no momento.', 'error');
      return;
    }

    const sanitizedAi = sanitizeExtractedListingFields(aiRes.fields);
    const merged = mergeParsedListingFields(sanitizedAi, localParsed.fields);
    applyExtractedFields(merged.fields, merged.filledFieldKeys, merged.filledLabels, 'ia');
  };

  const handleUndoAutoFill = () => {
    if (!undoSnapshot) return;
    setPerfil(undoSnapshot.perfil);
    setMarca(undoSnapshot.marca);
    setModelo(undoSnapshot.modelo);
    setAnoFabricacao(undoSnapshot.anoFabricacao);
    setAnoModelo(undoSnapshot.anoModelo);
    setPreco(undoSnapshot.preco);
    setQuilometragem(undoSnapshot.quilometragem);
    setCidade(undoSnapshot.cidade);
    setEstado(undoSnapshot.estado);
    setCarroceria(undoSnapshot.carroceria);
    setTracao(undoSnapshot.tracao);
    setCambio(undoSnapshot.cambio);
    setCombustivel(undoSnapshot.combustivel);
    setWhatsapp(undoSnapshot.whatsapp);
    setUndoSnapshot(null);
    setLastAutoFilledKeys([]);
    setLastAutoFillSummary(null);
    showToast('Preenchimento automático desfeito.', 'info');
  };

  const handleFillFromFacebookAd = (ad: ExtractedFacebookAd) => {
    if (ad.descricaoLimpa) {
      setDescricao(ad.descricaoLimpa);
    }

    if (ad.filledFieldKeys.length > 0) {
      applyExtractedFields(
        ad.fields,
        ad.filledFieldKeys,
        ad.filledLabels,
        ad.aiEnhanced ? 'ia' : 'instant'
      );
    } else {
      showToast('Descrição do Facebook copiada para o formulário. Revise os campos abaixo.', 'info');
    }

    if (ad.imagens.length > 0) {
      setPhotos(
        ad.imagens.slice(0, 8).map((url, idx) => ({
          id: `fb-photo-${Date.now()}-${idx + 1}`,
          originalUrl: url,
          displayUrl: url,
          regions: [],
          principal: idx === 0,
        }))
      );
    }

    setShowFacebookExtractor(false);
  };

  const fieldHighlightClass = (key: keyof ParsedListingFields) =>
    lastAutoFilledKeys.includes(key)
      ? 'border-emerald-500 ring-1 ring-emerald-500/25 dark:border-emerald-400/75 dark:ring-emerald-400/25'
      : 'border-slate-300 dark:border-blue-500/30';

  // Real photos & privacy blur state (no AI photo generation)
  const [photos, setPhotos] = useState<AdPhotoDraft[]>([
    {
      id: 'photo-1',
      originalUrl: DEFAULT_SAMPLE_PHOTO,
      displayUrl: DEFAULT_SAMPLE_PHOTO,
      regions: [],
      principal: true,
    },
  ]);
  const [editingPhotoId, setEditingPhotoId] = useState<string | null>(null);

  const editingPhoto = photos.find((p) => p.id === editingPhotoId) || null;

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const maxAllowed = 8;
    const availableSlots = Math.max(0, maxAllowed - photos.length);
    const filesToRead = Array.from(files).slice(0, availableSlots || maxAllowed);

    if (filesToRead.length === 0) {
      showToast('Limite máximo de 8 fotos por anúncio atingido.', 'warning');
      return;
    }

    const readers = filesToRead.map(async (file): Promise<AdPhotoDraft | null> => {
      const compressedUrl = await compressImageFileToDataUrl(file, 1200, 0.8);
      if (!compressedUrl) return null;
      return {
        id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        originalUrl: compressedUrl,
        displayUrl: compressedUrl,
        regions: [],
        principal: false,
      };
    });

    Promise.all(readers).then((loaded) => {
      const valid = loaded.filter((item): item is AdPhotoDraft => item !== null);
      if (valid.length === 0) {
        showToast('Selecione arquivos de imagem válidos (JPG, PNG ou WebP).', 'warning');
        return;
      }

      setPhotos((prev) => {
        // Replace initial sample photo when user uploads their first real photo(s)
        const onlySample = prev.length === 1 && prev[0].originalUrl === DEFAULT_SAMPLE_PHOTO && prev[0].regions.length === 0;
        const base = onlySample ? [] : prev;
        const combined = [...base, ...valid].slice(0, maxAllowed);
        if (!combined.some((p) => p.principal) && combined.length > 0) {
          combined[0] = { ...combined[0], principal: true };
        }
        return combined;
      });
      showToast(`${valid.length} foto(s) adicionada(s)! Use "Selecionar Placa / Desfocar" se desejar ocultar placa ou adesivos.`, 'success');
    });

    e.target.value = '';
  };

  const handleSetPrincipal = (id: string) => {
    setPhotos((prev) => prev.map((p) => ({ ...p, principal: p.id === id })));
  };

  const handleRemovePhoto = (id: string) => {
    setPhotos((prev) => {
      if (prev.length <= 1) {
        showToast('Mantenha ao menos 1 foto no anúncio.', 'warning');
        return prev;
      }
      const next = prev.filter((p) => p.id !== id);
      if (!next.some((p) => p.principal) && next.length > 0) {
        next[0] = { ...next[0], principal: true };
      }
      return next;
    });
  };

  const handleApplyBlurToPhoto = (bakedDataUrl: string, regions: BlurRegion[]) => {
    if (!editingPhotoId) return;
    setPhotos((prev) =>
      prev.map((p) =>
        p.id === editingPhotoId
          ? { ...p, displayUrl: bakedDataUrl, regions }
          : p
      )
    );
    setEditingPhotoId(null);
    showToast(`Desfoque aplicado em ${regions.length} área(s) da foto!`, 'success');
  };

  const handleRestoreOriginal = (id: string) => {
    setPhotos((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, displayUrl: p.originalUrl, regions: [] } : p
      )
    );
    showToast('Foto original restaurada.', 'info');
  };

  const handleLookupFipe = async () => {
    setLoadingFipe(true);
    setFipeHint(null);
    try {
      const qs = new URLSearchParams({
        marca,
        modelo,
        ano: String(anoModelo || anoFabricacao),
        perfil,
      });
      const resp = await fetch(`/api/fipe/estimate?${qs.toString()}`);
      const data = resp.ok
        ? await resp.json()
        : estimateHeavyVehicleFipe({ marca, modelo, ano: anoModelo || anoFabricacao, perfil });
      if (data?.precoFipe) {
        setPrecoFipe(String(data.precoFipe));
        setFipeHint(`${data.referenciaLabel} · ${data.matchedModel}`);
        showToast('Referência FIPE aplicada ao anúncio.', 'success');
      }
    } catch {
      const est = estimateHeavyVehicleFipe({ marca, modelo, ano: anoModelo || anoFabricacao, perfil });
      setPrecoFipe(String(est.precoFipe));
      setFipeHint(`${est.referenciaLabel} · ${est.matchedModel}`);
    } finally {
      setLoadingFipe(false);
    }
  };

  const handleAiDescription = async () => {
    if (!marca || !modelo) {
      showToast('Preencha ao menos marca e modelo para usar a IA.', 'warning');
      return;
    }
    setIsGeneratingAI(true);
    const prompt = `${marca} ${modelo}, ano ${anoFabricacao}, ${quilometragem} km, preço R$ ${preco}, tração ${tracao}, câmbio ${cambio}`;
    const result = await generateTruckDescription(prompt);
    setDescricao(result);
    setIsGeneratingAI(false);
    showToast('Descrição gerada com IA!', 'success');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!marca || !modelo || !whatsapp || !cidade) {
      showToast('Preencha todos os campos obrigatórios.', 'error');
      return;
    }
    if (photos.length === 0) {
      showToast('Adicione pelo menos uma foto real do veículo.', 'error');
      return;
    }

    const orderedPhotos = [
      ...photos.filter((p) => p.principal),
      ...photos.filter((p) => !p.principal),
    ];

    const numericFipe = Number(precoFipe) || undefined;
    const titulo = `${marca} ${modelo} ${carroceria} ${anoFabricacao}`;
    addTruck({
      user_id: currentUser?.id || 'user-vendedor-1',
      titulo,
      marca,
      modelo,
      ano_fabricacao: Number(anoFabricacao),
      ano_modelo: Number(anoModelo),
      preco: Number(preco),
      preco_fipe: numericFipe,
      quilometragem: Number(quilometragem),
      cidade,
      estado,
      perfil,
      carroceria,
      tracao,
      cambio,
      combustivel,
      descricao,
      whatsapp,
      destaque: false,
      verificado: false,
      abaixo_fipe: isBelowFipeDeal(Number(preco), numericFipe),
      status: 'Pendente',
      status_publicacao: 'pendente',
      status_negociacao: 'disponivel',
      vendido: false,
      reservado: false,
      imagens: orderedPhotos.map((p, idx) => ({
        id: `img-new-${idx + 1}`,
        image_url: p.displayUrl,
        principal: idx === 0,
        ordem: idx + 1,
      })),
    });
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-8 space-y-8">
      <div className="bg-white dark:bg-[#0b162f] p-6 sm:p-8 rounded-3xl shadow-sm border border-slate-200 dark:border-blue-500/25 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-bold text-[#1877f2] dark:text-[#38bdf8]">Novo Anúncio</div>
            <h1 className="text-2xl font-black text-slate-900 dark:text-white text-crisp">Cadastrar Veículo ou Implemento</h1>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Preencha os dados reais do veículo e envie suas fotos — com opção de desfocar placa ou adesivos antes de publicar.
            </p>
          </div>

          <button
            type="button"
            data-testid="publish-btn-toggle-facebook-extractor"
            onClick={() => setShowFacebookExtractor((prev) => !prev)}
            className="self-start sm:self-center px-4 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center gap-2 shadow transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Facebook className="w-4 h-4 shrink-0" />
            <span>
              {showFacebookExtractor ? 'Ocultar Extrator Facebook' : 'Extrair Anúncio do Facebook'}
            </span>
          </button>
        </div>

        {showFacebookExtractor && (
          <FacebookAdExtractor onFillForm={handleFillFromFacebookAd} initialTab="url" />
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Preenchimento Rápido pela Descrição */}
          <section
            aria-label="Preencher dados do anúncio pela descrição"
            data-testid="quick-fill-panel"
            className="p-5 rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 space-y-3.5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Wand2 className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8]" />
                  <span>Preencher Dados pela Descrição</span>
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  Cole o texto do anúncio (WhatsApp, OLX ou ficha) e preencha marca, modelo, ano, preço, KM, especificações, cidade e telefone em 1 clique.
                </p>
              </div>
              {undoSnapshot && (
                <button
                  type="button"
                  data-testid="btn-undo-autofill"
                  onClick={handleUndoAutoFill}
                  className="self-start sm:self-center px-3 py-1.5 rounded-xl bg-white dark:bg-[#0b162f] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/30 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Desfazer</span>
                </button>
              )}
            </div>

            <textarea
              id="pub-quick-descricao"
              data-testid="quick-fill-description"
              rows={3}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Ex.: Vendo Scania R450 Highline 6x2 2021/2022, Opticruise, 290.000 km, cavalo mecânico diesel S10. Valor R$ 685.000 em Curitiba/PR. WhatsApp (41) 99988-7766."
              className="w-full bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 rounded-xl p-3.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
            />

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                data-testid="btn-autofill-description"
                onClick={handleInstantAutoFill}
                className="bg-[#1877f2] hover:bg-[#0f5fc8] text-white px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 transition cursor-pointer whitespace-nowrap shadow"
              >
                <Wand2 className="w-4 h-4 shrink-0" />
                <span>Preencher Campos pela Descrição</span>
              </button>

              <button
                type="button"
                data-testid="btn-autofill-ai"
                onClick={() => void handleAiAutoFill()}
                disabled={isExtractingAI}
                className="bg-purple-50 dark:bg-[#0b162f] hover:bg-purple-100 dark:hover:bg-white/10 disabled:opacity-50 border border-purple-300 dark:border-purple-400/40 text-purple-700 dark:text-purple-200 px-3.5 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              >
                {isExtractingAI ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-purple-600 dark:text-purple-300 shrink-0" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                )}
                <span>{isExtractingAI ? 'Analisando com IA...' : 'Refinar com IA'}</span>
              </button>
            </div>

            {lastAutoFillSummary && (
              <div
                data-testid="autofill-summary"
                className="flex items-start gap-2 pt-2 border-t border-slate-200 dark:border-blue-900/60 text-xs text-emerald-700 dark:text-emerald-200"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-[#4ade80] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-slate-900 dark:text-white">
                    {lastAutoFillSummary.labels.length} campos preenchidos
                    {lastAutoFillSummary.source === 'ia' ? ' via IA' : ''}:
                  </strong>{' '}
                  {lastAutoFillSummary.labels.join(', ')}.
                </span>
              </div>
            )}
          </section>

          {/* Categoria */}
          <div className="space-y-2">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">Categoria do Anúncio</span>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                { id: 'caminhoes', label: 'Caminhão', icon: Icon3DCaminhoes },
                { id: 'carretas', label: 'Carreta', icon: Icon3DUtilitarios },
                { id: 'implementos', label: 'Implemento', icon: Icon3DImplementos },
                { id: 'maquinas', label: 'Máquina', icon: Icon3DMaquinas },
                { id: 'pecas', label: 'Peça', icon: Icon3DPecas },
              ].map((item) => {
                const Icon = item.icon;
                const active = perfil === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPerfil(item.id as CategoriaVeiculo)}
                    className={`btn-modern-cat p-3.5 rounded-2xl text-center flex flex-col items-center gap-2 cursor-pointer group border ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-600/30 border-[#1877f2] dark:border-[#38bdf8] text-[#1877f2] dark:text-white font-bold shadow-[0_0_18px_rgba(24,119,242,0.16)] dark:shadow-[0_0_18px_rgba(56,189,248,0.22)]'
                        : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-blue-500/20 hover:bg-blue-50/70 dark:hover:bg-[#0c1a3a] text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <div className="icon-3d-stage w-14 h-11 relative z-10">
                      <Icon className="w-12 h-9" />
                    </div>
                    <span className="text-xs relative z-10">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Marca & Modelo */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="pub-marca" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Marca *
              </label>
              <input
                id="pub-marca"
                type="text"
                placeholder="Ex: Scania, Volvo, Mercedes-Benz"
                value={marca}
                onChange={(e) => setMarca(e.target.value)}
                className={`w-full bg-slate-50 dark:bg-[#060f24] border ${fieldHighlightClass('marca')} rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400`}
                required
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="pub-modelo" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Modelo *
              </label>
              <input
                id="pub-modelo"
                type="text"
                placeholder="Ex: R450, FH 540, Actros 2651"
                value={modelo}
                onChange={(e) => setModelo(e.target.value)}
                className={`w-full bg-slate-50 dark:bg-[#060f24] border ${fieldHighlightClass('modelo')} rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400`}
                required
              />
            </div>
          </div>

          {/* Ano & Preço & Km */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="pub-ano-fab" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Ano Fab.
              </label>
              <input
                id="pub-ano-fab"
                type="number"
                value={anoFabricacao}
                onChange={(e) => setAnoFabricacao(Number(e.target.value))}
                className={`w-full bg-slate-50 dark:bg-[#060f24] border ${fieldHighlightClass('anoFabricacao')} rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white tabular-nums`}
                required
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="pub-ano-mod" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Ano Mod.
              </label>
              <input
                id="pub-ano-mod"
                type="number"
                value={anoModelo}
                onChange={(e) => setAnoModelo(Number(e.target.value))}
                className={`w-full bg-slate-50 dark:bg-[#060f24] border ${fieldHighlightClass('anoModelo')} rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white tabular-nums`}
                required
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="pub-preco" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Preço (R$) *
              </label>
              <input
                id="pub-preco"
                type="number"
                value={preco}
                onChange={(e) => setPreco(Number(e.target.value))}
                className={`w-full bg-slate-50 dark:bg-[#060f24] border ${fieldHighlightClass('preco')} rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white tabular-nums`}
                required
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="pub-km" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Quilometragem (km)
              </label>
              <input
                id="pub-km"
                type="number"
                value={quilometragem}
                onChange={(e) => setQuilometragem(Number(e.target.value))}
                className={`w-full bg-slate-50 dark:bg-[#060f24] border ${fieldHighlightClass('quilometragem')} rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white tabular-nums`}
              />
            </div>
          </div>

          {/* Referência Tabela FIPE Opcional */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 flex-1">
              <label htmlFor="pub-preco-fipe" className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                Preço Tabela FIPE (R$) — opcional (ativa selo Abaixo da FIPE)
              </label>
              <input
                id="pub-preco-fipe"
                data-testid="publish-preco-fipe"
                type="number"
                placeholder="Ex: 560000"
                value={precoFipe}
                onChange={(e) => setPrecoFipe(e.target.value)}
                className="w-full sm:max-w-xs bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 rounded-xl px-4 py-2.5 text-xs text-slate-900 dark:text-white tabular-nums"
              />
              {fipeHint && (
                <p className="text-[11px] text-emerald-700 dark:text-[#4ade80] font-semibold">
                  {fipeHint}
                  {isBelowFipeDeal(Number(preco), Number(precoFipe)) ? ' · Selo Abaixo da FIPE será ativado!' : ''}
                </p>
              )}
            </div>
            <button
              type="button"
              data-testid="publish-fipe-btn"
              disabled={loadingFipe}
              onClick={handleLookupFipe}
              className="px-4 py-2.5 rounded-xl bg-sky-50 dark:bg-sky-500/15 hover:bg-sky-100 dark:hover:bg-sky-500/25 border border-sky-300 dark:border-sky-400/40 text-sky-700 dark:text-[#38bdf8] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingFipe ? 'animate-spin' : ''}`} />
              <span>{loadingFipe ? 'Consultando FIPE...' : 'Consultar Tabela FIPE'}</span>
            </button>
          </div>

          {/* Especificações Técnicas */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="pub-carroceria" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Carroceria / Tipo
              </label>
              <select
                id="pub-carroceria"
                value={carroceria}
                onChange={(e) => setCarroceria(e.target.value)}
                className={`w-full bg-slate-50 dark:bg-[#060f24] border ${fieldHighlightClass('carroceria')} rounded-xl px-3 py-3 text-xs text-slate-900 dark:text-white cursor-pointer`}
              >
                {!CARROCERIA_OPTIONS.includes(carroceria) && (
                  <option value={carroceria}>{carroceria}</option>
                )}
                {CARROCERIA_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="pub-tracao" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Tração
              </label>
              <select
                id="pub-tracao"
                value={tracao}
                onChange={(e) => setTracao(e.target.value)}
                className={`w-full bg-slate-50 dark:bg-[#060f24] border ${fieldHighlightClass('tracao')} rounded-xl px-3 py-3 text-xs text-slate-900 dark:text-white cursor-pointer`}
              >
                {!TRACAO_OPTIONS.includes(tracao) && <option value={tracao}>{tracao}</option>}
                {TRACAO_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="pub-cambio" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Câmbio
              </label>
              <select
                id="pub-cambio"
                value={cambio}
                onChange={(e) => setCambio(e.target.value)}
                className={`w-full bg-slate-50 dark:bg-[#060f24] border ${fieldHighlightClass('cambio')} rounded-xl px-3 py-3 text-xs text-slate-900 dark:text-white cursor-pointer`}
              >
                {!CAMBIO_OPTIONS.includes(cambio) && <option value={cambio}>{cambio}</option>}
                {CAMBIO_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="pub-combustivel" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Combustível
              </label>
              <select
                id="pub-combustivel"
                value={combustivel}
                onChange={(e) => setCombustivel(e.target.value)}
                className={`w-full bg-slate-50 dark:bg-[#060f24] border ${fieldHighlightClass('combustivel')} rounded-xl px-3 py-3 text-xs text-slate-900 dark:text-white cursor-pointer`}
              >
                {!COMBUSTIVEL_OPTIONS.includes(combustivel) && (
                  <option value={combustivel}>{combustivel}</option>
                )}
                {COMBUSTIVEL_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Cidade & Estado & WhatsApp */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="pub-cidade" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Cidade *
              </label>
              <input
                id="pub-cidade"
                type="text"
                placeholder="Ex: Curitiba"
                value={cidade}
                onChange={(e) => setCidade(e.target.value)}
                className={`w-full bg-slate-50 dark:bg-[#060f24] border ${fieldHighlightClass('cidade')} rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400`}
                required
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="pub-estado" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Estado (UF)
              </label>
              <select
                id="pub-estado"
                value={estado}
                onChange={(e) => setEstado(e.target.value)}
                className={`w-full bg-slate-50 dark:bg-[#060f24] border ${fieldHighlightClass('estado')} rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white cursor-pointer`}
              >
                {ALL_BRAZIL_UFS.map((item) => (
                  <option key={item.uf} value={item.uf}>
                    {item.name} ({item.uf})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="pub-whatsapp" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                WhatsApp de Contato *
              </label>
              <input
                id="pub-whatsapp"
                type="text"
                placeholder="5541999887766"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                className={`w-full bg-slate-50 dark:bg-[#060f24] border ${fieldHighlightClass('whatsapp')} rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 tabular-nums`}
                required
              />
            </div>
          </div>

          {/* Fotos Reais do Veículo & Ferramenta de Desfoque de Placa / Adesivos */}
          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <EyeOff className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8]" />
                  <span>Fotos Reais do Caminhão & Desfoque de Placa / Adesivos</span>
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  Envie fotos reais do seu veículo e, se quiser, selecione a placa ou algum adesivo na foto para desfocar com privacidade.
                </p>
              </div>

              <div className="shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="bg-[#1877f2] hover:bg-[#0f5fc8] text-white px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer whitespace-nowrap shadow"
                >
                  <Upload className="w-4 h-4" />
                  <span>Enviar Fotos ({photos.length}/8)</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {photos.map((photo, index) => (
                <div
                  key={photo.id}
                  className="bg-white dark:bg-[#0b162f] rounded-2xl border border-slate-200 dark:border-blue-500/25 overflow-hidden flex flex-col shadow-sm"
                >
                  <div className="aspect-[16/10] bg-slate-100 dark:bg-slate-950 overflow-hidden relative">
                    <img
                      src={photo.displayUrl}
                      alt={`Foto ${index + 1} do veículo`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div className="p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-200 font-bold">
                        <span>Foto #{index + 1}</span>
                        {photo.principal && (
                          <>
                            <span className="text-slate-400 dark:text-slate-500" aria-hidden="true">·</span>
                            <span className="text-amber-700 dark:text-[#facc15]">Capa Principal</span>
                          </>
                        )}
                      </div>
                      {photo.regions.length > 0 && (
                        <span className="text-[11px] font-bold text-emerald-700 dark:text-[#4ade80] tabular-nums">
                          Desfoque aplicado · {photo.regions.length}{' '}
                          {photo.regions.length === 1 ? 'área' : 'áreas'}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingPhotoId(photo.id)}
                        className="flex-1 bg-amber-500 hover:bg-amber-400 text-slate-950 px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Selecionar Placa / Desfocar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          try {
                            sessionStorage.setItem('cv_video_studio_photo', photo.displayUrl);
                          } catch {
                            // Ignore storage error
                          }
                          navigate('/animar-video');
                        }}
                        aria-label={`Animar foto ${index + 1} em vídeo`}
                        title="Animar esta foto em vídeo (16:9 ou 9:16)"
                        className="btn-modern-pill px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-600/25 hover:bg-blue-100 dark:hover:bg-blue-600/40 border border-blue-200 dark:border-blue-400/45 text-blue-700 dark:text-[#bae6fd] hover:text-blue-900 dark:hover:text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Film className="w-3.5 h-3.5" />
                        <span>Animar Vídeo</span>
                      </button>

                      {photo.regions.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleRestoreOriginal(photo.id)}
                          aria-label={`Restaurar foto ${index + 1} original`}
                          title="Restaurar foto original"
                          className="p-2 rounded-xl bg-slate-50 dark:bg-[#060f24] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/30 text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          <RotateCcw className="w-4 h-4" />
                        </button>
                      )}

                      {!photo.principal && (
                        <button
                          type="button"
                          onClick={() => handleSetPrincipal(photo.id)}
                          aria-label={`Definir foto ${index + 1} como capa`}
                          title="Definir como capa principal"
                          className="p-2 rounded-xl bg-amber-50 dark:bg-[#060f24] hover:bg-amber-100 dark:hover:bg-white/10 border border-amber-300 dark:border-blue-500/30 text-amber-600 dark:text-[#facc15] cursor-pointer"
                        >
                          <Star className="w-4 h-4" />
                        </button>
                      )}

                      {photos.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(photo.id)}
                          aria-label={`Remover foto ${index + 1}`}
                          title="Remover foto"
                          className="p-2 rounded-xl bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 border border-red-200 dark:border-red-500/30 text-red-600 dark:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Descrição */}
          <div className="space-y-2">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <label htmlFor="pub-descricao" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Descrição do Veículo *
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleInstantAutoFill}
                  className="bg-blue-50 dark:bg-[#060f24] hover:bg-blue-100 dark:hover:bg-white/10 border border-blue-200 dark:border-blue-500/35 text-blue-700 dark:text-[#bae6fd] px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                >
                  <Wand2 className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
                  <span>Preencher Campos com este Texto</span>
                </button>
                <button
                  type="button"
                  onClick={handleAiDescription}
                  disabled={isGeneratingAI}
                  className="bg-purple-50 dark:bg-[#060f24] hover:bg-purple-100 dark:hover:bg-white/10 border border-purple-200 dark:border-purple-400/40 text-purple-700 dark:text-purple-200 px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                  <span>{isGeneratingAI ? 'Gerando texto...' : 'Ajudar na Descrição'}</span>
                </button>
              </div>
            </div>
            <textarea
              id="pub-descricao"
              rows={5}
              placeholder="Descreva os diferenciais, revisões, estado dos pneus..."
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/30 rounded-xl p-4 text-xs text-slate-900 dark:text-white placeholder:text-slate-400"
              required
            />
          </div>

          <div className="pt-2">
            <button
              type="submit"
              className="w-full bg-[#16a34a] hover:bg-[#15803d] text-white font-extrabold py-4 rounded-2xl text-sm shadow-xl transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <PlusCircle className="w-5 h-5" /> Publicar Anúncio Agora
            </button>
          </div>
        </form>
      </div>

      {editingPhoto && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center text-white text-xs font-bold">
              Abrindo editor de desfoque...
            </div>
          }
        >
          <PhotoBlurEditor
            imageSrc={editingPhoto.originalUrl}
            initialRegions={editingPhoto.regions}
            onCancel={() => setEditingPhotoId(null)}
            onApply={handleApplyBlurToPhoto}
          />
        </Suspense>
      )}
    </div>
  );
};
