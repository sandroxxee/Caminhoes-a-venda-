import React, { useMemo, useState } from 'react';
import { ArrowRight, Calculator, Store } from 'lucide-react';
import {
  BRAZIL_HEAVY_MARKET_INDICATORS,
  PLATFORM_COMMERCIAL_PILLARS,
  calculateCommercialRoi,
} from '../utils/commercialValueData';

export interface CommercialValueShowcaseProps {
  variant?: 'full' | 'compact';
  monthlyReferencePrice?: number;
  onNavigate: (route: string) => void;
  onPrefetch?: (route: string) => void;
  primaryCtaLabel?: string;
  primaryCtaRoute?: string;
}

const brlCompact = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});

const brlExact = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export const CommercialValueShowcase: React.FC<CommercialValueShowcaseProps> = ({
  variant = 'full',
  monthlyReferencePrice = 399.9,
  onNavigate,
  onPrefetch,
  primaryCtaLabel = 'Ver Planos para Revendas',
  primaryCtaRoute = '/planos',
}) => {
  const [averageTruckPrice, setAverageTruckPrice] = useState<number>(380_000);
  const [marginPercent, setMarginPercent] = useState<number>(5);

  const roi = useMemo(
    () =>
      calculateCommercialRoi({
        averageTruckPrice,
        marginPercent,
        monthlyPlanCost: monthlyReferencePrice,
      }),
    [averageTruckPrice, marginPercent, monthlyReferencePrice]
  );

  const handleLink = (route: string) => {
    onNavigate(route);
  };

  if (variant === 'compact') {
    return (
      <section
        aria-labelledby="home-commercial-value-heading"
        data-testid="commercial-value-compact"
        className="site-container pt-10 cv-auto"
      >
        <div className="border-t border-slate-200 dark:border-blue-900/50 pt-8 space-y-7">
          {/* Narrative + Primary Action */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
            <div className="lg:col-span-8 space-y-2.5">
              <p className="text-xs font-semibold text-[#1d4ed8] dark:text-[#38bdf8]">
                Fez uma vez, está feito · Do pátio ao fechamento
              </p>
              <h2
                id="home-commercial-value-heading"
                className="font-display text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight leading-tight max-w-3xl [text-wrap:balance]"
              >
                Anunciar é o básico. Aqui um único cadastro prepara fotos com IA, divulgação em 23 canais e os documentos da venda.
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                Desenvolvido a partir da rotina real de quem compra, negocia e vende pesados no Brasil: Laboratório IA de fotos e artes, Vitrine Exclusiva da Revenda, Calculadora de Frete com pedágio real, Ficha Técnica PDF sem vazar cliente e geradores de recibos e contratos.
              </p>
            </div>
            <div className="lg:col-span-4 flex flex-wrap lg:justify-end items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleLink(primaryCtaRoute)}
                onPointerEnter={() => onPrefetch?.(primaryCtaRoute)}
                className="btn-ui btn-ui-primary whitespace-nowrap shrink-0"
              >
                <span>{primaryCtaLabel}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => handleLink('/frete')}
                onPointerEnter={() => onPrefetch?.('/frete')}
                className="btn-ui btn-ui-secondary whitespace-nowrap shrink-0"
              >
                <Calculator className="w-4 h-4 text-[#1d4ed8] dark:text-[#38bdf8] shrink-0" />
                <span>Calculadora de Frete</span>
              </button>
            </div>
          </div>

          {/* 4-Column Verified Public Market Proof Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-blue-500/25 rounded-2xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-blue-500/20 bg-slate-50/70 dark:bg-[#09132b]">
            {BRAZIL_HEAVY_MARKET_INDICATORS.map((item) => (
              <div key={item.id} className="p-4 sm:p-5 space-y-1">
                <div className="font-display text-2xl sm:text-[26px] font-black text-slate-950 dark:text-white tabular-nums tracking-tight">
                  {item.value}
                </div>
                <div className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-snug">
                  {item.label}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {item.detail} · <span className="font-semibold">{item.source}</span>
                </div>
              </div>
            ))}
          </div>

          {/* 3-Item Quick Workflow Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {PLATFORM_COMMERCIAL_PILLARS.slice(0, 3).map((pillar) => (
              <div
                key={pillar.id}
                className="p-5 rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#09132b] flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[#1d4ed8] dark:text-[#38bdf8] tabular-nums">
                    {pillar.index}
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white leading-snug">
                    {pillar.title}
                  </h3>
                  <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    {pillar.summary}
                  </p>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => handleLink(pillar.route)}
                    onPointerEnter={() => onPrefetch?.(pillar.route)}
                    className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#1d4ed8] dark:text-[#38bdf8] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    <span>{pillar.actionLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="plans-commercial-value-heading"
      data-testid="commercial-value-full"
      className="pt-10 space-y-10 border-t border-slate-200 dark:border-blue-900/60"
    >
      {/* 1. Founder Value Proposition */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
        <div className="lg:col-span-8 space-y-2.5">
          <p className="text-xs font-semibold text-[#1d4ed8] dark:text-[#38bdf8]">
            Por que o Caminhões à Venda entrega mais retorno que um classificado comum
          </p>
          <h2
            id="plans-commercial-value-heading"
            className="font-display text-2xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight leading-tight [text-wrap:balance]"
          >
            Você cadastra o caminhão uma vez e resolve o dia inteiro da venda.
          </h2>
          <p className="text-sm sm:text-[15px] text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
            Anunciar é o básico. A diferença desta plataforma é juntar a lida real de vendas de pesados — preparação de fotos com IA, vitrine dedicada da revenda, distribuição em 23 canais, Ficha Técnica PDF sem vazar cliente, calculadora de frete com pedágio real e geradores de documentos do pátio ao banco.
          </p>
        </div>

        <div className="lg:col-span-4 flex flex-wrap lg:justify-end gap-2.5">
          <button
            type="button"
            onClick={() => handleLink('/parcerias/revendas')}
            onPointerEnter={() => onPrefetch?.('/parcerias/revendas')}
            className="btn-ui btn-ui-secondary whitespace-nowrap shrink-0"
          >
            <Store className="w-4 h-4 text-[#1d4ed8] dark:text-[#38bdf8] shrink-0" />
            <span>Ver Revendas Parceiras</span>
          </button>
          <button
            type="button"
            onClick={() => handleLink('/anunciar')}
            onPointerEnter={() => onPrefetch?.('/anunciar')}
            className="btn-ui btn-ui-primary whitespace-nowrap shrink-0"
          >
            <span>Publicar Agora</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </div>

      {/* 2. Verified Public Market Proof (FENABRAVE / CNT / ANTT) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            A dimensão do mercado de pesados no Brasil
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Fontes públicas consolidadas: FENABRAVE · FENAUTO · CNT · ANTT (RNTRC)
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-blue-500/25 rounded-2xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-blue-500/20 bg-slate-50/75 dark:bg-[#09132b]">
          {BRAZIL_HEAVY_MARKET_INDICATORS.map((item) => (
            <div key={item.id} className="p-5 space-y-1.5">
              <div className="font-display text-2xl sm:text-3xl font-black text-slate-950 dark:text-white tabular-nums tracking-tight">
                {item.value}
              </div>
              <div className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-snug">
                {item.label}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {item.detail}
              </div>
              <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 pt-0.5">
                Fonte: {item.source}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Asymmetric Capabilities Grid (01. to 06.) */}
      <div className="space-y-4">
        <div className="space-y-1">
          <h3 className="font-display text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            Tudo o que já está operacional na plataforma
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            Cada etapa substitui ferramentas pagas separadas e economiza horas de operação da revenda ou do vendedor autônomo.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-6 gap-5">
          {PLATFORM_COMMERCIAL_PILLARS.map((pillar) => (
            <article
              key={pillar.id}
              data-testid={`commercial-pillar-${pillar.id}`}
              className={`rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#09132b] p-6 flex flex-col justify-between gap-5 ${
                pillar.featured ? 'lg:col-span-3' : 'lg:col-span-2'
              }`}
            >
              <div className="space-y-3">
                <div className="text-xs font-bold text-[#1d4ed8] dark:text-[#38bdf8] tabular-nums">
                  {pillar.index}
                </div>
                <h4 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white leading-snug">
                  {pillar.title}
                </h4>
                <p className="text-xs sm:text-[13.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {pillar.summary}
                </p>
                <ul className="space-y-1.5 pt-1 border-t border-slate-100 dark:border-blue-900/40 text-xs text-slate-700 dark:text-slate-200">
                  {pillar.deliverables.map((line, idx) => (
                    <li key={idx} className="leading-relaxed">
                      · {line}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => handleLink(pillar.route)}
                  onPointerEnter={() => onPrefetch?.(pillar.route)}
                  className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#1d4ed8] dark:text-[#38bdf8] hover:underline cursor-pointer whitespace-nowrap"
                >
                  <span>{pillar.actionLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>

      {/* 4. Transparent Single-Sale ROI Simulator */}
      <div
        data-testid="commercial-roi-calculator"
        className="rounded-2xl border border-slate-200 dark:border-blue-500/30 bg-slate-50 dark:bg-[#09132b] p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
      >
        <div className="lg:col-span-6 space-y-5">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#1d4ed8] dark:text-[#38bdf8]">
              Conta simples de balcão
            </p>
            <h3 className="font-display text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight [text-wrap:balance]">
              Veja quanto 1 único caminhão vendido paga da assinatura
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Ajuste o ticket médio do seu pátio e sua margem estimada por venda. O cálculo compara com a mensalidade de referência ({brlExact.format(roi.monthlyPlanCost)}/mês).
            </p>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                <label htmlFor="roi-truck-price">Ticket médio do caminhão</label>
                <span className="font-mono tabular-nums text-[#1d4ed8] dark:text-[#38bdf8]">
                  {brlCompact.format(averageTruckPrice)}
                </span>
              </div>
              <input
                id="roi-truck-price"
                type="range"
                min={120_000}
                max={900_000}
                step={20_000}
                value={averageTruckPrice}
                onChange={(e) => setAverageTruckPrice(Number(e.target.value))}
                className="w-full accent-[#1877f2] cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                <label htmlFor="roi-margin-pct">Margem ou comissão estimada por venda</label>
                <span className="font-mono tabular-nums text-[#1d4ed8] dark:text-[#38bdf8]">
                  {marginPercent}% ({brlCompact.format(roi.estimatedMarginPerTruck)})
                </span>
              </div>
              <input
                id="roi-margin-pct"
                type="range"
                min={2}
                max={12}
                step={1}
                value={marginPercent}
                onChange={(e) => setMarginPercent(Number(e.target.value))}
                className="w-full accent-[#1877f2] cursor-pointer"
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#060f24] p-5 space-y-1">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Retorno de 1 única venda
            </div>
            <div className="font-display text-3xl font-black text-emerald-700 dark:text-[#4ade80] tabular-nums">
              {roi.yearsPaidBySingleSale.toLocaleString('pt-BR')} anos
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              de assinatura pagos com a margem estimada de um único negócio fechado.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#060f24] p-5 space-y-1">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Peso mensal sobre 1 caminhão
            </div>
            <div className="font-display text-3xl font-black text-slate-950 dark:text-[#fde047] tabular-nums">
              {roi.planShareOfTicketPercent.toLocaleString('pt-BR')}%
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              do valor de um único veículo do estoque ({brlExact.format(roi.monthlyPlanCost)}/mês).
            </p>
          </div>

          <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-blue-500/20">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Simulação ilustrativa baseada nos valores escolhidos acima. Integrações externas opcionais (OAuth/WhatsApp Cloud/Resend) operam conforme credenciais ativas ou em modo manual assistido.
            </p>
            <button
              type="button"
              onClick={() => handleLink('/institucional/contato')}
              className="btn-ui btn-ui-secondary btn-ui-sm whitespace-nowrap shrink-0"
            >
              <span>Falar com o Comercial</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
