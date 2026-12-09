import React, { useRef, useState } from 'react';
import {
  Download,
  Upload,
  Package,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  buildWhiteLabelPortalKit,
  parseWhiteLabelPortalKit,
} from '../utils/whitelabelKit';

export const AdminWhiteLabelKitCard: React.FC = () => {
  const {
    siteSettings,
    planos,
    updateSiteSettings,
    updatePlan,
    navigate,
    showToast,
  } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importing, setImporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const handleExportKit = () => {
    const kit = buildWhiteLabelPortalKit(siteSettings, planos);
    const json = JSON.stringify(kit, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const today = new Date().toISOString().slice(0, 10);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `kit-whitelabel-portal-${today}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
    setStatusMessage({
      type: 'success',
      text: `Kit exportado com identidade visual e ${kit.plans.length} plano(s).`,
    });
    showToast('Kit White-Label exportado em JSON!', 'success');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || importing) return;

    setImporting(true);
    setStatusMessage(null);
    try {
      const rawText = await file.text();
      const parsed = parseWhiteLabelPortalKit(rawText);
      if (!parsed.ok) {
        setStatusMessage({ type: 'error', text: parsed.error });
        showToast(parsed.error, 'error');
        return;
      }

      const siteResult = await updateSiteSettings(parsed.siteSettings);
      const knownPlanIds = new Set(planos.map((p) => p.id));
      let updatedPlansCount = 0;
      let failedPlansCount = 0;

      for (const plan of parsed.plans) {
        if (!knownPlanIds.has(plan.id)) continue;
        const res = await updatePlan(plan.id, {
          nome: plan.nome,
          preco: plan.preco,
          duracao_dias: plan.duracao_dias,
          limite_anuncios: plan.limite_anuncios,
          destaque_automatico: plan.destaque_automatico,
          recursos: plan.recursos,
          ativo: plan.ativo,
        });
        if (res.ok) {
          updatedPlansCount += 1;
        } else {
          failedPlansCount += 1;
        }
      }

      if (!siteResult.ok || failedPlansCount > 0) {
        const msg =
          `Kit parcialmente aplicado (${updatedPlansCount} plano(s) atualizado(s)). ` +
          `${!siteResult.ok ? 'Verifique sua sessão admin para salvar a aparência no servidor.' : 'Alguns planos não puderam ser salvos.'}`;
        setStatusMessage({ type: 'error', text: msg });
        showToast(msg, 'warning');
      } else {
        const msg = `Kit White-Label importado com sucesso! Identidade visual e ${updatedPlansCount} plano(s) aplicados.`;
        setStatusMessage({ type: 'success', text: msg });
        showToast(msg, 'success');
      }
    } catch {
      const msg = 'Não foi possível ler o arquivo selecionado.';
      setStatusMessage({ type: 'error', text: msg });
      showToast(msg, 'error');
    } finally {
      setImporting(false);
    }
  };

  return (
    <section
      data-testid="admin-whitelabel-kit-card"
      className="bg-gradient-to-br from-[#06122c] via-[#0b1c44] to-[#081533] rounded-3xl p-5 sm:p-6 border border-blue-500/35 text-white shadow-sm space-y-4"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-[11px] font-black text-cyan-200 uppercase tracking-wide">
            <Sparkles className="w-3.5 h-3.5" />
            Revenda White-Label em 1 Clique
          </div>
          <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
            <Package className="w-5 h-5 text-cyan-300 shrink-0" />
            Exportar &amp; Importar Kit do Portal (Aparência + Planos)
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            Salve toda a identidade visual (capa, contatos, slogan, ícones) junto com a tabela de planos em um único
            arquivo JSON para clonar, entregar a um novo comprador ou restaurar em outra instalação rapidamente.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            data-testid="whitelabel-export-btn"
            onClick={handleExportKit}
            disabled={importing}
            className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5 transition cursor-pointer shadow-sm disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            Exportar Kit (.json)
          </button>

          <button
            type="button"
            data-testid="whitelabel-import-btn"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white font-black text-xs flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-4 h-4 text-cyan-300" />
            {importing ? 'Importando...' : 'Importar Kit (.json)'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            data-testid="whitelabel-import-input"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>
      </div>

      {statusMessage && (
        <div
          role="status"
          data-testid="whitelabel-kit-status"
          className={`px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 border ${
            statusMessage.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
              : 'bg-red-500/15 border-red-400/35 text-red-200'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-[11px] text-slate-300">
        <span>
          Inclui: capa, telefone, WhatsApp, e-mail, slogan, pacote de ícones e {planos.length} plano(s) configurados.
        </span>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/admin/planos')}
            className="font-extrabold text-cyan-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
          >
            Editar Planos &amp; VIP <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin/proposta-revendas')}
            className="font-extrabold text-emerald-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
          >
            Proposta B2B PDF <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
};
