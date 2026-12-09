import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { Truck, Lock, Mail, AlertTriangle, ShieldCheck, ShieldAlert } from 'lucide-react';
import type { UserRole } from '../types';
import {
  checkRouteAccess,
  sanitizeInternalRedirect,
} from '../utils/accessControl';
import { getGoogleProfileOAuthUrlApi } from '../services/authService';

const QUICK_PROFILES: { role: UserRole; label: string; email: string; desc: string }[] = [
  {
    role: 'vendedor',
    label: 'Conta de Usuário',
    email: 'joao.transportes@gmail.com',
    desc: 'Comprar, favoritar, chat e anunciar',
  },
  {
    role: 'admin',
    label: 'Admin',
    email: 'admin@caminhoesavenda.com',
    desc: 'Moderação e configurações do portal',
  },
];

export const LoginPage: React.FC = () => {
  const { loginAccount, switchRole, refreshSessionFromServer, showToast, activeRoute, navigate } = useApp();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const popupRef = useRef<Window | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const { redirectTarget, redirectReason } = useMemo(() => {
    const queryStr = activeRoute.includes('?') ? activeRoute.slice(activeRoute.indexOf('?')) : '';
    const params = new URLSearchParams(queryStr);
    const target = sanitizeInternalRedirect(params.get('redirect'));
    const reason = params.get('reason');
    return {
      redirectTarget: target,
      redirectReason: reason === 'unauthenticated' ? reason : null,
    };
  }, [activeRoute]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as
        | { type?: string; ok?: boolean; mode?: string; message?: string }
        | undefined;
      if (!data || data.type !== 'cv:google-profile-oauth') return;

      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
      setGoogleLoading(false);

      if (!data.ok) {
        setErrorMsg(data.message || 'Não foi possível entrar com o Google.');
        return;
      }

      void refreshSessionFromServer().then((restored) => {
        if (restored.authenticated && restored.user) {
          showToast(data.message || `Bem-vindo, ${restored.user.nome}!`, 'success');
          if (redirectTarget) {
            const access = checkRouteAccess(redirectTarget, restored.user, restored.user.role);
            if (access.allowed) {
              navigate(redirectTarget);
              return;
            }
          }
          navigate(restored.user.role === 'admin' ? '/admin' : '/painel');
        }
      });
    };

    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [navigate, redirectTarget, refreshSessionFromServer, showToast]);

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setGoogleLoading(true);
    const resp = await getGoogleProfileOAuthUrlApi('login');
    if (resp.error || !resp.url) {
      setGoogleLoading(false);
      setErrorMsg(resp.error || 'Login com Google ainda não configurado no servidor.');
      return;
    }

    const width = 520;
    const height = 640;
    const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
    const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
    const popup = window.open(
      resp.url,
      'cv_google_oauth_login',
      `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
    );

    if (!popup) {
      setGoogleLoading(false);
      setErrorMsg('O navegador bloqueou o pop-up do Google. Permita pop-ups e tente novamente.');
      return;
    }

    popupRef.current = popup;
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(() => {
      if (!popupRef.current || popupRef.current.closed) {
        if (pollRef.current) {
          clearInterval(pollRef.current);
          pollRef.current = null;
        }
        setGoogleLoading(false);
        void refreshSessionFromServer().then((restored) => {
          if (restored.authenticated && restored.user) {
            navigate(restored.user.role === 'admin' ? '/admin' : '/painel');
          }
        });
      }
    }, 500);
  };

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
      setErrorMsg('Esta conta não possui permissão para acessar esta área.');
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
    if (redirectTarget && (role === 'admin' || !redirectTarget.startsWith('/admin'))) {
      navigate(redirectTarget);
      return;
    }
    navigate(role === 'admin' ? '/admin' : '/painel');
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-8 space-y-6">
      <div className="bg-white dark:bg-[#09132b] p-7 sm:p-8 rounded-2xl shadow-sm border border-slate-200 dark:border-blue-500/30 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 bg-[#1d4ed8] text-white rounded-2xl flex items-center justify-center mx-auto">
            <Truck className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">Acessar sua Conta</h1>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Entre para acompanhar seus anúncios, favoritos e conversas.
          </p>
        </div>

        {redirectReason && (
          <div
            role="status"
            data-testid="login-redirect-notice"
            className="rounded-xl bg-amber-50 dark:bg-amber-500/12 border border-amber-300 dark:border-amber-400/40 px-4 py-3 text-xs text-amber-900 dark:text-amber-100 flex items-start gap-2.5"
          >
            <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-[#fde047] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-extrabold text-amber-800 dark:text-[#fde047]">
                Login Necessário
              </div>
              <p className="text-[11.5px] text-amber-800/90 dark:text-amber-100/90 leading-relaxed">
                Entre na sua conta para continuar para a página solicitada.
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
            className="btn-ui btn-ui-primary btn-ui-lg w-full"
          >
            {submitting ? 'Entrando...' : 'Entrar'}
          </button>
        </form>

        <div className="space-y-3">
          <div className="relative flex items-center justify-center">
            <div className="w-full border-t border-slate-200 dark:border-blue-500/20" />
            <span className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 bg-white dark:bg-[#09132b]">
              ou
            </span>
          </div>

          <button
            type="button"
            data-testid="login-google-oauth-btn"
            disabled={googleLoading}
            onClick={handleGoogleLogin}
            className="w-full py-2.5 px-4 rounded-xl bg-white dark:bg-[#050c1d] hover:bg-slate-50 dark:hover:bg-[#0b1836] border border-slate-300 dark:border-blue-500/35 text-xs font-extrabold text-slate-800 dark:text-white inline-flex items-center justify-center gap-2.5 cursor-pointer transition-colors disabled:opacity-60"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.39 3.62v3.01h3.87c2.26-2.08 3.58-5.15 3.58-8.84Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.87-3.01c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.11A12 12 0 0 0 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.27 14.27A7.21 7.21 0 0 1 4.89 12c0-.79.14-1.56.38-2.27V6.62H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.38l4-3.11Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.62l4 3.11C6.22 6.88 8.87 4.77 12 4.77Z"
              />
            </svg>
            <span>{googleLoading ? 'Conectando ao Google...' : 'Continuar com Google'}</span>
          </button>
        </div>

        {/* Perfis de demonstração disponíveis somente em desenvolvimento. */}
        {import.meta.env.DEV && <div className="pt-4 border-t border-slate-200 dark:border-blue-500/20 space-y-3">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-[#38bdf8]" />
            <span>Acesso Rápido (Desenvolvimento)</span>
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
              Criar conta grátis
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};
