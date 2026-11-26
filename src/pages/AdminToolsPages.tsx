import React, { useState, useMemo, useDeferredValue, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import {
  ArrowLeft,
  Star,
  ShieldCheck,
  Trash2,
  CheckCircle,
  XCircle,
  Search,
  Eye,
  Phone,
  Save,
  UserCheck,
  UserX,
  Megaphone,
  FileText,
  Landmark,
  Edit3,
  BookmarkCheck,
} from 'lucide-react';
import { computePlatformMetrics, getTopPerformingTrucks } from '../utils/adminMetrics';
import { generateTruckListingPdf, generateCatalogListingsPdf } from '../utils/pdfDocuments';
import { OptimizedImage } from '../components/OptimizedImage';
import { EditTruckModal } from '../components/EditTruckModal';
import { getEffectiveNegotiationStatus } from '../utils/truckEdit';
import { TruckItem, UserRole } from '../types';
import {
  Icon3DCaminhoes,
  Icon3DUsers,
  Icon3DChart,
  Icon3DAppearance,
  Icon3DLock,
} from '../components/Icons3D';

const AdminBackHeader: React.FC<{
  title: string;
  subtitle: string;
  icon: React.ReactNode;
}> = ({ title, subtitle, icon }) => {
  const { navigate } = useApp();
  return (
    <div className="flex justify-between items-center bg-white dark:bg-[#0b162f] p-6 rounded-3xl shadow-sm border border-slate-200 dark:border-blue-500/25">
      <div className="flex items-center gap-4">
        <div className="w-14 h-14 flex items-center justify-center shrink-0">
          {icon}
        </div>
        <div>
          <button
            type="button"
            onClick={() => navigate('/admin')}
            className="text-[13px] font-bold text-[#1877f2] hover:text-blue-800 dark:text-[#38bdf8] dark:hover:text-white flex items-center gap-1 mb-0.5 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Admin
          </button>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white text-crisp">{title}</h1>
          <p className="text-[13px] text-slate-600 dark:text-slate-300 font-medium">{subtitle}</p>
        </div>
      </div>
    </div>
  );
};

/* --------------------------------------------------------------------------
   1. /admin/anuncios — Full Catalog & Destaque/Verification Manager
   -------------------------------------------------------------------------- */
const ADMIN_ANUNCIOS_PAGE_SIZE = 20;
const adminBrlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});
const formatAdminPrice = (val: number) => adminBrlFormatter.format(val);

