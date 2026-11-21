import React from 'react';
import { useApp } from '../context/AppContext';
import { ArrowLeft, CheckCircle2, Server, Zap, ShieldCheck } from 'lucide-react';
import { Icon3DTerminal } from '../components/Icons3D';
import { SupabaseProfileImporter } from '../components/SupabaseProfileImporter';

export const AdminDesenvolvedor: React.FC = () => {
  const { navigate } = useApp();

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">
      <div className="flex justify-between items-center bg-[#0b162f] p-6 rounded-3xl shadow-sm border border-blue-500/25">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 flex items-center justify-center shrink-0">
            <Icon3DTerminal className="w-13 h-13" />
          </div>
          <div>
            <button onClick={() => navigate('/admin')} className="text-[13px] font-bold text-[#38bdf8] hover:text-white flex items-center gap-1 mb-1 cursor-pointer transition-colors">
              <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Admin
            </button>
            <h1 className="text-xl sm:text-2xl font-black text-white text-crisp">
              Painel Técnico &amp; Dev
            </h1>
            <p className="text-[13px] text-slate-200 font-medium">Status das rotas Express, importação Supabase para testes e integração Gemini server-side</p>
          </div>
        </div>
      </div>

      {/* Supabase Profile + Listings Importer for Testing */}
      <SupabaseProfileImporter />

      <div className="bg-[#0b162f] p-8 rounded-3xl border border-blue-500/25 shadow-sm space-y-6">
        <h3 className="text-base font-extrabold text-white">Status dos Serviços Integrados</h3>
        <div className="space-y-4 text-[13px]">
          <div className="flex items-center justify-between p-4 bg-[#071024] rounded-2xl border border-blue-500/20">
            <div className="flex items-center gap-3">
              <Server className="w-5 h-5 text-[#38bdf8]" />
              <div>
                <p className="font-bold text-white">Servidor Full-Stack Express (server.ts)</p>
                <p className="text-slate-200">Rotas /api/supabase/*, /api/video/* e /api/gemini/*</p>
              </div>
            </div>
            <span className="bg-emerald-500/20 text-[#4ade80] font-bold px-3 py-1 rounded-full flex items-center gap-1 shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" /> Online
            </span>
          </div>

          <div className="flex items-center justify-between p-4 bg-[#071024] rounded-2xl border border-blue-500/20">
            <div className="flex items-center gap-3">
              <Zap className="w-5 h-5 text-[#c084fc]" />
              <div>
                <p className="font-bold text-white">Google Gemini AI API (@google/genai)</p>
                <p className="text-slate-200">Modelos ativos: gemini-4-hydrogen (texto) e gemini-3.1-flash-lite-image / gemini-nano-banana-2.1 (imagens)</p>
              </div>
            </div>
            <span className="bg-emerald-500/20 text-[#4ade80] font-bold px-3 py-1 rounded-full flex items-center gap-1 shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" /> Ativo
            </span>
          </div>

          <div className="flex items-center justify-between p-4 bg-[#071024] rounded-2xl border border-blue-500/20">
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-5 h-5 text-[#4ade80]" />
              <div>
                <p className="font-bold text-white">SEO, OpenGraph &amp; Schema.org JSON-LD</p>
                <p className="text-slate-200">Metadados sociais e indexação configurados em index.html</p>
              </div>
            </div>
            <span className="bg-emerald-500/20 text-[#4ade80] font-bold px-3 py-1 rounded-full flex items-center gap-1 shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" /> Configurado
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-[#071024] rounded-2xl border border-blue-500/20">
            <div className="flex items-center gap-3">
              <Server className="w-5 h-5 text-[#38bdf8] shrink-0" />
              <div>
                <p className="font-bold text-white">Pipeline Local MP4 Social (/api/video/finalize-mp4)</p>
                <p className="text-slate-200">
                  FFmpeg H.264 High · yuv420p · BT.709 · 30 fps CFR · Closed GOP 2s · AAC 128k · +faststart
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/admin/guia-video')}
              className="px-3.5 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Abrir Guia Técnico de Vídeo
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
