import React, { useEffect, useMemo, useRef, useState, lazy, Suspense } from 'react';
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
  AlertTriangle,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';
import {
  Icon3DCaminhoes,
  Icon3DCarretas,
  Icon3DImplementos,
  Icon3DMaquinas,
  Icon3DAgricola,
  Icon3DOnibus,
  Icon3DPecas,
  Icon3DUtilitarios,
} from '../components/Icons3D';
import { CategoriaVeiculo } from '../types';
import {
  VEHICLE_COLOR_OPTIONS,
  getBrandsForCategory,
  getCarroceriasForCategory,
  getCategoryMeta,
  getModelsForBrand,
} from '../data/vehicleCatalog';
import {
  generateTruckDescription,
  extractListingFromDescriptionWithAi,
} from '../services/geminiService';
import { BlurRegion } from '../utils/imageBlur';
import {
  PHOTO_COMPRESSION_PRESETS,
  compressImageFileWithMetrics,
  formatByteSize,
  getPhotoCompressionPreset,
  type CompressedPhotoMetrics,
  type PhotoCompressionPresetId,
} from '../utils/memoryOptimization';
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
import { TruckPhotoCompressorModal } from '../components/TruckPhotoCompressorModal';
import type { ExtractedFacebookAd } from '../utils/facebookAdExtractor';
import { estimateHeavyVehicleFipe, isBelowFipeDeal } from '../utils/fipeLookup';
import { resolvePartnerStoreIdForUser } from '../utils/accessControl';
import { analyzeCoverPhotoUrl, type CoverPhotoQualityReport } from '../utils/coverPhotoQuality';
import {
  evaluateListingAutoQuality,
  isUnrealisticPriceBelowFipe,
} from '../utils/listingQualityAndDuplicate';

const PhotoBlurEditor = lazy(() =>
  import('../components/PhotoBlurEditor').then((m) => ({ default: m.PhotoBlurEditor }))
);

interface AdPhotoDraft {
  id: string;
  originalUrl: string;
  displayUrl: string;
  regions: BlurRegion[];
  principal: boolean;
  width?: number;
  height?: number;
  originalBytes?: number;
  compressedBytes?: number;
  savingsPercent?: number;
}

