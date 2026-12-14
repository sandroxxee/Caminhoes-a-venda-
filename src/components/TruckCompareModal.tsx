import React, { useEffect, useMemo } from 'react';
import {
  X,
  GitCompareArrows,
  ExternalLink,
  Trash2,
  Fuel,
  Gauge,
  Calendar,
  MapPin,
  TrendingDown,
  Award,
} from 'lucide-react';
import type { TruckItem } from '../types';
import { buildTruckComparisonColumns } from '../utils/truckComparison';
import { OptimizedImage } from './OptimizedImage';

interface TruckCompareModalProps {
  trucks: TruckItem[];
  onRemoveTruck: (truckId: string) => void;
  onOpenDetail: (truckId: string) => void;
  onClose: () => void;
}

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});

const numFormatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

export const TruckCompareModal: React.FC<TruckCompareModalProps> = ({
  trucks,
  onRemoveTruck,
  onOpenDetail,
  onClose,
}) => {
  const columns = useMemo(() => buildTruckComparisonColumns(trucks), [trucks]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-modal-title"
      data-testid="truck-compare-modal"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl max-h-[90vh] overflow-y-auto bg-white dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/35 rounded-3xl shadow-2xl p-5 sm:p-6 space-y-5 text-slate-900 dark:text-white"
      >
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-200 dark:border-blue-500/20">
          <div className="space-y-1">
            <h2
              id="compare-modal-title"
              className="text-lg sm:text-xl font-black text-slate-900 dark:text-white flex items-center gap-2"
            >
              <GitCompareArrows className="w-5 h-5 text-blue-600 dark:text-[#38bdf8]" />
              Comparador Lado a Lado ({columns.length}/3)
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Compare preço, diferença FIPE, ano, quilometragem, tração, câmbio, motorização e estimativa de consumo.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar comparador"
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#0b162f] dark:hover:bg-blue-900/40 border border-slate-200 dark:border-blue-500/30 text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {columns.length === 0 ? (
          <div className="py-10 text-center space-y-3">
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
              Nenhum veículo selecionado para comparar.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-[#1877f2] text-white text-xs font-extrabold cursor-pointer"
            >
              Voltar ao Catálogo
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-blue-500/20">
                  <th className="w-44 text-left py-3 px-3 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 align-bottom">
                    Especificação
                  </th>
                  {columns.map(({ truck }) => {
                    const thumb =
                      truck.imagens?.find((i) => i.principal)?.image_url ||
                      truck.imagens?.[0]?.image_url ||
                      '/src/assets/images/truck_actros_white_1794670547112.jpg';
                    return (
                      <th key={truck.id} className="p-2 text-left align-top min-w-[200px]">
                        <div className="bg-slate-50 dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-2.5 space-y-2">
                          <div className="relative h-28 rounded-xl overflow-hidden bg-slate-100 dark:bg-[#040917]">
                            <OptimizedImage
                              src={thumb}
                              alt={truck.titulo}
                              variant="card"
                              fit="contain"
                              ambientBackdrop
                              wrapperClassName="absolute inset-0 w-full h-full bg-slate-100 dark:bg-[#040917]"
                              className="w-full h-full object-contain object-center"
                            />
                            <button
                              type="button"
                              onClick={() => onRemoveTruck(truck.id)}
                              aria-label={`Remover ${truck.titulo} da comparação`}
                              title="Remover da comparação"
                              className="btn-modern-icon absolute top-1.5 right-1.5 z-20 p-1 bg-transparent border-0 shadow-none text-white hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4 drop-shadow-[0_1.5px_4px_rgba(0,0,0,0.9)]" />
                            </button>
                          </div>
                          <div>
                            <div className="text-[10px] font-bold uppercase text-blue-700 dark:text-[#38bdf8]">
                              {truck.marca} · {truck.modelo}
                            </div>
                            <h3 className="text-xs font-black text-slate-900 dark:text-white line-clamp-1 mt-0.5">
                              {truck.titulo}
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenDetail(truck.id);
                            }}
                            className="w-full py-1.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                          >
                            Ver Anúncio <ExternalLink className="w-3 h-3" />
                          </button>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-blue-500/15">
                <tr>
                  <td className="py-2 px-3 font-bold text-slate-700 dark:text-slate-300">Preço Pedido</td>
                  {columns.map((col) => (
                    <td key={col.truck.id} className="py-2 px-3">
                      <div className="text-sm font-black text-slate-950 dark:text-[#fde047] tabular-nums">
                        {col.truck.preco > 0 ? brlFormatter.format(col.truck.preco) : 'Valor a consultar'}
                      </div>
                      {col.isLowestPrice && col.truck.preco > 0 && (
                        <span className="inline-flex items-center gap-1 mt-0.5 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-[#4ade80] border border-emerald-200 dark:border-emerald-400/35">
                          <Award className="w-3 h-3" /> Menor Preço
                        </span>
                      )}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-2 px-3 font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <TrendingDown className="w-3.5 h-3.5 text-emerald-600 dark:text-[#4ade80]" /> Diferença FIPE
                  </td>
                  {columns.map((col) => (
                    <td key={col.truck.id} className="py-2 px-3 tabular-nums">
                      {col.truck.preco_fipe && col.fipeDiffValue !== null && col.fipeDiffPercent !== null ? (
                        <div className="space-y-0.5">
                          <div className="text-slate-600 dark:text-slate-300">
                            FIPE: {brlFormatter.format(col.truck.preco_fipe)}
                          </div>
                          <div
                            className={`font-extrabold ${
                              col.fipeDiffValue >= 0 ? 'text-emerald-700 dark:text-[#4ade80]' : 'text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {col.fipeDiffValue >= 0
                              ? `-${brlFormatter.format(col.fipeDiffValue)} (${col.fipeDiffPercent}% abaixo)`
                              : `+${brlFormatter.format(Math.abs(col.fipeDiffValue))} acima`}
                          </div>
                          {col.isBestFipeDiscount && (
                            <span className="inline-block text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-[#4ade80] border border-emerald-200 dark:border-emerald-400/35">
                              Melhor Desconto FIPE
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">FIPE não informada</span>
                      )}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-2 px-3 font-bold text-slate-700 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-[#38bdf8]" /> Ano Fab / Mod
                    </span>
                  </td>
                  {columns.map((col) => (
                    <td key={col.truck.id} className="py-2 px-3 font-bold text-slate-900 dark:text-white tabular-nums">
                      {col.truck.ano_fabricacao}/{col.truck.ano_modelo}
                      {col.isNewestYear && (
                        <span className="ml-2 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-500/20 text-blue-700 dark:text-[#38bdf8] border border-blue-200 dark:border-blue-400/35">
                          Mais Novo
                        </span>
                      )}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-2 px-3 font-bold text-slate-700 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Gauge className="w-3.5 h-3.5 text-blue-600 dark:text-[#38bdf8]" /> Quilometragem
                    </span>
                  </td>
                  {columns.map((col) => (
                    <td key={col.truck.id} className="py-2 px-3 font-bold text-slate-900 dark:text-white tabular-nums">
                      {col.truck.perfil === 'pecas'
                        ? 'Não se aplica'
                        : `${numFormatter.format(col.truck.quilometragem)} km`}
                      {col.isLowestKm && (
                        <span className="ml-2 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-[#4ade80] border border-emerald-200 dark:border-emerald-400/35">
                          Menor KM
                        </span>
                      )}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-2 px-3 font-bold text-slate-700 dark:text-slate-300">Tração</td>
                  {columns.map((col) => (
                    <td key={col.truck.id} className="py-2 px-3 font-semibold text-slate-800 dark:text-slate-100">
                      {col.truck.tracao || 'Não informada'}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-2 px-3 font-bold text-slate-700 dark:text-slate-300">Câmbio</td>
                  {columns.map((col) => (
                    <td key={col.truck.id} className="py-2 px-3 font-semibold text-slate-800 dark:text-slate-100">
                      {col.truck.cambio || 'Não informado'}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-2 px-3 font-bold text-slate-700 dark:text-slate-300">Motor / Potência</td>
                  {columns.map((col) => (
                    <td key={col.truck.id} className="py-2 px-3 font-semibold text-slate-800 dark:text-slate-100">
                      {col.truck.motor || 'Não informado'}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-2 px-3 font-bold text-slate-700 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Fuel className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" /> Consumo Estimado
                    </span>
                  </td>
                  {columns.map((col) => (
                    <td key={col.truck.id} className="py-2 px-3">
                      <div className="font-bold text-slate-800 dark:text-slate-100">{col.consumption.label}</div>
                      {col.isBestConsumption && (
                        <span className="inline-block mt-0.5 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-[#4ade80] border border-emerald-200 dark:border-emerald-400/35">
                          Mais Econômico
                        </span>
                      )}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-2 px-3 font-bold text-slate-700 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-red-500 dark:text-red-400" /> Localização
                    </span>
                  </td>
                  {columns.map((col) => (
                    <td key={col.truck.id} className="py-2 px-3 font-semibold text-slate-700 dark:text-slate-200">
                      {col.truck.cidade}/{col.truck.estado}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
