import React, { memo } from 'react';
import { useApp } from '../context/AppContext';
import { BrandTruckGraphic } from './Header';
import { MessageCircle, Mail, MapPin, ShieldCheck, Cookie } from 'lucide-react';
import { buildWhatsappLink } from '../utils/accessControl';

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
              <li><button type="button" onPointerEnter={() => prefetch('/caminhoes')} onClick={() => navigate('/caminhoes?categoria=carretas')} className="btn-modern-link hover:text-[#1d4ed8] dark:hover:text-[#fde047] cursor-pointer">Carretas</button></li>
              <li><button type="button" onPointerEnter={() => prefetch('/caminhoes')} onClick={() => navigate('/caminhoes?categoria=implementos')} className="btn-modern-link hover:text-[#1d4ed8] dark:hover:text-[#fde047] cursor-pointer">Implementos</button></li>
              <li><button type="button" onPointerEnter={() => prefetch('/caminhoes')} onClick={() => navigate('/caminhoes?categoria=maquinas')} className="btn-modern-link hover:text-[#1d4ed8] dark:hover:text-[#fde047] cursor-pointer">Máquinas e Agrícola</button></li>
              <li><button type="button" onPointerEnter={() => prefetch('/parcerias/revendas')} onClick={() => navigate('/parcerias/revendas')} className="btn-modern-link hover:text-[#1d4ed8] dark:hover:text-[#fde047] cursor-pointer">Revendas Parceiras</button></li>
            </ul>
          </div>

          {/* Institucional */}
          <div className="lg:col-span-2 lg:pl-6 space-y-2">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-wide">Institucional</h3>
            <ul className="space-y-1.5 text-[13px] text-slate-700 dark:text-slate-100 font-semibold">
              <li><button type="button" onPointerEnter={() => prefetch('/institucional/sobre')} onClick={() => navigate('/institucional/sobre')} className="btn-modern-link hover:text-[#1d4ed8] dark:hover:text-[#fde047] cursor-pointer">Sobre Nós</button></li>
              <li><button type="button" onPointerEnter={() => prefetch('/institucional/seguranca')} onClick={() => navigate('/institucional/seguranca')} className="btn-modern-link hover:text-[#1d4ed8] dark:hover:text-[#fde047] cursor-pointer">Dicas de Segurança</button></li>
              <li><button type="button" onPointerEnter={() => prefetch('/institucional/termos')} onClick={() => navigate('/institucional/termos')} className="btn-modern-link hover:text-[#1d4ed8] dark:hover:text-[#fde047] cursor-pointer">Termos de Uso</button></li>
              <li><button type="button" onPointerEnter={() => prefetch('/institucional/privacidade')} onClick={() => navigate('/institucional/privacidade')} className="btn-modern-link hover:text-[#1d4ed8] dark:hover:text-[#fde047] cursor-pointer">Privacidade e LGPD</button></li>
              <li><button type="button" onPointerEnter={() => prefetch('/institucional/contato')} onClick={() => navigate('/institucional/contato')} className="btn-modern-link hover:text-[#1d4ed8] dark:hover:text-[#fde047] cursor-pointer">Fale Conosco</button></li>
            </ul>
          </div>

          {/* Atendimento & Canais */}
          <div className="lg:col-span-2 lg:pl-6 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-wide">Atendimento Direto</h3>
            <div className="space-y-2">
              {supportWhatsappUrl && (
                <a
                  href={supportWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#25d366] hover:bg-[#1fb858] text-slate-950 text-xs font-extrabold shadow transition w-full justify-center"
                >
                  <MessageCircle className="w-4 h-4" /> WhatsApp Suporte
                </a>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate('/institucional/contato')}
                  aria-label="Fale Conosco por E-mail"
                  title="Fale Conosco"
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-white dark:bg-[#08132c] border border-slate-200 dark:border-blue-500/30 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-[#1d4ed8] dark:hover:text-[#38bdf8] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" /> Contato
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/mapa')}
                  aria-label="Mapa por Estados"
                  title="Mapa por Estados"
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-white dark:bg-[#08132c] border border-slate-200 dark:border-blue-500/30 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-[#1d4ed8] dark:hover:text-[#38bdf8] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" /> Estados
                </button>
              </div>
              <button
                type="button"
                onClick={() => navigate('/planos')}
                className="w-full py-1.5 px-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-500/30 text-xs font-bold text-[#1d4ed8] dark:text-[#38bdf8] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" /> Planos para Revendas
              </button>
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
              <Cookie className="w-5 h-5 shrink-0 text-amber-600 dark:text-amber-400" strokeWidth={2} />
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
