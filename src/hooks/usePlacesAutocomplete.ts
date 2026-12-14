import { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { isGoogleMapsQuotaError } from '../utils/freightCalculator';

export interface SelectedPlacePoint {
  placeId?: string;
  label: string;
  formattedAddress: string;
  location?: { lat: number; lng: number };
}

export interface PlaceSuggestionItem {
  id: string;
  mainText: string;
  secondaryText: string;
  fullText: string;
  rawPrediction: google.maps.places.PlacePrediction;
}

export interface UsePlacesAutocompleteResult {
  suggestions: PlaceSuggestionItem[];
  isLoading: boolean;
  errorMessage: string | null;
  selectSuggestion: (item: PlaceSuggestionItem) => Promise<SelectedPlacePoint | null>;
  clearSuggestions: () => void;
}

/**
 * Programmatic Places API (New) autocomplete hook using AutocompleteSuggestion +
 * AutocompleteSessionToken + Place.fetchFields.
 * Docs: https://developers.google.com/maps/documentation/javascript/place-autocomplete-data?utm_campaign=gmp_mcp_codeassist_v1_aistudio
 */
export function usePlacesAutocomplete(
  inputValue: string,
  enabled: boolean
): UsePlacesAutocompleteResult {
  const placesLib = useMapsLibrary('places');
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const requestSeqRef = useRef(0);

  const [suggestions, setSuggestions] = useState<PlaceSuggestionItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const clearSuggestions = useCallback(() => {
    setSuggestions([]);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    if (!placesLib || !enabled) {
      setSuggestions([]);
      setIsLoading(false);
      return;
    }

    const trimmed = inputValue.trim();
    if (trimmed.length < 3) {
      setSuggestions([]);
      setIsLoading(false);
      setErrorMessage(null);
      return;
    }

    const currentSeq = ++requestSeqRef.current;
    const timer = window.setTimeout(async () => {
      try {
        setIsLoading(true);
        setErrorMessage(null);

        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }

        const { suggestions: rawSuggestions } =
          await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: trimmed,
            sessionToken: sessionTokenRef.current,
            includedRegionCodes: ['br'],
            language: 'pt-BR',
            region: 'BR',
          });

        if (currentSeq !== requestSeqRef.current) return;

        const mapped: PlaceSuggestionItem[] = [];
        for (const entry of rawSuggestions || []) {
          const prediction = entry?.placePrediction;
          if (!prediction) continue;
          const fullText = prediction.text?.text || '';
          const mainText = prediction.mainText?.text || fullText;
          const secondaryText = prediction.secondaryText?.text || '';
          mapped.push({
            id: prediction.placeId || fullText,
            mainText,
            secondaryText,
            fullText: fullText || `${mainText}${secondaryText ? `, ${secondaryText}` : ''}`,
            rawPrediction: prediction,
          });
        }

        setSuggestions(mapped.slice(0, 6));
      } catch (err) {
        if (currentSeq !== requestSeqRef.current) return;
        setSuggestions([]);
        if (isGoogleMapsQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          setErrorMessage('Limite temporário de consultas do Google Maps atingido.');
        } else {
          setErrorMessage('Não foi possível buscar endereços agora.');
        }
      } finally {
        if (currentSeq === requestSeqRef.current) {
          setIsLoading(false);
        }
      }
    }, 320);

    return () => {
      window.clearTimeout(timer);
    };
  }, [placesLib, inputValue, enabled]);

  const selectSuggestion = useCallback(
    async (item: PlaceSuggestionItem): Promise<SelectedPlacePoint | null> => {
      setSuggestions([]);
      setErrorMessage(null);

      try {
        const place = item.rawPrediction.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'viewport'],
        });
        // Rotate session token after concluding a Place Details fetch for optimal billing
        sessionTokenRef.current = null;

        const loc = place.location;
        const lat = typeof loc?.lat === 'function' ? loc.lat() : undefined;
        const lng = typeof loc?.lng === 'function' ? loc.lng() : undefined;

        const formattedAddress = place.formattedAddress || item.fullText;
        const label = item.mainText
          ? item.secondaryText
            ? `${item.mainText} — ${item.secondaryText}`
            : item.mainText
          : formattedAddress;

        return {
          placeId: item.rawPrediction.placeId,
          label,
          formattedAddress,
          location:
            typeof lat === 'number' && typeof lng === 'number' ? { lat, lng } : undefined,
        };
      } catch (err) {
        sessionTokenRef.current = null;
        if (isGoogleMapsQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          setErrorMessage('Limite temporário de consultas do Google Maps atingido.');
        } else {
          setErrorMessage('Não foi possível obter os detalhes deste endereço.');
        }
        return {
          placeId: item.rawPrediction.placeId,
          label: item.fullText,
          formattedAddress: item.fullText,
        };
      }
    },
    []
  );

  return {
    suggestions,
    isLoading,
    errorMessage,
    selectSuggestion,
    clearSuggestions,
  };
}
