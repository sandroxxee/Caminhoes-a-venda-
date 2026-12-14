import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import { useApp } from '../context/AppContext';
import {
  CheckCircle2,
  ArrowLeft,
  QrCode,
  Copy,
  Check,
  X,
  Sparkles,
  ShieldCheck,
  FileText,
} from 'lucide-react';
import type { PlanItem } from '../types';
import {
  buildPixCopiaEColaPayload,
  calculatePlanPricing,
  type BillingCycle,
} from '../utils/pixCheckout';
import { resolvePlanosAuthCopy } from '../utils/siteCopy';
import { CommercialValueShowcase } from '../components/CommercialValueShowcase';

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export const PlanosPage: React.FC = () => {
  const { planos, activatePlanForCurrentUser, navigate, prefetch, showToast, currentUser, userRole, permissions } = useApp();

  const planosCopy = resolvePlanosAuthCopy({
    isAuthenticated: permissions.isAuthenticated,
    canPublishListings: permissions.canPublishListings,
    canAccessAdmin: permissions.canAccessAdmin,
  });

  const [billingCycle, setBillingCycle] = useState<BillingCycle>('mensal');
  const [checkoutPlan, setCheckoutPlan] = useState<PlanItem | null>(null);
  const [pixPayload, setPixPayload] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedPix, setCopiedPix] = useState(false);
  const [confirmedPlanId, setConfirmedPlanId] = useState<string | null>(null);

  useEffect(() => {
    if (!checkoutPlan || checkoutPlan.preco <= 0) {
      setPixPayload('');
      setQrDataUrl('');
      return;
    }

    const pricing = calculatePlanPricing(checkoutPlan.preco, billingCycle);
    const txId = `CAV${checkoutPlan.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10)}${Date.now()
      .toString()
      .slice(-5)}`;
    const payload = buildPixCopiaEColaPayload({
      txId,
      amount: pricing.totalPayable,
      description: `${checkoutPlan.nome} (${billingCycle})`,
    });

    setPixPayload(payload);
    setCopiedPix(false);

    let cancelled = false;
    QRCode.toDataURL(payload, {
      width: 240,
      margin: 2,
      color: { dark: '#030816', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [checkoutPlan, billingCycle]);

  const handleSelectPlan = (plano: PlanItem) => {
    if (plano.preco === 0) {
      setConfirmedPlanId(plano.id);
      if (planosCopy.freePlanRoute) {
        navigate(planosCopy.freePlanRoute);
      } else {
        showToast(`Plano "${plano.nome}" selecionado.`, 'success');
      }
      return;
    }
    setCheckoutPlan(plano);
  };

  const handleCopyPix = async () => {
    if (!pixPayload) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(pixPayload);
      }
      setCopiedPix(true);
      showToast('Código PIX Copia-e-Cola copiado!', 'success');
    } catch {
      showToast('Selecione e copie o código PIX manualmente abaixo.', 'info');
    }
  };

  const isSimulatedCheckoutAllowed = Boolean(import.meta.env.DEV);

  const handleSimulatePayment = () => {
    if (!checkoutPlan || !isSimulatedCheckoutAllowed) return;
    setConfirmedPlanId(checkoutPlan.id);
    if (checkoutPlan.destaque_automatico) {
      activatePlanForCurrentUser(checkoutPlan);
    }
    showToast(
      checkoutPlan.destaque_automatico
        ? `[DEV] Plano "${checkoutPlan.nome}" (${billingCycle}) ativado localmente para testes.`
        : `[DEV] Pagamento PIX simulado para teste local do plano "${checkoutPlan.nome}" (${billingCycle}).`,
      'success'
    );
    setCheckoutPlan(null);
  };

  const activeCheckoutPricing = checkoutPlan
    ? calculatePlanPricing(checkoutPlan.preco, billingCycle)
    : null;

  return (
    <div className="site-container py-6 sm:py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-blue-900/60">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
            {planosCopy.heading}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            {planosCopy.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {userRole === 'admin' && (
            <button
              type="button"
              data-testid="planos-goto-proposal-pdf-btn"
              onClick={() => navigate('/admin/proposta-revendas')}
              className="btn-ui btn-ui-secondary btn-ui-sm"
            >
              <FileText className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8]" />
              <span>Proposta Comercial PDF</span>
            </button>
          )}

          {/* Mensal / Anual Toggle */}
          <div
            role="group"
            aria-label="Ciclo de cobrança"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/35"
          >
            <button
              type="button"
              data-testid="planos-cycle-mensal"
              onClick={() => setBillingCycle('mensal')}
              aria-pressed={billingCycle === 'mensal'}
              className={`btn-ui btn-ui-sm ${
                billingCycle === 'mensal' ? 'btn-ui-primary' : 'bg-transparent border-transparent text-slate-700 dark:text-slate-300'
              }`}
            >
              Mensal
            </button>
            <button
              type="button"
              data-testid="planos-cycle-anual"
              onClick={() => setBillingCycle('anual')}
              aria-pressed={billingCycle === 'anual'}
              className={`btn-ui btn-ui-sm ${
                billingCycle === 'anual' ? 'btn-ui-success' : 'bg-transparent border-transparent text-slate-700 dark:text-slate-300'
              }`}
            >
              <span>Anual (-20%)</span>
            </button>
          </div>
        </div>
      </div>

      {planos.filter((p) => p.ativo).length === 0 ? (
        <div className="max-w-xl mx-auto bg-white dark:bg-[#09132b] rounded-3xl p-8 border border-slate-200 dark:border-blue-500/30 text-center space-y-3">
          <p className="text-sm font-extrabold text-slate-900 dark:text-white">
            Nenhum plano público ativo no momento.
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Entre em contato com nossa equipe comercial ou reative os planos no painel administrativo.
          </p>
          {userRole === 'admin' && (
            <button
              type="button"
              onClick={() => navigate('/admin/planos')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold cursor-pointer transition"
            >
              Gerenciar Planos no Admin
            </button>
          )}
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-7 max-w-6xl mx-auto">
        {planos.filter((p) => p.ativo).map((plano, idx) => {
          const pricing = calculatePlanPricing(plano.preco, billingCycle);
          const isConfirmed = confirmedPlanId === plano.id;
          return (
            <div
              key={plano.id}
              data-testid={`plan-card-${plano.id}`}
              className={`bg-white dark:bg-[#09132b] rounded-2xl p-6 border shadow-sm flex flex-col justify-between ${
                idx === 1
                  ? 'border-[#1877f2] dark:border-[#38bdf8]'
                  : 'border-slate-200 dark:border-blue-500/30'
              }`}
            >
              <div className="space-y-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">{plano.nome}</h2>
                    {isConfirmed && (
                      <span className="text-[11px] font-bold text-emerald-700 dark:text-[#4ade80]">
                        Ativo
                      </span>
                    )}
                  </div>

                  <div className="mt-3">
                    {plano.preco === 0 ? (
                      <div className="text-3xl font-black text-emerald-700 dark:text-[#4ade80]">Gratuito</div>
                    ) : (
                      <>
                        {billingCycle === 'anual' && (
                          <div className="text-xs text-slate-500 dark:text-slate-400 line-through tabular-nums">
                            {brlFormatter.format(pricing.monthlyBasePrice)}/mês
                          </div>
                        )}
                        <div className="text-3xl font-black text-slate-950 dark:text-[#fde047] tabular-nums">
                          {brlFormatter.format(pricing.effectiveMonthlyPrice)}{' '}
                          <span className="text-xs font-semibold text-slate-500 dark:text-slate-300">/ mês</span>
                        </div>
                        {billingCycle === 'anual' && (
                          <div className="text-[11px] font-bold text-emerald-700 dark:text-[#4ade80] mt-1 tabular-nums">
                            Total anual {brlFormatter.format(pricing.totalPayable)} (economia de{' '}
                            {brlFormatter.format(pricing.annualSavings)})
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>

                <ul className="space-y-2.5 text-xs text-slate-700 dark:text-slate-200">
                  {plano.recursos.map((rec, rIdx) => (
                    <li key={rIdx} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-[#4ade80] shrink-0 mt-0.5" />
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-6">
                <button
                  type="button"
                  data-testid={`plan-select-btn-${plano.id}`}
                  onClick={() => handleSelectPlan(plano)}
                  className={`btn-ui btn-ui-lg w-full ${
                    plano.preco === 0 ? 'btn-ui-secondary' : 'btn-ui-primary'
                  }`}
                >
                  {plano.preco > 0 && <QrCode className="w-4 h-4" />}
                  <span>
                    {plano.preco === 0
                      ? planosCopy.freePlanCtaLabel
                      : isConfirmed
                        ? planosCopy.activePlanCtaLabel
                        : planosCopy.paidPlanCtaLabel}
                  </span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
      )}

      <CommercialValueShowcase
        variant="full"
        monthlyReferencePrice={
          planos.find((p) => p.ativo && p.preco > 0 && p.limite_anuncios >= 20)?.preco ??
          planos.find((p) => p.ativo && p.preco > 0)?.preco ??
          399.9
        }
        onNavigate={navigate}
        onPrefetch={prefetch}
      />

      {/* Simulated PIX QR Code Checkout Modal */}
      {checkoutPlan && activeCheckoutPricing && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setCheckoutPlan(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="pix-checkout-title"
          data-testid="pix-checkout-modal"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/40 rounded-3xl shadow-2xl p-6 space-y-5 text-slate-900 dark:text-white"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-blue-500/20">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-[#4ade80] flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />{' '}
                  {isSimulatedCheckoutAllowed ? 'Checkout PIX (Modo Teste Local)' : 'Pagamento PIX (EMV BR Code)'}
                </div>
                <h2 id="pix-checkout-title" className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                  {checkoutPlan.nome}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Ciclo {billingCycle === 'anual' ? 'Anual (20% OFF)' : 'Mensal'}
                  {currentUser ? ` · ${currentUser.email}` : ''}
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar checkout PIX"
                onClick={() => setCheckoutPlan(null)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-4 flex items-center justify-between">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-bold">Total a Pagar</div>
                <div className="text-2xl font-black text-slate-950 dark:text-[#fde047] tabular-nums">
                  {brlFormatter.format(activeCheckoutPricing.totalPayable)}
                </div>
              </div>
              {activeCheckoutPricing.annualSavings > 0 && (
                <span className="px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-200 dark:border-emerald-500/35 text-[11px] font-extrabold text-emerald-700 dark:text-[#4ade80]">
                  Economia {brlFormatter.format(activeCheckoutPricing.annualSavings)}
                </span>
              )}
            </div>

            {/* Real QR Code rendered via qrcode library */}
            <div className="flex flex-col items-center gap-2.5 bg-slate-50 dark:bg-white border border-slate-200 dark:border-transparent rounded-2xl p-4">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR Code PIX do plano ${checkoutPlan.nome}`}
                  data-testid="pix-qr-image"
                  className="w-48 h-48 object-contain"
                />
              ) : (
                <div className="w-48 h-48 flex items-center justify-center text-xs text-slate-500">
                  Gerando QR Code PIX...
                </div>
              )}
              <span className="text-[11px] font-bold text-slate-700 text-center">
                Escaneie com o app do seu banco ou copie o código PIX abaixo
              </span>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pix-copia-cola" className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                PIX Copia e Cola (BR Code EMV)
              </label>
              <div className="flex gap-2">
                <input
                  id="pix-copia-cola"
                  data-testid="pix-copia-cola-input"
                  type="text"
                  readOnly
                  value={pixPayload}
                  className="flex-1 bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-[11px] font-mono text-slate-800 dark:text-slate-200"
                />
                <button
                  type="button"
                  data-testid="pix-copy-btn"
                  onClick={handleCopyPix}
                  className="btn-ui btn-ui-secondary btn-ui-sm shrink-0"
                >
                  {copiedPix ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedPix ? 'Copiado' : 'Copiar'}</span>
                </button>
              </div>
            </div>

            {!isSimulatedCheckoutAllowed && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-400/35 p-3 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
                <strong>Confirmação bancária automática pendente:</strong> o payload PIX acima é gerado para referência, mas a ativação automática após pagamento depende da integração de webhook bancário (PSP). Após o pagamento, envie o comprovante em <strong>Fale Conosco</strong> para liberação do plano.
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setCheckoutPlan(null)}
                className="btn-ui btn-ui-secondary flex-1"
              >
                Fechar
              </button>
              {isSimulatedCheckoutAllowed ? (
                <button
                  type="button"
                  data-testid="pix-confirm-simulated-btn"
                  onClick={handleSimulatePayment}
                  className="btn-ui btn-ui-success flex-1"
                >
                  <ShieldCheck className="w-4 h-4" /> [DEV] Simular Pagamento
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setCheckoutPlan(null);
                    navigate('/institucional/contato');
                  }}
                  className="btn-ui btn-ui-primary flex-1"
                >
                  <ShieldCheck className="w-4 h-4" /> Enviar Comprovante
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
