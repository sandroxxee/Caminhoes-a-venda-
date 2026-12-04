import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { BRAZILIAN_UFS } from '../utils/accessControl';
import {
  Truck,
  Lock,
  Mail,
  User,
  Phone,
  ArrowLeft,
  Building2,
  Globe,
  Facebook,
  Instagram,
  MessageCircle,
  ShieldCheck,
  ShoppingBag,
  Store,
  AlertTriangle,
  MapPin,
  Sparkles,
} from 'lucide-react';

type PublicAccountRole = 'comprador' | 'vendedor' | 'revenda';

const ROLE_OPTIONS: {
  id: PublicAccountRole;
  title: string;
  badge: string;
  subtitle: string;
  perks: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'comprador',
    title: 'Usuário Comum',
    badge: 'Cadastro Rápido',
    subtitle: 'Só nome, e-mail e senha',
    perks: 'Favoritos, chat com vendedores, alertas de preço e últimos anúncios. Dados extras só se decidir anunciar.',
    icon: ShoppingBag,
  },
  {
    id: 'vendedor',
    title: 'Vendedor',
    badge: 'Anunciar Veículo',
    subtitle: 'Autônomo ou frota',
    perks: 'Publicar caminhões e implementos, gestão rápida, Animar Vídeo IA, Recibo e Contrato em PDF.',
    icon: Truck,
  },
  {
    id: 'revenda',
    title: 'Loja / Revenda',
    badge: 'Conta Comercial',
    subtitle: 'Revenda ou concessionária',
    perks: 'Estoque completo, vitrine da empresa, redes sociais vinculadas, divulgação e documentos PDF.',
    icon: Store,
  },
];

