import React, { useState } from 'react';
import { ShieldCheck, X, AlertTriangle, CheckCircle2, Building2, User, Truck, Briefcase } from 'lucide-react';
import type { UserProfile } from '../types';
import { BRAZILIAN_UFS } from '../utils/accessControl';
import {
  formatDocumentInput,
  type VerificationAdvertiserProfile,
  type VerificationPhotoOrigin,
} from '../utils/accountVerification';
import { submitAccountVerificationApi } from '../services/adminPersistenceService';

interface AccountVerificationModalProps {
  user: UserProfile;
  onVerified: (updatedUser: UserProfile) => void;
  onClose: () => void;
}

export const AccountVerificationModal: React.FC<AccountVerificationModalProps> = ({
  user,
  onVerified,
  onClose,
}) => {
  const [perfil, setPerfil] = useState<VerificationAdvertiserProfile>(
    user.cadastro_perfil || (user.role === 'revenda' || user.empresa_nome ? 'revenda' : 'proprietario')
  );
  const [documento, setDocumento] = useState('');
  const [whatsapp, setWhatsapp] = useState(user.whatsapp || user.telefone || '');
  const [cidade, setCidade] = useState(user.cidade || '');
  const [estado, setEstado] = useState(user.estado || 'SP');
  const [empresaNome, setEmpresaNome] = useState(user.empresa_nome || '');
  const [tipoVeiculo, setTipoVeiculo] = useState(user.cadastro_tipo_veiculo || 'Caminhões e Cavalos Mecânicos');
  const [origemFotos, setOrigemFotos] = useState<VerificationPhotoOrigin>(
    user.cadastro_origem_fotos || (user.role === 'revenda' ? 'banco_revenda' : 'fotos_proprias')
  );
  const [autorizacaoAnunciar, setAutorizacaoAnunciar] = useState(true);
  const [confirmaProcedencia, setConfirmaProcedencia] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setSubmitting(true);

    const res = await submitAccountVerificationApi({
      perfil,
      documento,
      whatsapp,
      cidade,
      estado,
      empresa_nome:
        perfil === 'revenda' || perfil === 'transportadora' || empresaNome.trim()
          ? empresaNome
          : undefined,
      tipo_veiculo: tipoVeiculo,
      autorizacao_anunciar: autorizacaoAnunciar,
      origem_fotos: origemFotos,
      confirma_procedencia: confirmaProcedencia,
    });

    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Não foi possível validar seu cadastro.');
      return;
    }

    const updatedUser: UserProfile = res.user || {
      ...user,
      cadastro_conferido: true,
      cadastro_conferido_em: res.verification?.cadastro_conferido_em || new Date().toISOString(),
      cadastro_perfil: res.verification?.cadastro_perfil || perfil,
      cadastro_documento_tipo: res.verification?.cadastro_documento_tipo,
      cadastro_documento_mascarado: res.verification?.cadastro_documento_mascarado,
      cadastro_tipo_veiculo: tipoVeiculo,
      cadastro_autorizacao_anunciar: autorizacaoAnunciar,
      cadastro_origem_fotos: origemFotos,
      whatsapp,
      cidade,
      estado,
      ...(empresaNome ? { empresa_nome: empresaNome } : {}),
    };
    setDoneMsg(res.message || 'Cadastro conferido com sucesso!');
    onVerified(updatedUser);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-verification-title"
      data-testid="account-verification-modal"
    >
      <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-3xl shadow-2xl w-full max-w-xl overflow-hidden my-auto">
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 dark:border-blue-500/20">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#1877f2]/15 text-[#1877f2] dark:text-[#38bdf8] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="account-verification-title"
                className="text-base font-black text-slate-900 dark:text-white"
              >
                Conferir Cadastro da Conta
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Valide sua atuação e origem dos veículos para ativar o selo Cadastro Conferido.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6">
          {doneMsg ? (
            <div className="text-center space-y-4 py-4">
              <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
              <div className="space-y-1">
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Cadastro Conferido Ativado!
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">{doneMsg}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
              >
                Continuar no Painel
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                  1. Qual o seu perfil como anunciante? *
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'proprietario', label: 'Proprietário', Icon: User },
                    { id: 'revenda', label: 'Revenda / Loja', Icon: Building2 },
                    { id: 'transportadora', label: 'Transportadora', Icon: Truck },
                    { id: 'intermediario', label: 'Intermediário', Icon: Briefcase },
                  ].map((opt) => {
                    const active =
                      perfil === opt.id || (perfil === 'particular' && opt.id === 'proprietario');
                    const Icon = opt.Icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPerfil(opt.id as VerificationAdvertiserProfile)}
                        className={`p-2.5 rounded-xl border text-[11px] font-extrabold flex flex-col items-center justify-center gap-1 cursor-pointer transition ${
                          active
                            ? 'bg-blue-50 dark:bg-blue-500/20 border-[#1877f2] text-[#1877f2] dark:text-[#38bdf8]'
                            : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="verify-documento"
                    className="text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    2. CPF ou CNPJ *
                  </label>
                  <input
                    id="verify-documento"
                    type="text"
                    required
                    value={documento}
                    onChange={(e) => setDocumento(formatDocumentInput(e.target.value))}
                    placeholder={
                      perfil === 'revenda' || perfil === 'transportadora'
                        ? '00.000.000/0001-00'
                        : '000.000.000-00'
                    }
                    className="w-full rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                  />
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    Usado apenas para validação interna — nunca exibido publicamente.
                  </span>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="verify-whatsapp"
                    className="text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    3. WhatsApp principal *
                  </label>
                  <input
                    id="verify-whatsapp"
                    type="tel"
                    required
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    placeholder="(11) 99999-9999"
                    className="w-full rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="sm:col-span-2 space-y-1.5">
                  <label
                    htmlFor="verify-cidade"
                    className="text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    4. Cidade de atuação *
                  </label>
                  <input
                    id="verify-cidade"
                    type="text"
                    required
                    value={cidade}
                    onChange={(e) => setCidade(e.target.value)}
                    placeholder="Ex: Curitiba"
                    className="w-full rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="verify-estado"
                    className="text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    UF *
                  </label>
                  <select
                    id="verify-estado"
                    value={estado}
                    onChange={(e) => setEstado(e.target.value)}
                    className="w-full rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                  >
                    {BRAZILIAN_UFS.map((uf) => (
                      <option key={uf} value={uf}>
                        {uf}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="verify-tipo-veiculo"
                    className="text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    5. Tipo principal de veículo
                  </label>
                  <select
                    id="verify-tipo-veiculo"
                    value={tipoVeiculo}
                    onChange={(e) => setTipoVeiculo(e.target.value)}
                    className="w-full rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="Caminhões e Cavalos Mecânicos">Caminhões e Cavalos Mecânicos</option>
                    <option value="Carretas e Implementos">Carretas e Implementos</option>
                    <option value="Ônibus e Micro-ônibus">Ônibus e Micro-ônibus</option>
                    <option value="Máquinas e Linha Amarela / Agrícola">Máquinas / Agrícola</option>
                    <option value="Utilitários e Peças">Utilitários e Peças</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="verify-origem-fotos"
                    className="text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    6. Origem das fotografias
                  </label>
                  <select
                    id="verify-origem-fotos"
                    value={origemFotos}
                    onChange={(e) => setOrigemFotos(e.target.value as VerificationPhotoOrigin)}
                    className="w-full rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="fotos_proprias">Fotos próprias no pátio/veículo</option>
                    <option value="banco_revenda">Acervo oficial da loja/transportadora</option>
                    <option value="autorizadas_proprietario">Fotos autorizadas pelo proprietário</option>
                  </select>
                </div>
              </div>

              {(perfil === 'revenda' || perfil === 'transportadora') && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="verify-empresa"
                    className="text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    Nome da {perfil === 'transportadora' ? 'Transportadora' : 'Revenda / Loja'} *
                  </label>
                  <input
                    id="verify-empresa"
                    type="text"
                    required
                    value={empresaNome}
                    onChange={(e) => setEmpresaNome(e.target.value)}
                    placeholder="Ex: Sul Pesados Caminhões"
                    className="w-full rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              )}

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autorizacaoAnunciar}
                  onChange={(e) => setAutorizacaoAnunciar(e.target.checked)}
                  className="mt-0.5 accent-[#1877f2]"
                  data-testid="verify-autorizacao-checkbox"
                />
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 leading-relaxed">
                  7. Confirmo que possuo propriedade ou autorização expressa do proprietário para anunciar e negociar os veículos publicados.
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmaProcedencia}
                  onChange={(e) => setConfirmaProcedencia(e.target.checked)}
                  className="mt-0.5 accent-[#1877f2]"
                  data-testid="verify-procedencia-checkbox"
                />
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 leading-relaxed">
                  8. Declaro que os veículos anunciados nesta conta possuem procedência real, fotos verdadeiras e documentação informada com transparência.
                </span>
              </label>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-500/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-200 flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Fazer depois
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  data-testid="submit-account-verification-btn"
                  className="px-5 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#1465d1] disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {submitting ? 'Validando...' : 'Confirmar e Ativar Selo'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
