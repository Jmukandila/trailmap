import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { TRAILS_DATA } from '../data/trails';
import {
  fetchLiveWeatherForAllTrails,
  fetchLiveWeatherForTrail,
  isWeatherFresh,
  loadCachedWeatherMap,
} from '../services/weatherService';
import { Trail, TrailWeather } from '../types/trail';

interface WeatherContextType {
  weatherByTrailId: Record<string, TrailWeather>;
  isLoadingAll: boolean;
  loadingTrailIds: Record<string, boolean>;
  lastError: string | null;
  getWeatherForTrail: (trail: Trail) => TrailWeather;
  refreshAllWeather: (force?: boolean) => Promise<void>;
  refreshTrailWeather: (trail: Trail) => Promise<TrailWeather | null>;
}

const WeatherContext = createContext<WeatherContextType | undefined>(undefined);

export function WeatherProvider({ children }: { children: React.ReactNode }) {
  const [weatherByTrailId, setWeatherByTrailId] = useState<Record<string, TrailWeather>>({});
  const [isLoadingAll, setIsLoadingAll] = useState<boolean>(false);
  const [loadingTrailIds, setLoadingTrailIds] = useState<Record<string, boolean>>({});
  const [lastError, setLastError] = useState<string | null>(null);

  const refreshAllWeather = useCallback(async (force = false) => {
    setIsLoadingAll(true);
    setLastError(null);
    try {
      const cached = await loadCachedWeatherMap();
      if (Object.keys(cached).length > 0) {
        setWeatherByTrailId((prev) => ({ ...cached, ...prev }));
      }

      const allFresh =
        !force &&
        TRAILS_DATA.every((trail) => isWeatherFresh(cached[trail.id]));
      if (allFresh) {
        setIsLoadingAll(false);
        return;
      }

      const liveMap = await fetchLiveWeatherForAllTrails(TRAILS_DATA);
      setWeatherByTrailId((prev) => ({ ...prev, ...liveMap }));
    } catch (err) {
      console.warn('Erreur récupération météo globale:', err);
      setLastError('Connexion météo indisponible (données en cache affichées).');
    } finally {
      setIsLoadingAll(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadInitialWeather() {
      try {
        const cached = await loadCachedWeatherMap();
        if (cancelled) return;
        if (Object.keys(cached).length > 0) {
          setWeatherByTrailId((prev) => ({ ...cached, ...prev }));
        }

        const allFresh = TRAILS_DATA.every((trail) => isWeatherFresh(cached[trail.id]));
        if (allFresh) return;

        setIsLoadingAll(true);
        const liveMap = await fetchLiveWeatherForAllTrails(TRAILS_DATA);
        if (!cancelled) {
          setWeatherByTrailId((prev) => ({ ...prev, ...liveMap }));
        }
      } catch (err) {
        console.warn('Erreur récupération météo initiale:', err);
        if (!cancelled) {
          setLastError('Connexion météo indisponible (données en cache affichées).');
        }
      } finally {
        if (!cancelled) {
          setIsLoadingAll(false);
        }
      }
    }

    loadInitialWeather();
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshTrailWeather = useCallback(async (trail: Trail) => {
    setLoadingTrailIds((prev) => ({ ...prev, [trail.id]: true }));
    setLastError(null);
    try {
      const weather = await fetchLiveWeatherForTrail(trail);
      setWeatherByTrailId((prev) => ({ ...prev, [trail.id]: weather }));
      return weather;
    } catch (err) {
      console.warn(`Erreur météo pour ${trail.id}:`, err);
      setLastError('Impossible d’actualiser la météo en direct.');
      return null;
    } finally {
      setLoadingTrailIds((prev) => ({ ...prev, [trail.id]: false }));
    }
  }, []);

  const getWeatherForTrail = useCallback(
    (trail: Trail): TrailWeather => {
      return weatherByTrailId[trail.id] ?? trail.weather;
    },
    [weatherByTrailId]
  );

  const value = useMemo(
    () => ({
      weatherByTrailId,
      isLoadingAll,
      loadingTrailIds,
      lastError,
      getWeatherForTrail,
      refreshAllWeather,
      refreshTrailWeather,
    }),
    [
      weatherByTrailId,
      isLoadingAll,
      loadingTrailIds,
      lastError,
      getWeatherForTrail,
      refreshAllWeather,
      refreshTrailWeather,
    ]
  );

  return <WeatherContext.Provider value={value}>{children}</WeatherContext.Provider>;
}

export function useWeather() {
  const ctx = useContext(WeatherContext);
  if (!ctx) {
    throw new Error('useWeather must be used within a WeatherProvider');
  }
  return ctx;
}
