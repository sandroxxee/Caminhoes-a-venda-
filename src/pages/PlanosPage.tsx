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

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export const PlanosPage: React.FC = () => {
  const { planos, activatePlanForCurrentUser, navigate, showToast, currentUser, userRole } = useApp();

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
      showToast(`Plano "${plano.nome}" selecionado! Você já pode publicar gratuitamente.`, 'success');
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
    <div className="site-container py-8 sm:py-10 space-y-8">
      <div className="text-center max-w-2xl mx-auto space-y-4">
        <div>
          <span className="bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-400/35 text-blue-700 dark:text-[#38bdf8] text-[11px] font-black px-3 py-1 rounded-full uppercase">
            Planos e Vantagens
          </span>
        </div>

        <h1 className="text-2xl sm:text-4xl font-black text-slate-900 dark:text-white">
          Escolha o Plano Ideal para seu Negócio
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
          Destaque seus anúncios, venda mais rápido e compare as opções para anúncios individuais e pátios de revendas.
        </p>

        {userRole === 'admin' && (
          <div className="pt-1">
            <button
              type="button"
              data-testid="planos-goto-proposal-pdf-btn"
              onClick={() => navigate('/admin/proposta-revendas')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#040a18] hover:bg-[#0b162f] text-white border border-blue-500/40 text-xs font-extrabold shadow-sm cursor-pointer transition"
            >
              <FileText className="w-4 h-4 text-[#38bdf8]" />
              <span>Abrir Gerador de Proposta Comercial &amp; Planos em PDF para Revendas</span>
            </button>
          </div>
        )}

        {/* Mensal / Anual Toggle */}
        <div
          role="group"
          aria-label="Ciclo de cobrança"
          className="inline-flex items-center p-1.5 rounded-2xl bg-slate-100 dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/35 shadow-sm"
        >
          <button
            type="button"
            data-testid="planos-cycle-mensal"
            onClick={() => setBillingCycle('mensal')}
            aria-pressed={billingCycle === 'mensal'}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              billingCycle === 'mensal'
                ? 'bg-[#1877f2] text-white shadow'
                : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Mensal
          </button>
          <button
            type="button"
            data-testid="planos-cycle-anual"
            onClick={() => setBillingCycle('anual')}
            aria-pressed={billingCycle === 'anual'}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 cursor-pointer ${
              billingCycle === 'anual'
                ? 'bg-[#25d366] text-slate-950 shadow'
                : 'text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span>Anual</span>
            <span className="px-1.5 py-0.5 rounded-md bg-slate-950/15 dark:bg-slate-950/20 text-[10px] font-black">
              20% OFF
            </span>
          </button>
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
              className={`bg-white dark:bg-[#09132b] rounded-3xl p-7 border shadow-sm dark:shadow-lg flex flex-col justify-between relative ${
                idx === 1
                  ? 'border-blue-600 dark:border-[#38bdf8] ring-2 ring-blue-500/20 dark:ring-[#38bdf8]/30 shadow-xl dark:shadow-2xl'
                  : 'border-slate-200 dark:border-blue-500/30'
              }`}
            >
              {idx === 1 && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[#1877f2] text-white text-[10px] font-black px-4 py-1 rounded-full uppercase shadow">
                  Mais Popular
                </span>
              )}

              <div className="space-y-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">{plano.nome}</h2>
                    {isConfirmed && (
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-[#4ade80] border border-emerald-200 dark:border-emerald-500/35">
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

              <div className="pt-7">
                <button
                  type="button"
                  data-testid={`plan-select-btn-${plano.id}`}
                  onClick={() => handleSelectPlan(plano)}
                  className={`w-full py-3.5 rounded-2xl text-xs font-extrabold transition shadow flex items-center justify-center gap-1.5 cursor-pointer ${
                    idx === 1
                      ? 'bg-[#1877f2] hover:bg-[#0f5fc8] text-white'
                      : 'bg-slate-900 hover:bg-slate-800 dark:bg-[#0b1836] dark:hover:bg-[#132a5c] border border-slate-800 dark:border-blue-500/35 text-white'
                  }`}
                >
                  {plano.preco > 0 && <QrCode className="w-4 h-4 text-[#4ade80]" />}
                  <span>
                    {plano.preco === 0
                      ? 'Começar Grátis'
                      : isConfirmed
                        ? 'Plano Ativo (Renovar PIX)'
                        : 'Assinar Agora via PIX'}
                  </span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
      )}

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
                  className="px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-[#0b1836] dark:hover:bg-[#132a5c] border border-blue-200 dark:border-blue-500/35 text-xs font-bold text-blue-700 dark:text-[#38bdf8] flex items-center gap-1 cursor-pointer shrink-0"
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
                className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Fechar
              </button>
              {isSimulatedCheckoutAllowed ? (
                <button
                  type="button"
                  data-testid="pix-confirm-simulated-btn"
                  onClick={handleSimulatePayment}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-[#25d366] hover:bg-[#1fb858] text-slate-950 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer shadow"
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
                  className="flex-1 py-2.5 px-4 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer shadow"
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
