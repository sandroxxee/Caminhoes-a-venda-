import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Truck, Lock, Mail, User, Phone, ArrowLeft } from 'lucide-react';

export const RegisterPage: React.FC = () => {
  const { navigate, showToast } = useApp();
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [telefone, setTelefone] = useState('');
  const [senha, setSenha] = useState('');

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    showToast('Conta criada com sucesso! Faça login para continuar.', 'success');
    navigate('/login');
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16 space-y-8">
      <button onClick={() => navigate('/')} className="text-xs font-bold text-[#1877f2] flex items-center gap-1">
        <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Início
      </button>

      <div className="bg-white dark:bg-slate-800 p-8 rounded-3xl shadow-xl border border-slate-200 dark:border-slate-700 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 bg-[#25d366] text-white rounded-2xl flex items-center justify-center mx-auto shadow">
            <Truck className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white">Criar Nova Conta</h1>
          <p className="text-xs text-slate-500">Anuncie seus veículos e gerencie seu estoque</p>
        </div>

        <form onSubmit={handleRegister} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Nome Completo / Empresa</label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="text"
                placeholder="Ex: Transportadora Brasil"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-10 pr-4 py-3 text-xs"
                required
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">E-mail</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="email"
                placeholder="seu@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-10 pr-4 py-3 text-xs"
                required
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">WhatsApp / Telefone</label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="text"
                placeholder="(11) 99999-9999"
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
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
                placeholder="••••••••"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-10 pr-4 py-3 text-xs"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full bg-[#25d366] hover:bg-[#20ba5a] text-white font-bold py-3.5 rounded-2xl text-xs shadow-lg transition"
          >
            Cadastrar Gratuitamente
          </button>
        </form>

        <div className="text-center pt-2">
          <p className="text-xs text-slate-500">
            Já possui uma conta?{' '}
            <button onClick={() => navigate('/login')} className="text-[#1877f2] font-bold hover:underline">
              Fazer login
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};
