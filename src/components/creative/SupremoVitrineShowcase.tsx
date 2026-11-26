import React, { useState, useRef, useEffect } from 'react';
import {
  drawSupremoConcessionariaPoster,
  type SupremoConcessionariaRenderInput,
} from '../../utils/themes/themeSupremoConcessionaria';
import { TruckSpecIconKind } from '../../utils/truckSpecIcons';
import { Sparkles, Download, Share2, ShieldCheck, CheckCircle2, Phone, Zap } from 'lucide-react';

export const SupremoVitrineShowcase: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [aspect, setAspect] = useState<'1:1' | '4:5' | '9:16'>('1:1');
  const [brandLine, setBrandLine] = useState('MERCEDES-BENZ');
  const [modelHighlight, setModelHighlight] = useState('ACTROS 2651');
  const [tractionSuffix, setTractionSuffix] = useState('6x4 StreamSpace');
  const [yearLine, setYearLine] = useState('2023/2023');
  const [pricePrefix, setPricePrefix] = useState('R$');
  const [priceAmount, setPriceAmount] = useState('689.900');
  const [badgeText, setBadgeText] = useState('ÓTIMO ESTADO • LAUDO APROVADO');
  const [whatsappText, setWhatsappText] = useState('WHATSAPP (11) 98888-7777');
  const [accentColor, setAccentColor] = useState('#facc15');

  const [heroImgUrl, setHeroImgUrl] = useState(
    '/src/assets/images/truck_actros_white_1794670547112.jpg'
  );
  const [thumb1Url, setThumb1Url] = useState(
    '/src/assets/images/truck_scania_blue_1794670549072.jpg'
  );
  const [thumb2Url, setThumb2Url] = useState(
    '/src/assets/images/truck_iveco_tector_white_1794670548667.jpg'
  );
  const [thumb3Url, setThumb3Url] = useState(
    '/src/assets/images/hero_actros_highway_1794670548233.jpg'
  );

  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 1080;
    let height = 1080;
    if (aspect === '4:5') height = 1350;
    if (aspect === '9:16') height = 1920;

    canvas.width = width;
    canvas.height = height;

    // Load images
    const heroImg = new Image();
    heroImg.crossOrigin = 'anonymous';
    heroImg.src = heroImgUrl;

    const t1 = new Image();
    t1.crossOrigin = 'anonymous';
    t1.src = thumb1Url;

    const t2 = new Image();
    t2.crossOrigin = 'anonymous';
    t2.src = thumb2Url;

    const t3 = new Image();
    t3.crossOrigin = 'anonymous';
    t3.src = thumb3Url;

    let loadedCount = 0;
    const checkDraw = () => {
      loadedCount++;
      if (loadedCount >= 4) {
        drawSupremoConcessionariaPoster(ctx, width, height, {
          heroPhoto: heroImg.complete ? heroImg : null,
          extraPhotos: [t1, t2, t3],
          brandLogoImg: null,
          qrImage: null,
          wordmark: { line1: 'CONCESSIONÁRIA', line2: 'SUPREMO VIP' },
          headlineParts: {
            brandLine,
            modelHighlight,
            tractionSuffix,
            yearLine,
          },
          specs: [
            { icon: 'calendar', text: '2023/2023' },
            { icon: 'speed', text: '185.000 km' },
            { icon: 'gear', text: 'Automático' },
            { icon: 'engine', text: '510 CV' },
          ],
          pricePrefix,
          priceAmount,
          badgeText,
          whatsappText,
          showPrice: true,
          showBadge: true,
          showWhatsapp: true,
          showThumbnails: true,
          showQrCode: false,
          accentColor,
        });
      }
    };

    heroImg.onload = checkDraw;
    heroImg.onerror = checkDraw;
    t1.onload = checkDraw;
    t1.onerror = checkDraw;
    t2.onload = checkDraw;
    t2.onerror = checkDraw;
    t3.onload = checkDraw;
    t3.onerror = checkDraw;
  }, [
    aspect,
    brandLine,
    modelHighlight,
    tractionSuffix,
    yearLine,
    pricePrefix,
    priceAmount,
    badgeText,
    whatsappText,
    accentColor,
    heroImgUrl,
    thumb1Url,
    thumb2Url,
    thumb3Url,
  ]);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setIsExporting(true);
    const link = document.createElement('a');
    link.download = `anuncio-supremo-${aspect.replace(':', '-')}.png`;
    link.href = canvas.toDataURL('image/png', 1.0);
    link.click();
    setTimeout(() => setIsExporting(false), 800);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="bg-gradient-to-r from-blue-950 via-indigo-950 to-slate-900 border border-blue-500/30 rounded-2xl p-6 md:p-8 text-white shadow-2xl mb-8">
        <div className="flex items-center gap-3 mb-3">
          <div className="p-2.5 bg-yellow-400/20 text-yellow-400 rounded-xl">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-black italic tracking-wide text-transparent bg-clip-text bg-gradient-to-r from-white via-yellow-200 to-yellow-400">
              Concessionária Supremo • Nova Geração 2026
            </h1>
            <p className="text-slate-300 text-sm md:text-base">
              Versão visual ultra-premium e superior para anúncios no Facebook, Instagram e Marketplace com topo curvo azul, faixa dourada e galeria em destaque.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Controls Column */}
        <div className="lg:col-span-5 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6 text-slate-200">
          <h2 className="text-lg font-bold text-white flex items-center gap-2 border-b border-slate-800 pb-3">
            <Zap className="w-5 h-5 text-yellow-400" />
            Configuração do Anúncio Supremo
          </h2>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Formato / Proporção
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['1:1', '4:5', '9:16'] as const).map((a) => (
                  <button
                    key={a}
                    onClick={() => setAspect(a)}
                    className={`py-2 rounded-xl text-sm font-bold border transition-all ${
                      aspect === a
                        ? 'bg-blue-600 border-blue-400 text-white shadow-lg shadow-blue-500/30'
                        : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {a} {a === '1:1' ? 'Feed' : a === '4:5' ? 'Insta' : 'Stories'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Marca (Eyebrow)
                </label>
                <input
                  type="text"
                  value={brandLine}
                  onChange={(e) => setBrandLine(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-yellow-400"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Ano / Modelo
                </label>
                <input
                  type="text"
                  value={yearLine}
                  onChange={(e) => setYearLine(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-yellow-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                Modelo em Destaque (Outfit 900)
              </label>
              <input
                type="text"
                value={modelHighlight}
                onChange={(e) => setModelHighlight(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-yellow-400 font-bold"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Prefixo Preço
                </label>
                <input
                  type="text"
                  value={pricePrefix}
                  onChange={(e) => setPricePrefix(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-yellow-400"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Valor (R$)
                </label>
                <input
                  type="text"
                  value={priceAmount}
                  onChange={(e) => setPriceAmount(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-yellow-400 font-black focus:outline-none focus:border-yellow-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                Selo de Status Destaque
              </label>
              <input
                type="text"
                value={badgeText}
                onChange={(e) => setBadgeText(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-yellow-400"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                Botão WhatsApp CTA
              </label>
              <input
                type="text"
                value={whatsappText}
                onChange={(e) => setWhatsappText(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-emerald-400 font-bold focus:outline-none focus:border-emerald-400"
              />
            </div>

            <button
              onClick={handleDownload}
              disabled={isExporting}
              className="w-full py-4 bg-gradient-to-r from-yellow-400 via-amber-400 to-yellow-500 hover:from-yellow-300 hover:to-amber-400 text-slate-950 font-black rounded-2xl shadow-xl shadow-yellow-500/20 flex items-center justify-center gap-2 transition-all transform active:scale-95"
            >
              <Download className="w-5 h-5" />
              {isExporting ? 'Gerando Arte em Alta...' : 'Baixar Arte do Anúncio (HD)'}
            </button>
          </div>
        </div>

        {/* Canvas Preview Column */}
        <div className="lg:col-span-7 flex flex-col items-center justify-center bg-slate-950/80 border border-slate-800 rounded-2xl p-6 shadow-2xl">
          <div className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-4 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            Pré-visualização em Tempo Real (Renderer Supremo)
          </div>

          <div className="relative max-w-full overflow-hidden rounded-xl shadow-2xl border border-slate-700/60 bg-slate-900">
            <canvas
              ref={canvasRef}
              className="w-full h-auto max-h-[750px] object-contain block mx-auto"
            />
          </div>
          <p className="text-xs text-slate-500 mt-3 text-center">
            Pronto para impulsionar no Facebook Ads, Instagram Feed, Stories e Classificados Marketplace.
          </p>
        </div>
      </div>
    </div>
  );
};
