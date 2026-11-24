import React, { useState } from 'react';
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
} from 'lucide-react';

type PublicAccountRole = 'comprador' | 'vendedor' | 'revenda';

const ROLE_OPTIONS: {
  id: PublicAccountRole;
  title: string;
  subtitle: string;
  perks: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'comprador',
    title: 'Comprador',
    subtitle: 'Quero comprar caminhões',
    perks: 'Favoritos, chat direto, simulação de financiamento e alertas.',
    icon: ShoppingBag,
  },
  {
    id: 'vendedor',
    title: 'Vendedor',
    subtitle: 'Sou autônomo ou frota',
    perks: 'Publicar anúncios, Animar Vídeo IA, Recibo e Contrato PDF.',
    icon: Truck,
  },
  {
    id: 'revenda',
    title: 'Revenda / Loja',
    subtitle: 'Loja ou concessionária',
    perks: 'Estoque completo, página da empresa, redes sociais e documentos PDF.',
    icon: Store,
  },
];

export const RegisterPage: React.FC = () => {
  const { registerAccount, navigate } = useApp();

  const [role, setRole] = useState<PublicAccountRole>('vendedor');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [telefone, setTelefone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [senha, setSenha] = useState('');
  const [empresaNome, setEmpresaNome] = useState('');
  const [empresaUrl, setEmpresaUrl] = useState('');
  const [facebookUrl, setFacebookUrl] = useState('');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [cidade, setCidade] = useState('');
  const [estado, setEstado] = useState('SP');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    const result = await registerAccount({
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
    });

    setSubmitting(false);

    if (!result.ok) {
      setErrorMsg(result.error || 'Não foi possível concluir o cadastro.');
      return;
    }

    navigate('/painel');
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-10 space-y-6">
      <button
        type="button"
        onClick={() => navigate('/')}
        className="text-xs font-bold text-blue-700 dark:text-[#38bdf8] hover:text-slate-900 dark:hover:text-white flex items-center gap-1.5 cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Início
      </button>

      <div className="bg-white dark:bg-[#09132b] p-6 sm:p-8 rounded-3xl shadow-xl dark:shadow-2xl border border-slate-200 dark:border-blue-500/30 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 bg-[#25d366] text-white rounded-2xl flex items-center justify-center mx-auto shadow-lg">
            <Truck className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">Criar Nova Conta</h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            Escolha seu perfil de acesso e vincule WhatsApp, Facebook, Instagram e a página da sua empresa com segurança.
          </p>
        </div>

        <form onSubmit={handleRegister} className="space-y-6">
          {/* 1. Tipo de Conta */}
          <div className="space-y-2.5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-blue-700 dark:text-[#38bdf8] block">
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
                    onClick={() => setRole(opt.id)}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-1.5 ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-600/20 border-blue-600 dark:border-[#38bdf8] shadow-[0_0_20px_rgba(37,99,235,0.12)] dark:shadow-[0_0_20px_rgba(56,189,248,0.2)]'
                        : 'bg-slate-50 dark:bg-[#050c1d] border-slate-200 dark:border-blue-500/20 hover:border-blue-400/60'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Icon className={`w-4 h-4 ${active ? 'text-blue-600 dark:text-[#38bdf8]' : 'text-slate-400'}`} />
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white">{opt.title}</span>
                    </div>
                    <div className="text-[11px] font-bold text-emerald-700 dark:text-[#4ade80]">{opt.subtitle}</div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">{opt.perks}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Dados Pessoais & Acesso */}
          <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-blue-500/20">
            <span className="text-xs font-extrabold uppercase tracking-wider text-blue-700 dark:text-[#38bdf8] block">
              2. Dados de Acesso
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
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
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500 dark:focus:border-[#38bdf8]"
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
                    placeholder="contato@suaempresa.com.br"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500 dark:focus:border-[#38bdf8]"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-telefone" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Telefone Principal *
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    id="reg-telefone"
                    type="text"
                    placeholder="(11) 99999-9999"
                    value={telefone}
                    onChange={(e) => setTelefone(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500 dark:focus:border-[#38bdf8]"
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
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500 dark:focus:border-[#38bdf8]"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-cidade" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Cidade
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    id="reg-cidade"
                    type="text"
                    placeholder="Ex: Curitiba"
                    value={cidade}
                    onChange={(e) => setCidade(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500 dark:focus:border-[#38bdf8]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-estado" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Estado (UF)
                </label>
                <select
                  id="reg-estado"
                  value={estado}
                  onChange={(e) => setEstado(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 dark:focus:border-[#38bdf8]"
                >
                  {BRAZILIAN_UFS.map((uf) => (
                    <option key={uf} value={uf} className="bg-white text-slate-900 dark:bg-[#060f24] dark:text-white">
                      {uf}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* 3. Redes Sociais & Página da Empresa */}
          <div className="space-y-4 pt-3 border-t border-slate-200 dark:border-blue-500/20">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-[#4ade80]">
                3. Redes Sociais, WhatsApp &amp; Página da Empresa
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {role === 'revenda' ? 'Nome da Empresa obrigatório para Revenda' : 'Opcional — pode editar depois'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="reg-empresa-nome" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Nome da Empresa / Revenda {role === 'revenda' ? '*' : ''}
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    id="reg-empresa-nome"
                    type="text"
                    placeholder="Ex: Transportadora Sul Pesados"
                    value={empresaNome}
                    onChange={(e) => setEmpresaNome(e.target.value)}
                    required={role === 'revenda'}
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500 dark:focus:border-[#38bdf8]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-whatsapp" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  WhatsApp Vinculado
                </label>
                <div className="relative">
                  <MessageCircle className="w-4 h-4 text-[#25d366] absolute left-3.5 top-3.5" />
                  <input
                    id="reg-whatsapp"
                    type="text"
                    placeholder="(41) 99988-7766 (usa telefone se vazio)"
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 dark:focus:border-[#4ade80]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-facebook" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Facebook (Página ou Perfil)
                </label>
                <div className="relative">
                  <Facebook className="w-4 h-4 text-[#1877f2] absolute left-3.5 top-3.5" />
                  <input
                    id="reg-facebook"
                    type="text"
                    placeholder="https://facebook.com/suaempresa"
                    value={facebookUrl}
                    onChange={(e) => setFacebookUrl(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500 dark:focus:border-[#38bdf8]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-empresa-url" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Página da Empresa / Site Oficial
                </label>
                <div className="relative">
                  <Globe className="w-4 h-4 text-blue-600 dark:text-[#38bdf8] absolute left-3.5 top-3.5" />
                  <input
                    id="reg-empresa-url"
                    type="text"
                    placeholder="https://suaempresa.com.br"
                    value={empresaUrl}
                    onChange={(e) => setEmpresaUrl(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500 dark:focus:border-[#38bdf8]"
                  />
                </div>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="reg-instagram" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Instagram (@usuario ou link completo)
                </label>
                <div className="relative">
                  <Instagram className="w-4 h-4 text-pink-500 dark:text-pink-400 absolute left-3.5 top-3.5" />
                  <input
                    id="reg-instagram"
                    type="text"
                    placeholder="@suaempresa ou https://instagram.com/suaempresa"
                    value={instagramUrl}
                    onChange={(e) => setInstagramUrl(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500 dark:focus:border-[#38bdf8]"
                  />
                </div>
              </div>
            </div>
          </div>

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

          {/* Security notice */}
          <div className="rounded-xl bg-emerald-50 dark:bg-[#050c1d] border border-emerald-200 dark:border-emerald-500/25 px-4 py-3 text-[11px] text-emerald-900 dark:text-slate-300 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-[#4ade80] shrink-0 mt-0.5" />
            <span>
              Seus dados são validados no servidor, sua senha é protegida por criptografia forte e sincronizada com segurança ao Supabase quando configurado com políticas RLS.
            </span>
          </div>

          <button
            type="submit"
            disabled={submitting}
            data-testid="register-submit-btn"
            className="w-full bg-gradient-to-b from-[#25d366] to-[#15803d] hover:from-[#2ae06d] hover:to-[#169c46] disabled:opacity-60 text-white font-extrabold py-3.5 rounded-2xl text-sm shadow-lg transition cursor-pointer"
          >
            {submitting ? 'Criando Conta e Validando Dados...' : 'Criar Conta e Vincular Perfil'}
          </button>
        </form>

        <div className="text-center pt-2">
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Já possui uma conta?{' '}
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="text-blue-700 dark:text-[#38bdf8] font-bold hover:underline cursor-pointer"
            >
              Fazer login
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};
