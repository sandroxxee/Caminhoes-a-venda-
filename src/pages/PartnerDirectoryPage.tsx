import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import {
  Store,
  MapPin,
  Star,
  ShieldCheck,
  ArrowLeft,
  ExternalLink,
  Search,
  MessageCircle,
  RotateCcw,
  Truck,
} from 'lucide-react';
import { ALL_BRAZIL_UFS } from '../utils/listingDescriptionParser';
import { buildWhatsappLink } from '../utils/accessControl';

const PARTNER_TYPE_LABEL: Record<string, string> = {
  revenda: 'Revenda',
  parceiro: 'Parceiro',
  concessionaria: 'Concessionária',
};

export const PartnerDirectoryPage: React.FC = () => {
  const { partners, trucks, navigate, activeRoute, permissions, togglePartnerVerified } = useApp();
  const isAdminRevendas = activeRoute.split('?')[0] === '/admin/revendas' && permissions.canAccessAdmin;

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedUf, setSelectedUf] = useState('todos');
  const [selectedType, setSelectedType] = useState('todos');

  const stockCountByPartner = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of trucks) {
      if (t.status_publicacao !== 'aprovado' || t.vendido || !t.revenda_id) continue;
      counts.set(t.revenda_id, (counts.get(t.revenda_id) || 0) + 1);
    }
    return counts;
  }, [trucks]);

  const filteredPartners = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return partners.filter((rev) => {
      if (selectedUf !== 'todos' && rev.estado !== selectedUf) return false;
      if (selectedType !== 'todos' && rev.tipo !== selectedType) return false;
      if (q) {
        const hay = `${rev.nome} ${rev.cidade} ${rev.estado}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [partners, searchTerm, selectedUf, selectedType]);

  const clearFilters = () => {
    setSearchTerm('');
    setSelectedUf('todos');
    setSelectedType('todos');
  };

  return (
    <div className="site-container py-6 sm:py-8 space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white dark:bg-[#09132b] p-5 sm:p-6 rounded-3xl shadow-sm dark:shadow-lg border border-slate-200 dark:border-blue-500/30">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Store className="w-6 h-6 text-blue-600 dark:text-[#38bdf8]" />{' '}
            {isAdminRevendas ? 'Gestão Administrativa de Revendas e Parceiros' : 'Revendas e Lojas Parceiras'}
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
            {isAdminRevendas
              ? `${filteredPartners.length} loja(s) cadastrada(s) · ${partners.filter((p) => p.verificado).length} com cadastro conferido. Gerencie selos cadastrais e acesse propostas comerciais.`
              : `${filteredPartners.length} loja(s) parceira(s) encontrada(s) — consulte o estoque anunciado por cada parceiro e negocie diretamente pelo WhatsApp.`}
          </p>
        </div>
        {isAdminRevendas && (
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/admin/proposta-revendas')}
              className="px-3.5 py-2 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold cursor-pointer"
            >
              Proposta Comercial PDF
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/usuarios')}
              className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 text-slate-800 dark:text-slate-200 text-xs font-extrabold cursor-pointer"
            >
              Gerenciar Usuários
            </button>
          </div>
        )}
      </div>

      {/* Filters Bar */}
      <div className="bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-4 gap-3 shadow-xs dark:shadow-none">
        <div className="relative md:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            aria-label="Buscar revenda por nome ou cidade"
            data-testid="partners-search-input"
            placeholder="Buscar por nome da loja ou cidade..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-9 pr-3 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
          />
        </div>

        <select
          aria-label="Filtrar revendas por UF"
          data-testid="partners-uf-select"
          value={selectedUf}
          onChange={(e) => setSelectedUf(e.target.value)}
          className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
        >
          <option value="todos">Todos os Estados (UF)</option>
          {ALL_BRAZIL_UFS.map(({ uf, name }) => (
            <option key={uf} value={uf}>
              {name} ({uf})
            </option>
          ))}
        </select>

        <div className="flex gap-2">
          <select
            aria-label="Filtrar por tipo de parceiro"
            data-testid="partners-type-select"
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="flex-1 bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
          >
            <option value="todos">Todos os Tipos</option>
            <option value="revenda">Revenda</option>
            <option value="parceiro">Parceiro</option>
            <option value="concessionaria">Concessionária</option>
          </select>

          {(searchTerm || selectedUf !== 'todos' || selectedType !== 'todos') && (
            <button
              type="button"
              onClick={clearFilters}
              aria-label="Limpar filtros de revendas"
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {filteredPartners.length === 0 ? (
        <div className="bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-3xl p-12 text-center space-y-3">
          <Store className="w-10 h-10 text-slate-400 mx-auto" />
          <h2 className="text-base font-black text-slate-900 dark:text-white">Nenhuma loja encontrada</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Ajuste os filtros de cidade, UF ou tipo de parceiro para visualizar as lojas disponíveis.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="px-4 py-2 rounded-xl bg-[#1877f2] text-white text-xs font-extrabold cursor-pointer"
          >
            Limpar Filtros
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 xl:gap-6">
          {filteredPartners.map((rev) => {
            const stockCount = stockCountByPartner.get(rev.id) || 0;
            const whatsappHref = buildWhatsappLink(
              rev.whatsapp || rev.telefone,
              `Olá ${rev.nome}, vi sua loja no portal Caminhões à Venda e gostaria de confirmar informações e disponibilidade dos veículos anunciados.`
            );

            return (
              <article
                key={rev.id}
                data-testid={`partner-card-${rev.id}`}
                className="bg-white dark:bg-[#09132b] rounded-3xl border border-slate-200 dark:border-blue-500/30 shadow-sm dark:shadow-lg overflow-hidden flex flex-col justify-between group hover:border-blue-500 dark:hover:border-[#38bdf8] transition-colors"
              >
                <div>
                  <div className="relative h-36 bg-slate-900 dark:bg-[#040917]">
                    <img
                      src={rev.banner}
                      alt={rev.nome}
                      className="w-full h-full object-cover opacity-90 dark:opacity-80"
                    />
                    <span className="absolute top-3 right-3 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-white/95 dark:bg-[#060f24]/90 border border-slate-200 dark:border-blue-400/40 text-blue-700 dark:text-[#38bdf8]">
                      {PARTNER_TYPE_LABEL[rev.tipo] || rev.tipo}
                    </span>
                    <div className="absolute -bottom-6 left-6 w-16 h-16 rounded-2xl overflow-hidden border-2 border-white shadow-md bg-white p-1">
                      <img src={rev.logo} alt={rev.nome} className="w-full h-full object-contain" />
                    </div>
                  </div>

                  <div className="pt-8 p-6 space-y-3">
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-extrabold text-slate-900 dark:text-white">{rev.nome}</h2>
                      {rev.verificado && (
                        <ShieldCheck
                          aria-label="Cadastro da loja conferido"
                          className="w-4 h-4 text-blue-600 dark:text-[#38bdf8] shrink-0"
                        />
                      )}
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-red-500 dark:text-red-400 shrink-0" />
                      <span>
                        {rev.cidade}/{rev.estado}
                      </span>
                    </p>

                    <div className="flex items-center justify-between gap-2 text-xs pt-1">
                      <div className="flex items-center gap-1 font-bold text-amber-600 dark:text-[#facc15]">
                        <Star className="w-4 h-4 fill-amber-400 text-amber-500 dark:fill-[#facc15] dark:text-[#facc15]" />
                        <span>
                          {rev.nota} ({rev.avaliacoes_count} avaliações)
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-[#4ade80] bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 px-2 py-0.5 rounded-full">
                        <Truck className="w-3 h-3" /> {stockCount} anunciado(s)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-6 pt-0 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {whatsappHref && (
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid={`partner-whatsapp-${rev.id}`}
                      className="bg-[#25d366] hover:bg-[#1fb858] text-slate-950 py-2.5 px-3 rounded-xl text-xs font-extrabold transition shadow flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  )}

                  <button
                    type="button"
                    data-testid={`partner-stock-btn-${rev.id}`}
                    onClick={() => navigate(`/caminhoes?revenda=${rev.id}`)}
                    className={`bg-[#1877f2] hover:bg-[#0f5fc8] text-white py-2.5 px-3 rounded-xl text-xs font-extrabold transition shadow flex items-center justify-center gap-1.5 cursor-pointer ${
                      whatsappHref ? '' : 'sm:col-span-2'
                    }`}
                  >
                    <span>Ver Estoque Anunciado</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>

                  {isAdminRevendas && (
                    <button
                      type="button"
                      onClick={() => togglePartnerVerified(rev.id)}
                      className={`sm:col-span-2 py-2 px-3 rounded-xl text-xs font-extrabold border transition flex items-center justify-center gap-1.5 cursor-pointer ${
                        rev.verificado
                          ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-400/40 text-amber-800 dark:text-amber-300'
                          : 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-400/40 text-emerald-800 dark:text-emerald-300'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>{rev.verificado ? 'Remover Selo Conferido' : 'Conferir Cadastro da Loja'}</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
      <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
        As revendas e lojas listadas são anunciantes independentes, responsáveis pelas informações, preços, documentação e disponibilidade de seus veículos. A negociação ocorre diretamente entre comprador e anunciante.
      </p>
    </div>
  );
};
