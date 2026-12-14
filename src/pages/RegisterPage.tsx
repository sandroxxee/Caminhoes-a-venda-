import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { BRAZILIAN_UFS } from '../utils/accessControl';
import {
  Truck,
  Lock,
  Mail,
  User,
  Phone,
  Building2,
  MapPin,
  AlertTriangle,
  ChevronDown,
} from 'lucide-react';

export const RegisterPage: React.FC = () => {
  const { registerAccount, navigate } = useApp();

  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [telefone, setTelefone] = useState('');
  const [empresaNome, setEmpresaNome] = useState('');
  const [cidade, setCidade] = useState('');
  const [estado, setEstado] = useState('SP');
  const [showOptionalDetails, setShowOptionalDetails] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setSubmitting(true);

    const trimmedCompany = empresaNome.trim();
    const result = await registerAccount({
      nome,
      email,
      senha,
      telefone: telefone.trim(),
      whatsapp: telefone.trim() || undefined,
      role: trimmedCompany ? 'revenda' : 'vendedor',
      empresa_nome: trimmedCompany || undefined,
      cidade: cidade.trim() || undefined,
      estado: cidade.trim() ? estado : undefined,
    });

    setSubmitting(false);

    if (!result.ok) {
      setErrorMsg(result.error || 'Não foi possível concluir o cadastro.');
      return;
    }

    navigate('/painel?verificar_cadastro=1');
  };

  return (
    <div className="max-w-xl mx-auto px-4 py-6 sm:py-8">
      <div className="bg-white dark:bg-[#09132b] p-6 sm:p-8 rounded-2xl shadow-sm border border-slate-200 dark:border-blue-500/30 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 bg-[#16a34a] text-white rounded-2xl flex items-center justify-center mx-auto">
            <Truck className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">Criar Conta</h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            Uma única conta para salvar favoritos, conversar no chat e anunciar seus veículos.
          </p>
        </div>

        <form onSubmit={handleRegister} className="space-y-4">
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
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1d4ed8] dark:focus:border-[#38bdf8]"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                  className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1d4ed8] dark:focus:border-[#38bdf8]"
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
                  className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1d4ed8] dark:focus:border-[#38bdf8]"
                  required
                />
              </div>
            </div>
          </div>

          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowOptionalDetails((prev) => !prev)}
              aria-expanded={showOptionalDetails}
              className="btn-ui btn-ui-secondary btn-ui-sm w-full justify-between"
            >
              <span>Adicionar WhatsApp, cidade ou nome da loja (opcional)</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${showOptionalDetails ? 'rotate-180' : ''}`}
              />
            </button>
          </div>

          {showOptionalDetails && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-blue-500/20">
              <div className="space-y-1.5">
                <label htmlFor="reg-telefone" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Telefone / WhatsApp
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    id="reg-telefone"
                    type="tel"
                    placeholder="(11) 99999-9999"
                    value={telefone}
                    onChange={(e) => setTelefone(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1d4ed8] dark:focus:border-[#38bdf8]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-empresa-nome" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Nome da Loja / Empresa
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    id="reg-empresa-nome"
                    type="text"
                    placeholder="Opcional (se tiver revenda)"
                    value={empresaNome}
                    onChange={(e) => setEmpresaNome(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1d4ed8] dark:focus:border-[#38bdf8]"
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
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1d4ed8] dark:focus:border-[#38bdf8]"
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
                  className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-4 py-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1d4ed8] dark:focus:border-[#38bdf8]"
                >
                  {BRAZILIAN_UFS.map((uf) => (
                    <option key={uf} value={uf} className="bg-white text-slate-900 dark:bg-[#060f24] dark:text-white">
                      {uf}
                    </option>
                  ))}
                </select>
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

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Ao criar sua conta, você concorda com os{' '}
            <button
              type="button"
              onClick={() => navigate('/institucional/termos')}
              className="text-[#1d4ed8] dark:text-[#38bdf8] font-bold hover:underline cursor-pointer"
            >
              Termos de Uso
            </button>{' '}
            e a{' '}
            <button
              type="button"
              onClick={() => navigate('/institucional/privacidade')}
              className="text-[#1d4ed8] dark:text-[#38bdf8] font-bold hover:underline cursor-pointer"
            >
              Política de Privacidade
            </button>
            .
          </p>

          <button
            type="submit"
            disabled={submitting}
            data-testid="register-submit-btn"
            className="btn-ui btn-ui-success btn-ui-lg w-full"
          >
            {submitting ? 'Criando Conta...' : 'Criar Conta'}
          </button>
        </form>

        <div className="text-center pt-1">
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
