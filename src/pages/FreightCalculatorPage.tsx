import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  ArrowUpDown,
  Calculator,
  Check,
  Clock,
  Copy,
  Fuel,
  Loader2,
  MapPin,
  MessageCircle,
  Navigation,
  Plus,
  Receipt,
  Route,
  Search,
  Truck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  usePlacesAutocomplete,
  type SelectedPlacePoint,
} from '../hooks/usePlacesAutocomplete';
import {
  buildFreightQuoteSummaryText,
  calculateFreightEstimate,
  DEFAULT_DIESEL_PRICE_BRL,
  DEFAULT_PROFIT_MARGIN_PERCENT,
  formatBrlCurrency,
  formatDurationPtBr,
  getTruckFreightProfile,
  inferTruckFreightProfileId,
  isGoogleMapsQuotaError,
  parseGoogleDurationSeconds,
  parseGoogleRouteTollInfo,
  TRUCK_FREIGHT_PROFILES,
  type GoogleTravelAdvisoryLike,
  type TruckFreightProfileId,
} from '../utils/freightCalculator';

const BRAZIL_DEFAULT_CENTER = { lat: -14.235, lng: -51.925 };
const GOOGLE_MAPS_ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];

const POPULAR_CORRIDORS = [
  { label: 'São Paulo → Curitiba', origin: 'São Paulo, SP, Brasil', destination: 'Curitiba, PR, Brasil' },
  { label: 'Campinas → Belo Horizonte', origin: 'Campinas, SP, Brasil', destination: 'Belo Horizonte, MG, Brasil' },
  { label: 'Curitiba → Porto Alegre', origin: 'Curitiba, PR, Brasil', destination: 'Porto Alegre, RS, Brasil' },
  { label: 'Ribeirão Preto → Santos', origin: 'Ribeirão Preto, SP, Brasil', destination: 'Porto de Santos, SP, Brasil' },
] as const;

interface ResolvedRouteData {
  distanceMeters: number;
  durationSeconds: number;
  staticDurationSeconds: number | null;
  routeSummary: string;
  basePassengerToll: number | null;
  tollAvailable: boolean;
  tollIsFree: boolean;
  tollCurrency: string;
  originCoords: { lat: number; lng: number } | null;
  destinationCoords: { lat: number; lng: number } | null;
  waypointCoords: { lat: number; lng: number } | null;
  originAddress: string;
  destinationAddress: string;
}

interface ActiveRouteQuery {
  origin: string;
  originLocation?: { lat: number; lng: number };
  destination: string;
  destinationLocation?: { lat: number; lng: number };
  waypoint?: string;
  waypointLocation?: { lat: number; lng: number };
  avoidTolls: boolean;
  avoidHighways: boolean;
  avoidFerries: boolean;
  nonce: number;
}

interface RouteComputeResultLike {
  routes?: Array<{
    distanceMeters?: number;
    durationMillis?: number;
    duration?: string | number;
    staticDurationMillis?: number;
    staticDuration?: string | number;
    description?: string;
    viewport?: google.maps.LatLngBounds | google.maps.LatLngBoundsLiteral;
    travelAdvisory?: GoogleTravelAdvisoryLike;
    legs?: Array<{
      startLocation?: { latLng?: { lat: () => number; lng: () => number } | { lat: number; lng: number } };
      endLocation?: { latLng?: { lat: () => number; lng: () => number } | { lat: number; lng: number } };
      startAddress?: string;
      endAddress?: string;
      travelAdvisory?: GoogleTravelAdvisoryLike;
    }>;
    createPolylines?: (options?: {
      polylineOptions?: google.maps.PolylineOptions;
    }) => google.maps.Polyline[];
  }>;
}