export const AdminAnunciosPage: React.FC = () => {
  const { trucks, siteSettings, updateTruck, markReserved, markSold, approveTruck, rejectTruck, deleteTruck, navigate, showToast } = useApp();
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [statusFilter, setStatusFilter] = useState('todos');
  const [visibleCount, setVisibleCount] = useState(ADMIN_ANUNCIOS_PAGE_SIZE);
  const [exportingPdf, setExportingPdf] = useState<string | null>(null);
  const [editingTruck, setEditingTruck] = useState<TruckItem | null>(null);

  useEffect(() => {
    setVisibleCount(ADMIN_ANUNCIOS_PAGE_SIZE);
  }, [deferredSearch, statusFilter]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return trucks.filter((t) => {
      const negStatus = getEffectiveNegotiationStatus(t);
      if (statusFilter === 'aprovado' && t.status_publicacao !== 'aprovado') return false;
      if (statusFilter === 'pendente' && t.status_publicacao !== 'pendente') return false;
      if (statusFilter === 'reprovado' && t.status_publicacao !== 'reprovado') return false;
      if (statusFilter === 'reservado' && negStatus !== 'reservado') return false;
      if (statusFilter === 'vendido' && !t.vendido) return false;
      if (q) {
        return `${t.titulo} ${t.marca} ${t.cidade} ${t.estado}`.toLowerCase().includes(q);
      }
      return true;
    });
  }, [trucks, statusFilter, deferredSearch]);

  const visibleTrucks = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount]
  );

  return (
    <div className="site-container py-8 space-y-6">
      <AdminBackHeader
        title="Todos os Anúncios do Portal"
        subtitle="Gerencie destaques, selo verificado, aprovação, vendas e exclusão de qualquer anúncio"
        icon={<Icon3DCaminhoes className="w-14 h-12" />}
      />

      <div className="bg-white dark:bg-[#0b162f] p-4 rounded-2xl border border-slate-200 dark:border-blue-500/25 flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Filtrar por título, marca ou cidade..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-end">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full sm:w-auto bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
          >
            <option value="todos">Todos os Status ({trucks.length})</option>
            <option value="aprovado">Publicados / Ativos</option>
            <option value="reservado">Reservados</option>
            <option value="vendido">Vendidos (Removidos do Site)</option>
            <option value="pendente">Pendentes</option>
            <option value="reprovado">Reprovados</option>
          </select>
          <button
            type="button"
            disabled={filtered.length === 0 || exportingPdf === 'catalog'}
            onClick={async () => {
              if (filtered.length === 0) return;
              setExportingPdf('catalog');
              try {
                await generateCatalogListingsPdf(filtered, siteSettings, 'Catálogo Administrativo de Anúncios');
                showToast(`Catálogo PDF gerado com ${filtered.length} anúncio(s)!`, 'success');
              } catch {
                showToast('Não foi possível gerar o catálogo PDF.', 'error');
              } finally {
                setExportingPdf(null);
              }
            }}
            className="w-full sm:w-auto bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-50 text-white px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" /> {exportingPdf === 'catalog' ? 'Gerando PDF...' : `Catálogo PDF (${filtered.length})`}
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin/divulgacao')}
            className="w-full sm:w-auto bg-[#16a34a] hover:bg-[#15803d] text-white px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <Megaphone className="w-3.5 h-3.5" /> Divulgar em Massa
          </button>
        </div>
      </div>

      <div className="space-y-4">
        {visibleTrucks.map(truck => {
          const img = truck.imagens?.[0]?.image_url || '/src/assets/images/truck_actros_white_1794670547112.jpg';
          return (
            <div
              key={truck.id}
              className="truck-row-perf bg-white dark:bg-[#0b162f] p-5 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-4">
                <OptimizedImage
                  src={img}
                  alt={truck.titulo}
                  variant="thumb"
                  wrapperClassName="w-24 h-18 rounded-2xl shrink-0"
                  className="w-full h-full object-cover"
                />
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span className={truck.status_publicacao === 'aprovado' ? 'text-emerald-600 dark:text-emerald-400' : truck.status_publicacao === 'pendente' ? 'text-amber-600 dark:text-amber-400' : 'text-red-600 dark:text-red-400'}>
                      {truck.status_publicacao.toUpperCase()}
                    </span>
                    {getEffectiveNegotiationStatus(truck) === 'reservado' && (
                      <span
                        data-testid={`admin-badge-reservado-${truck.id}`}
                        className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black"
                      >
                        RESERVADO
                      </span>
                    )}
                    {getEffectiveNegotiationStatus(truck) === 'vendido' && (
                      <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-black">
                        VENDIDO
                      </span>
                    )}
                    {getEffectiveNegotiationStatus(truck) === 'em_negociacao' && (
                      <span className="px-2 py-0.5 rounded-full bg-sky-500 text-slate-950 text-[10px] font-black">
                        EM NEGOCIAÇÃO
                      </span>
                    )}
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-600 dark:text-slate-300">{truck.cidade}/{truck.estado}</span>
                    <span className="text-slate-400">·</span>
                    <span className="text-emerald-700 dark:text-[#facc15] font-black tabular-nums">{formatAdminPrice(truck.preco)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/caminhoes/${truck.id}`)}
                    className="text-sm font-black text-slate-900 dark:text-white hover:text-[#1877f2] dark:hover:text-[#38bdf8] text-left cursor-pointer"
                  >
                    {truck.titulo}
                  </button>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-3 tabular-nums">
                    <span><Eye className="w-3 h-3 inline mr-1" />{truck.views} views</span>
                    <span><Phone className="w-3 h-3 inline mr-1" />{truck.cliques_whatsapp} WhatsApp</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-end">
                <button
                  type="button"
                  disabled={exportingPdf === truck.id}
                  onClick={async () => {
                    setExportingPdf(truck.id);
                    try {
                      await generateTruckListingPdf(truck, siteSettings);
                      showToast(`Ficha PDF de "${truck.titulo}" baixada!`, 'success');
                    } catch {
                      showToast('Erro ao gerar PDF do anúncio.', 'error');
                    } finally {
                      setExportingPdf(null);
                    }
                  }}
                  aria-label={`Baixar PDF de ${truck.titulo}`}
                  className="px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border bg-blue-50 hover:bg-[#1877f2] text-[#1877f2] hover:text-white border-blue-200 dark:bg-[#0f2454] dark:hover:bg-[#1877f2] dark:text-white dark:border-blue-400/40 transition cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5" /> {exportingPdf === truck.id ? 'Gerando...' : 'PDF'}
                </button>

                <button
                  type="button"
                  data-testid={`admin-edit-truck-${truck.id}`}
                  onClick={() => setEditingTruck(truck)}
                  aria-label={`Editar ${truck.titulo}`}
                  className="px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border bg-sky-50 hover:bg-sky-100 text-[#1877f2] border-sky-200 dark:bg-[#060f24] dark:hover:bg-blue-600/25 dark:text-[#38bdf8] dark:border-blue-400/40 transition cursor-pointer whitespace-nowrap"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Editar
                </button>

                <button
                  type="button"
                  data-testid={`admin-reserve-truck-${truck.id}`}
                  onClick={() => markReserved(truck.id, !truck.reservado)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition cursor-pointer whitespace-nowrap ${
                    truck.reservado
                      ? 'bg-amber-500 text-slate-950 border-amber-400 hover:bg-amber-400'
                      : 'bg-slate-50 dark:bg-[#060f24] text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-500/40 hover:bg-amber-50 dark:hover:bg-amber-500/15'
                  }`}
                >
                  <BookmarkCheck className="w-3.5 h-3.5" /> {truck.reservado ? 'Disponível' : 'Reservado'}
                </button>

                <button
                  type="button"
                  data-testid={`admin-sold-truck-${truck.id}`}
                  onClick={() => markSold(truck.id, !truck.vendido)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition cursor-pointer whitespace-nowrap ${
                    truck.vendido
                      ? 'bg-red-600 text-white border-red-500 hover:bg-red-500'
                      : 'bg-slate-50 dark:bg-[#060f24] text-red-700 dark:text-red-400 border-red-300 dark:border-red-500/40 hover:bg-red-50 dark:hover:bg-red-500/15'
                  }`}
                >
                  <CheckCircle className="w-3.5 h-3.5" /> {truck.vendido ? 'Disponível' : 'Marcar Vendido'}
                </button>

                <button
                  type="button"
                  onClick={() => navigate(`/admin/carta-avaliacao?truckId=${truck.id}`)}
                  aria-label={`Gerar carta bancária de ${truck.titulo}`}
                  className="px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border bg-amber-50 hover:bg-amber-500 text-amber-800 hover:text-slate-950 border-amber-300 dark:bg-amber-500/15 dark:hover:bg-amber-500 dark:text-amber-300 dark:hover:text-slate-950 dark:border-amber-400/40 transition cursor-pointer whitespace-nowrap"
                >
                  <Landmark className="w-3.5 h-3.5" /> Carta Banco
                </button>

                <button
                  type="button"
                  onClick={() => updateTruck(truck.id, { destaque: !truck.destaque })}
                  className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition cursor-pointer ${
                    truck.destaque
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-slate-50 dark:bg-[#060f24] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-blue-500/25'
                  }`}
                >
                  <Star className="w-3.5 h-3.5" /> {truck.destaque ? 'Em Destaque' : 'Destacar'}
                </button>

                <button
                  type="button"
                  onClick={() => updateTruck(truck.id, { verificado: !truck.verificado })}
                  className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition cursor-pointer ${
                    truck.verificado
                      ? 'bg-[#1877f2] text-white border-blue-400'
                      : 'bg-slate-50 dark:bg-[#060f24] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-blue-500/25'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" /> {truck.verificado ? 'Verificado' : 'Verificar'}
                </button>

                {truck.status_publicacao !== 'aprovado' && (
                  <button
                    type="button"
                    onClick={() => approveTruck(truck.id)}
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle className="w-3.5 h-3.5" /> Aprovar
                  </button>
                )}

                {truck.status_publicacao !== 'reprovado' && (
                  <button
                    type="button"
                    onClick={() => rejectTruck(truck.id, 'Reprovado pela administração')}
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-700 hover:bg-slate-600 text-white flex items-center gap-1 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Reprovar
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => deleteTruck(truck.id)}
                  aria-label={`Excluir ${truck.titulo}`}
                  className="p-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/30 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {visibleTrucks.length < filtered.length && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + ADMIN_ANUNCIOS_PAGE_SIZE)}
            className="px-6 py-2.5 rounded-xl bg-white dark:bg-[#0b162f] hover:bg-blue-50 dark:hover:bg-blue-950/60 border border-slate-300 dark:border-blue-500/35 text-xs font-extrabold text-[#1877f2] dark:text-[#38bdf8] cursor-pointer transition-colors"
          >
            Carregar mais anúncios ({visibleTrucks.length} de {filtered.length})
          </button>
        </div>
      )}

      {editingTruck && (
        <EditTruckModal
          truck={editingTruck}
          allowAdminFlags
          onSave={updateTruck}
          onClose={() => setEditingTruck(null)}
        />
      )}
    </div>
  );
};

/* --------------------------------------------------------------------------
   2. /admin/usuarios — User & Role Management
   -------------------------------------------------------------------------- */
export const AdminUsuariosPage: React.FC = () => {
  const { users, toggleUserActive, updateUserRole } = useApp();

  return (
    <div className="site-container py-8 space-y-6">
      <AdminBackHeader
        title="Gestão de Usuários e Permissões"
        subtitle="Gerencie perfis de acesso (Comprador, Vendedor, Revenda, Admin) e bloqueios"
        icon={<Icon3DUsers className="w-13 h-13" />}
      />

      <div className="bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm overflow-hidden">
        <div className="divide-y divide-slate-200 dark:divide-blue-900/50">
          {users.map(u => (
            <div key={u.id} className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">{u.nome}</h3>
                  <span className={`text-[11px] font-bold ${u.ativo ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                    {u.ativo ? '· Ativo' : '· Bloqueado'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {u.email} · {u.telefone} · Último acesso: {u.ultimo_acesso || 'Recente'}
                </p>
              </div>

              <div className="flex items-center gap-3">
                <select
                  value={u.role}
                  onChange={(e) => updateUserRole(u.id, e.target.value as UserRole)}
                  aria-label={`Permissão de ${u.nome}`}
                  className="bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="comprador">Comprador</option>
                  <option value="vendedor">Vendedor</option>
                  <option value="revenda">Revenda</option>
                  <option value="admin">Admin</option>
                </select>

                <button
                  type="button"
                  onClick={() => toggleUserActive(u.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                    u.ativo
                      ? 'bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/30'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  }`}
                >
                  {u.ativo ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                  <span>{u.ativo ? 'Bloquear' : 'Reativar'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* --------------------------------------------------------------------------
   3. /admin/metricas — Real Platform Metrics
   -------------------------------------------------------------------------- */
export const AdminMetricasPage: React.FC = () => {
  const { trucks, partners, navigate } = useApp();
  const metrics = computePlatformMetrics(trucks, partners);
  const topTrucks = getTopPerformingTrucks(trucks, 5);

  const formatPrice = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(val);

  return (
    <div className="site-container py-8 space-y-8">
      <AdminBackHeader
        title="Métricas Reais da Plataforma"
        subtitle="Indicadores calculados em tempo real a partir do estoque, visualizações e leads WhatsApp"
        icon={<Icon3DChart className="w-13 h-13" />}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-1.5">
          <span className="text-[13px] text-slate-600 dark:text-slate-200 font-bold">Visualizações Totais</span>
          <div className="text-3xl font-black text-slate-900 dark:text-white tabular-nums">{metrics.totalViews.toLocaleString('pt-BR')}</div>
          <span className="text-xs text-emerald-600 dark:text-[#4ade80] font-semibold">Acessos às páginas de detalhes</span>
        </div>

        <div className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-1.5">
          <span className="text-[13px] text-slate-600 dark:text-slate-200 font-bold">Cliques no WhatsApp</span>
          <div className="text-3xl font-black text-emerald-600 dark:text-[#25d366] tabular-nums">{metrics.totalWhatsappClicks}</div>
          <span className="text-xs text-slate-600 dark:text-slate-300 font-medium">Contatos diretos gerados</span>
        </div>

        <div className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-1.5">
          <span className="text-[13px] text-slate-600 dark:text-slate-200 font-bold">Taxa de Conversão</span>
          <div className="text-3xl font-black text-[#1877f2] dark:text-[#38bdf8] tabular-nums">{metrics.whatsappConversionRate}%</div>
          <span className="text-xs text-slate-600 dark:text-slate-300 font-medium">Views → WhatsApp</span>
        </div>

        <div className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-1.5">
          <span className="text-[13px] text-slate-600 dark:text-slate-200 font-bold">Estoque Anunciado</span>
          <div className="text-2xl font-black text-amber-600 dark:text-[#facc15] tabular-nums">{formatPrice(metrics.inventoryValue)}</div>
          <span className="text-xs text-slate-600 dark:text-slate-300 font-medium">{metrics.publishedCount} veículos ativos</span>
        </div>
      </div>

      <div className="bg-white dark:bg-[#0b162f] p-6 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-4">
        <h2 className="text-base font-black text-slate-900 dark:text-white">Top 5 Anúncios por Engajamento</h2>
        <div className="divide-y divide-slate-200 dark:divide-blue-900/50">
          {topTrucks.map((t, index) => (
            <div key={t.id} className="py-3 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-lg bg-blue-100 text-[#1877f2] dark:bg-blue-950 dark:text-[#38bdf8] font-black text-xs flex items-center justify-center tabular-nums">
                  #{index + 1}
                </span>
                <div>
                  <button
                    type="button"
                    onClick={() => navigate(`/caminhoes/${t.id}`)}
                    className="text-sm font-bold text-slate-900 dark:text-white hover:text-[#1877f2] dark:hover:text-[#38bdf8] cursor-pointer text-left"
                  >
                    {t.titulo}
                  </button>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    {t.cidade}/{t.estado} · {formatPrice(t.preco)}
                  </div>
                </div>
              </div>
              <div className="text-right text-xs tabular-nums">
                <div className="font-bold text-slate-900 dark:text-white">{t.views.toLocaleString('pt-BR')} views</div>
                <div className="text-emerald-600 dark:text-[#25d366] font-bold">{t.cliques_whatsapp} leads WhatsApp</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* --------------------------------------------------------------------------
   4. /admin/aparencia — Live Site Appearance & Institutional Text Editor
   -------------------------------------------------------------------------- */
export const AdminAparenciaPage: React.FC = () => {
  const { siteSettings, updateSiteSettings } = useApp();
  const [form, setForm] = useState(siteSettings);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateSiteSettings(form);
  };

  return (
    <div className="site-container py-8 space-y-6">
      <AdminBackHeader
        title="Editor de Aparência & Identidade"
        subtitle="Altere telefone, e-mail, slogan e subtítulos exibidos no cabeçalho e página inicial"
        icon={<Icon3DAppearance className="w-13 h-13" />}
      />

      <form onSubmit={handleSave} className="bg-white dark:bg-[#0b162f] p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Telefone de Atendimento</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white"
              required
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">E-mail de Contato</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white"
              required
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Frase da Barra Superior</label>
          <input
            type="text"
            value={form.tagline}
            onChange={(e) => setForm({ ...form, tagline: e.target.value })}
            className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white"
            required
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Subtítulo da Marca (Logo)</label>
          <input
            type="text"
            value={form.brandSubtitle}
            onChange={(e) => setForm({ ...form, brandSubtitle: e.target.value })}
            className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white"
            required
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Subtítulo do Banner Principal (Hero)</label>
          <textarea
            rows={2}
            value={form.heroSubtitle}
            onChange={(e) => setForm({ ...form, heroSubtitle: e.target.value })}
            className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl p-4 text-xs text-slate-900 dark:text-white"
            required
          />
        </div>

        <button
          type="submit"
          className="bg-[#1877f2] hover:bg-[#0f5fc8] text-white px-6 py-3 rounded-2xl text-xs font-bold shadow flex items-center gap-2 cursor-pointer"
        >
          <Save className="w-4 h-4" /> Salvar Alterações em Tempo Real
        </button>
      </form>
    </div>
  );
};

/* --------------------------------------------------------------------------
   5. /admin/seguranca — Audit Logs & Security Controls
   -------------------------------------------------------------------------- */
export const AdminSegurancaPage: React.FC = () => {
  const { auditLogs } = useApp();

  return (
    <div className="site-container py-8 space-y-6">
      <AdminBackHeader
        title="Segurança & Logs de Auditoria"
        subtitle="Histórico de ações administrativas, aprovações, permissões e edições do sistema"
        icon={<Icon3DLock className="w-13 h-13" />}
      />

      <div className="bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-blue-900/50 flex items-center justify-between">
          <h2 className="text-sm font-black text-slate-900 dark:text-white">Eventos Recentes ({auditLogs.length})</h2>
          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">API Server-Side Protegida</span>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-blue-900/50 max-h-[520px] overflow-y-auto">
          {auditLogs.map(log => (
            <div key={log.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="space-y-0.5">
                <span className="font-mono font-bold text-[#1877f2] dark:text-[#38bdf8]">{log.acao}</span>
                <p className="text-slate-700 dark:text-slate-300">{log.detalhes}</p>
              </div>
              <div className="text-slate-500 dark:text-slate-400 tabular-nums shrink-0 text-[11px]">
                {new Date(log.created_at).toLocaleString('pt-BR')} · {log.user_id}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
