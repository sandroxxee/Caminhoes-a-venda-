import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Truck, Lock, Mail, ArrowLeft } from 'lucide-react';
import { INITIAL_USERS } from '../data/mockData';

export const LoginPage: React.FC = () => {
  const { setCurrentUser, switchRole, navigate, showToast } = useApp();
  const [email, setEmail] = useState('admin@caminhoesavenda.com');
  const [senha, setSenha] = useState('******');

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const found = INITIAL_USERS.find(u => u.email === email) || INITIAL_USERS[0];
    setCurrentUser(found);
    switchRole(found.role);
    showToast(`Bem-vindo, ${found.nome}!`, 'success');
    if (found.role === 'admin') {
      navigate('/admin');
    } else {
      navigate('/painel');
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16 space-y-8">
      <button onClick={() => navigate('/')} className="text-xs font-bold text-[#1877f2] flex items-center gap-1">
        <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Início
      </button>

      <div className="bg-white dark:bg-slate-800 p-8 rounded-3xl shadow-xl border border-slate-200 dark:border-slate-700 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 bg-[#1877f2] text-white rounded-2xl flex items-center justify-center mx-auto shadow">
            <Truck className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white">Acessar a Plataforma</h1>
          <p className="text-xs text-slate-500">Entre com sua conta para gerenciar anúncios</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">E-mail</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-10 pr-4 py-3 text-xs"
                required
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Senha</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="password"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-10 pr-4 py-3 text-xs"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full bg-[#1877f2] hover:bg-[#0f5fc8] text-white font-bold py-3.5 rounded-2xl text-xs shadow-lg transition"
          >
            Entrar na Conta
          </button>
        </form>

        <div className="text-center pt-2">
          <p className="text-xs text-slate-500">
            Não tem uma conta?{' '}
            <button onClick={() => navigate('/cadastro')} className="text-[#1877f2] font-bold hover:underline">
              Cadastre-se grátis
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};
