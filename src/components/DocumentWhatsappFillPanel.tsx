import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  MessageCircle,
  Copy,
  Check,
  RefreshCw,
  Send,
  ExternalLink,
  Trash2,
  Loader2,
  CheckCircle2,
  Clock,
  FileCheck2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  UserCheck,
} from 'lucide-react';
import type { TruckItem } from '../types';
import {
  buildDocumentFillPublicUrl,
  buildDocumentFillWhatsappUrl,
  DOCUMENT_FILL_TYPE_LABELS,
  type DocumentFillRequest,
  type DocumentFillType,
} from '../utils/documentFillRequest';
import {
  createDocumentFillRequestApi,
  deleteDocumentFillRequestApi,
  listDocumentFillRequestsApi,
} from '../services/documentFillService';

interface DocumentWhatsappFillPanelProps {
  variant: 'hub' | 'modal';
  truck: TruckItem | null;
  lockedDocumentType?: DocumentFillType;
  sellerName?: string;
  sellerEmpresa?: string;
  sellerWhatsapp?: string;
  onApplyReceivedRequest: (request: DocumentFillRequest) => void;
  onNotify?: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
  externalRefreshKey?: number;
}

const DOC_TYPES: DocumentFillType[] = ['contrato', 'recibo', 'autorizacao', 'carta_bancaria'];

