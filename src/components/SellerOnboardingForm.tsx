import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import {
  BRAZILIAN_UFS,
  validateSellerActivationRequirements,
} from '../utils/accessControl';
import {
  Truck,
  Store,
  Phone,
  MessageCircle,
  MapPin,
  Building2,
  Globe,
  Facebook,
  Instagram,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  ArrowRight,
} from 'lucide-react';

export interface SellerOnboardingFormProps {
  /** Default seller account type selected in the form */
  defaultRole?: 'vendedor' | 'revenda';
  /** Heading displayed above the form */
  title?: string;
  /** Subtitle explaining why extra fields are requested now */
  subtitle?: string;
  /** Label for the submit CTA button */
  submitLabel?: string;
  /** Optional callback invoked right after profile upgrade succeeds */
  onSuccess?: (newRole: 'vendedor' | 'revenda') => void;
  /** Optional cancel handler when shown inline */
  onCancel?: () => void;
}

export const SellerOnboardingForm: React.FC<SellerOnboardingFormProps> = ({
  defaultRole,
  title = 'Ativar Perfil de Vendedor ou Loja / Revenda',
  subtitle = 'Complete seus dados comerciais para publicar anúncios, receber contatos no WhatsApp e acessar ferramentas de venda.',
  submitLabel = 'Salvar Dados e Liberar Anúncios',
  onSuccess,
  onCancel,
}) => {
  const { currentUser, userRole, updateCurrentUserProfile } = useApp();

  const initialTargetRole: 'vendedor' | 'revenda' =
    defaultRole || (userRole === 'revenda' ? 'revenda' : 'vendedor');

  const [targetRole, setTargetRole] = useState<'vendedor' | 'revenda'>(initialTargetRole);
  const [nome, setNome] = useState(currentUser?.nome || '');
  const [telefone, setTelefone] = useState(currentUser?.telefone || currentUser?.whatsapp || '');
  const [whatsapp, setWhatsapp] = useState(currentUser?.whatsapp || currentUser?.telefone || '');
  const [cidade, setCidade] = useState(currentUser?.cidade || '');
  const [estado, setEstado] = useState(currentUser?.estado || 'SP');
  const [empresaNome, setEmpresaNome] = useState(currentUser?.empresa_nome || '');
  const [empresaUrl, setEmpresaUrl] = useState(currentUser?.empresa_url || '');
  const [facebookUrl, setFacebookUrl] = useState(currentUser?.facebook_url || '');
  const [instagramUrl, setInstagramUrl] = useState(currentUser?.instagram_url || '');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUser) return;
    setNome(currentUser.nome || '');
    setTelefone(currentUser.telefone || currentUser.whatsapp || '');
    setWhatsapp(currentUser.whatsapp || currentUser.telefone || '');
    setCidade(currentUser.cidade || '');
    setEstado(currentUser.estado || 'SP');
    setEmpresaNome(currentUser.empresa_nome || '');
    setEmpresaUrl(currentUser.empresa_url || '');
    setFacebookUrl(currentUser.facebook_url || '');
    setInstagramUrl(currentUser.instagram_url || '');
  }, [currentUser]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const effectivePhone = telefone.trim() || whatsapp.trim();
    const effectiveWhatsapp = whatsapp.trim() || telefone.trim();

    const preCheck = validateSellerActivationRequirements({
      role: targetRole,
      telefone: effectivePhone,
      whatsapp: effectiveWhatsapp,
      cidade: cidade.trim(),
      estado,
      empresa_nome: empresaNome.trim(),
    });
    if (!preCheck.ok) {
      setErrorMsg(preCheck.error);
      return;
    }

    setSubmitting(true);
    const res = await updateCurrentUserProfile({
      nome: nome.trim(),
      telefone: effectivePhone,
      whatsapp: effectiveWhatsapp,
      cidade: cidade.trim(),
      estado,
      empresa_nome: targetRole === 'revenda' ? empresaNome.trim() : empresaNome.trim() || undefined,
      empresa_url: empresaUrl.trim() || undefined,
      facebook_url: facebookUrl.trim() || undefined,
      instagram_url: instagramUrl.trim() || undefined,
      ...(userRole !== 'admin' ? { role: targetRole } : {}),
    });
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'Não foi possível salvar seus dados de anunciante.');
      return;
    }

    setSuccessMsg(
      targetRole === 'revenda'
        ? 'Perfil Loja / Revenda ativado com sucesso! Você já pode publicar e gerenciar seu estoque.'
        : 'Perfil de Vendedor ativado com sucesso! Você já pode publicar seus anúncios.'
    );
    onSuccess?.(targetRole);
  };

  return (
    <div
      data-testid="seller-onboarding-form"
      className="bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-3xl p-6 sm:p-8 shadow-sm dark:shadow-xl space-y-6"
    >
      <div className="space-y-2 border-b border-slate-200 dark:border-blue-500/20 pb-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-[#4ade80] text-[11px] font-extrabold uppercase tracking-wider">
          <Truck className="w-3.5 h-3.5" /> Formulário para Anunciar
        </div>
        <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">{title}</h2>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{subtitle}</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Account type selector: Vendedor Particular vs Loja / Revenda */}
        <div className="space-y-2">
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#1d4ed8] dark:text-[#38bdf8] block">
            1. Como você deseja anunciar?
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              data-testid="onboarding-role-vendedor"
              onClick={() => setTargetRole('vendedor')}
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-1.5 ${
                targetRole === 'vendedor'
                  ? 'bg-blue-50 dark:bg-blue-600/20 border-[#1877f2] dark:border-[#38bdf8] shadow-sm'
                  : 'bg-slate-50 dark:bg-[#050c1d] border-slate-200 dark:border-blue-500/20 hover:border-blue-400/60'
              }`}
            >
              <div className="flex items-center gap-2">
                <Truck
                  className={`w-4 h-4 ${
                    targetRole === 'vendedor' ? 'text-[#1877f2] dark:text-[#38bdf8]' : 'text-slate-400'
                  }`}
                />
                <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Vendedor Particular / Frota
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                Ideal para autônomos e transportadoras anunciando caminhões, carretas ou implementos.
              </p>
            </button>

            <button
              type="button"
              data-testid="onboarding-role-revenda"
              onClick={() => setTargetRole('revenda')}
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-1.5 ${
                targetRole === 'revenda'
                  ? 'bg-violet-50 dark:bg-violet-600/20 border-violet-600 dark:border-violet-400 shadow-sm'
                  : 'bg-slate-50 dark:bg-[#050c1d] border-slate-200 dark:border-blue-500/20 hover:border-violet-400/60'
              }`}
            >
              <div className="flex items-center gap-2">
                <Store
                  className={`w-4 h-4 ${
                    targetRole === 'revenda' ? 'text-violet-600 dark:text-violet-300' : 'text-slate-400'
                  }`}
                />
                <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Loja / Revenda Parceira
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                Libera painel completo de estoque (/painel/anuncios), vitrine da loja e Central de Divulgação.
              </p>
            </button>
          </div>
        </div>

        {/* Commercial details */}
        <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-blue-500/20">
          <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-[#4ade80] block">
            2. Dados de Contato e Localização para o Anúncio
          </span>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="onb-nome" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Nome do Responsável *
              </label>
              <input
                id="onb-nome"
                type="text"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex: João Carlos da Silva"
                required
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
              />
            </div>

            {targetRole === 'revenda' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="onb-empresa"
                  className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1"
                >
                  <Building2 className="w-3.5 h-3.5 text-violet-600 dark:text-violet-300" />
                  Nome da Loja / Revenda *
                </label>
                <input
                  id="onb-empresa"
                  type="text"
                  value={empresaNome}
                  onChange={(e) => setEmpresaNome(e.target.value)}
                  placeholder="Ex: Sul Pesados Caminhões Ltda"
                  required
                  className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-violet-500 dark:focus:border-violet-400"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="onb-telefone"
                className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1"
              >
                <Phone className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                Telefone com DDD *
              </label>
              <input
                id="onb-telefone"
                type="tel"
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
                placeholder="(11) 99999-9999"
                required
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="onb-whatsapp"
                className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#16a34a] dark:text-[#25d366]" />
                WhatsApp Comercial
              </label>
              <input
                id="onb-whatsapp"
                type="tel"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="(usa o telefone acima se vazio)"
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 dark:focus:border-[#4ade80]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="onb-cidade"
                className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1"
              >
                <MapPin className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                Cidade *
              </label>
              <input
                id="onb-cidade"
                type="text"
                value={cidade}
                onChange={(e) => setCidade(e.target.value)}
                placeholder="Ex: Curitiba"
                required
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="onb-estado" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Estado (UF) *
              </label>
              <select
                id="onb-estado"
                value={estado}
                onChange={(e) => setEstado(e.target.value)}
                required
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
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

        {/* Optional storefront / social links */}
        <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-blue-500/20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              3. Site e Redes Sociais
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Opcional — aumenta a confiança do comprador</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="onb-site"
                className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1"
              >
                <Globe className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" /> Site da Loja
              </label>
              <input
                id="onb-site"
                type="text"
                value={empresaUrl}
                onChange={(e) => setEmpresaUrl(e.target.value)}
                placeholder="https://sualoja.com.br"
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="onb-instagram"
                className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1"
              >
                <Instagram className="w-3.5 h-3.5 text-pink-600 dark:text-pink-400" /> Instagram
              </label>
              <input
                id="onb-instagram"
                type="text"
                value={instagramUrl}
                onChange={(e) => setInstagramUrl(e.target.value)}
                placeholder="@sualoja"
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="onb-facebook"
                className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1"
              >
                <Facebook className="w-3.5 h-3.5 text-[#1877f2]" /> Facebook
              </label>
              <input
                id="onb-facebook"
                type="text"
                value={facebookUrl}
                onChange={(e) => setFacebookUrl(e.target.value)}
                placeholder="facebook.com/sualoja"
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400"
              />
            </div>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            data-testid="seller-onboarding-error"
            className="rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-500/45 px-4 py-3 text-xs text-red-700 dark:text-red-100 flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            data-testid="seller-onboarding-success"
            className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-500/40 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-[#4ade80] shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 px-4 py-3 text-[11px] text-slate-600 dark:text-slate-300 flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-[#4ade80] shrink-0 mt-0.5" />
          <span>
            Seus dados são validados no servidor antes de liberar o painel de anúncios e podem ser editados depois em Meu Perfil. Como anunciante independente, você é responsável pelas informações, fotos, preços, disponibilidade e negociação direta dos veículos publicados.
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-[#050c1d] dark:hover:bg-slate-800 border border-slate-200 dark:border-blue-500/25 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Agora não
            </button>
          )}
          <button
            type="submit"
            disabled={submitting}
            data-testid="seller-onboarding-submit"
            className="px-6 py-3 rounded-2xl bg-gradient-to-b from-[#25d366] to-[#15803d] hover:from-[#2ae06d] hover:to-[#169c46] disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold shadow-lg inline-flex items-center gap-2 cursor-pointer transition"
          >
            <span>{submitting ? 'Salvando dados...' : submitLabel}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
};
