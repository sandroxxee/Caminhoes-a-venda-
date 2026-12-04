import React, { memo } from 'react';
import { useApp } from '../context/AppContext';
import { BrandTruckGraphic } from './Header';
import { Instagram, Facebook, MessageCircle, Youtube, Music2 } from 'lucide-react';

interface FooterProps {
  cookiesAccepted?: boolean;
  onAcceptCookies?: () => void;
}

export const Footer: React.FC<FooterProps> = memo(({ cookiesAccepted, onAcceptCookies }) => {
  const { navigate, prefetch, permissions } = useApp();

  return (
    <footer className="cv-auto bg-slate-50 text-slate-600 border-t border-slate-200 dark:bg-[#030713] dark:text-slate-300 dark:border-blue-500/30 pt-9 pb-6 transition-colors duration-150">
      <div className="site-container">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 pb-8 border-b border-slate-200 dark:border-blue-900/50 lg:divide-x lg:divide-slate-200 dark:lg:divide-blue-500/20">
          {/* Brand Column */}
          <div className="lg:col-span-4 flex items-center gap-3 pr-4">
            <BrandTruckGraphic className="w-20 h-15 shrink-0" />
            <div>
              <div className="font-display italic font-black tracking-tight leading-[0.94] text-xl sm:text-2xl text-slate-900 dark:text-white text-crisp">
                CAMINHÕES
              </div>
              <div className="font-display italic font-black tracking-tight leading-[0.94] text-xl sm:text-2xl text-[#1d4ed8] dark:text-[#38bdf8] text-crisp">
                À VENDA
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-100 font-semibold mt-1">
                Portal de Anúncios de Veículos Pesados
              </div>
            </div>
          </div>

          {/* Navegação */}
          <div className="lg:col-span-2 lg:pl-6 space-y-2">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-wide">Navegação</h3>
            <ul className="space-y-1.5 text-[13px] text-slate-700 dark:text-slate-100 font-semibold">
              <li><button type="button" onClick={() => navigate('/')} className="btn-modern-link hover:text-[#1d4ed8] dark:hover:text-[#fde047] cursor-pointer">Início</button></li>
              <li><button type="button" onPointerEnter={() => prefetch('/caminhoes')} onClick={() => navigate('/caminhoes')} className="btn-modern-link hover:text-[#1d4ed8] dark:hover:text-[#fde047] cursor-pointer">Anúncios</button></li>
              {permissions.canPublishListings && (
                <li><button type="button" onPointerEnter={() => prefetch('/anunciar')} onClick={() => navigate('/anunciar')} className="btn-modern-link hover:text-[#1d4ed8] dark:hover:text-[#fde047] cursor-pointer">Anunciar</button></li>
              )}
              {permissions.canUseFavorites && (
                <li><button type="button" onPointerEnter={() => prefetch('/painel/favoritos')} onClick={() => navigate('/painel/favoritos')} className="btn-modern-link hover:text-[#1d4ed8] dark:hover:text-[#fde047] cursor-pointer">Favoritos</button></li>
              )}
              {permissions.canAccessAdmin ? (
                <li><button type="button" onPointerEnter={() => prefetch('/admin')} onClick={() => navigate('/admin')} className="btn-modern-link hover:text-[#1d4ed8] dark:hover:text-[#fde047] cursor-pointer">Admin</button></li>
              ) : permissions.isAuthenticated ? (
                <li><button type="button" onPointerEnter={() => prefetch('/painel')} onClick={() => navigate('/painel')} className="btn-modern-link hover:text-[#1d4ed8] dark:hover:text-[#fde047] cursor-pointer">Meu Painel</button></li>
              ) : (
                <li><button type="button" onPointerEnter={() => prefetch('/login')} onClick={() => navigate('/login')} className="btn-modern-link hover:text-[#1d4ed8] dark:hover:text-[#fde047] cursor-pointer">Entrar</button></li>
              )}
            </ul>
          </div>

          {/* Categorias */}
          <div className="lg:col-span-2 lg:pl-6 space-y-2">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-wide">Categorias</h3>
            <ul className="space-y-1.5 text-[13px] text-slate-700 dark:text-slate-100 font-semibold">
              <li><button type="button" onPointerEnter={() => prefetch('/caminhoes')} onClick={() => navigate('/caminhoes?categoria=caminhoes')} className="btn-modern-link hover:text-[#1d4ed8] dark:hover:text-[#fde047] cursor-pointer">Caminhões</button></li>
              <li><button type="button" onPointerEnter={() => prefetch('/caminhoes')} onClick={() => navigate('/caminhoes?categoria=implementos')} className="btn-modern-link hover:text-[#1d4ed8] dark:hover:text-[#fde047] cursor-pointer">Implementos</button></li>
              <li><button type="button" onPointerEnter={() => prefetch('/caminhoes')} onClick={() => navigate('/caminhoes?categoria=pecas')} className="btn-modern-link hover:text-[#1d4ed8] dark:hover:text-[#fde047] cursor-pointer">Peças</button></li>
              <li><button type="button" onPointerEnter={() => prefetch('/parcerias/revendas')} onClick={() => navigate('/parcerias/revendas')} className="btn-modern-link hover:text-[#1d4ed8] dark:hover:text-[#fde047] cursor-pointer">Serviços</button></li>
            </ul>
          </div>

          {/* Institucional */}
          <div className="lg:col-span-2 lg:pl-6 space-y-2">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-wide">Institucional</h3>
            <ul className="space-y-1.5 text-[13px] text-slate-700 dark:text-slate-100 font-semibold">
              <li><button type="button" onPointerEnter={() => prefetch('/institucional/sobre')} onClick={() => navigate('/institucional/sobre')} className="btn-modern-link hover:text-[#1d4ed8] dark:hover:text-[#fde047] cursor-pointer">Sobre Nós</button></li>
              <li><button type="button" onPointerEnter={() => prefetch('/institucional/termos')} onClick={() => navigate('/institucional/termos')} className="btn-modern-link hover:text-[#1d4ed8] dark:hover:text-[#fde047] cursor-pointer">Termos de Uso</button></li>
              <li><button type="button" onPointerEnter={() => prefetch('/institucional/privacidade')} onClick={() => navigate('/institucional/privacidade')} className="btn-modern-link hover:text-[#1d4ed8] dark:hover:text-[#fde047] cursor-pointer">Política de Privacidade</button></li>
              <li><button type="button" onPointerEnter={() => prefetch('/institucional/contato')} onClick={() => navigate('/institucional/contato')} className="btn-modern-link hover:text-[#1d4ed8] dark:hover:text-[#fde047] cursor-pointer">Fale Conosco</button></li>
            </ul>
          </div>

          {/* Siga-nos nas Redes */}
          <div className="lg:col-span-2 lg:pl-6 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-wide">Siga-nos nas Redes</h3>
            <div className="flex items-center gap-2">
              <a
                href="#instagram"
                aria-label="Instagram"
                className="btn-modern-icon w-8 h-8 rounded-full bg-gradient-to-tr from-amber-500 via-pink-500 to-purple-600 text-white flex items-center justify-center shadow"
              >
                <Instagram className="w-4 h-4" />
              </a>
              <a
                href="#facebook"
                aria-label="Facebook"
                className="btn-modern-icon w-8 h-8 rounded-full bg-[#1877f2] text-white flex items-center justify-center shadow"
              >
                <Facebook className="w-4 h-4 fill-white" />
              </a>
              <a
                href="#whatsapp"
                aria-label="WhatsApp"
                className="btn-modern-icon w-8 h-8 rounded-full bg-[#25d366] text-white flex items-center justify-center shadow"
              >
                <MessageCircle className="w-4 h-4 fill-white" />
              </a>
              <a
                href="#youtube"
                aria-label="YouTube"
                className="btn-modern-icon w-8 h-8 rounded-full bg-[#ef4444] text-white flex items-center justify-center shadow"
              >
                <Youtube className="w-4 h-4" />
              </a>
              <a
                href="#tiktok"
                aria-label="TikTok"
                className="btn-modern-icon w-8 h-8 rounded-full bg-slate-900 border border-slate-700 text-white flex items-center justify-center shadow"
              >
                <Music2 className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>

        {/* Aviso de Responsabilidade da Plataforma */}
        <div className="py-4 border-b border-slate-200 dark:border-blue-900/50 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
          <p>
            <strong className="text-slate-800 dark:text-slate-100">Aviso importante:</strong> O Caminhões à Venda atua como portal de divulgação de anúncios e aproximação entre interessados. Os veículos, máquinas, implementos e equipamentos exibidos são anunciados por terceiros e anunciantes independentes, responsáveis pelas informações, fotografias, preços, características e disponibilidade. Verifique pessoalmente as condições do bem, documentação, procedência e disponibilidade, e trate negociação e pagamento diretamente com as partes responsáveis pela comercialização.
          </p>
        </div>

        {/* Bottom Bar */}
        <div className="pt-4 flex flex-col md:flex-row justify-between items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-4">
            <p>© 2026 Caminhões à Venda. Todos os direitos reservados.</p>
          </div>

          {!cookiesAccepted && (
            <div className="flex items-center gap-3 bg-white border border-slate-200 shadow-xs dark:bg-[#060f24] dark:border-blue-500/30 rounded-full px-4 py-1.5 dark:shadow-inner">
              <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="none" xmlns="http://www.w3.org/2000/svg">
                <circle cx="12" cy="12" r="10" fill="#D97706" />
                <circle cx="8.5" cy="9.5" r="1.3" fill="#451A03" />
                <circle cx="14.5" cy="8.5" r="1.1" fill="#451A03" />
                <circle cx="10" cy="14.5" r="1.4" fill="#451A03" />
                <circle cx="15" cy="14" r="1.2" fill="#451A03" />
              </svg>
              <span className="text-xs text-slate-700 dark:text-slate-200 font-medium">
                Utilizamos cookies para melhorar sua experiência.
              </span>
              <button
                type="button"
                onClick={onAcceptCookies}
                className="btn-modern-cta btn-modern-cta-blue bg-gradient-to-b from-[#2563eb] to-[#1d4ed8] hover:from-[#3b82f6] hover:to-[#2563eb] text-white px-4 py-1 rounded-lg text-xs font-bold shadow cursor-pointer"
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
