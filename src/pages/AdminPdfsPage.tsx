import React, { useMemo, useState } from 'react';
import {
  FileText,
  FileSpreadsheet,
  FileCheck2,
  FileSignature,
  Building2,
  Briefcase,
  Sparkles,
  Search,
  Download,
  ArrowRight,
  Truck,
  Loader2,
  ExternalLink,
  AlertCircle,
  Handshake,
  ClipboardCheck,
  LayoutTemplate,
  Award,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TruckDatasheetModal } from '../components/TruckDatasheetModal';
import { TruckExecutiveProposalModal } from '../components/TruckExecutiveProposalModal';
import type { DatasheetLayoutStyle } from '../utils/truckDatasheet';
import type { DatasheetExportFormat } from '../utils/truckDatasheetImage';
import { SalesReceiptModal } from '../components/SalesReceiptModal';
import { SalesContractModal } from '../components/SalesContractModal';
import { IntermediationAuthModal } from '../components/IntermediationAuthModal';
import { CommercialInspectionModal } from '../components/CommercialInspectionModal';
import { DocumentWhatsappFillPanel } from '../components/DocumentWhatsappFillPanel';
import { generateCatalogListingsPdf } from '../utils/pdfDocuments';
import { loadSavedContracts } from '../utils/salesContract';
import { formatCurrencyBRL } from '../utils/bankValuation';
import type { DocumentFillRequest } from '../utils/documentFillRequest';

type PdfCategory = 'todos' | 'veiculos' | 'juridico' | 'comercial';
type CatalogScope = 'published' | 'featured' | 'all';

interface PdfGeneratorEntry {
  id:
    | 'proposta-executiva-veiculo'
    | 'anuncio-visual-universal'
    | 'ficha-tecnica'
    | 'laudo-inspecao-comercial'
    | 'catalogo-lote'
    | 'carta-avaliacao'
    | 'autorizacao-intermediacao'
    | 'recibo-venda'
    | 'contrato-venda'
    | 'proposta-revendas'
    | 'criador-ia';
  title: string;
  category: Exclude<PdfCategory, 'todos'>;
  categoryLabel: string;
  formatLabel: string;
  engineLabel: string;
  description: string;
  requiresTruck: boolean;
  icon: React.ComponentType<{ className?: string }>;
  primaryLabel: string;
  secondaryLabel?: string;
}