export const PublishPage: React.FC = () => {
  const { currentUser, partners, addTruck, showToast, navigate } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [duplicateBlock, setDuplicateBlock] = useState<{
    message: string;
    existingId?: string;
    existingTitle?: string;
  } | null>(null);
  const [coverQualityReport, setCoverQualityReport] = useState<CoverPhotoQualityReport | null>(null);

  const [perfil, setPerfil] = useState<CategoriaVeiculo>('caminhoes');
  const [marca, setMarca] = useState('');
  const [modelo, setModelo] = useState('');
  const [customBrandMode, setCustomBrandMode] = useState(false);
  const [customModelMode, setCustomModelMode] = useState(false);
  const [anoFabricacao, setAnoFabricacao] = useState(2023);
  const [anoModelo, setAnoModelo] = useState(2023);
  const [preco, setPreco] = useState(500000);
  const [precoFipe, setPrecoFipe] = useState<string>('');
  const [repasse, setRepasse] = useState<boolean>(false);
  const [loadingFipe, setLoadingFipe] = useState(false);
  const [fipeHint, setFipeHint] = useState<string | null>(null);
  const [quilometragem, setQuilometragem] = useState(150000);
  const [cidade, setCidade] = useState(currentUser?.cidade || '');
  const [estado, setEstado] = useState(currentUser?.estado || 'SP');
  const [carroceria, setCarroceria] = useState('Cavalo Mecânico');
  const [tracao, setTracao] = useState('6x2');
  const [cambio, setCambio] = useState('Automatizado');
  const [combustivel, setCombustivel] = useState('Diesel S10');
  const [cor, setCor] = useState('Branco');
  const [motor, setMotor] = useState('');
  const [whatsapp, setWhatsapp] = useState(currentUser?.whatsapp || currentUser?.telefone || '');
  const [descricao, setDescricao] = useState('');

  const categoryMeta = useMemo(() => getCategoryMeta(perfil), [perfil]);
  const categoryBrands = useMemo(() => getBrandsForCategory(perfil), [perfil]);
  const popularBrands = useMemo(
    () => categoryBrands.filter((b) => b.popular).slice(0, 8),
    [categoryBrands]
  );
  const brandNames = useMemo(() => categoryBrands.map((b) => b.brand), [categoryBrands]);
  const brandModels = useMemo(() => getModelsForBrand(perfil, marca), [perfil, marca]);
  const categoryCarrocerias = useMemo(() => getCarroceriasForCategory(perfil), [perfil]);
  const otherCarrocerias = useMemo(
    () => CARROCERIA_OPTIONS.filter((opt) => !categoryCarrocerias.includes(opt)),
    [categoryCarrocerias]
  );

  const isBrandInCatalog = Boolean(marca && brandNames.includes(marca));
  const isModelInCatalog = Boolean(modelo && brandModels.includes(modelo));
  const showCustomBrandInput = customBrandMode || (Boolean(marca) && !isBrandInCatalog);
  const showCustomModelInput =
    customModelMode || brandModels.length === 0 || (Boolean(modelo) && !isModelInCatalog);

  const handleCategoryChange = (nextCategory: CategoriaVeiculo) => {
    const nextMeta = getCategoryMeta(nextCategory);
    setPerfil(nextCategory);
    setCarroceria(nextMeta.defaultCarroceria);
    setTracao(nextMeta.defaultTracao);
    setCambio(nextMeta.defaultCambio);
    setCombustivel(nextMeta.defaultCombustivel);
    const nextBrands = getBrandsForCategory(nextCategory).map((b) => b.brand);
    if (marca && !nextBrands.includes(marca)) {
      setMarca('');
      setModelo('');
      setCustomBrandMode(false);
      setCustomModelMode(false);
    }
  };

  const handleSelectPredefinedBrand = (nextBrand: string) => {
    if (nextBrand === '__custom__') {
      setCustomBrandMode(true);
      setMarca('');
      setModelo('');
      setCustomModelMode(true);
      return;
    }
    setCustomBrandMode(false);
    setMarca(nextBrand);
    const modelsForNext = getModelsForBrand(perfil, nextBrand);
    if (modelo && !modelsForNext.includes(modelo)) {
      setModelo('');
    }
    setCustomModelMode(modelsForNext.length === 0);
  };

  const handleSelectPredefinedModel = (nextModel: string) => {
    if (nextModel === '__custom__') {
      setCustomModelMode(true);
      return;
    }
    setCustomModelMode(false);
    setModelo(nextModel);
  };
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

  // Real photos & privacy blur state (requires user-uploaded photos; never submits demo stock photo)
  const [photos, setPhotos] = useState<AdPhotoDraft[]>([]);
  const [editingPhotoId, setEditingPhotoId] = useState<string | null>(null);
  const [photoCompressionPreset, setPhotoCompressionPreset] =
    useState<PhotoCompressionPresetId>('equilibrado');
  const [showPhotoCompressorModal, setShowPhotoCompressorModal] = useState(false);

  const editingPhoto = photos.find((p) => p.id === editingPhotoId) || null;

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const maxAllowed = 8;
    const availableSlots = Math.max(0, maxAllowed - photos.length);
    const filesToRead = Array.from(files).slice(0, availableSlots);

    if (filesToRead.length === 0) {
      showToast('Limite máximo de 8 fotos por anúncio atingido.', 'warning');
      return;
    }

    const presetCfg = getPhotoCompressionPreset(photoCompressionPreset);
    const readers = filesToRead.map(async (file): Promise<AdPhotoDraft | null> => {
      const metrics = await compressImageFileWithMetrics(file, {
        maxDimension: presetCfg.maxDimension,
        quality: presetCfg.quality,
      });
      if (!metrics) return null;
      return {
        id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        originalUrl: metrics.dataUrl,
        displayUrl: metrics.dataUrl,
        regions: [],
        principal: false,
        width: metrics.width,
        height: metrics.height,
        originalBytes: metrics.originalBytes,
        compressedBytes: metrics.compressedBytes,
        savingsPercent: metrics.savingsPercent,
      };
    });

    Promise.all(readers).then((loaded) => {
      const valid = loaded.filter((item): item is AdPhotoDraft => item !== null);
      if (valid.length === 0) {
        showToast('Selecione arquivos de imagem válidos (JPG, PNG ou WebP).', 'warning');
        return;
      }

      const totalOrig = valid.reduce((acc, p) => acc + (p.originalBytes || 0), 0);
      const totalComp = valid.reduce((acc, p) => acc + (p.compressedBytes || 0), 0);
      const savedRatio =
        totalOrig > totalComp && totalOrig > 0
          ? Math.round(((totalOrig - totalComp) / totalOrig) * 100)
          : 0;

      setPhotos((prev) => {
        const combined = [...prev, ...valid].slice(0, maxAllowed);
        if (!combined.some((p) => p.principal) && combined.length > 0) {
          combined[0] = { ...combined[0], principal: true };
        }
        return combined;
      });
      showToast(
        savedRatio > 0
          ? `${valid.length} foto(s) redimensionada(s) e compactada(s) automaticamente (${formatByteSize(totalOrig)} → ${formatByteSize(totalComp)}, -${savedRatio}%)!`
          : `${valid.length} foto(s) adicionada(s)! Use "Selecionar Placa / Desfocar" se desejar ocultar placa ou adesivos.`,
        'success'
      );
    });

    e.target.value = '';
  };

  const handleUseCompressedPhotosFromModal = (items: CompressedPhotoMetrics[]) => {
    const maxAllowed = 8;
    const availableSlots = Math.max(0, maxAllowed - photos.length);
    const itemsToAdd = items.slice(0, availableSlots);
    if (itemsToAdd.length === 0) {
      showToast('Limite máximo de 8 fotos por anúncio atingido.', 'warning');
      return;
    }
    const addedDrafts: AdPhotoDraft[] = itemsToAdd.map((item, i) => ({
      id: `photo-comp-${Date.now()}-${i + 1}`,
      originalUrl: item.dataUrl,
      displayUrl: item.dataUrl,
      regions: [],
      principal: false,
      width: item.width,
      height: item.height,
      originalBytes: item.originalBytes,
      compressedBytes: item.compressedBytes,
      savingsPercent: item.savingsPercent,
    }));
    setPhotos((prev) => {
      const combined = [...prev, ...addedDrafts].slice(0, maxAllowed);
      if (!combined.some((p) => p.principal) && combined.length > 0) {
        combined[0] = { ...combined[0], principal: true };
      }
      return combined;
    });
    setShowPhotoCompressorModal(false);
    showToast(`${addedDrafts.length} foto(s) compactada(s) aplicada(s) ao anúncio!`, 'success');
  };

  const handleSetPrincipal = (id: string) => {
    setPhotos((prev) => prev.map((p) => ({ ...p, principal: p.id === id })));
  };

  const handleRemovePhoto = (id: string) => {
    setPhotos((prev) => {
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
    const usageHint =
      perfil === 'maquinas' || perfil === 'agricola'
        ? `${quilometragem} horas trabalhadas`
        : perfil === 'pecas'
          ? 'peça/componente'
          : `${quilometragem} km`;
    const prompt = `${marca} ${modelo}, ano ${anoFabricacao}, ${usageHint}, preço R$ ${preco}, tração ${tracao}, câmbio ${cambio}`;
    const result = await generateTruckDescription(prompt);
    setDescricao(result);
    setIsGeneratingAI(false);
    showToast('Descrição gerada com IA!', 'success');
  };

  const orderedPhotosForPreview = useMemo(
    () => [...photos.filter((p) => p.principal), ...photos.filter((p) => !p.principal)],
    [photos]
  );
  const principalPreviewUrl = orderedPhotosForPreview[0]?.displayUrl || '';

  useEffect(() => {
    let active = true;
    if (!principalPreviewUrl) {
      setCoverQualityReport(null);
      return;
    }
    void analyzeCoverPhotoUrl(principalPreviewUrl, orderedPhotosForPreview.length, true).then((report) => {
      if (active) setCoverQualityReport(report);
    });
    return () => {
      active = false;
    };
  }, [principalPreviewUrl, orderedPhotosForPreview.length]);

  const draftTitle = `${marca} ${modelo} ${carroceria} ${anoFabricacao}`.trim();
  const numericFipePreview = Number(precoFipe) || undefined;
  const qualityPreview = useMemo(
    () =>
      evaluateListingAutoQuality({
        titulo: draftTitle,
        marca,
        modelo,
        descricao,
        preco: Number(preco),
        preco_fipe: numericFipePreview,
        ano_fabricacao: Number(anoFabricacao),
        ano_modelo: Number(anoModelo),
        quilometragem: Number(quilometragem),
        cidade,
        estado,
        whatsapp,
        perfil,
        imagens: orderedPhotosForPreview.map((p, idx) => ({
          id: p.id,
          image_url: p.displayUrl,
          principal: idx === 0,
          ordem: idx + 1,
        })),
        cover_quality_level: coverQualityReport?.level,
        cover_quality_score: coverQualityReport?.score,
      }),
    [
      draftTitle,
      marca,
      modelo,
      descricao,
      preco,
      numericFipePreview,
      anoFabricacao,
      anoModelo,
      quilometragem,
      cidade,
      estado,
      whatsapp,
      perfil,
      orderedPhotosForPreview,
      coverQualityReport,
    ]
  );
  const unrealisticPricePreview = isUnrealisticPriceBelowFipe(Number(preco), numericFipePreview);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setDuplicateBlock(null);

    if (!marca.trim() || !modelo.trim() || !whatsapp.trim() || !cidade.trim()) {
      showToast('Preencha todos os campos obrigatórios.', 'error');
      return;
    }
    if (!Number.isFinite(Number(preco)) || Number(preco) <= 0) {
      showToast('Informe um preço válido maior que zero.', 'error');
      return;
    }
    if (photos.length === 0) {
      showToast('Envie pelo menos 1 foto real do veículo ou equipamento.', 'error');
      return;
    }

    const orderedPhotos = orderedPhotosForPreview;
    const numericFipe = Number(precoFipe) || undefined;
    const revendaId = resolvePartnerStoreIdForUser(partners, currentUser);
    const titulo = `${marca} ${modelo} ${carroceria} ${anoFabricacao}`;

    setSubmitting(true);
    try {
      const result = await addTruck({
        user_id: currentUser?.id || 'user-vendedor-1',
        ...(revendaId ? { revenda_id: revendaId } : {}),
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
        cor: cor || undefined,
        motor: motor.trim() || undefined,
        descricao,
        whatsapp,
        destaque: false,
        verificado: false,
        abaixo_fipe: isBelowFipeDeal(Number(preco), numericFipe),
        repasse,
        status: 'Pendente',
        status_publicacao: 'pendente',
        status_negociacao: 'disponivel',
        vendido: false,
        reservado: false,
        cover_quality_level: coverQualityReport?.level,
        cover_quality_score: coverQualityReport?.score,
        imagens: orderedPhotos.map((p, idx) => ({
          id: `img-new-${idx + 1}`,
          image_url: p.displayUrl,
          principal: idx === 0,
          ordem: idx + 1,
        })),
      });

      if (!result.ok && result.code === 'DUPLICATE_LISTING') {
        setDuplicateBlock({
          message:
            result.error ||
            'Detectamos um anúncio muito semelhante já ativo na sua conta. Edite o existente ou aguarde o reanúncio automático de 7 dias.',
          existingId: result.duplicateOfId,
          existingTitle: result.duplicateOfTitle,
        });
      }
    } finally {
      setSubmitting(false);
    }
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
            className="self-start sm:self-center btn-ui btn-ui-secondary shrink-0"
          >
            <Facebook className="w-4 h-4 text-[#1877f2] shrink-0" />
            <span>
              {showFacebookExtractor ? 'Ocultar Extrator Facebook' : 'Extrair do Facebook'}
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
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Categoria do Anúncio
              </span>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {categoryMeta.shortDescription}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
              {(
                [
                  { id: 'caminhoes', label: 'Caminhões', icon: Icon3DCaminhoes },
                  { id: 'carretas', label: 'Carretas', icon: Icon3DCarretas },
                  { id: 'implementos', label: 'Implementos', icon: Icon3DImplementos },
                  { id: 'onibus', label: 'Ônibus', icon: Icon3DOnibus },
                  { id: 'utilitarios', label: 'Utilitários / Vans', icon: Icon3DUtilitarios },
                  { id: 'maquinas', label: 'Máquinas Pesadas', icon: Icon3DMaquinas },
                  { id: 'agricola', label: 'Agrícola / Tratores', icon: Icon3DAgricola },
                  { id: 'pecas', label: 'Peças / Acessórios', icon: Icon3DPecas },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = perfil === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`publish-cat-${item.id}`}
                    onClick={() => handleCategoryChange(item.id)}
                    className={`btn-modern-cat p-3 rounded-2xl text-center flex flex-col items-center gap-1.5 cursor-pointer group border ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-600/30 border-[#1877f2] dark:border-[#38bdf8] text-[#1877f2] dark:text-white font-bold shadow-[0_0_18px_rgba(24,119,242,0.16)] dark:shadow-[0_0_18px_rgba(56,189,248,0.22)]'
                        : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-blue-500/20 hover:bg-blue-50/70 dark:hover:bg-[#0c1a3a] text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <div className="icon-3d-stage w-12 h-12 sm:w-13 sm:h-13 relative z-10">
                      <Icon className="w-11 h-11 sm:w-13 sm:h-13" />
                    </div>
                    <span className="text-xs leading-tight relative z-10">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Marca & Modelo com Catálogo Pré-definido + Personalização */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* MARCA */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="pub-marca-select" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Marca * ({categoryBrands.length} opções)
                </label>
                {showCustomBrandInput && (
                  <button
                    type="button"
                    onClick={() => setCustomBrandMode(false)}
                    className="text-[11px] font-bold text-[#1877f2] dark:text-[#38bdf8] hover:underline cursor-pointer"
                  >
                    Voltar à lista
                  </button>
                )}
              </div>

              <select
                id="pub-marca-select"
                data-testid="publish-marca-select"
                value={showCustomBrandInput ? '__custom__' : marca}
                onChange={(e) => handleSelectPredefinedBrand(e.target.value)}
                className={`w-full bg-slate-50 dark:bg-[#060f24] border ${fieldHighlightClass('marca')} rounded-xl px-3.5 py-3 text-xs text-slate-900 dark:text-white cursor-pointer`}
                required={!showCustomBrandInput}
              >
                <option value="">Selecione a marca de {categoryMeta.label.toLowerCase()}...</option>
                {categoryBrands.map((entry) => (
                  <option key={entry.brand} value={entry.brand}>
                    {entry.brand}
                  </option>
                ))}
                <option value="__custom__">+ Outra marca (digitar manualmente)</option>
              </select>

              {showCustomBrandInput && (
                <input
                  id="pub-marca"
                  type="text"
                  placeholder="Digite o nome da marca..."
                  value={marca}
                  onChange={(e) => setMarca(e.target.value)}
                  className={`w-full bg-white dark:bg-[#060f24] border ${fieldHighlightClass('marca')} rounded-xl px-4 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400`}
                  required
                />
              )}

              {/* Quick-pick popular brand chips */}
              {popularBrands.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {popularBrands.map((entry) => {
                    const selected = marca === entry.brand && !customBrandMode;
                    return (
                      <button
                        key={entry.brand}
                        type="button"
                        onClick={() => handleSelectPredefinedBrand(entry.brand)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          selected
                            ? 'bg-[#1877f2] border-[#1877f2] text-white dark:bg-[#38bdf8] dark:border-[#38bdf8] dark:text-slate-950'
                            : 'bg-slate-100 dark:bg-[#060f24] border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 hover:border-[#1877f2] dark:hover:border-[#38bdf8]'
                        }`}
                      >
                        {entry.brand}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* MODELO */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={brandModels.length > 0 ? 'pub-modelo-select' : 'pub-modelo'}
                  className="text-xs font-bold text-slate-800 dark:text-slate-200"
                >
                  Modelo *{brandModels.length > 0 ? ` (${brandModels.length} modelos)` : ''}
                </label>
                {brandModels.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCustomModelMode((prev) => !prev)}
                    className="text-[11px] font-bold text-[#1877f2] dark:text-[#38bdf8] hover:underline cursor-pointer"
                  >
                    {showCustomModelInput ? 'Escolher da lista' : 'Personalizar / digitar'}
                  </button>
                )}
              </div>

              {brandModels.length > 0 && (
                <select
                  id="pub-modelo-select"
                  data-testid="publish-modelo-select"
                  value={showCustomModelInput ? '__custom__' : modelo}
                  onChange={(e) => handleSelectPredefinedModel(e.target.value)}
                  className={`w-full bg-slate-50 dark:bg-[#060f24] border ${fieldHighlightClass('modelo')} rounded-xl px-3.5 py-3 text-xs text-slate-900 dark:text-white cursor-pointer`}
                  required={!showCustomModelInput}
                >
                  <option value="">Selecione o modelo {marca}...</option>
                  {brandModels.map((mod) => (
                    <option key={mod} value={mod}>
                      {mod}
                    </option>
                  ))}
                  <option value="__custom__">+ Outro modelo / complementar versão (digitar)</option>
                </select>
              )}

              {showCustomModelInput && (
                <input
                  id="pub-modelo"
                  type="text"
                  placeholder={
                    marca
                      ? `Digite ou complemente o modelo ${marca} (ex: versão, cabine, potência)...`
                      : 'Selecione a marca ao lado ou digite o modelo...'
                  }
                  value={modelo}
                  onChange={(e) => setModelo(e.target.value)}
                  className={`w-full bg-white dark:bg-[#060f24] border ${fieldHighlightClass('modelo')} rounded-xl px-4 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400`}
                  required
                />
              )}

              {/* Quick-pick top model chips for selected brand */}
              {brandModels.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {brandModels.slice(0, 8).map((mod) => {
                    const selected = modelo === mod && !customModelMode;
                    return (
                      <button
                        key={mod}
                        type="button"
                        onClick={() => handleSelectPredefinedModel(mod)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          selected
                            ? 'bg-[#1877f2] border-[#1877f2] text-white dark:bg-[#38bdf8] dark:border-[#38bdf8] dark:text-slate-950'
                            : 'bg-slate-100 dark:bg-[#060f24] border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 hover:border-[#1877f2] dark:hover:border-[#38bdf8]'
                        }`}
                      >
                        {mod}
                      </button>
                    );
                  })}
                </div>
              )}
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
                {perfil === 'maquinas' || perfil === 'agricola'
                  ? 'Horímetro (horas trabalhadas)'
                  : perfil === 'pecas'
                    ? 'Uso / Horas (opcional)'
                    : 'Quilometragem (km)'}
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

          {/* Opção Repasse para Lojistas (dispara alerta por e-mail quando abaixo da FIPE) */}
          <label
            data-testid="publish-repasse-toggle"
            className={`p-4 rounded-2xl border flex items-start gap-3 cursor-pointer transition ${
              repasse
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-400 dark:border-emerald-500/50'
                : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-blue-500/25 hover:border-emerald-400/60'
            }`}
          >
            <input
              type="checkbox"
              checked={repasse}
              onChange={(e) => setRepasse(e.target.checked)}
              className="mt-0.5 rounded accent-emerald-600"
            />
            <div className="space-y-0.5">
              <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                Marcar como Anúncio de Repasse (oportunidade para lojistas e revendas)
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                Quando o valor estiver <strong>abaixo da Tabela FIPE</strong> e esta opção estiver marcada, lojistas cadastrados e usuários inscritos serão notificados automaticamente por e-mail e alerta no painel.
              </p>
              {repasse && !(numericFipePreview && Number(preco) > 0 && Number(preco) < numericFipePreview) && (
                <p className="text-[11px] font-bold text-amber-700 dark:text-[#fde047] pt-0.5">
                  Dica: informe o Preço Tabela FIPE acima do valor anunciado para ativar o envio automático de alerta de repasse.
                </p>
              )}
            </div>
          </label>

          {/* Especificações Técnicas */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            <div className="space-y-1.5 col-span-2 sm:col-span-2 lg:col-span-2">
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
                <optgroup label={`Principais para ${categoryMeta.label}`}>
                  {categoryCarrocerias.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </optgroup>
                {otherCarrocerias.length > 0 && (
                  <optgroup label="Outros tipos">
                    {otherCarrocerias.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </optgroup>
                )}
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
            <div className="space-y-1.5">
              <label htmlFor="pub-cor" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Cor
              </label>
              <select
                id="pub-cor"
                value={cor}
                onChange={(e) => setCor(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3 py-3 text-xs text-slate-900 dark:text-white cursor-pointer"
              >
                {VEHICLE_COLOR_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Motor / Potência opcional */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="pub-motor" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Motor / Potência (opcional)
              </label>
              <input
                id="pub-motor"
                list="pub-motor-presets"
                type="text"
                placeholder="Ex: 450 cv, 540 cv, D13 500 cv"
                value={motor}
                onChange={(e) => setMotor(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/30 rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400"
              />
              <datalist id="pub-motor-presets">
                <option value="180 cv" />
                <option value="250 cv" />
                <option value="280 cv" />
                <option value="330 cv" />
                <option value="360 cv" />
                <option value="420 cv" />
                <option value="440 cv" />
                <option value="450 cv" />
                <option value="460 cv" />
                <option value="480 cv" />
                <option value="500 cv" />
                <option value="510 cv" />
                <option value="530 cv" />
                <option value="540 cv" />
                <option value="560 cv" />
                <option value="620 cv V8" />
                <option value="660 cv V8" />
              </datalist>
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
                  <span>Fotos Reais do Caminhão (Redimensionamento Automático & Desfoque)</span>
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  Suas fotos são redimensionadas e compactadas automaticamente antes do envio para carregar rápido no 4G.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  data-testid="publish-open-photo-compressor-btn"
                  onClick={() => setShowPhotoCompressorModal(true)}
                  className="btn-ui btn-ui-secondary text-xs"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
                  <span>Compactador em Lote</span>
                </button>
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

            {/* Automatic Compression Preset Selector */}
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20">
              <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                Compactação automática ao enviar:
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {PHOTO_COMPRESSION_PRESETS.map((preset) => {
                  const active = photoCompressionPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`publish-compression-preset-${preset.id}`}
                      onClick={() => setPhotoCompressionPreset(preset.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                        active
                          ? 'bg-[#1877f2] text-white border-[#1877f2]'
                          : 'bg-slate-50 dark:bg-[#060f24] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-blue-500/25 hover:border-[#1877f2]'
                      }`}
                    >
                      {preset.label} ({preset.maxDimension}px)
                    </button>
                  );
                })}
              </div>
            </div>

            {photos.length === 0 ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full rounded-2xl border-2 border-dashed border-slate-300 dark:border-blue-500/35 bg-white/70 dark:bg-[#0b162f]/70 hover:border-[#1877f2] dark:hover:border-[#38bdf8] p-8 flex flex-col items-center justify-center text-center gap-2 transition cursor-pointer"
              >
                <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-500/15 text-[#1877f2] dark:text-[#38bdf8] flex items-center justify-center">
                  <Upload className="w-6 h-6" />
                </div>
                <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Clique aqui para enviar fotos reais (obrigatório)
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">
                  Envie de 1 a 8 fotos em JPG, PNG ou WebP. Você poderá escolher a foto de capa e desfocar placas antes de enviar.
                </p>
              </button>
            ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {photos.map((photo, index) => (
                <div
                  key={photo.id}
                  className="bg-white dark:bg-[#0b162f] rounded-2xl border border-slate-200 dark:border-blue-500/25 overflow-hidden flex flex-col shadow-sm"
                >
                  <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-950 overflow-hidden relative flex items-center justify-center">
                    <img
                      src={photo.displayUrl}
                      alt={`Foto ${index + 1} do veículo`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full max-w-full max-h-full object-contain object-center"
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

                    {photo.compressedBytes && (
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>
                          {photo.width && photo.height ? `${photo.width}×${photo.height}px · ` : ''}
                          {formatByteSize(photo.compressedBytes)}
                        </span>
                        {typeof photo.savingsPercent === 'number' && photo.savingsPercent > 0 && (
                          <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                            -{photo.savingsPercent}% leve
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingPhotoId(photo.id)}
                        className="flex-1 bg-amber-500 hover:bg-amber-400 text-slate-950 px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Selecionar Placa / Desfocar</span>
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

                      <button
                        type="button"
                        onClick={() => handleRemovePhoto(photo.id)}
                        aria-label={`Remover foto ${index + 1}`}
                        title="Remover foto"
                        className="p-2 rounded-xl bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 border border-red-200 dark:border-red-500/30 text-red-600 dark:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            )}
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
                  className="btn-ui btn-ui-secondary btn-ui-sm whitespace-nowrap"
                >
                  <Wand2 className="w-3.5 h-3.5 text-[#1d4ed8] dark:text-[#38bdf8]" />
                  <span>Preencher Campos com este Texto</span>
                </button>
                <button
                  type="button"
                  onClick={handleAiDescription}
                  disabled={isGeneratingAI}
                  className="btn-ui btn-ui-secondary btn-ui-sm whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#1d4ed8] dark:text-[#38bdf8]" />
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

          {/* Prévia de Qualidade Automática antes de enviar */}
          <div
            data-testid="publish-quality-preview"
            className={`p-4 rounded-2xl border space-y-2 ${
              qualityPreview.approvedForReview
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-500/40'
                : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-500/40'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-extrabold flex items-center gap-1.5 text-slate-900 dark:text-white">
                {qualityPreview.approvedForReview ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-[#4ade80]" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-[#fde047]" />
                )}
                <span>
                  {qualityPreview.approvedForReview
                    ? 'Verificação prévia de qualidade aprovada'
                    : `Ajustes recomendados antes de enviar (${qualityPreview.reasons.length})`}
                </span>
              </div>
              {coverQualityReport && (
                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                  Foto de capa: {coverQualityReport.levelLabel} ({coverQualityReport.score}/100)
                </span>
              )}
            </div>

            {!qualityPreview.approvedForReview ? (
              <ul className="list-disc pl-5 text-xs text-amber-900 dark:text-amber-200 space-y-0.5">
                {qualityPreview.reasons.map((reason, idx) => (
                  <li key={`${idx}-${reason}`}>{reason}</li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-emerald-800 dark:text-emerald-200">
                Fotos, descrição e dados principais atendem aos critérios mínimos de qualidade da plataforma.
              </p>
            )}

            {unrealisticPricePreview && (
              <div className="text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-1.5 pt-1 border-t border-amber-200 dark:border-amber-500/25">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Atenção: o preço informado está mais de 40% abaixo da FIPE e será sinalizado para verificação reforçada.
                </span>
              </div>
            )}
          </div>

          {duplicateBlock && (
            <div
              role="alert"
              data-testid="publish-duplicate-block"
              className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-500/45 space-y-2.5"
            >
              <div className="text-xs font-extrabold text-red-900 dark:text-red-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{duplicateBlock.message}</span>
              </div>
              {duplicateBlock.existingId && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/caminhoes/${duplicateBlock.existingId}`)}
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#0b162f] border border-red-300 dark:border-red-500/40 text-red-800 dark:text-red-200 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Abrir anúncio existente{duplicateBlock.existingTitle ? ` (${duplicateBlock.existingTitle})` : ''}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/painel/anuncios')}
                    className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold cursor-pointer"
                  >
                    Editar no Meu Painel
                  </button>
                </div>
              )}
            </div>
          )}

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Ao publicar, você confirma a veracidade dos dados e fotos conforme os{' '}
            <button
              type="button"
              onClick={() => navigate('/institucional/termos')}
              className="text-[#1d4ed8] dark:text-[#38bdf8] font-bold hover:underline cursor-pointer"
            >
              Termos de Uso
            </button>
            .
          </p>

          <div className="pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="btn-ui btn-ui-success btn-ui-lg w-full disabled:opacity-60"
            >
              <PlusCircle className="w-5 h-5" /> {submitting ? 'Validando e publicando...' : 'Publicar Anúncio'}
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

      {showPhotoCompressorModal && (
        <TruckPhotoCompressorModal
          initialPreset={photoCompressionPreset}
          onClose={() => setShowPhotoCompressorModal(false)}
          onUseCompressedPhotos={handleUseCompressedPhotosFromModal}
        />
      )}
    </div>
  );
};