export const DocumentWhatsappFillPanel: React.FC<DocumentWhatsappFillPanelProps> = ({
  variant,
  truck,
  lockedDocumentType,
  sellerName,
  sellerEmpresa,
  sellerWhatsapp,
  onApplyReceivedRequest,
  onNotify,
  externalRefreshKey = 0,
}) => {
  const [expanded, setExpanded] = useState(variant === 'hub');
  const [docType, setDocType] = useState<DocumentFillType>(lockedDocumentType || 'contrato');
  const [recipientName, setRecipientName] = useState('');
  const [recipientWhatsapp, setRecipientWhatsapp] = useState('');
  const [requestNote, setRequestNote] = useState('');
  const [askVehicleDocs, setAskVehicleDocs] = useState(true);

  const [creating, setCreating] = useState(false);
  const [lastCreated, setLastCreated] = useState<DocumentFillRequest | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [requests, setRequests] = useState<DocumentFillRequest[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  useEffect(() => {
    if (lockedDocumentType) setDocType(lockedDocumentType);
  }, [lockedDocumentType]);

  const loadRequests = useCallback(async () => {
    setLoadingList(true);
    const res = await listDocumentFillRequestsApi(
      variant === 'modal' && truck
        ? { anuncioId: truck.id, documentType: lockedDocumentType }
        : undefined
    );
    setLoadingList(false);
    if (res.ok) {
      setRequests(res.requests);
    }
  }, [variant, truck?.id, lockedDocumentType]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests, externalRefreshKey]);

  const receivedCount = useMemo(
    () => requests.filter((r) => r.status === 'preenchido').length,
    [requests]
  );

  const handleCreate = async () => {
    if (!truck) {
      setErrorMsg('Selecione um anúncio primeiro para puxar os dados do veículo.');
      return;
    }
    if (creating) return;
    setCreating(true);
    setErrorMsg(null);

    const res = await createDocumentFillRequestApi({
      anuncioId: truck.id,
      documentType: lockedDocumentType || docType,
      recipientName,
      recipientWhatsapp,
      requestNote,
      askVehicleDocs,
      sellerName,
      sellerEmpresa,
      sellerWhatsapp,
    });
    setCreating(false);

    if (!res.ok) {
      setErrorMsg(res.error);
      onNotify?.(res.error, 'error');
      return;
    }

    setLastCreated(res.request);
    setRequests((prev) => [res.request, ...prev]);
    setRecipientName('');
    setRecipientWhatsapp('');
    setRequestNote('');
    onNotify?.('Link de formulário gerado! Envie no WhatsApp para o cliente completar.', 'success');
  };

  const handleCopy = async (req: DocumentFillRequest) => {
    const url = buildDocumentFillPublicUrl(req.token);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(req.id);
      onNotify?.('Link copiado para a área de transferência.', 'success');
      window.setTimeout(() => setCopiedId((cur) => (cur === req.id ? null : cur)), 2000);
    } catch {
      onNotify?.('Não foi possível copiar automaticamente. Use o botão WhatsApp ou abra o link.', 'warning');
    }
  };

  const handleDelete = async (id: string) => {
    const res = await deleteDocumentFillRequestApi(id);
    if (!res.ok) {
      onNotify?.(res.error, 'error');
      return;
    }
    setRequests((prev) => prev.filter((r) => r.id !== id));
    if (lastCreated?.id === id) setLastCreated(null);
    onNotify?.('Solicitação removida com sucesso.', 'info');
  };

  const renderStatusBadge = (status: DocumentFillRequest['status']) => {
    if (status === 'preenchido') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 text-[10px] font-black">
          <CheckCircle2 className="w-3 h-3" /> Dados recebidos
        </span>
      );
    }
    if (status === 'finalizado') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-100 dark:bg-blue-500/20 text-blue-800 dark:text-sky-300 text-[10px] font-black">
          <FileCheck2 className="w-3 h-3" /> PDF final gerado
        </span>
      );
    }
    if (status === 'expirado') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
          <Clock className="w-3 h-3" /> Expirado
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-black">
        <Clock className="w-3 h-3" /> Aguardando cliente
      </span>
    );
  };

  const inputCls =
    'w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-blue-500/30 bg-white dark:bg-[#060f24] text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1877f2]';

  if (variant === 'modal') {
    return (
      <div
        data-testid="modal-whatsapp-fill-panel"
        className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/20 overflow-hidden"
      >
        <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
              Coletar dados do cliente pelo WhatsApp
            </span>
            {receivedCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black">
                {receivedCount} {receivedCount === 1 ? 'resposta pronta' : 'respostas prontas'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void loadRequests()}
              className="px-2 py-1 rounded-lg bg-white dark:bg-[#071024] border border-slate-200 dark:border-blue-500/25 text-[11px] font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
              title="Atualizar respostas recebidas"
            >
              <RefreshCw className={`w-3 h-3 ${loadingList ? 'animate-spin' : ''}`} />
              Verificar
            </button>
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              {expanded ? (
                <>
                  Ocultar <ChevronUp className="w-3.5 h-3.5" />
                </>
              ) : (
                <>
                  Enviar Formulário / Receber <ChevronDown className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </div>

        {/* Highlight immediately if there's an un-applied received submission even when collapsed */}
        {!expanded && receivedCount > 0 && (
          <div className="px-3.5 pb-2.5 space-y-1.5">
            {requests
              .filter((r) => r.status === 'preenchido')
              .slice(0, 2)
              .map((req) => (
                <div
                  key={req.id}
                  className="p-2.5 rounded-lg bg-white dark:bg-[#071024] border border-emerald-300 dark:border-emerald-500/40 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="text-[11px] text-slate-700 dark:text-slate-200">
                    <strong>{req.submittedData?.nomeCompleto}</strong> ({req.submittedData?.cpfCnpj}) enviou os dados!
                  </div>
                  <button
                    type="button"
                    onClick={() => onApplyReceivedRequest(req)}
                    className="px-3 py-1 rounded-lg bg-[#1877f2] hover:bg-[#1465d1] text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5" /> Preencher Campos Agora
                  </button>
                </div>
              ))}
          </div>
        )}

        {expanded && (
          <div className="px-3.5 pb-3.5 pt-2 border-t border-emerald-200/70 dark:border-emerald-500/20 space-y-3">
            {errorMsg && (
              <div className="p-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 text-[11px] font-bold flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Nome do cliente (opcional)"
                className={inputCls}
              />
              <input
                type="tel"
                value={recipientWhatsapp}
                onChange={(e) => setRecipientWhatsapp(e.target.value)}
                placeholder="WhatsApp com DDD (opcional)"
                className={inputCls}
              />
              <button
                type="button"
                disabled={creating || !truck}
                onClick={() => void handleCreate()}
                className="h-9 px-3 rounded-lg bg-[#25d366] hover:bg-[#1fb858] disabled:bg-slate-400 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {creating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                Gerar Link WhatsApp
              </button>
            </div>

            {lastCreated && (
              <div className="p-2.5 rounded-lg bg-white dark:bg-[#071024] border border-emerald-300 dark:border-emerald-500/40 flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] text-slate-700 dark:text-slate-200 truncate flex-1 min-w-[180px]">
                  <span className="font-black text-emerald-700 dark:text-emerald-400">Link pronto:</span>{' '}
                  {buildDocumentFillPublicUrl(lastCreated.token)}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <a
                    href={buildDocumentFillWhatsappUrl(
                      lastCreated,
                      buildDocumentFillPublicUrl(lastCreated.token)
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1.5 rounded-lg bg-[#25d366] hover:bg-[#1fb858] text-white text-[11px] font-extrabold inline-flex items-center gap-1"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> Abrir WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleCopy(lastCreated)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-[#102044] text-slate-800 dark:text-slate-100 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedId === lastCreated.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    Copiar
                  </button>
                </div>
              </div>
            )}

            {requests.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Envios deste veículo ({requests.length})
                </p>
                {requests.slice(0, 4).map((req) => {
                  const url = buildDocumentFillPublicUrl(req.token);
                  return (
                    <div
                      key={req.id}
                      className="p-2.5 rounded-lg bg-white dark:bg-[#071024] border border-slate-200 dark:border-blue-500/20 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          {renderStatusBadge(req.status)}
                          <span className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                            {req.submittedData?.nomeCompleto || req.recipientName || 'Cliente sem nome informado'}
                          </span>
                        </div>
                        {req.submittedData && (
                          <p className="text-[10px] text-slate-500 dark:text-slate-400">
                            CPF/CNPJ: {req.submittedData.cpfCnpj} · Tel: {req.submittedData.telefone}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {req.submittedData && (
                          <button
                            type="button"
                            onClick={() => onApplyReceivedRequest(req)}
                            className="px-2.5 py-1 rounded-lg bg-[#1877f2] hover:bg-[#1465d1] text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <UserCheck className="w-3 h-3" /> Aplicar Dados
                          </button>
                        )}
                        {req.status === 'aguardando' && (
                          <a
                            href={buildDocumentFillWhatsappUrl(req, url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2 py-1 rounded-lg bg-[#25d366] text-white text-[10px] font-bold inline-flex items-center gap-1"
                          >
                            <MessageCircle className="w-3 h-3" /> WhatsApp
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDelete(req.id)}
                          aria-label="Excluir solicitação"
                          className="p-1 rounded text-red-500 hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // HUB VARIANT (Inside Central de PDFs)
  return (
    <section
      data-testid="hub-whatsapp-fill-section"
      className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 rounded-2xl p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-black">
              <MessageCircle className="w-3.5 h-3.5" />
              Envio e Retorno via WhatsApp
            </span>
            {receivedCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1877f2] text-white text-[11px] font-black">
                {receivedCount} {receivedCount === 1 ? 'formulário preenchido' : 'formulários preenchidos'}
              </span>
            )}
          </div>
          <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
            Enviar Formulário no WhatsApp e Gerar PDF Final
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            Selecione o anúncio acima, escolha o documento (Contrato, Recibo, Autorização ou Carta Bancária) e mande o link seguro no WhatsApp para o comprador ou proprietário completar CPF/CNPJ, endereço e placa. Assim que ele enviar, os dados voltam automaticamente aqui para você gerar o PDF final.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadRequests()}
          className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-blue-500/25 bg-slate-50 hover:bg-slate-100 dark:bg-[#071024] dark:hover:bg-[#102044] text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
          Atualizar Respostas
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-500/40 text-red-700 dark:text-red-300 text-xs font-bold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Generator Bar */}
      <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#071024] border border-slate-200 dark:border-blue-500/20 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-3 space-y-1">
            <label htmlFor="hub-wa-doc-type" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
              Tipo de documento
            </label>
            <select
              id="hub-wa-doc-type"
              value={docType}
              onChange={(e) => setDocType(e.target.value as DocumentFillType)}
              className={inputCls}
            >
              {DOC_TYPES.map((t) => (
                <option key={t} value={t}>
                  {DOCUMENT_FILL_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3 space-y-1">
            <label htmlFor="hub-wa-name" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
              Nome do cliente (opcional)
            </label>
            <input
              id="hub-wa-name"
              type="text"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="Ex.: João Silva"
              className={inputCls}
            />
          </div>

          <div className="lg:col-span-3 space-y-1">
            <label htmlFor="hub-wa-phone" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
              WhatsApp do cliente (opcional)
            </label>
            <input
              id="hub-wa-phone"
              type="tel"
              value={recipientWhatsapp}
              onChange={(e) => setRecipientWhatsapp(e.target.value)}
              placeholder="(41) 99999-9999"
              className={inputCls}
            />
          </div>

          <div className="lg:col-span-3">
            <button
              type="button"
              data-testid="hub-wa-create-btn"
              disabled={creating || !truck}
              onClick={() => void handleCreate()}
              className="w-full h-9 px-4 rounded-lg bg-[#25d366] hover:bg-[#1fb858] disabled:bg-slate-400 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-sm transition-colors"
            >
              {creating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Gerando...
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" /> Gerar Link p/ WhatsApp
                </>
              )}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center pt-1">
          <div className="md:col-span-8">
            <input
              type="text"
              value={requestNote}
              onChange={(e) => setRequestNote(e.target.value)}
              placeholder="Recado rápido opcional para aparecer no formulário (ex.: Valor combinado R$ 490.000 à vista no PIX)"
              className={inputCls}
            />
          </div>
          <label className="md:col-span-4 flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={askVehicleDocs}
              onChange={(e) => setAskVehicleDocs(e.target.checked)}
              className="w-4 h-4 accent-[#1877f2]"
            />
            Pedir também Placa, RENAVAM e Chassi
          </label>
        </div>

        {/* Newly generated share box */}
        {lastCreated && (
          <div
            data-testid="hub-wa-created-box"
            className="mt-2 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs font-black text-emerald-900 dark:text-emerald-200">
                Link pronto para enviar ({DOCUMENT_FILL_TYPE_LABELS[lastCreated.documentType]})
              </p>
              <p className="text-[11px] font-mono text-emerald-800 dark:text-emerald-300 truncate">
                {buildDocumentFillPublicUrl(lastCreated.token)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <a
                href={buildDocumentFillWhatsappUrl(
                  lastCreated,
                  buildDocumentFillPublicUrl(lastCreated.token)
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 rounded-lg bg-[#25d366] hover:bg-[#1fb858] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm"
              >
                <MessageCircle className="w-4 h-4" /> Enviar no WhatsApp
              </a>
              <button
                type="button"
                onClick={() => void handleCopy(lastCreated)}
                className="px-3 py-2 rounded-lg bg-white dark:bg-[#071024] border border-emerald-300 dark:border-emerald-500/40 text-xs font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedId === lastCreated.id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" /> Copiado
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copiar Link
                  </>
                )}
              </button>
              <a
                href={buildDocumentFillPublicUrl(lastCreated.token)}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 rounded-lg bg-white dark:bg-[#071024] border border-slate-200 dark:border-blue-500/25 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Testar Form
              </a>
            </div>
          </div>
        )}
      </div>

      {/* Live Inbox of Sent / Received Requests */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Solicitações enviadas e respostas recebidas ({requests.length})
          </h3>
        </div>

        {requests.length === 0 ? (
          <div className="p-6 rounded-xl border border-dashed border-slate-300 dark:border-blue-500/25 text-center text-xs text-slate-500 dark:text-slate-400">
            Nenhum formulário enviado ainda. Gere um link acima e envie no WhatsApp do cliente — assim que ele preencher, os dados aparecerão aqui prontos para gerar o PDF final.
          </div>
        ) : (
          <div className="space-y-2.5" data-testid="hub-wa-requests-list">
            {requests.slice(0, 12).map((req) => {
              const publicUrl = buildDocumentFillPublicUrl(req.token);
              const canApply = Boolean(req.submittedData);
              return (
                <div
                  key={req.id}
                  className={`p-3.5 rounded-xl border flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                    req.status === 'preenchido'
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-500/40'
                      : 'bg-slate-50 dark:bg-[#071024] border-slate-200 dark:border-blue-500/20'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      {renderStatusBadge(req.status)}
                      <span className="text-[11px] font-black text-[#1877f2] dark:text-sky-400">
                        {DOCUMENT_FILL_TYPE_LABELS[req.documentType]}
                      </span>
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {req.vehicleSnapshot.marca} {req.vehicleSnapshot.modelo} (
                        {req.vehicleSnapshot.anoFabricacao}/{req.vehicleSnapshot.anoModelo})
                      </span>
                    </div>

                    {req.submittedData ? (
                      <p className="text-xs text-slate-700 dark:text-slate-200">
                        <strong>{req.submittedData.nomeCompleto}</strong> · CPF/CNPJ:{' '}
                        {req.submittedData.cpfCnpj} · Tel: {req.submittedData.telefone}
                        {req.submittedData.placa ? ` · Placa: ${req.submittedData.placa}` : ''}
                      </p>
                    ) : (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Destinatário: {req.recipientName || 'Não informado'}
                        {req.recipientWhatsapp ? ` (${req.recipientWhatsapp})` : ''} · Expira em{' '}
                        {new Date(req.expiresAtIso).toLocaleDateString('pt-BR')}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canApply && (
                      <button
                        type="button"
                        data-testid={`hub-wa-apply-${req.id}`}
                        onClick={() => onApplyReceivedRequest(req)}
                        className="px-3.5 py-2 rounded-lg bg-[#1877f2] hover:bg-[#1465d1] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        {req.status === 'finalizado'
                          ? 'Reabrir com Dados e PDF'
                          : 'Carregar Dados e Gerar PDF Final'}
                      </button>
                    )}

                    {req.status === 'aguardando' && (
                      <>
                        <a
                          href={buildDocumentFillWhatsappUrl(req, publicUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-lg bg-[#25d366] hover:bg-[#1fb858] text-white text-xs font-bold inline-flex items-center gap-1"
                        >
                          <MessageCircle className="w-3.5 h-3.5" /> Reenviar WhatsApp
                        </a>
                        <button
                          type="button"
                          onClick={() => void handleCopy(req)}
                          className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#102044] border border-slate-200 dark:border-blue-500/25 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          {copiedId === req.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          Link
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleDelete(req.id)}
                      aria-label="Excluir solicitação"
                      className="p-2 rounded-lg text-red-500 hover:bg-red-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
