import React, { useRef, useState } from 'react';
import { Image, Maximize2, Move, RefreshCw, Sliders, Upload, X } from 'lucide-react';

interface SlotPreviewInspectorProps {
  onClose?: () => void;
  onApplySpacing?: (marginTop: number, marginBottom: number) => void;
}

export const SlotPreviewInspector: React.FC<SlotPreviewInspectorProps> = ({
  onClose,
  onApplySpacing,
}) => {
  const [marginTop, setMarginTop] = useState<number>(24);
  const [marginBottom, setMarginBottom] = useState<number>(24);
  const [padding, setPadding] = useState<number>(16);
  const [deviceMode, setDeviceMode] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [activePreset, setActivePreset] = useState<'topo' | 'meio' | 'rodape'>('topo');
  const [customImage, setCustomImage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleReset = () => {
    setMarginTop(24);
    setMarginBottom(24);
    setPadding(16);
    setCustomImage(null);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result) {
        setCustomImage(String(event.target.result));
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      role="region"
      aria-label="Inspetor de Preview de Slot Leaderboard 1920x300"
      className="bg-white dark:bg-[#0b162f] border-2 border-amber-500/40 rounded-3xl p-6 shadow-2xl space-y-6 animate-fadeIn"
    >
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-blue-500/25 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-500">
            <Maximize2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              Inspetor de Slot · Leaderboard (1920 × 300 px)
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Carregue uma imagem de exemplo e simule a moldura oficial do Leaderboard em tempo real.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex bg-slate-100 dark:bg-[#060f24] p-1 rounded-xl border border-slate-200 dark:border-blue-500/30">
            <button
              type="button"
              onClick={() => setDeviceMode('desktop')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                deviceMode === 'desktop'
                  ? 'bg-[#1877f2] text-white shadow'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Desktop
            </button>
            <button
              type="button"
              onClick={() => setDeviceMode('tablet')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                deviceMode === 'tablet'
                  ? 'bg-[#1877f2] text-white shadow'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Tablet
            </button>
            <button
              type="button"
              onClick={() => setDeviceMode('mobile')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                deviceMode === 'mobile'
                  ? 'bg-[#1877f2] text-white shadow'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Mobile
            </button>
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar inspetor"
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Presets & Image Upload */}
        <div className="bg-slate-50 dark:bg-[#060f24] p-4 rounded-2xl border border-slate-200 dark:border-blue-500/25 space-y-3">
          <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center justify-between">
            <span className="flex items-center gap-1.5"><Move className="w-4 h-4 text-amber-500" /> Posicionamento</span>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept="image/*"
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-2.5 py-1 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-600 dark:text-amber-300 rounded-lg text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition"
            >
              <Upload className="w-3 h-3" /> Carregar Imagem
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">Artes de Marketing:</span>
            <button
              type="button"
              onClick={() => setCustomImage('/assets/banners/anuncie_aqui_frotas.jpg')}
              className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-blue-50 dark:bg-blue-950/60 text-[#1877f2] dark:text-[#38bdf8] border border-blue-200 dark:border-blue-500/30 hover:border-blue-400 cursor-pointer"
            >
              Anuncie Aqui (Frotas)
            </button>
            <button
              type="button"
              onClick={() => setCustomImage('/assets/banners/anuncie_aqui_financiamento.jpg')}
              className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 hover:border-emerald-400 cursor-pointer"
            >
              Financiamento Pesado
            </button>
            <button
              type="button"
              onClick={() => setCustomImage('/assets/banners/anuncie_aqui_pecas.jpg')}
              className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 hover:border-slate-400 cursor-pointer"
            >
              Peças &amp; Manutenção
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={() => {
                setActivePreset('topo');
                setMarginTop(16);
                setMarginBottom(32);
              }}
              className={`px-3 py-2.5 rounded-xl text-xs font-extrabold border text-left transition cursor-pointer flex items-center justify-between ${
                activePreset === 'topo'
                  ? 'bg-amber-500 text-slate-950 border-amber-400 shadow'
                  : 'bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25'
              }`}
            >
              <span>Topo da Home</span>
              <span className="font-mono text-[10px]">1920x300</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActivePreset('meio');
                setMarginTop(40);
                setMarginBottom(40);
              }}
              className={`px-3 py-2.5 rounded-xl text-xs font-extrabold border text-left transition cursor-pointer flex items-center justify-between ${
                activePreset === 'meio'
                  ? 'bg-amber-500 text-slate-950 border-amber-400 shadow'
                  : 'bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25'
              }`}
            >
              <span>Meio da Home</span>
              <span className="font-mono text-[10px]">1920x300</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActivePreset('rodape');
                setMarginTop(32);
                setMarginBottom(48);
              }}
              className={`px-3 py-2.5 rounded-xl text-xs font-extrabold border text-left transition cursor-pointer flex items-center justify-between ${
                activePreset === 'rodape'
                  ? 'bg-amber-500 text-slate-950 border-amber-400 shadow'
                  : 'bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25'
              }`}
            >
              <span>Rodapé da Home</span>
              <span className="font-mono text-[10px]">1920x300</span>
            </button>
          </div>
        </div>

        {/* Spacing Controls */}
        <div className="bg-slate-50 dark:bg-[#060f24] p-4 rounded-2xl border border-slate-200 dark:border-blue-500/25 space-y-3">
          <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center justify-between">
            <span className="flex items-center gap-1.5"><Sliders className="w-4 h-4 text-[#1877f2]" /> Calibragem de Espaçamento</span>
            <button
              type="button"
              onClick={handleReset}
              className="text-[11px] text-[#1877f2] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" /> Redefinir
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                <span>Margem Superior (Margin-Top)</span>
                <span className="font-mono text-amber-500">{marginTop} px</span>
              </div>
              <input
                type="range"
                min="8"
                max="80"
                step="4"
                value={marginTop}
                onChange={(e) => setMarginTop(Number(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                <span>Margem Inferior (Margin-Bottom)</span>
                <span className="font-mono text-amber-500">{marginBottom} px</span>
              </div>
              <input
                type="range"
                min="8"
                max="80"
                step="4"
                value={marginBottom}
                onChange={(e) => setMarginBottom(Number(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                <span>Padding Interno (Padding)</span>
                <span className="font-mono text-amber-500">{padding} px</span>
              </div>
              <input
                type="range"
                min="0"
                max="40"
                step="2"
                value={padding}
                onChange={(e) => setPadding(Number(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Live Metrics & Actions */}
        <div className="bg-slate-50 dark:bg-[#060f24] p-4 rounded-2xl border border-slate-200 dark:border-blue-500/25 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-900 dark:text-white">Especificações Ativas</div>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              <div className="bg-white dark:bg-[#0b162f] p-2 rounded-xl border border-slate-200 dark:border-blue-500/20">
                <span className="text-slate-400 block text-[10px]">Resolução</span>
                <span className="text-slate-900 dark:text-white font-bold">1920 × 300 px</span>
              </div>
              <div className="bg-white dark:bg-[#0b162f] p-2 rounded-xl border border-slate-200 dark:border-blue-500/20">
                <span className="text-slate-400 block text-[10px]">Proporção</span>
                <span className="text-amber-500 font-bold">6.4 : 1 (Leaderboard)</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (onApplySpacing) onApplySpacing(marginTop, marginBottom);
            }}
            className="w-full py-3 bg-[#1877f2] hover:bg-[#0f5fc8] text-white rounded-xl text-xs font-extrabold transition shadow cursor-pointer flex items-center justify-center gap-2"
          >
            Aplicar Calibragem de Espaçamento
          </button>
        </div>
      </div>

      {/* Live Visual Frame Simulation (1920x300 Proportional) with Custom Image Support */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
          <span>Pré-visualização da Moldura no Viewport ({deviceMode.toUpperCase()})</span>
          <div className="flex items-center gap-2">
            {customImage && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const img = new window.Image();
                    img.crossOrigin = 'anonymous';
                    img.onload = () => {
                      const canvas = document.createElement('canvas');
                      canvas.width = 1920;
                      canvas.height = 300;
                      const ctx = canvas.getContext('2d');
                      if (!ctx) return;
                      ctx.drawImage(img, 0, 0, 1920, 300);
                      const dataUrl = canvas.toDataURL('image/png', 1.0);
                      const a = document.createElement('a');
                      a.href = dataUrl;
                      a.download = 'leaderboard-1920x300.png';
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                    };
                    img.src = customImage;
                  }}
                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-extrabold cursor-pointer transition shadow"
                >
                  Baixar em 1920x300 Exatos
                </button>
                <button
                  type="button"
                  onClick={() => setCustomImage(null)}
                  className="text-[11px] text-red-500 hover:underline cursor-pointer"
                >
                  Remover
                </button>
              </>
            )}
            <span className="font-mono text-amber-500">1920×300</span>
          </div>
        </div>

        <div
          className={`mx-auto transition-all duration-300 ${
            deviceMode === 'desktop'
              ? 'w-full'
              : deviceMode === 'tablet'
              ? 'max-w-2xl'
              : 'max-w-md'
          }`}
          style={{
            marginTop: `${marginTop}px`,
            marginBottom: `${marginBottom}px`,
          }}
        >
          <div
            className="relative overflow-hidden rounded-2xl border-2 border-dashed border-amber-400/80 bg-gradient-to-r from-[#030816] via-[#08193a] to-[#030816] shadow-2xl flex flex-col items-center justify-center text-center text-white"
            style={{
              aspectRatio: '1920 / 300',
              padding: `${padding}px`,
            }}
          >
            {customImage ? (
              <img
                src={customImage}
                alt="Banner de Exemplo"
                className="w-full h-full object-cover rounded-xl shadow-md"
              />
            ) : (
              <>
                <div className="absolute top-2 left-3 font-mono text-[10px] text-amber-400 bg-black/50 px-2 py-0.5 rounded border border-amber-400/30">
                  LEADERBOARD · 1920×300 · {activePreset.toUpperCase()}
                </div>
                <div className="absolute top-2 right-3 font-mono text-[10px] text-slate-400 bg-black/50 px-2 py-0.5 rounded">
                  Margin: {marginTop}px / {marginBottom}px
                </div>

                <div className="space-y-1 max-w-lg px-4">
                  <span className="text-[11px] font-extrabold uppercase tracking-widest text-amber-400">
                    Clique em "Carregar Imagem" para testar sua arte
                  </span>
                  <h4 className="text-sm sm:text-lg font-black text-white">
                    Patrocínio Master · Showroom Executivo
                  </h4>
                  <p className="text-xs text-blue-200/80">
                    Esta moldura simula perfeitamente o leaderboard. Faça upload de uma imagem 1920x300 para testar o visual!
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
