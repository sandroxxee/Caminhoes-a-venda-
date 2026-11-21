import React from 'react';
import { useApp } from '../context/AppContext';
import { Store, MapPin, Phone, Star, ShieldCheck, ArrowLeft, ExternalLink } from 'lucide-react';

export const PartnerDirectoryPage: React.FC = () => {
  const { partners, navigate } = useApp();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="flex justify-between items-center bg-white dark:bg-slate-800 p-6 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-700">
        <div>
          <button onClick={() => navigate('/')} className="text-xs font-bold text-[#1877f2] flex items-center gap-1 mb-1">
            <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Início
          </button>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Store className="w-6 h-6 text-[#1877f2]" /> Revendas e Lojas Parceiras
          </h1>
          <p className="text-xs text-slate-500">Concessionárias e revendas verificadas em todo o Brasil</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {partners.map(rev => (
          <div key={rev.id} className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden flex flex-col justify-between group">
            <div>
              <div className="relative h-36 bg-slate-900">
                <img src={rev.banner} alt="" className="w-full h-full object-cover opacity-80" />
                <div className="absolute -bottom-6 left-6 w-16 h-16 rounded-2xl overflow-hidden border-2 border-white shadow-md bg-white">
                  <img src={rev.logo} alt="" className="w-full h-full object-cover" />
                </div>
              </div>

              <div className="pt-8 p-6 space-y-3">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">{rev.nome}</h3>
                  {rev.verificado && <ShieldCheck className="w-4 h-4 text-[#1877f2]" />}
                </div>

                <p className="text-xs text-slate-500 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-red-500" /> {rev.cidade}/{rev.estado}
                </p>

                <div className="flex items-center gap-1 text-xs font-bold text-amber-500">
                  <Star className="w-4 h-4 fill-amber-500" /> {rev.nota} ({rev.avaliacoes_count} avaliações)
                </div>
              </div>
            </div>

            <div className="p-6 pt-0">
              <button
                onClick={() => navigate(`/caminhoes`)}
                className="w-full bg-[#1877f2] hover:bg-[#0f5fc8] text-white py-2.5 rounded-xl text-xs font-bold transition shadow flex items-center justify-center gap-1.5"
              >
                <span>Ver Estoque da Loja</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
