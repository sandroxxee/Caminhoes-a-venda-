import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { Truck, Lock, Mail, ArrowLeft, AlertTriangle, ShieldCheck, ShieldAlert } from 'lucide-react';
import type { UserRole } from '../types';
import {
  checkRouteAccess,
  sanitizeInternalRedirect,
} from '../utils/accessControl';

const QUICK_PROFILES: { role: UserRole; label: string; email: string; desc: string }[] = [
  {
    role: 'comprador',
    label: 'Comprador',
    email: 'marcos.comprador@fretebr.com.br',
    desc: 'Favoritos, chat e financiamento',
  },
  {
    role: 'vendedor',
    label: 'Vendedor',
    email: 'joao.transportes@gmail.com',
    desc: 'Anúncios, vídeos IA e PDFs',
  },
  {
    role: 'revenda',
    label: 'Revenda',
    email: 'contato@transparana.com.br',
    desc: 'Painel de anúncios, vitrine e redes',
  },
  {
    role: 'admin',
    label: 'Admin',
    email: 'admin@caminhoesavenda.com',
    desc: 'Moderação total e Supabase',
  },
];

export const LoginPage: React.FC = () => {
  const { loginAccount, switchRole, activeRoute, navigate } = useApp();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { redirectTarget, redirectReason } = useMemo(() => {
    const queryStr = activeRoute.includes('?') ? activeRoute.slice(activeRoute.indexOf('?')) : '';
    const params = new URLSearchParams(queryStr);
    const target = sanitizeInternalRedirect(params.get('redirect'));
    const reason = params.get('reason');
    return {
      redirectTarget: target,
      redirectReason:
        reason === 'revenda_required' || reason === 'unauthenticated' ? reason : null,
    };
  }, [activeRoute]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    const res = await loginAccount(email, senha);
    setSubmitting(false);

    if (!res.ok || !res.user) {
      setErrorMsg(res.error || 'E-mail ou senha inválidos.');
      return;
    }

    if (redirectTarget) {
      const access = checkRouteAccess(redirectTarget, res.user, res.user.role);
      if (access.allowed) {
        navigate(redirectTarget);
        return;
      }
      setErrorMsg(
        'Esta conta não possui o perfil Revenda necessário para o painel de gerenciamento de anúncios.'
      );
      return;
    }

    if (res.user.role === 'admin') {
      navigate('/admin');
    } else {
      navigate('/painel');
    }
  };

  const handleQuickRole = async (role: UserRole) => {
    setSubmitting(true);
    await switchRole(role);
    setSubmitting(false);
    if (redirectTarget === '/painel/anuncios' && role === 'revenda') {
      navigate('/painel/anuncios');
      return;
    }
    navigate(role === 'admin' ? '/admin' : '/painel');
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-12 space-y-6">
      <button
        type="button"
        onClick={() => navigate('/')}
        className="text-xs font-bold text-blue-700 dark:text-[#38bdf8] hover:text-slate-900 dark:hover:text-white flex items-center gap-1.5 cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Início
      </button>

      <div className="bg-white dark:bg-[#09132b] p-7 sm:p-8 rounded-3xl shadow-xl dark:shadow-2xl border border-slate-200 dark:border-blue-500/30 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 bg-[#1877f2] text-white rounded-2xl flex items-center justify-center mx-auto shadow-lg">
            <Truck className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">Acessar a Plataforma</h1>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Entre com sua conta para acessar menus e ferramentas exclusivas do seu perfil.
          </p>
        </div>

        {redirectReason && (
          <div
            role="status"
            data-testid="login-redirect-notice"
            className="rounded-2xl bg-amber-50 dark:bg-amber-500/12 border border-amber-300 dark:border-amber-400/40 px-4 py-3 text-xs text-amber-900 dark:text-amber-100 flex items-start gap-2.5"
          >
            <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-[#fde047] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-extrabold text-amber-800 dark:text-[#fde047]">
                {redirectReason === 'revenda_required'
                  ? 'Permissão de Revenda Obrigatória'
                  : 'Autenticação Necessária'}
              </div>
              <p className="text-[11.5px] text-amber-800/90 dark:text-amber-100/90 leading-relaxed">
                {redirectReason === 'revenda_required'
                  ? 'Você foi redirecionado porque o painel de gerenciamento de anúncios é exclusivo para contas com perfil Revenda. Entre com uma conta Revenda para continuar.'
                  : 'Você foi redirecionado porque é necessário estar logado com uma conta de perfil Revenda para acessar o painel de gerenciamento de anúncios.'}
              </p>
            </div>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="text-xs font-bold text-slate-700 dark:text-slate-200">
              E-mail
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                id="login-email"
                type="email"
                placeholder="seu@email.com.br"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500 dark:focus:border-[#38bdf8]"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="login-senha" className="text-xs font-bold text-slate-700 dark:text-slate-200">
              Senha
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                id="login-senha"
                type="password"
                placeholder="••••••••"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500 dark:focus:border-[#38bdf8]"
                required
              />
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-500/45 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-100 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-red-500 dark:text-red-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-[#1877f2] hover:bg-[#1465d1] disabled:opacity-60 text-white font-extrabold py-3.5 rounded-2xl text-xs shadow-lg transition cursor-pointer"
          >
            {submitting ? 'Verificando credenciais...' : 'Entrar na Conta'}
          </button>
        </form>

        {/* Perfis de demonstração disponíveis somente em desenvolvimento. */}
        {import.meta.env.DEV && <div className="pt-4 border-t border-slate-200 dark:border-blue-500/20 space-y-3">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-[#38bdf8]" />
            <span>Testar Perfis de Acesso Rapidamente</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {QUICK_PROFILES.map((item) => (
              <button
                key={item.role}
                type="button"
                onClick={() => handleQuickRole(item.role)}
                className="p-2.5 rounded-xl bg-slate-50 hover:bg-blue-50 dark:bg-[#050c1d] dark:hover:bg-blue-950/60 border border-slate-200 dark:border-blue-500/25 text-left transition cursor-pointer"
              >
                <div className="text-xs font-extrabold text-slate-900 dark:text-white">{item.label}</div>
                <div className="text-[10.5px] text-slate-500 dark:text-slate-400">{item.desc}</div>
              </button>
            ))}
          </div>
        </div>}

        <div className="text-center pt-2">
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Não tem uma conta?{' '}
            <button
              type="button"
              onClick={() => navigate('/cadastro')}
              className="text-emerald-700 dark:text-[#4ade80] font-bold hover:underline cursor-pointer"
            >
              Cadastre-se grátis e vincule suas redes
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};
