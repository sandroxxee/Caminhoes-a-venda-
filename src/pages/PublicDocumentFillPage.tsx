import React, { useEffect, useState } from 'react';
import {
  FileSignature,
  CheckCircle2,
  AlertCircle,
  Clock,
  ShieldCheck,
  Truck,
  User,
  CreditCard,
  Send,
  Loader2,
  MessageCircle,
  ArrowLeft,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatCurrencyBRL } from '../utils/bankValuation';
import { formatBrazilianDocument, PAYMENT_METHOD_OPTIONS } from '../utils/salesReceipt';
import { CONTRACT_PAYMENT_MODES } from '../utils/salesContract';
import {
  buildClientSubmittedWhatsappReplyUrl,
  DOCUMENT_FILL_CLIENT_ROLE_LABELS,
  type DocumentFillSubmittedData,
  type PublicDocumentFillView,
} from '../utils/documentFillRequest';
import {
  fetchPublicDocumentFillApi,
  submitPublicDocumentFillApi,
} from '../services/documentFillService';

interface PublicDocumentFillPageProps {
  token: string;
}

export const PublicDocumentFillPage: React.FC<PublicDocumentFillPageProps> = ({ token }) => {
  const { navigate } = useApp();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formInfo, setFormInfo] = useState<PublicDocumentFillView | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedOk, setSubmittedOk] = useState(false);

  const [fields, setFields] = useState<DocumentFillSubmittedData>({
    nomeCompleto: '',
    cpfCnpj: '',
    rgIeCnh: '',
    telefone: '',
    email: '',
    endereco: '',
    cidadeUf: '',
    placa: '',
    renavam: '',
    chassi: '',
    cor: '',
    formaPagamentoPreferida: '',
    valorMinimoAutorizado: null,
    bancoInstituicao: '',
    agenciaGerente: '',
    pendenciasObservacoes: '',
    consentimentoConfirmado: false,
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    void fetchPublicDocumentFillApi(token).then((res) => {
      if (!active) return;
      if (!res.ok) {
        setLoadError(res.error);
        setFormInfo(null);
      } else {
        setFormInfo(res.form);
        if (res.form.recipientName) {
          setFields((prev) => ({
            ...prev,
            nomeCompleto: prev.nomeCompleto || res.form.recipientName,
          }));
        }
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [token]);

  const updateField = <K extends keyof DocumentFillSubmittedData>(
    key: K,
    value: DocumentFillSubmittedData[K]
  ) => {
    setFields((prev) => ({ ...prev, [key]: value }));
    if (submitError) setSubmitError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !formInfo) return;
    setSubmitting(true);
    setSubmitError(null);
    const res = await submitPublicDocumentFillApi(token, fields);
    setSubmitting(false);
    if (!res.ok) {
      setSubmitError(res.error);
      return;
    }
    setFormInfo(res.form);
    setSubmittedOk(true);
  };

  const inputCls =
    'w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-blue-500/30 bg-white dark:bg-[#060f24] text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1877f2]';
  const labelCls = 'block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5';

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#1877f2] mx-auto" />
        <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
          Carregando formulário seguro de preenchimento...
        </p>
      </div>
    );
  }

  if (loadError || !formInfo) {
    return (
      <div className="max-w-xl mx-auto px-4 py-14">
        <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-7 text-center space-y-4 shadow-lg">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400 flex items-center justify-center">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white">
            Formulário indisponível
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {loadError || 'Este link não foi encontrado ou foi revogado pelo vendedor.'}
          </p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="px-5 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#1465d1] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Ir para o Portal
          </button>
        </div>
      </div>
    );
  }

  const isExpired = formInfo.status === 'expirado';
  const isAlreadyCompleted =
    submittedOk || formInfo.status === 'preenchido' || formInfo.status === 'finalizado';

  const vehicleName = `${formInfo.vehicleSnapshot.marca} ${formInfo.vehicleSnapshot.modelo} (${formInfo.vehicleSnapshot.anoFabricacao}/${formInfo.vehicleSnapshot.anoModelo})`;
  const whatsappNotifyUrl = buildClientSubmittedWhatsappReplyUrl(
    formInfo.sellerDisplay.whatsapp,
    vehicleName,
    formInfo.documentType,
    fields.nomeCompleto || formInfo.recipientName
  );

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 sm:py-10 space-y-6">
      {/* Header Card */}
      <div className="bg-[#071127] text-white border border-blue-500/30 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#1877f2]/20 border border-sky-400/35 text-sky-300 flex items-center justify-center shrink-0">
              <FileSignature className="w-6 h-6" />
            </div>
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                Preenchimento de Dados · {formInfo.sellerDisplay.empresa || formInfo.sellerDisplay.nome}
              </p>
              <h1 className="text-lg sm:text-xl font-black leading-tight">
                {formInfo.documentLabel}
              </h1>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[11px] font-bold shrink-0">
            <ShieldCheck className="w-3.5 h-3.5" /> Link Seguro
          </span>
        </div>

        {/* Vehicle Reference Card */}
        <div className="flex items-center gap-3.5 p-3.5 rounded-xl bg-white/5 border border-white/10">
          {formInfo.vehicleSnapshot.thumbnailUrl ? (
            <img
              src={formInfo.vehicleSnapshot.thumbnailUrl}
              alt={formInfo.vehicleSnapshot.titulo}
              className="w-20 h-14 rounded-lg object-cover shrink-0 border border-white/15"
            />
          ) : (
            <div className="w-20 h-14 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
              <Truck className="w-6 h-6 text-sky-300" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs sm:text-sm font-extrabold text-white truncate">{vehicleName}</p>
            <p className="text-xs text-slate-300 truncate">
              {[formInfo.vehicleSnapshot.cidade, formInfo.vehicleSnapshot.estado]
                .filter(Boolean)
                .join(' - ')}
              {formInfo.vehicleSnapshot.tracao ? ` · ${formInfo.vehicleSnapshot.tracao}` : ''}
            </p>
            {formInfo.vehicleSnapshot.preco > 0 && (
              <p className="text-xs font-black text-amber-300 mt-0.5">
                Valor de referência: {formatCurrencyBRL(formInfo.vehicleSnapshot.preco)}
              </p>
            )}
          </div>
        </div>

        {formInfo.requestNote && (
          <div className="text-xs text-sky-100 bg-sky-500/10 border border-sky-400/25 rounded-xl px-3.5 py-2.5">
            <strong>Recado do vendedor:</strong> {formInfo.requestNote}
          </div>
        )}
      </div>

      {/* Expired State */}
      {isExpired && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-500/35 rounded-2xl p-6 text-center space-y-3">
          <Clock className="w-8 h-8 text-amber-600 dark:text-amber-400 mx-auto" />
          <h2 className="text-lg font-black text-amber-900 dark:text-amber-200">
            Este link de preenchimento expirou
          </h2>
          <p className="text-sm text-amber-800 dark:text-amber-300">
            Por segurança, os links de coleta de dados possuem prazo limitado. Peça ao vendedor um novo link pelo WhatsApp.
          </p>
        </div>
      )}

      {/* Completed / Submitted State */}
      {!isExpired && isAlreadyCompleted && (
        <div
          data-testid="public-doc-fill-success"
          className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-500/35 rounded-2xl p-6 sm:p-7 text-center space-y-4"
        >
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-xl font-black text-emerald-900 dark:text-emerald-200">
              Dados enviados com sucesso!
            </h2>
            <p className="text-sm text-emerald-800 dark:text-emerald-300 max-w-md mx-auto">
              O vendedor já recebeu suas informações automaticamente no painel para gerar a versão final do <strong>{formInfo.documentLabel}</strong> em PDF.
            </p>
          </div>
          {whatsappNotifyUrl && (
            <div className="pt-2">
              <a
                href={whatsappNotifyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#25d366] hover:bg-[#1fb858] text-white text-sm font-extrabold shadow-lg transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                Avisar no WhatsApp que já preenchi
              </a>
            </div>
          )}
        </div>
      )}

      {/* Active Fill Form */}
      {!isExpired && !isAlreadyCompleted && (
        <form
          onSubmit={handleSubmit}
          data-testid="public-doc-fill-form"
          className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 rounded-2xl p-5 sm:p-6 space-y-6 shadow-sm"
        >
          {submitError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 text-red-700 dark:text-red-300 text-xs font-bold flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Section 1: Personal / Company Data */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-blue-500/15">
              <User className="w-4 h-4 text-[#1877f2]" />
              <h2 className="text-sm font-black text-slate-900 dark:text-white">
                1. Dados do {DOCUMENT_FILL_CLIENT_ROLE_LABELS[formInfo.documentType]}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="fill-nome" className={labelCls}>
                  Nome Completo ou Razão Social *
                </label>
                <input
                  id="fill-nome"
                  type="text"
                  required
                  value={fields.nomeCompleto}
                  onChange={(e) => updateField('nomeCompleto', e.target.value)}
                  placeholder="Ex.: João Carlos da Silva ou Transportadora Silva Ltda"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="fill-cpf" className={labelCls}>
                  CPF ou CNPJ *
                </label>
                <input
                  id="fill-cpf"
                  type="text"
                  required
                  value={fields.cpfCnpj}
                  onChange={(e) => updateField('cpfCnpj', e.target.value)}
                  onBlur={() => updateField('cpfCnpj', formatBrazilianDocument(fields.cpfCnpj))}
                  placeholder="000.000.000-00 ou 00.000.000/0001-00"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="fill-rg" className={labelCls}>
                  RG / CNH ou Inscrição Estadual
                </label>
                <input
                  id="fill-rg"
                  type="text"
                  value={fields.rgIeCnh}
                  onChange={(e) => updateField('rgIeCnh', e.target.value)}
                  placeholder="Ex.: 12.345.678-9 SSP/PR"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="fill-tel" className={labelCls}>
                  WhatsApp / Telefone com DDD *
                </label>
                <input
                  id="fill-tel"
                  type="tel"
                  required
                  value={fields.telefone}
                  onChange={(e) => updateField('telefone', e.target.value)}
                  placeholder="(41) 99999-9999"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="fill-email" className={labelCls}>
                  E-mail (opcional)
                </label>
                <input
                  id="fill-email"
                  type="email"
                  value={fields.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  placeholder="seuemail@exemplo.com.br"
                  className={inputCls}
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="fill-endereco" className={labelCls}>
                  Endereço Completo (Rua, Número, Bairro){' '}
                  {formInfo.documentType !== 'carta_bancaria' ? '*' : '(opcional)'}
                </label>
                <input
                  id="fill-endereco"
                  type="text"
                  required={formInfo.documentType !== 'carta_bancaria'}
                  value={fields.endereco}
                  onChange={(e) => updateField('endereco', e.target.value)}
                  placeholder="Ex.: Av. Brasil, 1250 - Centro - CEP 80000-000"
                  className={inputCls}
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="fill-cidade" className={labelCls}>
                  Cidade / UF
                </label>
                <input
                  id="fill-cidade"
                  type="text"
                  value={fields.cidadeUf}
                  onChange={(e) => updateField('cidadeUf', e.target.value)}
                  placeholder="Ex.: Curitiba / PR"
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          {/* Section 2: Vehicle Document Details (if requested) */}
          {formInfo.askVehicleDocs && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-blue-500/15">
                <Truck className="w-4 h-4 text-[#1877f2]" />
                <h2 className="text-sm font-black text-slate-900 dark:text-white">
                  2. Dados Complementares do Veículo (se aplicável)
                </h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Preencha apenas os dados que estiverem em mãos; o vendedor conferirá tudo antes do PDF final.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="fill-placa" className={labelCls}>
                    Placa
                  </label>
                  <input
                    id="fill-placa"
                    type="text"
                    value={fields.placa}
                    onChange={(e) => updateField('placa', e.target.value.toUpperCase())}
                    placeholder="ABC1D23"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="fill-renavam" className={labelCls}>
                    RENAVAM
                  </label>
                  <input
                    id="fill-renavam"
                    type="text"
                    value={fields.renavam}
                    onChange={(e) => updateField('renavam', e.target.value)}
                    placeholder="00000000000"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="fill-chassi" className={labelCls}>
                    Número do Chassi
                  </label>
                  <input
                    id="fill-chassi"
                    type="text"
                    value={fields.chassi}
                    onChange={(e) => updateField('chassi', e.target.value.toUpperCase())}
                    placeholder="17 caracteres do chassi"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="fill-cor" className={labelCls}>
                    Cor Predominante
                  </label>
                  <input
                    id="fill-cor"
                    type="text"
                    value={fields.cor}
                    onChange={(e) => updateField('cor', e.target.value)}
                    placeholder="Ex.: Branca"
                    className={inputCls}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Section 3: Document-Specific Preferences */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-blue-500/15">
              <CreditCard className="w-4 h-4 text-[#1877f2]" />
              <h2 className="text-sm font-black text-slate-900 dark:text-white">
                {formInfo.askVehicleDocs ? '3.' : '2.'} Condições & Observações
              </h2>
            </div>

            {formInfo.documentType === 'contrato' && (
              <div>
                <label htmlFor="fill-pagamento" className={labelCls}>
                  Modalidade de Pagamento Combinada (opcional)
                </label>
                <select
                  id="fill-pagamento"
                  value={fields.formaPagamentoPreferida}
                  onChange={(e) => updateField('formaPagamentoPreferida', e.target.value)}
                  className={inputCls}
                >
                  <option value="">Manter combinação padrão com o vendedor</option>
                  {CONTRACT_PAYMENT_MODES.map((mode) => (
                    <option key={mode} value={mode}>
                      {mode}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {formInfo.documentType === 'recibo' && (
              <div>
                <label htmlFor="fill-pagamento-recibo" className={labelCls}>
                  Forma de Pagamento (opcional)
                </label>
                <select
                  id="fill-pagamento-recibo"
                  value={fields.formaPagamentoPreferida}
                  onChange={(e) => updateField('formaPagamentoPreferida', e.target.value)}
                  className={inputCls}
                >
                  <option value="">Manter padrão informado pelo vendedor</option>
                  {PAYMENT_METHOD_OPTIONS.map((mode) => (
                    <option key={mode} value={mode}>
                      {mode}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {formInfo.documentType === 'autorizacao' && (
              <div>
                <label htmlFor="fill-valor-min" className={labelCls}>
                  Valor Mínimo Autorizado para Venda (R$ - opcional)
                </label>
                <input
                  id="fill-valor-min"
                  type="number"
                  min={0}
                  step="100"
                  value={fields.valorMinimoAutorizado ?? ''}
                  onChange={(e) =>
                    updateField(
                      'valorMinimoAutorizado',
                      e.target.value ? Number(e.target.value) : null
                    )
                  }
                  placeholder="Ex.: 480000"
                  className={inputCls}
                />
              </div>
            )}

            {formInfo.documentType === 'carta_bancaria' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="fill-banco" className={labelCls}>
                    Banco / Financeira
                  </label>
                  <input
                    id="fill-banco"
                    type="text"
                    value={fields.bancoInstituicao}
                    onChange={(e) => updateField('bancoInstituicao', e.target.value)}
                    placeholder="Ex.: Bradesco, Itaú, Sicredi, BNDES..."
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="fill-agencia" className={labelCls}>
                    Agência / Gerente (opcional)
                  </label>
                  <input
                    id="fill-agencia"
                    type="text"
                    value={fields.agenciaGerente}
                    onChange={(e) => updateField('agenciaGerente', e.target.value)}
                    placeholder="Ex.: Ag. 1234 - Gerente Maria"
                    className={inputCls}
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="fill-obs" className={labelCls}>
                {formInfo.documentType === 'autorizacao'
                  ? 'Pendências conhecidas ou observações sobre o veículo (opcional)'
                  : 'Observações adicionais para constar no documento (opcional)'}
              </label>
              <textarea
                id="fill-obs"
                rows={3}
                value={fields.pendenciasObservacoes}
                onChange={(e) => updateField('pendenciasObservacoes', e.target.value)}
                placeholder="Se houver algum detalhe importante combinado com o vendedor, informe aqui..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-blue-500/30 bg-white dark:bg-[#060f24] text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1877f2]"
              />
            </div>
          </div>

          {/* Consent checkbox */}
          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 cursor-pointer">
            <input
              type="checkbox"
              required
              checked={fields.consentimentoConfirmado}
              onChange={(e) => updateField('consentimentoConfirmado', e.target.checked)}
              className="mt-1 w-4 h-4 accent-[#1877f2] rounded shrink-0"
            />
            <span className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Confirmo que os dados informados acima são verdadeiros e autorizo seu uso exclusivo para emissão do documento <strong>{formInfo.documentLabel}</strong> referente ao veículo selecionado.
            </span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            data-testid="public-doc-fill-submit"
            className="w-full h-12 rounded-xl bg-[#1877f2] hover:bg-[#1465d1] disabled:bg-slate-400 text-white text-sm font-black inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg transition-colors"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Enviando dados com segurança...
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                Enviar Dados para Gerar o PDF Final
              </>
            )}
          </button>
        </form>
      )}
    </div>
  );
};