export const RegisterPage: React.FC = () => {
  const { registerAccount, navigate, activeRoute } = useApp();

  const [role, setRole] = useState<PublicAccountRole>('comprador');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [telefone, setTelefone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [empresaNome, setEmpresaNome] = useState('');
  const [empresaUrl, setEmpresaUrl] = useState('');
  const [facebookUrl, setFacebookUrl] = useState('');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [cidade, setCidade] = useState('');
  const [estado, setEstado] = useState('SP');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Support deep links like /cadastro?tipo=vendedor or /cadastro?tipo=revenda
  useEffect(() => {
    const queryStr = activeRoute.includes('?') ? activeRoute.split('?')[1] : window.location.search;
    const params = new URLSearchParams(queryStr);
    const tipo = params.get('tipo')?.toLowerCase();
    if (tipo === 'vendedor' || tipo === 'revenda' || tipo === 'comprador') {
      setRole(tipo);
    }
  }, [activeRoute]);

  const isSellerOrStore = role === 'vendedor' || role === 'revenda';

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setSubmitting(true);

    const payload = isSellerOrStore
      ? {
          nome,
          email,
          telefone,
          whatsapp: whatsapp.trim() || telefone,
          senha,
          role,
          empresa_nome: empresaNome,
          empresa_url: empresaUrl,
          facebook_url: facebookUrl,
          instagram_url: instagramUrl,
          cidade,
          estado,
        }
      : {
          nome,
          email,
          telefone: '',
          senha,
          role: 'comprador' as const,
        };

    const result = await registerAccount(payload);

    setSubmitting(false);

    if (!result.ok) {
      setErrorMsg(result.error || 'Não foi possível concluir o cadastro.');
      return;
    }

    navigate('/painel');
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 sm:py-10 space-y-6">
      <button
        type="button"
        onClick={() => navigate('/')}
        className="text-xs font-bold text-[#1d4ed8] dark:text-[#38bdf8] hover:text-slate-900 dark:hover:text-white flex items-center gap-1.5 cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Início
      </button>

      <div className="bg-white dark:bg-[#09132b] p-6 sm:p-8 rounded-3xl shadow-xl dark:shadow-2xl border border-slate-200 dark:border-blue-500/30 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 bg-gradient-to-b from-[#25d366] to-[#15803d] text-white rounded-2xl flex items-center justify-center mx-auto shadow-lg">
            <Truck className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">
            {isSellerOrStore ? 'Cadastro de Vendedor / Loja & Revenda' : 'Criar Conta Rápida'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl mx-auto">
            {isSellerOrStore
              ? 'Preencha seus dados de contato e da loja para publicar anúncios imediatamente no catálogo.'
              : 'Comece em segundos apenas com nome, e-mail e senha. Pediremos dados comerciais somente se você quiser anunciar.'}
          </p>
        </div>

        <form onSubmit={handleRegister} className="space-y-6">
          {/* 1. Tipo de Conta */}
          <div className="space-y-2.5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#1d4ed8] dark:text-[#38bdf8] block">
              1. Escolha seu Tipo de Conta
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {ROLE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = role === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`register-role-${opt.id}`}
                    onClick={() => {
                      setRole(opt.id);
                      setErrorMsg(null);
                    }}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-1.5 ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-600/20 border-[#1877f2] dark:border-[#38bdf8] shadow-[0_0_20px_rgba(37,99,235,0.12)] dark:shadow-[0_0_20px_rgba(56,189,248,0.2)]'
                        : 'bg-slate-50 dark:bg-[#050c1d] border-slate-200 dark:border-blue-500/20 hover:border-blue-400/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            active ? 'text-[#1877f2] dark:text-[#38bdf8]' : 'text-slate-400'
                          }`}
                        />
                        <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {opt.title}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md shrink-0 ${
                          opt.id === 'comprador'
                            ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-[#4ade80]'
                            : opt.id === 'revenda'
                              ? 'bg-violet-100 dark:bg-violet-500/20 text-violet-700 dark:text-violet-300'
                              : 'bg-blue-100 dark:bg-blue-500/20 text-[#1d4ed8] dark:text-[#38bdf8]'
                        }`}
                      >
                        {opt.badge}
                      </span>
                    </div>
                    <div className="text-[11px] font-bold text-emerald-700 dark:text-[#4ade80]">{opt.subtitle}</div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">{opt.perks}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Dados Essenciais de Acesso (sempre visíveis) */}
          <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-blue-500/20">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#1d4ed8] dark:text-[#38bdf8]">
                2. Dados de Acesso
              </span>
              {!isSellerOrStore && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-[#4ade80]">
                  <Sparkles className="w-3.5 h-3.5" /> Apenas 3 campos obrigatórios
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className={`space-y-1.5 ${!isSellerOrStore ? 'sm:col-span-2' : ''}`}>
                <label htmlFor="reg-nome" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Nome Completo *
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    id="reg-nome"
                    type="text"
                    placeholder="Ex: João Carlos da Silva"
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-email" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  E-mail *
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    id="reg-email"
                    type="email"
                    placeholder="seuemail@exemplo.com.br"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-senha" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Senha (mínimo 6 caracteres) *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    id="reg-senha"
                    type="password"
                    placeholder="••••••••"
                    minLength={6}
                    value={senha}
                    onChange={(e) => setSenha(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                    required
                  />
                </div>
              </div>
            </div>

            {!isSellerOrStore && (
              <div
                data-testid="register-quick-buyer-hint"
                className="rounded-2xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-500/30 px-4 py-3 text-xs text-slate-700 dark:text-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <span>
                  Você poderá anunciar caminhões ou cadastrar sua loja quando quiser direto pelo seu{' '}
                  <strong className="text-slate-900 dark:text-white">Painel do Usuário</strong>.
                </span>
                <button
                  type="button"
                  onClick={() => setRole('vendedor')}
                  className="text-[#1d4ed8] dark:text-[#38bdf8] font-extrabold hover:underline whitespace-nowrap shrink-0 cursor-pointer text-left sm:text-right"
                >
                  Já quero anunciar →
                </button>
              </div>
            )}
          </div>

          {/* 3. Formulário Completo para Vendedor / Loja & Revenda (exibido somente quando selecionado) */}
          {isSellerOrStore && (
            <div
              data-testid="register-seller-fields"
              className="space-y-5 pt-3 border-t border-slate-200 dark:border-blue-500/20"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-[#4ade80]">
                  3. Dados do {role === 'revenda' ? 'Vendedor & Loja / Revenda' : 'Vendedor'}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {role === 'revenda'
                    ? 'Telefone, cidade e nome da empresa obrigatórios para Revenda'
                    : 'Telefone e cidade exibidos nos seus anúncios'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {role === 'revenda' && (
                  <div className="space-y-1.5 sm:col-span-2">
                    <label htmlFor="reg-empresa-nome" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Nome da Loja / Revenda *
                    </label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-violet-500 dark:text-violet-300 absolute left-3.5 top-3.5" />
                      <input
                        id="reg-empresa-nome"
                        type="text"
                        placeholder="Ex: Transportadora Sul Pesados"
                        value={empresaNome}
                        onChange={(e) => setEmpresaNome(e.target.value)}
                        required
                        className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-violet-500 dark:focus:border-violet-400"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="reg-telefone" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Telefone Principal com DDD *
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                    <input
                      id="reg-telefone"
                      type="tel"
                      placeholder="(11) 99999-9999"
                      value={telefone}
                      onChange={(e) => setTelefone(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reg-whatsapp" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    WhatsApp Comercial
                  </label>
                  <div className="relative">
                    <MessageCircle className="w-4 h-4 text-[#25d366] absolute left-3.5 top-3.5" />
                    <input
                      id="reg-whatsapp"
                      type="tel"
                      placeholder="(41) 99988-7766 (usa telefone se vazio)"
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 dark:focus:border-[#4ade80]"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reg-cidade" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Cidade *
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                    <input
                      id="reg-cidade"
                      type="text"
                      placeholder="Ex: Curitiba"
                      value={cidade}
                      onChange={(e) => setCidade(e.target.value)}
                      required
                      className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reg-estado" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Estado (UF) *
                  </label>
                  <select
                    id="reg-estado"
                    value={estado}
                    onChange={(e) => setEstado(e.target.value)}
                    required
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                  >
                    {BRAZILIAN_UFS.map((uf) => (
                      <option key={uf} value={uf} className="bg-white text-slate-900 dark:bg-[#060f24] dark:text-white">
                        {uf}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reg-empresa-url" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Site / Página da Empresa (opcional)
                  </label>
                  <div className="relative">
                    <Globe className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8] absolute left-3.5 top-3.5" />
                    <input
                      id="reg-empresa-url"
                      type="text"
                      placeholder="https://suaempresa.com.br"
                      value={empresaUrl}
                      onChange={(e) => setEmpresaUrl(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reg-instagram" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Instagram (opcional)
                  </label>
                  <div className="relative">
                    <Instagram className="w-4 h-4 text-pink-500 dark:text-pink-400 absolute left-3.5 top-3.5" />
                    <input
                      id="reg-instagram"
                      type="text"
                      placeholder="@suaempresa"
                      value={instagramUrl}
                      onChange={(e) => setInstagramUrl(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                    />
                  </div>
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="reg-facebook" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Facebook (opcional)
                  </label>
                  <div className="relative">
                    <Facebook className="w-4 h-4 text-[#1877f2] absolute left-3.5 top-3.5" />
                    <input
                      id="reg-facebook"
                      type="text"
                      placeholder="https://facebook.com/suaempresa"
                      value={facebookUrl}
                      onChange={(e) => setFacebookUrl(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              data-testid="register-error"
              className="rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-500/45 px-4 py-3 text-xs text-red-700 dark:text-red-100 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-red-500 dark:text-red-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="rounded-xl bg-emerald-50 dark:bg-[#050c1d] border border-emerald-200 dark:border-emerald-500/25 px-4 py-3 text-[11px] text-emerald-900 dark:text-slate-300 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-[#4ade80] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p>
                Seus dados são validados no servidor e sua senha é protegida por criptografia forte.
              </p>
              <p>
                Ao criar conta, você declara ciência dos{' '}
                <button
                  type="button"
                  onClick={() => navigate('/institucional/termos')}
                  className="text-[#1d4ed8] dark:text-[#38bdf8] font-bold hover:underline cursor-pointer"
                >
                  Termos de Uso
                </button>{' '}
                e da{' '}
                <button
                  type="button"
                  onClick={() => navigate('/institucional/privacidade')}
                  className="text-[#1d4ed8] dark:text-[#38bdf8] font-bold hover:underline cursor-pointer"
                >
                  Política de Privacidade
                </button>
                . Anunciantes são responsáveis pelas informações, fotos, preços, documentação e disponibilidade de seus anúncios; a negociação ocorre diretamente entre comprador e vendedor.
              </p>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            data-testid="register-submit-btn"
            className="w-full bg-gradient-to-b from-[#25d366] to-[#15803d] hover:from-[#2ae06d] hover:to-[#169c46] disabled:opacity-60 text-white font-extrabold py-3.5 rounded-2xl text-sm shadow-lg transition cursor-pointer"
          >
            {submitting
              ? 'Criando Conta...'
              : role === 'comprador'
                ? 'Criar Conta Grátis'
                : role === 'revenda'
                  ? 'Cadastrar Loja / Revenda'
                  : 'Cadastrar como Vendedor'}
          </button>
        </form>

        <div className="text-center pt-2">
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Já possui uma conta?{' '}
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="text-[#1d4ed8] dark:text-[#38bdf8] font-bold hover:underline cursor-pointer"
            >
              Fazer login
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};