const PDF_ENTRIES: readonly PdfGeneratorEntry[] = [
  {
    id: 'proposta-executiva-veiculo',
    title: 'Proposta Executiva de Caminhão (Novo Modelo)',
    category: 'veiculos',
    categoryLabel: 'Veículos',
    formatLabel: 'A4 Executivo · Tabelas Limpas & Paginação Inteligente',
    engineLabel: 'Motor Executivo jsPDF',
    description:
      'Proposta comercial formal padrão concessionária com cabeçalho navy/dourado, foto + painel de preço e FIPE, tabela técnica 4 colunas, simulação À Vista/CDC/FINAME, troca opcional e QR Code WhatsApp.',
    requiresTruck: true,
    icon: Award,
    primaryLabel: 'Montar Proposta Executiva',
  },
  {
    id: 'anuncio-visual-universal',
    title: 'Anúncio Visual Universal (PDF & Imagem)',
    category: 'veiculos',
    categoryLabel: 'Veículos',
    formatLabel: 'A4 Claro Universal · Mobile 9:16, 4:5 e 1:1',
    engineLabel: 'Canvas 200 DPI + jsPDF',
    description:
      'Novo layout visual claro e neutro que se adapta automaticamente a qualquer caminhão, cavalo mecânico, carreta, implemento ou máquina — com vitrine 1+3 fotos, ficha técnica limpa, valor e WhatsApp.',
    requiresTruck: true,
    icon: LayoutTemplate,
    primaryLabel: 'Gerar Anúncio Visual',
  },
  {
    id: 'ficha-tecnica',
    title: 'Ficha Técnica Mobile Navy',
    category: 'veiculos',
    categoryLabel: 'Veículos',
    formatLabel: 'Imagem Mobile (9:16, 4:5, 1:1) · PDF Mobile & A4',
    engineLabel: 'Canvas HD + jsPDF',
    description:
      'Ficha comercial em estilo Navy escuro com logo oficial, fotos aprimoradas, especificações limpas e opção de salvar em Imagem (com escolha de tamanho mobile) ou PDF.',
    requiresTruck: true,
    icon: FileText,
    primaryLabel: 'Configurar Ficha Navy',
  },
  {
    id: 'laudo-inspecao-comercial',
    title: 'Dossiê Visual do Veículo (Baseado nas Fotos)',
    category: 'veiculos',
    categoryLabel: 'Veículos',
    formatLabel: 'A4 Fotográfico + Resumo WhatsApp',
    engineLabel: 'Gemini Vision + jsPDF · Versionado',
    description:
      'Relatório comercial descritivo baseado nas fotos reais do anúncio com leitura visual por IA, notas por foto, conferência rápida e aviso claro de não-vistoria oficial.',
    requiresTruck: true,
    icon: ClipboardCheck,
    primaryLabel: 'Gerar Dossiê Visual',
  },
  {
    id: 'catalogo-lote',
    title: 'Vitrine de Estoque em Lote (PDF)',
    category: 'veiculos',
    categoryLabel: 'Veículos',
    formatLabel: 'A4 Multiveículos · Cabeçalho Visual',
    engineLabel: 'jsPDF + Cabeçalho Oficial',
    description:
      'Lista visual consolidada dos veículos disponíveis com cabeçalho da marca, fotos, valores, ano, quilometragem e chamada para falar com o vendedor.',
    requiresTruck: false,
    icon: FileSpreadsheet,
    primaryLabel: 'Baixar Vitrine PDF',
  },
  {
    id: 'carta-avaliacao',
    title: 'Carta de Avaliação Bancária',
    category: 'juridico',
    categoryLabel: 'Bancos & Jurídico',
    formatLabel: 'A4 Institucional · Protocolo',
    engineLabel: 'jsPDF local',
    description:
      'Minuta formal de avaliação comercial para bancos e financeiras, com valor por extenso, protocolo numerado, validade e dados técnicos do pesado.',
    requiresTruck: false,
    icon: Building2,
    primaryLabel: 'Abrir Emissor de Carta',
  },
  {
    id: 'autorizacao-intermediacao',
    title: 'Autorização de Divulgação e Intermediação',
    category: 'juridico',
    categoryLabel: 'Bancos & Jurídico',
    formatLabel: 'A4 Retrato · Digital ou em Branco',
    engineLabel: 'Canvas 200 DPI + jsPDF',
    description:
      'Autorização formal de captação e intermediação de veículo de terceiro com dados do proprietário, placa/chassi/RENAVAM, eixos, implemento, valor mínimo, comissão, exclusividade, prazo, canais e assinaturas.',
    requiresTruck: false,
    icon: Handshake,
    primaryLabel: 'Preencher Autorização PDF',
  },
  {
    id: 'recibo-venda',
    title: 'Recibo de Compra e Venda',
    category: 'juridico',
    categoryLabel: 'Bancos & Jurídico',
    formatLabel: 'A4 Quitação',
    engineLabel: 'jsPDF local',
    description:
      'Recibo estruturado com CPF/CNPJ de comprador e vendedor, valor por extenso, forma de pagamento, tipo de quitação e identificação do veículo.',
    requiresTruck: true,
    icon: FileCheck2,
    primaryLabel: 'Preencher Recibo PDF',
  },
  {
    id: 'contrato-venda',
    title: 'Contrato de Compra e Venda',
    category: 'juridico',
    categoryLabel: 'Bancos & Jurídico',
    formatLabel: 'A4 Cláusulas · Histórico Local',
    engineLabel: 'jsPDF local',
    description:
      'Contrato particular para veículos pesados com cláusulas de pagamento, alienação/gravame, garantia, foro e salvamento local de minutas.',
    requiresTruck: true,
    icon: FileSignature,
    primaryLabel: 'Preencher Contrato PDF',
  },
  {
    id: 'proposta-revendas',
    title: 'Proposta Comercial & Planos para Revendas',
    category: 'comercial',
    categoryLabel: 'Comercial & IA',
    formatLabel: 'A4 Visual (2 págs) ou Dossiê (3 págs)',
    engineLabel: 'html2canvas + jsPDF',
    description:
      'Apresentação B2B personalizável com nome e logo da revenda, desconto comercial, tabela de planos e módulos da plataforma pronta para WhatsApp.',
    requiresTruck: false,
    icon: Briefcase,
    primaryLabel: 'Abrir Gerador B2B',
    secondaryLabel: 'Baixar Modelo Pronto',
  },
  {
    id: 'criador-ia',
    title: 'Criador de PDFs Editorial com IA Gratuita',
    category: 'comercial',
    categoryLabel: 'Comercial & IA',
    formatLabel: 'A4 Executivo ou Mobile Android',
    engineLabel: 'Gemini Grátis + jsPDF',
    description:
      'Transforma um briefing comercial, roteiro de monetização ou auditoria em documento editorial estruturado nos formatos A4 ou Mobile minimalista.',
    requiresTruck: false,
    icon: Sparkles,
    primaryLabel: 'Abrir Criador com IA',
  },
];