function extractLatLngPoint(
  raw: { latLng?: { lat: () => number; lng: () => number } | { lat: number; lng: number } } | undefined
): { lat: number; lng: number } | null {
  const ll = raw?.latLng;
  if (!ll) return null;
  const lat = typeof ll.lat === 'function' ? ll.lat() : Number(ll.lat);
  const lng = typeof ll.lng === 'function' ? ll.lng() : Number(ll.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

interface PlaceAutocompleteFieldProps {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  accentColor: 'emerald' | 'blue' | 'amber';
  onChangeText: (next: string) => void;
  onSelectPlace: (place: SelectedPlacePoint) => void;
  onClear?: () => void;
}

const PlaceAutocompleteField: React.FC<PlaceAutocompleteFieldProps> = ({
  id,
  label,
  placeholder,
  value,
  accentColor,
  onChangeText,
  onSelectPlace,
  onClear,
}) => {
  const [focused, setFocused] = useState(false);
  const [hasEditedSinceSelect, setHasEditedSinceSelect] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const { suggestions, isLoading, errorMessage, selectSuggestion, clearSuggestions } =
    usePlacesAutocomplete(value, focused && hasEditedSinceSelect);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const dotClass =
    accentColor === 'emerald'
      ? 'bg-emerald-500'
      : accentColor === 'amber'
        ? 'bg-amber-500'
        : 'bg-[#1877f2]';

  const handlePick = async (item: (typeof suggestions)[number]) => {
    setFocused(false);
    setHasEditedSinceSelect(false);
    const resolved = await selectSuggestion(item);
    if (resolved) {
      onSelectPlace(resolved);
    }
  };

  return (
    <div ref={containerRef} className="relative space-y-1">
      <label
        htmlFor={id}
        className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
      >
        <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} />
        <span>{label}</span>
      </label>
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          id={id}
          type="text"
          value={value}
          autoComplete="off"
          placeholder={placeholder}
          onFocus={() => setFocused(true)}
          onChange={(e) => {
            setHasEditedSinceSelect(true);
            onChangeText(e.target.value);
          }}
          className="w-full pl-8 pr-8 py-2 rounded-xl text-xs sm:text-sm bg-slate-50 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/30 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1877f2]/40 focus:border-[#1877f2]"
        />
        {isLoading ? (
          <Loader2 className="w-3.5 h-3.5 text-[#1877f2] animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
        ) : value ? (
          <button
            type="button"
            aria-label={`Limpar ${label}`}
            onClick={() => {
              onChangeText('');
              clearSuggestions();
              onClear?.();
            }}
            className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : null}
      </div>

      {focused && suggestions.length > 0 && (
        <ul
          role="listbox"
          aria-label={`Sugestões para ${label}`}
          className="absolute z-30 left-0 right-0 mt-1 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/35 shadow-lg overflow-hidden divide-y divide-slate-100 dark:divide-blue-500/15"
        >
          {suggestions.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  void handlePick(item);
                }}
                className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-[#13254d] flex items-start gap-2 transition cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {item.mainText}
                  </span>
                  {item.secondaryText && (
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {item.secondaryText}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {errorMessage && (
        <p className="text-[11px] text-amber-700 dark:text-amber-300">{errorMessage}</p>
      )}
    </div>
  );
};

interface FreightRouteLayerProps {
  query: ActiveRouteQuery | null;
  onStartLoading: () => void;
  onResolved: (data: ResolvedRouteData) => void;
  onError: (message: string) => void;
}

/**
 * Computes and renders the live Google Maps Route with real-time Tolls & Traffic
 * using Routes API JS SDK (`Route.computeRoutes` + `createPolylines`).
 * Docs: https://developers.google.com/maps/documentation/javascript/routes?utm_campaign=gmp_mcp_codeassist_v1_aistudio
 */
const FreightRouteLayer: React.FC<FreightRouteLayerProps> = ({
  query,
  onStartLoading,
  onResolved,
  onError,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const callbacksRef = useRef({ onStartLoading, onResolved, onError });
  callbacksRef.current = { onStartLoading, onResolved, onError };

  const serializedRequestKey = useMemo(() => {
    if (!query || !query.origin.trim() || !query.destination.trim()) return '';
    return JSON.stringify({
      o: query.origin.trim(),
      ol: query.originLocation || null,
      d: query.destination.trim(),
      dl: query.destinationLocation || null,
      w: query.waypoint?.trim() || '',
      wl: query.waypointLocation || null,
      at: query.avoidTolls,
      ah: query.avoidHighways,
      af: query.avoidFerries,
      n: query.nonce,
    });
  }, [query]);

  useEffect(() => {
    if (!map || !routesLib || !serializedRequestKey || !query) return;

    let cancelled = false;
    const clearPolylines = () => {
      polylinesRef.current.forEach((pl) => pl.setMap(null));
      polylinesRef.current = [];
    };

    const runComputeRoute = async () => {
      callbacksRef.current.onStartLoading();
      clearPolylines();

      const originInput = query.originLocation || query.origin.trim();
      const destinationInput = query.destinationLocation || query.destination.trim();
      const intermediates = query.waypoint?.trim()
        ? [{ location: query.waypointLocation || query.waypoint.trim() }]
        : undefined;

      const routeClass = (
        routesLib as unknown as {
          Route?: {
            computeRoutes: (req: Record<string, unknown>) => Promise<RouteComputeResultLike>;
          };
        }
      ).Route;

      if (!routeClass || typeof routeClass.computeRoutes !== 'function') {
        callbacksRef.current.onError(
          'Biblioteca de rotas do Google Maps indisponível neste navegador.'
        );
        return;
      }

      const baseRequest: Record<string, unknown> = {
        origin: originInput,
        destination: destinationInput,
        ...(intermediates ? { intermediates } : {}),
        travelMode: 'DRIVING',
        routingPreference: 'TRAFFIC_AWARE',
        language: 'pt-BR',
        region: 'BR',
        routeModifiers: {
          avoidTolls: query.avoidTolls,
          avoidHighways: query.avoidHighways,
          avoidFerries: query.avoidFerries,
          vehicleInfo: {
            emissionType: 'DIESEL',
          },
        },
        fields: [
          'path',
          'legs',
          'distanceMeters',
          'durationMillis',
          'viewport',
          'travelAdvisory',
          'description',
        ],
      };

      let result: RouteComputeResultLike | null = null;
      let tollComputationSupported = true;

      try {
        result = await routeClass.computeRoutes({
          ...baseRequest,
          extraComputations: ['TOLLS'],
        });
      } catch (primaryErr) {
        if (cancelled) return;
        if (isGoogleMapsQuotaError(primaryErr)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          callbacksRef.current.onError(
            'Limite de consultas do Google Maps atingido temporariamente.'
          );
          return;
        }

        // Single clean fallback without extraComputations if TOLLS isn't supported for a specific segment/key
        try {
          tollComputationSupported = false;
          result = await routeClass.computeRoutes(baseRequest);
        } catch (fallbackErr) {
          if (cancelled) return;
          if (isGoogleMapsQuotaError(fallbackErr)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
            callbacksRef.current.onError(
              'Limite de consultas do Google Maps atingido temporariamente.'
            );
            return;
          }
          callbacksRef.current.onError(
            'Não foi possível traçar a rota entre os endereços informados. Verifique cidade e estado.'
          );
          return;
        }
      }

      if (cancelled) return;

      const primaryRoute = result?.routes?.[0];
      if (!primaryRoute) {
        callbacksRef.current.onError(
          'Nenhuma rota rodoviária encontrada entre origem e destino informados.'
        );
        return;
      }

      // Render route polyline via official Routes JS SDK helper
      if (typeof primaryRoute.createPolylines === 'function') {
        const created = primaryRoute.createPolylines({
          polylineOptions: {
            strokeColor: '#1877f2',
            strokeOpacity: 0.92,
            strokeWeight: 5,
          },
        });
        created.forEach((pl) => pl.setMap(map));
        polylinesRef.current = created;
      }

      if (primaryRoute.viewport) {
        map.fitBounds(primaryRoute.viewport, { top: 44, right: 44, bottom: 44, left: 44 });
      }

      const legs = Array.isArray(primaryRoute.legs) ? primaryRoute.legs : [];
      const firstLeg = legs[0];
      const lastLeg = legs[legs.length - 1];

      const parsedToll = tollComputationSupported
        ? parseGoogleRouteTollInfo(
            primaryRoute.travelAdvisory,
            legs.map((leg) => leg.travelAdvisory),
            query.avoidTolls
          )
        : {
            available: false,
            basePassengerAmount: null,
            currencyCode: 'BRL',
            isTollFree: query.avoidTolls,
          };

      const durationSeconds =
        typeof primaryRoute.durationMillis === 'number' && primaryRoute.durationMillis > 0
          ? Math.round(primaryRoute.durationMillis / 1000)
          : parseGoogleDurationSeconds(primaryRoute.duration);

      const staticDurationSeconds =
        typeof primaryRoute.staticDurationMillis === 'number' &&
        primaryRoute.staticDurationMillis > 0
          ? Math.round(primaryRoute.staticDurationMillis / 1000)
          : primaryRoute.staticDuration
            ? parseGoogleDurationSeconds(primaryRoute.staticDuration)
            : null;

      callbacksRef.current.onResolved({
        distanceMeters: Number(primaryRoute.distanceMeters || 0),
        durationSeconds,
        staticDurationSeconds,
        routeSummary: primaryRoute.description || '',
        basePassengerToll: parsedToll.basePassengerAmount,
        tollAvailable: parsedToll.available,
        tollIsFree: parsedToll.isTollFree,
        tollCurrency: parsedToll.currencyCode,
        originCoords: extractLatLngPoint(firstLeg?.startLocation) || query.originLocation || null,
        destinationCoords:
          extractLatLngPoint(lastLeg?.endLocation) || query.destinationLocation || null,
        waypointCoords:
          legs.length > 1
            ? extractLatLngPoint(firstLeg?.endLocation) || query.waypointLocation || null
            : null,
        originAddress: firstLeg?.startAddress || query.origin,
        destinationAddress: lastLeg?.endAddress || query.destination,
      });
    };

    void runComputeRoute();

    return () => {
      cancelled = true;
      clearPolylines();
    };
  }, [map, routesLib, serializedRequestKey]);

  return null;
};

export const FreightCalculatorPage: React.FC = () => {
  const { trucks, showToast } = useApp();
  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

  // Route inputs
  const [originText, setOriginText] = useState('');
  const [originPoint, setOriginPoint] = useState<SelectedPlacePoint | null>(null);
  const [destinationText, setDestinationText] = useState('');
  const [destinationPoint, setDestinationPoint] = useState<SelectedPlacePoint | null>(null);
  const [showWaypoint, setShowWaypoint] = useState(false);
  const [waypointText, setWaypointText] = useState('');
  const [waypointPoint, setWaypointPoint] = useState<SelectedPlacePoint | null>(null);

  // Route options
  const [roundTrip, setRoundTrip] = useState(false);
  const [avoidTolls, setAvoidTolls] = useState(false);
  const [avoidHighways, setAvoidHighways] = useState(false);
  const [avoidFerries, setAvoidFerries] = useState(false);

  // Vehicle & cost settings
  const [selectedInventoryTruckId, setSelectedInventoryTruckId] = useState('');
  const [profileId, setProfileId] = useState<TruckFreightProfileId>('carreta-ls');
  const [axles, setAxles] = useState<number>(5);
  const [returnSuspendedAxles, setReturnSuspendedAxles] = useState<number>(2);
  const [kmPerLiter, setKmPerLiter] = useState<string>('2.8');
  const [dieselPrice, setDieselPrice] = useState<string>(String(DEFAULT_DIESEL_PRICE_BRL));
  const [maintenancePerKm, setMaintenancePerKm] = useState<string>('0.85');
  const [extraExpenses, setExtraExpenses] = useState<string>('0');
  const [profitMargin, setProfitMargin] = useState<string>(String(DEFAULT_PROFIT_MARGIN_PERCENT));
  const [manualTollInput, setManualTollInput] = useState<string>('');

  // Active Google Routes query & result
  const [activeQuery, setActiveQuery] = useState<ActiveRouteQuery | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [resolvedRoute, setResolvedRoute] = useState<ResolvedRouteData | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const activeProfile = useMemo(() => getTruckFreightProfile(profileId), [profileId]);

  const activeInventoryTrucks = useMemo(
    () => trucks.filter((t) => t.status_publicacao === 'aprovado' && !t.vendido).slice(0, 40),
    [trucks]
  );

  const handleSelectProfile = (nextId: TruckFreightProfileId) => {
    const profile = getTruckFreightProfile(nextId);
    setProfileId(nextId);
    setAxles(profile.axles);
    setKmPerLiter(String(profile.avgKmPerLiter));
    setMaintenancePerKm(String(profile.defaultMaintenancePerKm));
    setReturnSuspendedAxles(profile.maxReturnSuspendedAxles);
  };

  const handleSelectInventoryTruck = (truckId: string) => {
    setSelectedInventoryTruckId(truckId);
    if (!truckId) return;
    const found = activeInventoryTrucks.find((t) => t.id === truckId);
    if (!found) return;
    const inferred = inferTruckFreightProfileId(found);
    handleSelectProfile(inferred);
    if (!originText.trim() && found.cidade && found.estado) {
      setOriginText(`${found.cidade}, ${found.estado}, Brasil`);
      setOriginPoint(null);
    }
  };

  const triggerRouteCalculation = useCallback(
    (overrides?: Partial<ActiveRouteQuery>) => {
      const origin = (overrides?.origin ?? originText).trim();
      const destination = (overrides?.destination ?? destinationText).trim();
      if (!origin || !destination) {
        setRouteError('Informe a cidade ou endereço de origem e destino para calcular.');
        return;
      }
      setRouteError(null);
      setActiveQuery({
        origin,
        originLocation:
          overrides && 'originLocation' in overrides
            ? overrides.originLocation
            : originPoint?.location,
        destination,
        destinationLocation:
          overrides && 'destinationLocation' in overrides
            ? overrides.destinationLocation
            : destinationPoint?.location,
        waypoint: showWaypoint ? (overrides?.waypoint ?? waypointText).trim() : '',
        waypointLocation: showWaypoint
          ? overrides && 'waypointLocation' in overrides
            ? overrides.waypointLocation
            : waypointPoint?.location
          : undefined,
        avoidTolls: overrides?.avoidTolls ?? avoidTolls,
        avoidHighways: overrides?.avoidHighways ?? avoidHighways,
        avoidFerries: overrides?.avoidFerries ?? avoidFerries,
        nonce: Date.now(),
      });
    },
    [
      originText,
      originPoint,
      destinationText,
      destinationPoint,
      showWaypoint,
      waypointText,
      waypointPoint,
      avoidTolls,
      avoidHighways,
      avoidFerries,
    ]
  );

  const handleSwapOriginDestination = () => {
    const nextOriginText = destinationText;
    const nextOriginPoint = destinationPoint;
    const nextDestText = originText;
    const nextDestPoint = originPoint;

    setOriginText(nextOriginText);
    setOriginPoint(nextOriginPoint);
    setDestinationText(nextDestText);
    setDestinationPoint(nextDestPoint);

    if (nextOriginText.trim() && nextDestText.trim()) {
      triggerRouteCalculation({
        origin: nextOriginText,
        originLocation: nextOriginPoint?.location,
        destination: nextDestText,
        destinationLocation: nextDestPoint?.location,
      });
    }
  };

  const handleApplyPopularCorridor = (corridor: (typeof POPULAR_CORRIDORS)[number]) => {
    setOriginText(corridor.origin);
    setOriginPoint(null);
    setDestinationText(corridor.destination);
    setDestinationPoint(null);
    setManualTollInput('');
    triggerRouteCalculation({
      origin: corridor.origin,
      originLocation: undefined,
      destination: corridor.destination,
      destinationLocation: undefined,
    });
  };

  const parsedManualToll = useMemo(() => {
    const cleaned = manualTollInput.trim().replace(',', '.');
    if (!cleaned) return null;
    const num = Number(cleaned);
    return Number.isFinite(num) && num >= 0 ? num : null;
  }, [manualTollInput]);

  const calculation = useMemo(() => {
    if (!resolvedRoute) return null;
    return calculateFreightEstimate({
      oneWayDistanceKm: resolvedRoute.distanceMeters / 1000,
      oneWayTrafficDurationSeconds: resolvedRoute.durationSeconds,
      oneWayStaticDurationSeconds: resolvedRoute.staticDurationSeconds,
      roundTrip,
      axles,
      returnSuspendedAxles,
      kmPerLiter: Number(kmPerLiter.replace(',', '.')) || activeProfile.avgKmPerLiter,
      dieselPricePerLiter: Number(dieselPrice.replace(',', '.')) || DEFAULT_DIESEL_PRICE_BRL,
      googleBasePassengerTollOneWay: resolvedRoute.basePassengerToll,
      avoidTolls,
      manualTollOneWay: parsedManualToll,
      maintenancePerKm: Number(maintenancePerKm.replace(',', '.')) || 0,
      extraExpenses: Number(extraExpenses.replace(',', '.')) || 0,
      profitMarginPercent: Number(profitMargin.replace(',', '.')) || 0,
      avgTruckSpeedKmh: activeProfile.avgTruckSpeedKmh,
    });
  }, [
    resolvedRoute,
    roundTrip,
    axles,
    returnSuspendedAxles,
    kmPerLiter,
    dieselPrice,
    avoidTolls,
    parsedManualToll,
    maintenancePerKm,
    extraExpenses,
    profitMargin,
    activeProfile,
  ]);

  const quoteSummaryText = useMemo(() => {
    if (!calculation || !resolvedRoute) return '';
    return buildFreightQuoteSummaryText({
      originLabel: resolvedRoute.originAddress || originText,
      destinationLabel: resolvedRoute.destinationAddress || destinationText,
      waypointLabel: showWaypoint && waypointText.trim() ? waypointText.trim() : undefined,
      truckLabel: `${activeProfile.shortLabel} (${axles} eixos)`,
      roundTrip,
      kmPerLiter: Number(kmPerLiter.replace(',', '.')) || activeProfile.avgKmPerLiter,
      dieselPricePerLiter: Number(dieselPrice.replace(',', '.')) || DEFAULT_DIESEL_PRICE_BRL,
      result: calculation,
    });
  }, [
    calculation,
    resolvedRoute,
    originText,
    destinationText,
    showWaypoint,
    waypointText,
    activeProfile,
    axles,
    roundTrip,
    kmPerLiter,
    dieselPrice,
  ]);

  const handleCopyQuote = async () => {
    if (!quoteSummaryText) return;
    try {
      await navigator.clipboard.writeText(quoteSummaryText);
      setCopiedSummary(true);
      showToast('Cotação de frete copiada para a área de transferência.', 'success');
      window.setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      showToast('Não foi possível copiar automaticamente.', 'warning');
    }
  };

  const whatsappShareUrl = quoteSummaryText
    ? `https://wa.me/?text=${encodeURIComponent(quoteSummaryText)}`
    : '';

  const maxSuspendedForCurrentAxles = Math.max(0, axles - 2);
  useEffect(() => {
    if (returnSuspendedAxles > maxSuspendedForCurrentAxles) {
      setReturnSuspendedAxles(maxSuspendedForCurrentAxles);
    }
  }, [maxSuspendedForCurrentAxles, returnSuspendedAxles]);

  const content = (
    <div className="site-container py-5 space-y-4">
      {/* Compact Header */}
      <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2">
            <Calculator className="w-5 h-5 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
            <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white leading-tight">
              Calculadora de Frete &amp; Pedágio em Tempo Real
            </h1>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Trace a rota no mapa integrado, consulte o pedágio em tempo real ajustado por eixos, consumo de diesel e tempo de percurso do caminhão.
          </p>
        </div>

        {activeInventoryTrucks.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            <Truck className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <select
              aria-label="Selecionar caminhão do estoque"
              value={selectedInventoryTruckId}
              onChange={(e) => handleSelectInventoryTruck(e.target.value)}
              className="max-w-[260px] bg-slate-50 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <option value="">Usar caminhão do estoque (opcional)</option>
              {activeInventoryTrucks.map((truck) => (
                <option key={truck.id} value={truck.id}>
                  {truck.titulo} ({truck.cidade}/{truck.estado})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Main 12-column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Column: Route & Vehicle Controls */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            triggerRouteCalculation();
          }}
          className="lg:col-span-5 bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-4 space-y-4"
        >
          {/* Route Section */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Route className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
                <span>Rota no Mapa</span>
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSwapOriginDestination}
                  title="Inverter origem e destino"
                  className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-[#060f24] dark:hover:bg-[#13254d] text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 transition cursor-pointer"
                >
                  <ArrowUpDown className="w-3 h-3" />
                  <span>Inverter</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (showWaypoint) {
                      setWaypointText('');
                      setWaypointPoint(null);
                    }
                    setShowWaypoint((prev) => !prev);
                  }}
                  className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-[#060f24] dark:hover:bg-[#13254d] text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 transition cursor-pointer"
                >
                  {showWaypoint ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                  <span>{showWaypoint ? 'Remover parada' : 'Parada'}</span>
                </button>
              </div>
            </div>

            <PlaceAutocompleteField
              id="freight-origin-input"
              label="Origem"
              placeholder="Ex.: São Paulo, SP ou endereço de coleta"
              value={originText}
              accentColor="emerald"
              onChangeText={(txt) => {
                setOriginText(txt);
                setOriginPoint(null);
              }}
              onSelectPlace={(place) => {
                setOriginText(place.formattedAddress);
                setOriginPoint(place);
                if (destinationText.trim()) {
                  triggerRouteCalculation({
                    origin: place.formattedAddress,
                    originLocation: place.location,
                  });
                }
              }}
            />

            {showWaypoint && (
              <PlaceAutocompleteField
                id="freight-waypoint-input"
                label="Parada intermediária (opcional)"
                placeholder="Ex.: Joinville, SC ou cidade de escala"
                value={waypointText}
                accentColor="amber"
                onChangeText={(txt) => {
                  setWaypointText(txt);
                  setWaypointPoint(null);
                }}
                onSelectPlace={(place) => {
                  setWaypointText(place.formattedAddress);
                  setWaypointPoint(place);
                }}
              />
            )}

            <PlaceAutocompleteField
              id="freight-destination-input"
              label="Destino"
              placeholder="Ex.: Curitiba, PR ou endereço de entrega"
              value={destinationText}
              accentColor="blue"
              onChangeText={(txt) => {
                setDestinationText(txt);
                setDestinationPoint(null);
              }}
              onSelectPlace={(place) => {
                setDestinationText(place.formattedAddress);
                setDestinationPoint(place);
                if (originText.trim()) {
                  triggerRouteCalculation({
                    destination: place.formattedAddress,
                    destinationLocation: place.location,
                  });
                }
              }}
            />

            {/* Quick Corridor Buttons */}
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Rotas rápidas para testar:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {POPULAR_CORRIDORS.map((corridor) => (
                  <button
                    key={corridor.label}
                    type="button"
                    onClick={() => handleApplyPopularCorridor(corridor)}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 hover:bg-blue-50 dark:bg-[#060f24] dark:hover:bg-blue-500/20 border border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 hover:text-[#1877f2] dark:hover:text-[#38bdf8] transition cursor-pointer"
                  >
                    {corridor.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Trip Type & Avoid Modifiers */}
            <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
              <div
                role="group"
                aria-label="Sentido da viagem"
                className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20"
              >
                <button
                  type="button"
                  onClick={() => setRoundTrip(false)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    !roundTrip
                      ? 'bg-white dark:bg-[#13254d] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Somente ida
                </button>
                <button
                  type="button"
                  onClick={() => setRoundTrip(true)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    roundTrip
                      ? 'bg-white dark:bg-[#13254d] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Ida e volta
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700 dark:text-slate-300">
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={avoidTolls}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setAvoidTolls(next);
                      if (resolvedRoute) triggerRouteCalculation({ avoidTolls: next });
                    }}
                    className="rounded border-slate-300 text-[#1877f2]"
                  />
                  <span>Evitar pedágios</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={avoidFerries}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setAvoidFerries(next);
                      if (resolvedRoute) triggerRouteCalculation({ avoidFerries: next });
                    }}
                    className="rounded border-slate-300 text-[#1877f2]"
                  />
                  <span>Evitar balsas</span>
                </label>
              </div>
            </div>
          </div>

          <hr className="border-slate-200/80 dark:border-blue-500/20" />

          {/* Vehicle & Consumption Section */}
          <div className="space-y-3">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
              <span>Caminhão, Consumo &amp; Custos</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1 sm:col-span-2">
                <label
                  htmlFor="freight-profile"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Tipo de caminhão
                </label>
                <select
                  id="freight-profile"
                  value={profileId}
                  onChange={(e) => handleSelectProfile(e.target.value as TruckFreightProfileId)}
                  className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-slate-50 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/30 text-slate-900 dark:text-white cursor-pointer"
                >
                  {TRUCK_FREIGHT_PROFILES.map((profile) => (
                    <option key={profile.id} value={profile.id}>
                      {profile.label} · média {profile.avgKmPerLiter} km/L
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="freight-axles"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Eixos (pedágio)
                </label>
                <select
                  id="freight-axles"
                  value={axles}
                  onChange={(e) => setAxles(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-slate-50 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/30 text-slate-900 dark:text-white tabular-nums cursor-pointer"
                >
                  {[2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                    <option key={n} value={n}>
                      {n} eixos
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="freight-kml"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Média do caminhão (km/L)
                </label>
                <input
                  id="freight-kml"
                  type="number"
                  step="0.1"
                  min="0.5"
                  max="20"
                  value={kmPerLiter}
                  onChange={(e) => setKmPerLiter(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm font-mono bg-slate-50 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/30 text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="freight-diesel"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Diesel S10 (R$/L)
                </label>
                <input
                  id="freight-diesel"
                  type="number"
                  step="0.05"
                  min="1"
                  max="20"
                  value={dieselPrice}
                  onChange={(e) => setDieselPrice(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm font-mono bg-slate-50 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/30 text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="freight-margin"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Margem de lucro (%)
                </label>
                <input
                  id="freight-margin"
                  type="number"
                  step="1"
                  min="0"
                  max="200"
                  value={profitMargin}
                  onChange={(e) => setProfitMargin(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm font-mono bg-slate-50 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/30 text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="freight-maintenance"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Manutenção/pneus (R$/km)
                </label>
                <input
                  id="freight-maintenance"
                  type="number"
                  step="0.05"
                  min="0"
                  max="20"
                  value={maintenancePerKm}
                  onChange={(e) => setMaintenancePerKm(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm font-mono bg-slate-50 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/30 text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="freight-extras"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Extras / diária (R$)
                </label>
                <input
                  id="freight-extras"
                  type="number"
                  step="10"
                  min="0"
                  value={extraExpenses}
                  onChange={(e) => setExtraExpenses(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm font-mono bg-slate-50 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/30 text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              {roundTrip && maxSuspendedForCurrentAxles > 0 && (
                <div className="space-y-1 sm:col-span-2">
                  <label
                    htmlFor="freight-suspended"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Eixos suspensos no retorno vazio (Lei 13.103/2015)
                  </label>
                  <select
                    id="freight-suspended"
                    value={returnSuspendedAxles}
                    onChange={(e) => setReturnSuspendedAxles(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-slate-50 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/30 text-slate-900 dark:text-white tabular-nums cursor-pointer"
                  >
                    {Array.from({ length: maxSuspendedForCurrentAxles + 1 }, (_, i) => i).map(
                      (n) => (
                        <option key={n} value={n}>
                          {n === 0
                            ? 'Nenhum eixo suspenso (volta carregado)'
                            : `${n} eixo${n > 1 ? 's' : ''} suspenso${n > 1 ? 's' : ''} (paga ${axles - n} eixos na volta)`}
                        </option>
                      )
                    )}
                  </select>
                </div>
              )}

              <div className="space-y-1 sm:col-span-2">
                <label
                  htmlFor="freight-manual-toll"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Sobrescrever pedágio da ida (R$ — opcional)
                </label>
                <input
                  id="freight-manual-toll"
                  type="number"
                  step="0.50"
                  min="0"
                  placeholder="Deixe vazio para usar o pedágio em tempo real do Google Maps"
                  value={manualTollInput}
                  onChange={(e) => setManualTollInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm font-mono bg-slate-50 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/30 text-slate-900 dark:text-white placeholder:font-sans placeholder:text-slate-400 tabular-nums"
                />
              </div>
            </div>
          </div>

          {routeError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-400/35 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{routeError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={routeLoading}
            data-testid="freight-calculate-btn"
            className="w-full py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-60 text-white inline-flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
          >
            {routeLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Calculando rota e pedágios…</span>
              </>
            ) : (
              <>
                <Navigation className="w-4 h-4" />
                <span>Calcular rota, pedágio e frete</span>
              </>
            )}
          </button>
        </form>

        {/* Right Column: Interactive Google Map + Live Cost Dashboard */}
        <div className="lg:col-span-7 space-y-4">
          {/* Map Card with Explicit Height */}
          <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl overflow-hidden">
            <div className="relative w-full h-[380px] sm:h-[440px]">
              {mapsApiKey ? (
                <GoogleMap
                  defaultCenter={BRAZIL_DEFAULT_CENTER}
                  defaultZoom={4}
                  mapId="DEMO_MAP_ID"
                  internalUsageAttributionIds={GOOGLE_MAPS_ATTRIBUTION_IDS}
                  gestureHandling="greedy"
                  disableDefaultUI={false}
                  mapTypeControl={false}
                  streetViewControl={false}
                  fullscreenControl={true}
                  className="w-full h-full"
                >
                  <FreightRouteLayer
                    query={activeQuery}
                    onStartLoading={() => {
                      setRouteLoading(true);
                      setRouteError(null);
                    }}
                    onResolved={(data) => {
                      setResolvedRoute(data);
                      setRouteLoading(false);
                    }}
                    onError={(msg) => {
                      setRouteError(msg);
                      setRouteLoading(false);
                    }}
                  />

                  {resolvedRoute?.originCoords && (
                    <AdvancedMarker
                      position={resolvedRoute.originCoords}
                      title={`Origem: ${resolvedRoute.originAddress}`}
                    >
                      <Pin
                        background="#16a34a"
                        borderColor="#14532d"
                        glyphColor="#ffffff"
                        glyphText="A"
                      />
                    </AdvancedMarker>
                  )}

                  {resolvedRoute?.waypointCoords && (
                    <AdvancedMarker
                      position={resolvedRoute.waypointCoords}
                      title={`Parada: ${waypointText}`}
                    >
                      <Pin
                        background="#d97706"
                        borderColor="#78350f"
                        glyphColor="#ffffff"
                        glyphText="P"
                      />
                    </AdvancedMarker>
                  )}

                  {resolvedRoute?.destinationCoords && (
                    <AdvancedMarker
                      position={resolvedRoute.destinationCoords}
                      title={`Destino: ${resolvedRoute.destinationAddress}`}
                    >
                      <Pin
                        background="#1877f2"
                        borderColor="#1e3a8a"
                        glyphColor="#ffffff"
                        glyphText="B"
                      />
                    </AdvancedMarker>
                  )}
                </GoogleMap>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-slate-100 dark:bg-[#060f24] space-y-2">
                  <AlertTriangle className="w-7 h-7 text-amber-500" />
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    Chave do Google Maps não configurada
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 max-w-sm">
                    Configure a variável <code className="font-mono">VITE_GOOGLE_MAPS_API_KEY</code> no ambiente para ativar o mapa interativo e o cálculo de pedágio em tempo real.
                  </p>
                </div>
              )}

              {/* Subtle Top Route Overlay when Active */}
              {resolvedRoute && calculation && (
                <div className="pointer-events-none absolute top-3 left-3 right-14 z-10 flex flex-wrap items-center gap-1.5">
                  <div className="px-3 py-1.5 rounded-xl bg-slate-950/85 backdrop-blur-sm text-white text-xs font-semibold tabular-nums shadow">
                    {calculation.oneWayDistanceKm.toLocaleString('pt-BR', {
                      maximumFractionDigits: 1,
                    })}{' '}
                    km
                    {resolvedRoute.routeSummary ? ` · via ${resolvedRoute.routeSummary}` : ''}
                    {calculation.trafficDelayMinutes > 0
                      ? ` · +${calculation.trafficDelayMinutes} min trânsito`
                      : ''}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Live Results Dashboard */}
          {!calculation || !resolvedRoute ? (
            <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-6 text-center space-y-2">
              <Route className="w-7 h-7 text-[#1877f2] dark:text-[#38bdf8] mx-auto" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Pronto para calcular seu frete
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                Digite a cidade de origem e destino ao lado — ou clique em uma das rotas rápidas — para visualizar o trajeto no mapa, o pedágio em tempo real, o consumo de diesel e o valor sugerido do frete.
              </p>
            </div>
          ) : (
            <div
              data-testid="freight-results-panel"
              className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl overflow-hidden"
            >
              {/* 4-Column KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 divide-x divide-slate-200/80 dark:divide-blue-500/20 border-b border-slate-200/80 dark:border-blue-500/20">
                <div className="p-3.5 space-y-0.5">
                  <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <Route className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
                    <span>Distância</span>
                  </div>
                  <p className="text-base sm:text-lg font-black text-slate-900 dark:text-white tabular-nums">
                    {calculation.totalDistanceKm.toLocaleString('pt-BR', {
                      maximumFractionDigits: 1,
                    })}{' '}
                    km
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {roundTrip
                      ? `Ida e volta (${calculation.oneWayDistanceKm.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km/trecho)`
                      : 'Somente ida'}
                  </p>
                </div>

                <div className="p-3.5 space-y-0.5">
                  <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <Clock className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
                    <span>Tempo caminhão</span>
                  </div>
                  <p className="text-base sm:text-lg font-black text-slate-900 dark:text-white tabular-nums">
                    {formatDurationPtBr(calculation.truckTotalTripMinutes)}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    Trânsito Google: {formatDurationPtBr(calculation.googleTrafficDurationMinutes)}
                    {calculation.mandatoryRestStops > 0
                      ? ` · +${calculation.mandatoryRestMinutes}m paradas`
                      : ''}
                  </p>
                </div>

                <div className="p-3.5 space-y-0.5">
                  <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <Receipt className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>Pedágio ({axles} eixos)</span>
                  </div>
                  <p className="text-base sm:text-lg font-black text-slate-900 dark:text-white tabular-nums">
                    {calculation.tollSource === 'unavailable'
                      ? 'Indisponível'
                      : formatBrlCurrency(calculation.totalTollCost)}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {calculation.tollSource === 'google_realtime' &&
                    calculation.basePassengerTollOneWay !== null
                      ? `Base passeio: ${formatBrlCurrency(calculation.basePassengerTollOneWay)} × ${axles}e`
                      : calculation.tollSource === 'manual'
                        ? 'Valor manual informado'
                        : calculation.tollSource === 'toll_free'
                          ? 'Rota livre de pedágio'
                          : 'Informe manualmente ao lado'}
                  </p>
                </div>

                <div className="p-3.5 space-y-0.5 bg-emerald-50/50 dark:bg-emerald-500/10">
                  <div className="flex items-center gap-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                    <Fuel className="w-3.5 h-3.5 shrink-0" />
                    <span>Frete sugerido</span>
                  </div>
                  <p className="text-base sm:text-lg font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {formatBrlCurrency(calculation.suggestedFreightPrice)}
                  </p>
                  <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80 tabular-nums font-medium">
                    {formatBrlCurrency(calculation.suggestedPricePerKm)}/km · +{calculation.profitMarginPercent}%
                  </p>
                </div>
              </div>

              {/* Detailed Breakdown */}
              <div className="p-4 space-y-3.5">
                <dl className="divide-y divide-slate-200/70 dark:divide-blue-500/15 text-xs">
                  <div className="py-2 first:pt-0 flex items-center justify-between gap-3">
                    <dt className="text-slate-600 dark:text-slate-300">
                      Combustível estimado ({calculation.fuelLiters.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} L ·{' '}
                      {(Number(kmPerLiter.replace(',', '.')) || activeProfile.avgKmPerLiter).toFixed(1)} km/L a{' '}
                      {formatBrlCurrency(Number(dieselPrice.replace(',', '.')) || DEFAULT_DIESEL_PRICE_BRL)}/L)
                    </dt>
                    <dd className="font-mono font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                      {formatBrlCurrency(calculation.fuelCost)}
                    </dd>
                  </div>

                  <div className="py-2 flex items-center justify-between gap-3">
                    <dt className="text-slate-600 dark:text-slate-300">
                      Pedágio ida ({calculation.commercialAxlesOutbound} eixos
                      {calculation.tollSource === 'google_realtime' ? ' · tempo real Google' : ''})
                    </dt>
                    <dd className="font-mono font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                      {calculation.tollSource === 'unavailable'
                        ? '—'
                        : formatBrlCurrency(calculation.outboundTollCost)}
                    </dd>
                  </div>

                  {roundTrip && (
                    <div className="py-2 flex items-center justify-between gap-3">
                      <dt className="text-slate-600 dark:text-slate-300">
                        Pedágio volta ({calculation.commercialAxlesReturn} eixos pagantes
                        {returnSuspendedAxles > 0 ? `, ${returnSuspendedAxles} suspenso${returnSuspendedAxles > 1 ? 's' : ''}` : ''})
                      </dt>
                      <dd className="font-mono font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                        {calculation.tollSource === 'unavailable'
                          ? '—'
                          : formatBrlCurrency(calculation.returnTollCost)}
                      </dd>
                    </div>
                  )}

                  {calculation.maintenanceCost > 0 && (
                    <div className="py-2 flex items-center justify-between gap-3">
                      <dt className="text-slate-600 dark:text-slate-300">
                        Manutenção e pneus ({formatBrlCurrency(Number(maintenancePerKm.replace(',', '.')) || 0)}/km)
                      </dt>
                      <dd className="font-mono font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                        {formatBrlCurrency(calculation.maintenanceCost)}
                      </dd>
                    </div>
                  )}

                  {calculation.extraExpenses > 0 && (
                    <div className="py-2 flex items-center justify-between gap-3">
                      <dt className="text-slate-600 dark:text-slate-300">
                        Despesas extras / diária motorista
                      </dt>
                      <dd className="font-mono font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                        {formatBrlCurrency(calculation.extraExpenses)}
                      </dd>
                    </div>
                  )}

                  <div className="py-2 flex items-center justify-between gap-3 font-semibold">
                    <dt className="text-slate-800 dark:text-slate-100">
                      Custo operacional total ({formatBrlCurrency(calculation.costPerKm)}/km)
                    </dt>
                    <dd className="font-mono font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                      {formatBrlCurrency(calculation.totalOperationalCost)}
                    </dd>
                  </div>

                  <div className="py-2 last:pb-0 flex items-center justify-between gap-3 font-bold">
                    <dt className="text-emerald-700 dark:text-emerald-400">
                      Margem estimada (+{calculation.profitMarginPercent}%)
                    </dt>
                    <dd className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                      +{formatBrlCurrency(calculation.estimatedProfit)}
                    </dd>
                  </div>
                </dl>

                {/* Share & Copy Actions */}
                <div className="pt-2 border-t border-slate-200/80 dark:border-blue-500/20 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug max-w-md">
                    Pedágio comercial estimado multiplicando a tarifa básica em tempo real do Google Maps Routes pelo número de eixos rodantes (padrão ANTT/concessionárias).
                  </p>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopyQuote()}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-[#060f24] dark:hover:bg-[#13254d] border border-slate-200 dark:border-blue-500/30 text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                    >
                      {copiedSummary ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedSummary ? 'Copiado' : 'Copiar resumo'}</span>
                    </button>
                    {whatsappShareUrl && (
                      <a
                        href={whatsappShareUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#25d366] hover:bg-[#1fb858] text-white inline-flex items-center gap-1.5 transition whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Enviar WhatsApp</span>
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (!mapsApiKey) {
    return content;
  }

  return (
    <APIProvider apiKey={mapsApiKey} language="pt-BR" region="BR">
      {content}
    </APIProvider>
  );
};

export default FreightCalculatorPage;
