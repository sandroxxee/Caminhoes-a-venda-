import React, { memo, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { BrandTruckGraphic } from './Header';
import { MessageCircle, MapPin, ShieldCheck, Cookie } from 'lucide-react';
import { buildWhatsappLink } from '../utils/accessControl';
import { resolveFooterAuthCopy } from '../utils/siteCopy';

interface FooterProps {
  cookiesAccepted?: boolean;
  onAcceptCookies?: () => void;
}

export const Footer: React.FC<FooterProps> = memo(({ cookiesAccepted, onAcceptCookies }) => {
  const { navigate, prefetch, permissions, siteSettings } = useApp();
  const supportWhatsappUrl = buildWhatsappLink(
    siteSettings.phone,
    'Olá! Vim pelo portal Caminhões à Venda e gostaria de atendimento.'
  );

  const footerCopy = useMemo(
    () =>
      resolveFooterAuthCopy({
        isAuthenticated: permissions.isAuthenticated,
        canAccessAdmin: permissions.canAccessAdmin,
        canPublishListings: permissions.canPublishListings,
      }),
    [permissions.isAuthenticated, permissions.canAccessAdmin, permissions.canPublishListings]
  );

  return (
    <footer className="cv-auto bg-slate-50 text-slate-600 border-t border-slate-200 dark:bg-[#030713] dark:text-slate-300 dark:border-blue-500/30 pt-9 pb-6 transition-colors duration-150">
      <div className="site-container">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 pb-8 border-b border-slate-200 dark:border-blue-900/50 lg:divide-x lg:divide-slate-200 dark:lg:divide-blue-500/20">
          {/* Brand Column */}
          <div className="lg:col-span-4 flex items-center gap-3 lg:pr-4 min-w-0">
            <BrandTruckGraphic className="w-20 h-15 shrink-0" logoUrl={siteSettings.brandLogoUrl} />
            <div>
              <div className="font-display italic font-black tracking-tight leading-[0.94] text-xl sm:text-2xl text-slate-900 dark:text-white">
                {(siteSettings.brandNameTop || 'CAMINHÕES').trim()}
              </div>
              <div className="font-display italic font-black tracking-tight leading-[0.94] text-xl sm:text-2xl text-[#1d4ed8] dark:text-[#38bdf8]">
                {(siteSettings.brandNameHighlight || 'À VENDA').trim()}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 font-medium mt-1">
                {siteSettings.brandSubtitle || 'Portal de Anúncios de Veículos Pesados'}
              </div>
            </div>
          </div>

          {/* Navegação */}
          <div className="lg:col-span-2 lg:pl-6 space-y-2">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-wide">Navegação</h3>
            <ul className="space-y-1.5 text-[13px] text-slate-700 dark:text-slate-200 font-semibold">
              <li><button type="button" onClick={() => navigate('/')} className="btn-modern-link hover:text-[#1877f2] dark:hover:text-[#38bdf8] cursor-pointer">Início</button></li>
              <li><button type="button" onPointerEnter={() => prefetch('/caminhoes')} onClick={() => navigate('/caminhoes')} className="btn-modern-link hover:text-[#1877f2] dark:hover:text-[#38bdf8] cursor-pointer">Catálogo</button></li>
              {siteSettings.launchModules?.showFreightNav !== false && (
                <li><button type="button" onPointerEnter={() => prefetch('/frete')} onClick={() => navigate('/frete')} className="btn-modern-link hover:text-[#1877f2] dark:hover:text-[#38bdf8] cursor-pointer">Calculadora de Frete</button></li>
              )}
              {siteSettings.launchModules?.showPlansNav !== false && (
                <li><button type="button" onPointerEnter={() => prefetch('/planos')} onClick={() => navigate('/planos')} className="btn-modern-link hover:text-[#1877f2] dark:hover:text-[#38bdf8] cursor-pointer">Planos</button></li>
              )}
              {permissions.canPublishListings && (
                <li><button type="button" onPointerEnter={() => prefetch('/anunciar')} onClick={() => navigate('/anunciar')} className="btn-modern-link hover:text-[#1877f2] dark:hover:text-[#38bdf8] cursor-pointer">Publicar Anúncio</button></li>
              )}
              {permissions.canUseFavorites && (
                <li><button type="button" onPointerEnter={() => prefetch('/painel/favoritos')} onClick={() => navigate('/painel/favoritos')} className="btn-modern-link hover:text-[#1877f2] dark:hover:text-[#38bdf8] cursor-pointer">Favoritos</button></li>
              )}
              <li>
                <button
                  type="button"
                  onPointerEnter={() => prefetch(footerCopy.accountLinkRoute)}
                  onClick={() => navigate(footerCopy.accountLinkRoute)}
                  className="btn-modern-link hover:text-[#1877f2] dark:hover:text-[#38bdf8] cursor-pointer"
                >
                  {footerCopy.accountLinkLabel}
                </button>
              </li>
            </ul>
          </div>

          {/* Categorias */}
          <div className="lg:col-span-2 lg:pl-6 space-y-2">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-wide">Categorias</h3>
            <ul className="space-y-1.5 text-[13px] text-slate-700 dark:text-slate-200 font-semibold">
              <li><button type="button" onPointerEnter={() => prefetch('/caminhoes')} onClick={() => navigate('/caminhoes?categoria=caminhoes')} className="btn-modern-link hover:text-[#1877f2] dark:hover:text-[#38bdf8] cursor-pointer">Caminhões</button></li>
              <li><button type="button" onPointerEnter={() => prefetch('/caminhoes')} onClick={() => navigate('/caminhoes?categoria=carretas')} className="btn-modern-link hover:text-[#1877f2] dark:hover:text-[#38bdf8] cursor-pointer">Carretas</button></li>
              <li><button type="button" onPointerEnter={() => prefetch('/caminhoes')} onClick={() => navigate('/caminhoes?categoria=implementos')} className="btn-modern-link hover:text-[#1877f2] dark:hover:text-[#38bdf8] cursor-pointer">Implementos</button></li>
              <li><button type="button" onPointerEnter={() => prefetch('/caminhoes')} onClick={() => navigate('/caminhoes?categoria=maquinas')} className="btn-modern-link hover:text-[#1877f2] dark:hover:text-[#38bdf8] cursor-pointer">Máquinas e Agrícola</button></li>
              {siteSettings.launchModules?.showPartnersNav !== false && (
                <li><button type="button" onPointerEnter={() => prefetch('/parcerias/revendas')} onClick={() => navigate('/parcerias/revendas')} className="btn-modern-link hover:text-[#1877f2] dark:hover:text-[#38bdf8] cursor-pointer">Revendas Parceiras</button></li>
              )}
            </ul>
          </div>

          {/* Institucional */}
          <div className="lg:col-span-2 lg:pl-6 space-y-2">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-wide">Institucional</h3>
            <ul className="space-y-1.5 text-[13px] text-slate-700 dark:text-slate-200 font-semibold">
              <li><button type="button" onPointerEnter={() => prefetch('/institucional/sobre')} onClick={() => navigate('/institucional/sobre')} className="btn-modern-link hover:text-[#1877f2] dark:hover:text-[#38bdf8] cursor-pointer">Sobre Nós</button></li>
              <li><button type="button" onPointerEnter={() => prefetch('/institucional/seguranca')} onClick={() => navigate('/institucional/seguranca')} className="btn-modern-link hover:text-[#1877f2] dark:hover:text-[#38bdf8] cursor-pointer">Dicas de Segurança</button></li>
              <li><button type="button" onPointerEnter={() => prefetch('/institucional/termos')} onClick={() => navigate('/institucional/termos')} className="btn-modern-link hover:text-[#1877f2] dark:hover:text-[#38bdf8] cursor-pointer">Termos de Uso</button></li>
              <li><button type="button" onPointerEnter={() => prefetch('/institucional/privacidade')} onClick={() => navigate('/institucional/privacidade')} className="btn-modern-link hover:text-[#1877f2] dark:hover:text-[#38bdf8] cursor-pointer">Privacidade e LGPD</button></li>
              <li><button type="button" onPointerEnter={() => prefetch('/institucional/contato')} onClick={() => navigate('/institucional/contato')} className="btn-modern-link hover:text-[#1877f2] dark:hover:text-[#38bdf8] cursor-pointer">Fale Conosco</button></li>
            </ul>
          </div>

          {/* Atendimento & Atalhos (sem duplicar Fale Conosco) */}
          <div className="lg:col-span-2 lg:pl-6 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-wide">Atendimento</h3>
            <div className="space-y-2">
              {supportWhatsappUrl && (
                <a
                  href={supportWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-ui btn-ui-success btn-ui-sm w-full"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp Suporte</span>
                </a>
              )}
              {siteSettings.launchModules?.showMapNav !== false && (
                <button
                  type="button"
                  onClick={() => navigate('/mapa')}
                  className="btn-ui btn-ui-secondary btn-ui-sm w-full"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Mapa por Estados</span>
                </button>
              )}
              <button
                type="button"
                data-testid="footer-auth-action-btn"
                onClick={() => navigate(footerCopy.actionButtonRoute)}
                className="btn-ui btn-ui-secondary btn-ui-sm w-full"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
                <span>{footerCopy.actionButtonLabel}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Single Concise Platform Notice (replaces repeated disclaimers across every page) */}
        <p className="py-3.5 border-b border-slate-200 dark:border-blue-900/50 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
          O Caminhões à Venda divulga anúncios publicados por terceiros e revendas independentes. Confira pessoalmente veículo, documentação e condições diretamente com o anunciante.
        </p>

        {/* Bottom Bar */}
        <div className="pt-4 flex flex-col md:flex-row justify-between items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
          <p>© 2026 Caminhões à Venda. Todos os direitos reservados.</p>

          {!cookiesAccepted && (
            <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 max-w-full bg-white dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2">
              <Cookie className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" strokeWidth={2} />
              <span className="text-xs text-slate-700 dark:text-slate-200 font-medium">
                Utilizamos cookies para melhorar sua experiência.
              </span>
              <button
                type="button"
                onClick={onAcceptCookies}
                className="btn-ui btn-ui-primary btn-ui-sm"
              >
                Entendi
              </button>
            </div>
          )}
        </div>
      </div>
    </footer>
  );
});

Footer.displayName = 'Footer';