const CATEGORY_TABS: { id: PdfCategory; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'veiculos', label: 'Veículos' },
  { id: 'juridico', label: 'Bancos & Jurídico' },
  { id: 'comercial', label: 'Comercial & IA' },
];

export const AdminPdfsPage: React.FC = () => {
  const {
    trucks,
    valuationLetters,
    siteSettings,
    currentUser,
    userRole,
    users,
    partners,
    vipUserIds,
    navigate,
    prefetch,
    showToast,
  } = useApp();

  const [category, setCategory] = useState<PdfCategory>('todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [vehicleSearch, setVehicleSearch] = useState('');
  const [selectedTruckId, setSelectedTruckId] = useState<string>(() => trucks[0]?.id ?? '');
  const [catalogScope, setCatalogScope] = useState<CatalogScope>('published');
  const [isGeneratingCatalog, setIsGeneratingCatalog] = useState(false);

  const [executiveProposalModalOpen, setExecutiveProposalModalOpen] = useState(false);
  const [datasheetModalOpen, setDatasheetModalOpen] = useState(false);
  const [datasheetInitialStyle, setDatasheetInitialStyle] = useState<DatasheetLayoutStyle>('vitrine');
  const [datasheetInitialFormat, setDatasheetInitialFormat] = useState<DatasheetExportFormat>('pdf_a4');
  const [datasheetModalTitle, setDatasheetModalTitle] = useState<string | undefined>(undefined);
  const [inspectionModalOpen, setInspectionModalOpen] = useState(false);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [contractModalOpen, setContractModalOpen] = useState(false);
  const [intermediationModalOpen, setIntermediationModalOpen] = useState(false);
  const [activeFillRequest, setActiveFillRequest] = useState<DocumentFillRequest | null>(null);
  const [whatsappInboxRefreshKey, setWhatsappInboxRefreshKey] = useState(0);
  const [savedContractsCount, setSavedContractsCount] = useState<number>(() =>
    loadSavedContracts().length
  );

  const publishedTrucks = useMemo(
    () =>
      trucks.filter(
        (t) =>
          !t.vendido &&
          (t.status_publicacao === 'aprovado' ||
            String(t.status || '').trim().toLowerCase() === 'publicado')
      ),
    [trucks]
  );
  const featuredTrucks = useMemo(
    () => publishedTrucks.filter((t) => t.destaque),
    [publishedTrucks]
  );

  const filteredVehicles = useMemo(() => {
    const q = vehicleSearch.trim().toLowerCase();
    if (!q) return trucks;
    return trucks.filter((t) =>
      `${t.marca} ${t.modelo} ${t.titulo} ${t.ano_fabricacao} ${t.ano_modelo} ${t.cidade} ${t.estado}`
        .toLowerCase()
        .includes(q)
    );
  }, [trucks, vehicleSearch]);

  const selectedTruck = useMemo(() => {
    if (trucks.length === 0) return null;
    if (vehicleSearch.trim() && filteredVehicles.length > 0) {
      return filteredVehicles.find((t) => t.id === selectedTruckId) ?? filteredVehicles[0];
    }
    return trucks.find((t) => t.id === selectedTruckId) ?? trucks[0];
  }, [trucks, filteredVehicles, vehicleSearch, selectedTruckId]);

  const handleApplyReceivedWhatsappRequest = (request: DocumentFillRequest) => {
    const matchedTruck = trucks.find((t) => t.id === request.anuncioId);
    if (matchedTruck) {
      setSelectedTruckId(matchedTruck.id);
    }
    setActiveFillRequest(request);

    if (request.documentType === 'contrato') {
      setContractModalOpen(true);
    } else if (request.documentType === 'recibo') {
      setReceiptModalOpen(true);
    } else if (request.documentType === 'autorizacao') {
      setIntermediationModalOpen(true);
    } else if (request.documentType === 'carta_bancaria') {
      navigate(
        `/admin/carta-avaliacao?truckId=${encodeURIComponent(request.anuncioId)}&fillRequestId=${encodeURIComponent(request.id)}`
      );
    }
  };

  const catalogTrucks = useMemo(() => {
    if (catalogScope === 'published') return publishedTrucks;
    if (catalogScope === 'featured') return featuredTrucks;
    return trucks;
  }, [catalogScope, publishedTrucks, featuredTrucks, trucks]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return PDF_ENTRIES.filter((entry) => {
      if (category !== 'todos' && entry.category !== category) return false;
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.description.toLowerCase().includes(q) ||
        entry.categoryLabel.toLowerCase().includes(q) ||
        entry.formatLabel.toLowerCase().includes(q)
      );
    });
  }, [category, searchQuery]);

  const handleGenerateCatalogPdf = async () => {
    if (isGeneratingCatalog) return;
    if (catalogTrucks.length === 0) {
      showToast('Nenhum anúncio disponível no recorte selecionado para gerar a vitrine em PDF.', 'error');
      return;
    }

    setIsGeneratingCatalog(true);
    try {
      const titleByScope: Record<CatalogScope, string> = {
        published: 'Vitrine de Veículos Disponíveis',
        featured: 'Vitrine VIP — Veículos em Destaque',
        all: 'Vitrine Geral do Estoque',
      };
      await generateCatalogListingsPdf(
        catalogTrucks,
        { phone: siteSettings.phone, email: siteSettings.email },
        titleByScope[catalogScope]
      );
      showToast(
        `Vitrine PDF gerada com ${catalogTrucks.length} ${catalogTrucks.length === 1 ? 'veículo' : 'veículos'}.`,
        'success'
      );
    } catch (err) {
      console.error('Erro ao gerar vitrine PDF:', err);
      showToast('Não foi possível gerar a vitrine em PDF agora.', 'error');
    } finally {
      setIsGeneratingCatalog(false);
    }
  };

  const handlePrimaryAction = (entryId: PdfGeneratorEntry['id']) => {
    switch (entryId) {
      case 'proposta-executiva-veiculo':
        if (!selectedTruck) {
          showToast('Cadastre ou importe ao menos um veículo para montar a proposta executiva.', 'error');
          return;
        }
        setExecutiveProposalModalOpen(true);
        return;

      case 'anuncio-visual-universal':
        if (!selectedTruck) {
          showToast('Cadastre ou importe ao menos um veículo para gerar o anúncio visual.', 'error');
          return;
        }
        setDatasheetInitialStyle('vitrine');
        setDatasheetInitialFormat('pdf_a4');
        setDatasheetModalTitle('Anúncio Visual Universal · PDF & Imagem');
        setDatasheetModalOpen(true);
        return;

      case 'ficha-tecnica':
        if (!selectedTruck) {
          showToast('Cadastre ou importe ao menos um veículo para gerar a ficha técnica.', 'error');
          return;
        }
        setDatasheetInitialStyle('oferta');
        setDatasheetInitialFormat('image_png');
        setDatasheetModalTitle('Ficha Técnica · Imagem Mobile & PDF');
        setDatasheetModalOpen(true);
        return;

      case 'laudo-inspecao-comercial':
        if (!selectedTruck) {
          showToast('Selecione ou cadastre ao menos um anúncio para gerar o Dossiê Visual.', 'error');
          return;
        }
        setInspectionModalOpen(true);
        return;

      case 'catalogo-lote':
        void handleGenerateCatalogPdf();
        return;

      case 'carta-avaliacao': {
        const target = selectedTruck
          ? `/admin/carta-avaliacao?truckId=${encodeURIComponent(selectedTruck.id)}`
          : '/admin/carta-avaliacao';
        navigate(target);
        return;
      }

      case 'autorizacao-intermediacao':
        setIntermediationModalOpen(true);
        return;

      case 'recibo-venda':
        if (!selectedTruck) {
          showToast('Cadastre ou importe ao menos um veículo para gerar o recibo.', 'error');
          return;
        }
        setReceiptModalOpen(true);
        return;

      case 'contrato-venda':
        if (!selectedTruck) {
          showToast('Cadastre ou importe ao menos um veículo para gerar o contrato.', 'error');
          return;
        }
        setContractModalOpen(true);
        return;

      case 'proposta-revendas':
        navigate('/admin/proposta-revendas');
        return;

      case 'criador-ia':
        navigate('/admin/assistente?tab=pdf');
        return;
    }
  };

  const handlePrefetchForEntry = (entryId: PdfGeneratorEntry['id']) => {
    if (entryId === 'carta-avaliacao') prefetch('/admin/carta-avaliacao');
    if (entryId === 'criador-ia') prefetch('/admin/assistente');
  };

  return (
    <div className="site-container py-8 space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 rounded-2xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Admin</span>
            <span aria-hidden="true">/</span>
            <span>Central de Documentos PDF</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight text-balance">
            Central de PDFs do Portal
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Todos os geradores de documentos em PDF reunidos em um único lugar: fichas técnicas, catálogo em lote, carta bancária, autorização de intermediação, recibo, contrato, proposta B2B e editor com IA gratuita.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/admin/assistente?tab=pdf')}
            onPointerEnter={() => prefetch('/admin/assistente')}
            className="px-4 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#1465d1] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <Sparkles className="w-4 h-4" />
            Criar PDF com IA
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin')}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-blue-500/25 bg-slate-50 hover:bg-slate-100 dark:bg-[#071024] dark:hover:bg-[#102044] text-slate-700 dark:text-slate-200 text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            Voltar ao Admin
          </button>
        </div>
      </div>

      {/* Summary Metrics Strip (flat, tabular numerals) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 rounded-2xl p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Geradores Disponíveis</p>
          <p className="mt-1.5 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {PDF_ENTRIES.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Todos sem custo de API paga</p>
        </div>

        <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 rounded-2xl p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Anúncios Publicados</p>
          <p className="mt-1.5 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {publishedTrucks.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {featuredTrucks.length} em destaque · {trucks.length} no total
          </p>
        </div>

        <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 rounded-2xl p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Minutas de Avaliação</p>
          <p className="mt-1.5 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {valuationLetters.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Cartas registradas no painel</p>
        </div>

        <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 rounded-2xl p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Contratos Salvos</p>
          <p className="mt-1.5 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {savedContractsCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Histórico local no navegador</p>
        </div>
      </div>

      {/* Reference Vehicle Selector + Filters Toolbar */}
      <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 rounded-2xl p-5 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          {/* Vehicle Selector with Quick Search */}
          <div className="lg:col-span-7 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="admin-pdfs-vehicle-select"
                className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                <Truck className="w-4 h-4 text-[#1877f2] dark:text-sky-400" />
                Selecionar anúncio para puxar dados ({filteredVehicles.length} de {trucks.length})
              </label>
              {trucks.length > 4 && (
                <input
                  type="search"
                  aria-label="Filtrar anúncios por marca, modelo, ano ou cidade"
                  value={vehicleSearch}
                  onChange={(e) => setVehicleSearch(e.target.value)}
                  placeholder="Filtrar anúncio (marca, modelo, ano, cidade)..."
                  className="h-8 w-full sm:w-64 px-2.5 rounded-lg border border-slate-300 dark:border-blue-500/30 bg-slate-50 dark:bg-[#071024] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
                />
              )}
            </div>
            {trucks.length > 0 ? (
              <select
                id="admin-pdfs-vehicle-select"
                value={selectedTruck?.id ?? ''}
                onChange={(e) => setSelectedTruckId(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-blue-500/30 bg-slate-50 dark:bg-[#071024] text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
              >
                {(filteredVehicles.length > 0 ? filteredVehicles : trucks).map((truck) => (
                  <option key={truck.id} value={truck.id}>
                    {truck.marca} {truck.modelo} ({truck.ano_fabricacao}/{truck.ano_modelo}) — {formatCurrencyBRL(truck.preco)} · {truck.cidade}/{truck.estado} [{truck.status}]
                  </option>
                ))}
              </select>
            ) : (
              <div className="h-11 px-3.5 rounded-xl border border-amber-300 dark:border-amber-500/35 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 text-xs font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                Nenhum veículo cadastrado no estoque atual. Publique ou importe anúncios para emitir PDFs por veículo.
              </div>
            )}
          </div>

          {/* Search input */}
          <div className="lg:col-span-5 space-y-1.5">
            <label
              htmlFor="admin-pdfs-search"
              className="block text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              Filtrar documentos
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="admin-pdfs-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar ficha, contrato, recibo, catálogo, proposta..."
                className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-300 dark:border-blue-500/30 bg-slate-50 dark:bg-[#071024] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
              />
            </div>
          </div>
        </div>

        {/* Interactive Category Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-blue-500/15">
          <div
            role="tablist"
            aria-label="Categorias de documentos PDF"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#071024]"
          >
            {CATEGORY_TABS.map((tab) => {
              const count =
                tab.id === 'todos'
                  ? PDF_ENTRIES.length
                  : PDF_ENTRIES.filter((entry) => entry.category === tab.id).length;
              const active = category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(tab.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                    active
                      ? 'bg-white dark:bg-[#132652] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label} ({count})
                </button>
              );
            })}
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Exibindo {filteredEntries.length} de {PDF_ENTRIES.length} geradores
          </p>
        </div>
      </div>

      {/* WhatsApp Document Fill-In Sender & Live Inbox */}
      <DocumentWhatsappFillPanel
        variant="hub"
        truck={selectedTruck}
        sellerName={currentUser?.nome}
        sellerEmpresa={currentUser?.empresa_nome || 'Caminhões à Venda'}
        sellerWhatsapp={currentUser?.whatsapp || siteSettings.phone}
        externalRefreshKey={whatsappInboxRefreshKey}
        onApplyReceivedRequest={handleApplyReceivedWhatsappRequest}
        onNotify={(msg, type = 'info') => showToast(msg, type)}
      />

      {/* PDF Generators Grid */}
      {filteredEntries.length === 0 ? (
        <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 rounded-2xl p-10 text-center space-y-3">
          <p className="text-base font-bold text-slate-900 dark:text-white">
            Nenhum gerador de PDF corresponde à busca atual.
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Limpe o termo de busca ou selecione a aba &ldquo;Todos&rdquo; para ver os {PDF_ENTRIES.length} documentos disponíveis.
          </p>
          <button
            type="button"
            onClick={() => {
              setCategory('todos');
              setSearchQuery('');
            }}
            className="px-4 py-2 rounded-xl bg-[#1877f2] hover:bg-[#1465d1] text-white text-xs font-bold cursor-pointer"
          >
            Mostrar todos os PDFs
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredEntries.map((entry) => {
            const Icon = entry.icon;
            const isCatalog = entry.id === 'catalogo-lote';
            const disabledForNoTruck = entry.requiresTruck && !selectedTruck;
            const disabledForEmptyCatalog = isCatalog && catalogTrucks.length === 0;
            const isBusy = isCatalog && isGeneratingCatalog;

            return (
              <article
                key={entry.id}
                data-testid={`admin-pdf-card-${entry.id}`}
                className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 rounded-2xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  {/* Quiet unboxed metadata line */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 min-w-0">
                      <span className="truncate">{entry.categoryLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{entry.engineLabel}</span>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-[#102044] text-[#1877f2] dark:text-sky-400 flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <h2 className="text-lg font-extrabold text-slate-900 dark:text-white leading-snug">
                      {entry.title}
                    </h2>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {entry.formatLabel}
                    </p>
                  </div>

                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {entry.description}
                  </p>

                  {/* Inline scope selector specifically for Batch Catalog PDF */}
                  {isCatalog && (
                    <div className="pt-1 space-y-1.5">
                      <label
                        htmlFor="admin-pdfs-catalog-scope"
                        className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
                      >
                        Recorte da vitrine de veículos
                      </label>
                      <select
                        id="admin-pdfs-catalog-scope"
                        value={catalogScope}
                        onChange={(e) => setCatalogScope(e.target.value as CatalogScope)}
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-blue-500/25 bg-slate-50 dark:bg-[#071024] text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
                      >
                        <option value="published">
                          Anúncios Publicados ({publishedTrucks.length})
                        </option>
                        <option value="featured">
                          Apenas Destaques ({featuredTrucks.length})
                        </option>
                        <option value="all">
                          Todo o Estoque Cadastrado ({trucks.length})
                        </option>
                      </select>
                    </div>
                  )}

                  {/* Context note for vehicle-bound PDFs */}
                  {entry.requiresTruck && selectedTruck && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      Selecionado: {selectedTruck.marca} {selectedTruck.modelo} ({selectedTruck.ano_fabricacao}/{selectedTruck.ano_modelo})
                    </p>
                  )}
                </div>

                {/* Actions */}
                <div className="pt-4 border-t border-slate-100 dark:border-blue-500/15 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    data-testid={`admin-pdf-action-${entry.id}`}
                    disabled={disabledForNoTruck || disabledForEmptyCatalog || isBusy}
                    onClick={() => handlePrimaryAction(entry.id)}
                    onPointerEnter={() => handlePrefetchForEntry(entry.id)}
                    className="flex-1 min-h-10 px-4 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#1465d1] disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-500 dark:disabled:text-slate-400 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap transition-colors"
                  >
                    {isBusy ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Gerando PDF...
                      </>
                    ) : isCatalog ? (
                      <>
                        <Download className="w-4 h-4" />
                        {entry.primaryLabel}
                      </>
                    ) : (
                      <>
                        {entry.primaryLabel}
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>

                  {entry.id === 'proposta-revendas' && (
                    <a
                      href="/proposta-comercial-revendas.pdf"
                      download="proposta-comercial-revendas.pdf"
                      className="min-h-10 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-blue-500/25 bg-slate-50 hover:bg-slate-100 dark:bg-[#071024] dark:hover:bg-[#102044] text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      {entry.secondaryLabel}
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Direct Modals for Vehicle PDFs */}
      {executiveProposalModalOpen && selectedTruck && (
        <TruckExecutiveProposalModal
          truck={selectedTruck}
          availableTrucks={trucks}
          onSelectTruck={(id) => setSelectedTruckId(id)}
          siteSettings={{ phone: siteSettings.phone, email: siteSettings.email }}
          partnerStore={
            selectedTruck.revenda_id
              ? partners.find((p) => p.id === selectedTruck.revenda_id) || null
              : null
          }
          defaultSellerName={currentUser?.nome}
          onClose={() => setExecutiveProposalModalOpen(false)}
          onSuccess={(filename) => {
            showToast(`Proposta Executiva gerada com sucesso (${filename}).`, 'success');
          }}
          onError={(msg) => {
            showToast(msg || 'Erro ao gerar Proposta Executiva PDF.', 'error');
          }}
        />
      )}

      {datasheetModalOpen && selectedTruck && (
        <TruckDatasheetModal
          truck={selectedTruck}
          siteSettings={{ phone: siteSettings.phone, email: siteSettings.email }}
          partnerStore={
            selectedTruck.revenda_id
              ? partners.find((p) => p.id === selectedTruck.revenda_id) || null
              : null
          }
          sellerProfile={users.find((u) => u.id === selectedTruck.user_id) || null}
          initialLayoutStyle={datasheetInitialStyle}
          initialExportFormat={datasheetInitialFormat}
          modalTitle={datasheetModalTitle}
          onClose={() => setDatasheetModalOpen(false)}
          onSuccess={(filename) => {
            showToast(`Documento gerado com sucesso (${filename}).`, 'success');
          }}
          onError={(msg) => {
            showToast(msg || 'Erro ao gerar documento visual do veículo.', 'error');
          }}
        />
      )}

      {receiptModalOpen && selectedTruck && (
        <SalesReceiptModal
          truck={selectedTruck}
          availableTrucks={trucks}
          onSelectTruck={(id) => setSelectedTruckId(id)}
          initialFillRequest={activeFillRequest?.documentType === 'recibo' ? activeFillRequest : null}
          onFillRequestFinalized={() => {
            setActiveFillRequest(null);
            setWhatsappInboxRefreshKey((k) => k + 1);
          }}
          siteSettings={{ phone: siteSettings.phone, email: siteSettings.email }}
          defaultSellerName={currentUser?.nome}
          onClose={() => {
            setReceiptModalOpen(false);
            setActiveFillRequest(null);
          }}
          onSuccess={(filename) => {
            showToast(`Recibo de Compra e Venda gerado (${filename}).`, 'success');
          }}
          onError={(msg) => {
            showToast(msg || 'Erro ao gerar Recibo PDF.', 'error');
          }}
        />
      )}

      {contractModalOpen && selectedTruck && (
        <SalesContractModal
          truck={selectedTruck}
          availableTrucks={trucks}
          onSelectTruck={(id) => setSelectedTruckId(id)}
          initialFillRequest={activeFillRequest?.documentType === 'contrato' ? activeFillRequest : null}
          onFillRequestFinalized={() => {
            setActiveFillRequest(null);
            setWhatsappInboxRefreshKey((k) => k + 1);
          }}
          siteSettings={{ phone: siteSettings.phone, email: siteSettings.email }}
          defaultSellerName={currentUser?.nome}
          onClose={() => {
            setContractModalOpen(false);
            setActiveFillRequest(null);
          }}
          onSavedLocally={() => {
            setSavedContractsCount(loadSavedContracts().length);
            showToast('Contrato salvo no histórico local.', 'success');
          }}
          onSuccess={(filename) => {
            showToast(`Contrato de Compra e Venda gerado (${filename}).`, 'success');
          }}
          onError={(msg) => {
            showToast(msg || 'Erro ao gerar Contrato PDF.', 'error');
          }}
        />
      )}

      {intermediationModalOpen && (
        <IntermediationAuthModal
          truck={selectedTruck}
          availableTrucks={trucks}
          onSelectTruck={(id) => setSelectedTruckId(id)}
          initialFillRequest={activeFillRequest?.documentType === 'autorizacao' ? activeFillRequest : null}
          onFillRequestFinalized={() => {
            setActiveFillRequest(null);
            setWhatsappInboxRefreshKey((k) => k + 1);
          }}
          defaultEmpresaName="Caminhões à Venda"
          defaultOwnerPhone={selectedTruck?.whatsapp || siteSettings.phone}
          onClose={() => {
            setIntermediationModalOpen(false);
            setActiveFillRequest(null);
          }}
          onSavedLocally={() => {
            showToast('Rascunho de autorização salvo localmente neste navegador.', 'success');
          }}
          onSuccess={(filename) => {
            showToast(`Autorização de Intermediação PDF gerada (${filename}).`, 'success');
          }}
          onError={(msg) => {
            showToast(msg || 'Erro ao gerar Autorização de Intermediação PDF.', 'error');
          }}
        />
      )}

      {inspectionModalOpen && selectedTruck && (
        <CommercialInspectionModal
          truck={selectedTruck}
          currentUser={currentUser}
          userRole={userRole}
          sellerProfile={users.find((u) => u.id === selectedTruck.user_id) || currentUser}
          isVipPro={Boolean(currentUser && vipUserIds.includes(currentUser.id))}
          onClose={() => setInspectionModalOpen(false)}
          onNotify={(msg, type = 'info') => showToast(msg, type)}
        />
      )}
    </div>
  );
};
