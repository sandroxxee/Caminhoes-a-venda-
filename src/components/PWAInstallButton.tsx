import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'mobile';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    if (variant === 'mobile') {
      return (
        <button
          type="button"
          data-testid="pwa-install-btn-mobile"
          onClick={() => void install()}
          className="col-span-2 flex items-center justify-center gap-2 p-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold cursor-pointer transition-colors shadow-sm"
        >
          <Download className="w-4 h-4" />
          <span>Instalar App (Acesso Offline)</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        data-testid="pwa-install-btn"
        onClick={() => void install()}
        title="Instalar Caminhões à Venda para navegar no catálogo offline"
        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[11px] font-bold cursor-pointer transition-colors bg-[#1d4ed8] border-[#1d4ed8] text-white hover:bg-[#1e40af] dark:bg-blue-600 dark:border-blue-400/40 dark:hover:bg-blue-500"
      >
        <Download className="w-3 h-3" />
        <span>Instalar App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          data-testid={variant === 'mobile' ? 'pwa-ios-btn-mobile' : 'pwa-ios-btn'}
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'mobile'
              ? 'col-span-2 flex items-center justify-center gap-2 p-2.5 rounded-xl bg-blue-50 text-[#1d4ed8] border border-blue-200 dark:bg-blue-950/60 dark:border-blue-500/35 dark:text-[#38bdf8] text-xs font-extrabold cursor-pointer'
              : 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[11px] font-bold cursor-pointer transition-colors bg-white border-slate-300 text-slate-800 hover:bg-slate-100 dark:bg-[#0b1836] dark:border-blue-500/35 dark:text-slate-100 dark:hover:bg-[#132856]'
          }
        >
          <Share className="w-3 h-3" />
          <span>Instalar no iOS</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4"
          >
            <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/35 p-5 shadow-2xl text-left">
              <div className="flex items-start justify-between gap-3">
                <h3
                  id="ios-install-title"
                  className="text-base font-extrabold text-slate-900 dark:text-white"
                >
                  Instalar no iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Fechar instruções de instalação"
                  className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed list-decimal list-inside">
                <li>
                  Toque no botão <strong>Compartilhar</strong> na barra inferior do Safari.
                </li>
                <li>
                  Role as opções e toque em <strong>Adicionar à Tela de Início</strong>.
                </li>
                <li>
                  Confirme tocando em <strong>Adicionar</strong> para acessar o catálogo mesmo offline.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] py-2.5 text-xs font-extrabold text-white cursor-pointer transition-colors"
              >
                Entendi
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
