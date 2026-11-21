import React from 'react';
import { useApp } from '../context/AppContext';
import { CheckCircle2, CreditCard, ArrowLeft, ShieldCheck } from 'lucide-react';

export const PlanosPage: React.FC = () => {
  const { planos, navigate, showToast } = useApp();

  const formatPrice = (val: number) => {
    if (val === 0) return 'Gratuito';
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);
  };

  const handleAssinar = (nome: string) => {
    showToast(`Redirecionando para pagamento seguro via PIX/Stripe do plano ${nome}...`, 'success');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <button onClick={() => navigate('/')} className="text-xs font-bold text-[#1877f2] flex items-center gap-1 mx-auto mb-2">
          <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Início
        </button>
        <span className="bg-blue-50 dark:bg-blue-950 text-[#1877f2] text-xs font-black px-3 py-1 rounded-full uppercase">Planos e Vantagens</span>
        <h1 className="text-2xl sm:text-4xl font-black text-slate-900 dark:text-white">Escolha o Plano Ideal para seu Negócio</h1>
        <p className="text-xs sm:text-sm text-slate-500">Destaque seus anúncios, venda mais rápido e tenha uma vitrine exclusiva para sua revenda.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-5xl mx-auto">
        {planos.map((plano, idx) => (
          <div
            key={plano.id}
            className={`bg-white dark:bg-slate-800 rounded-3xl p-8 border shadow-sm flex flex-col justify-between relative ${
              idx === 1 ? 'border-[#1877f2] ring-2 ring-[#1877f2]/20 shadow-xl' : 'border-slate-200 dark:border-slate-700'
            }`}
          >
            {idx === 1 && (
              <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[#1877f2] text-white text-[10px] font-black px-4 py-1 rounded-full uppercase shadow">
                Mais Popular
              </span>
            )}

            <div className="space-y-6">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">{plano.nome}</h3>
                <div className="text-3xl font-black text-[#1877f2] mt-2">{formatPrice(plano.preco)} <span className="text-xs font-medium text-slate-400">/ mês</span></div>
              </div>

              <ul className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
                {plano.recursos.map((rec, rIdx) => (
                  <li key={rIdx} className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>{rec}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-8">
              <button
                onClick={() => handleAssinar(plano.nome)}
                className={`w-full py-3.5 rounded-2xl text-xs font-bold transition shadow ${
                  idx === 1 ? 'bg-[#1877f2] hover:bg-[#0f5fc8] text-white' : 'bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-slate-800 dark:text-white'
                }`}
              >
                {plano.preco === 0 ? 'Começar Grátis' : 'Assinar Agora'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
