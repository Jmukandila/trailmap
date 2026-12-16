import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import {
  ActiveHikeSession,
  CompletedHike,
  OfflineTrailRecord,
  Trail,
  TrailDifficulty,
  TrailReview,
  TrailWeather,
} from '../types/trail';
import { calculateDistanceKm } from '../utils/geo';

const COMPLETED_HIKES_KEY = '@trailmap_completed_hikes_v1';
const OFFLINE_TRAILS_KEY = '@trailmap_offline_trails_v1';
const REVIEWS_KEY = '@trailmap_reviews_v1';
const ACTIVE_SESSION_KEY = '@trailmap_active_session_v1';

export type GpsStatus = 'idle' | 'requesting' | 'active' | 'denied' | 'unavailable';

export interface UserStats {
  totalHikes: number;
  totalDistanceKm: number;
  totalElevationGainM: number;
  totalDurationSeconds: number;
  averageSpeedKmH: number;
  longestHikeKm: number;
  highestPeakM: number;
  uniqueTrailsCount: number;
  offlineCount: number;
  reviewsCount: number;
  difficultyBreakdown: Record<TrailDifficulty, number>;
}

interface TrailActivityContextType {
  completedHikes: CompletedHike[];
  offlineTrails: Record<string, OfflineTrailRecord>;
  reviews: TrailReview[];
  activeSession: ActiveHikeSession | null;
  activeElapsedSeconds: number;
  gpsStatus: GpsStatus;
  userCoords: { latitude: number; longitude: number } | null;
  isLoadingLocation: boolean;
  stats: UserStats;

  // Actions suivi randonnée
  startHike: (trail: Trail) => Promise<void>;
  pauseHike: () => void;
  resumeHike: () => void;
  cancelHike: () => void;
  finishHike: (
    trail: Trail,
    options?: { distanceKm?: number; note?: string }
  ) => Promise<CompletedHike | null>;
  logCompletedHike: (
    trail: Trail,
    params: { durationMinutes: number; distanceKm?: number; note?: string }
  ) => Promise<CompletedHike>;
  deleteCompletedHike: (hikeId: string) => Promise<void>;

  // Actions hors-ligne
  isTrailOffline: (trailId: string) => boolean;
  saveOfflineTrail: (trail: Trail, weather?: TrailWeather) => Promise<void>;
  removeOfflineTrail: (trailId: string) => Promise<void>;

  // Actions avis
  addReview: (
    trailId: string,
    payload: { authorName: string; rating: number; comment: string }
  ) => Promise<TrailReview>;
  getReviewsForTrail: (trailId: string) => TrailReview[];
  getTrailRatingSummary: (trail: Trail) => { rating: number; reviewsCount: number };

  // Géolocalisation utilisateur
  requestUserLocation: () => Promise<{ latitude: number; longitude: number } | null>;
  getDistanceFromUserKm: (trail: Trail) => number | null;
}

const TrailActivityContext = createContext<TrailActivityContextType | undefined>(undefined);

function computeElapsedSeconds(session: ActiveHikeSession | null, nowMs: number): number {
  if (!session) return 0;
  const endRef = session.pausedAt ?? nowMs;
  return Math.max(
    0,
    Math.floor((endRef - session.startedAt - session.accumulatedPausedMs) / 1000)
  );
}

export function TrailActivityProvider({ children }: { children: React.ReactNode }) {
  const [completedHikes, setCompletedHikes] = useState<CompletedHike[]>([]);
  const [offlineTrails, setOfflineTrails] = useState<Record<string, OfflineTrailRecord>>({});
  const [reviews, setReviews] = useState<TrailReview[]>([]);
  const [activeSession, setActiveSession] = useState<ActiveHikeSession | null>(null);
  const [tickNowMs, setTickNowMs] = useState<number>(() => Date.now());
  const [gpsStatus, setGpsStatus] = useState<GpsStatus>('idle');
  const [userCoords, setUserCoords] = useState<{ latitude: number; longitude: number } | null>(
    null
  );
  const [isLoadingLocation, setIsLoadingLocation] = useState<boolean>(false);

  const locationSubRef = useRef<Location.LocationSubscription | null>(null);

  // Chargement initial depuis AsyncStorage
  useEffect(() => {
    async function hydrate() {
      try {
        const [hikesRaw, offlineRaw, reviewsRaw, sessionRaw] = await Promise.all([
          AsyncStorage.getItem(COMPLETED_HIKES_KEY),
          AsyncStorage.getItem(OFFLINE_TRAILS_KEY),
          AsyncStorage.getItem(REVIEWS_KEY),
          AsyncStorage.getItem(ACTIVE_SESSION_KEY),
        ]);

        if (hikesRaw) {
          const parsed = JSON.parse(hikesRaw);
          if (Array.isArray(parsed)) setCompletedHikes(parsed);
        }
        if (offlineRaw) {
          const parsed = JSON.parse(offlineRaw);
          if (parsed && typeof parsed === 'object') setOfflineTrails(parsed);
        }
        if (reviewsRaw) {
          const parsed = JSON.parse(reviewsRaw);
          if (Array.isArray(parsed)) setReviews(parsed);
        }
        if (sessionRaw) {
          const parsed = JSON.parse(sessionRaw) as ActiveHikeSession;
          if (parsed && parsed.trailId) {
            setActiveSession(parsed);
            setTickNowMs(Date.now());
          }
        }
      } catch (err) {
        console.warn('Erreur chargement activité utilisateur:', err);
      }
    }

    hydrate();
  }, []);

  // Récupération silencieuse de la position si la permission est déjà accordée
  useEffect(() => {
    async function checkExistingPermission() {
      try {
        const { status } = await Location.getForegroundPermissionsAsync();
        if (status === 'granted') {
          const pos = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          setUserCoords({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          });
        }
      } catch {
        // Silencieux si indisponible
      }
    }
    checkExistingPermission();
  }, []);

  // Nettoyage watcher GPS
  const stopGpsWatch = useCallback(() => {
    if (locationSubRef.current) {
      locationSubRef.current.remove();
      locationSubRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopGpsWatch();
    };
  }, [stopGpsWatch]);

  // Chronomètre temps réel
  useEffect(() => {
    if (!activeSession || activeSession.pausedAt !== null) {
      return;
    }

    const interval = setInterval(() => {
      setTickNowMs(Date.now());
    }, 1000);

    return () => clearInterval(interval);
  }, [activeSession]);

  const activeElapsedSeconds = useMemo(
    () => computeElapsedSeconds(activeSession, tickNowMs),
    [activeSession, tickNowMs]
  );

  // Persister session active
  const updateActiveSession = useCallback(
    (updater: (prev: ActiveHikeSession | null) => ActiveHikeSession | null) => {
      setActiveSession((prev) => {
        const next = updater(prev);
        if (next) {
          AsyncStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(next)).catch(() => {});
        } else {
          AsyncStorage.removeItem(ACTIVE_SESSION_KEY).catch(() => {});
        }
        return next;
      });
    },
    []
  );

  const startGpsWatch = useCallback(async () => {
    stopGpsWatch();
    setGpsStatus('requesting');
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setGpsStatus('denied');
        return;
      }

      const currentPos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const initialCoords = {
        latitude: currentPos.coords.latitude,
        longitude: currentPos.coords.longitude,
      };
      setUserCoords(initialCoords);
      setGpsStatus('active');

      updateActiveSession((prev) =>
        prev
          ? {
              ...prev,
              lastCoords: prev.lastCoords ?? initialCoords,
              gpsPointsCount: Math.max(prev.gpsPointsCount, 1),
            }
          : prev
      );

      locationSubRef.current = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 5000,
          distanceInterval: 10,
        },
        (location) => {
          const nextCoords = {
            latitude: location.coords.latitude,
            longitude: location.coords.longitude,
          };
          setUserCoords(nextCoords);

          updateActiveSession((prev) => {
            if (!prev || prev.pausedAt !== null) return prev;
            if (!prev.lastCoords) {
              return {
                ...prev,
                lastCoords: nextCoords,
                gpsPointsCount: prev.gpsPointsCount + 1,
              };
            }
            const deltaKm = calculateDistanceKm(
              prev.lastCoords.latitude,
              prev.lastCoords.longitude,
              nextCoords.latitude,
              nextCoords.longitude
            );
            // Filtre bruit GPS (< 5 m) et sauts aberrants (> 1 km en 5s)
            if (deltaKm >= 0.005 && deltaKm <= 1.0) {
              return {
                ...prev,
                gpsDistanceKm: Number((prev.gpsDistanceKm + deltaKm).toFixed(3)),
                lastCoords: nextCoords,
                gpsPointsCount: prev.gpsPointsCount + 1,
              };
            }
            return prev;
          });
        }
      );
    } catch (err) {
      console.warn('GPS indisponible:', err);
      setGpsStatus('unavailable');
    }
  }, [stopGpsWatch, updateActiveSession]);

  const startHike = useCallback(
    async (trail: Trail) => {
      const newSession: ActiveHikeSession = {
        trailId: trail.id,
        startedAt: Date.now(),
        accumulatedPausedMs: 0,
        pausedAt: null,
        gpsDistanceKm: 0,
        lastCoords: null,
        gpsPointsCount: 0,
      };
      setTickNowMs(Date.now());
      updateActiveSession(() => newSession);
      await startGpsWatch();
    },
    [startGpsWatch, updateActiveSession]
  );

  const pauseHike = useCallback(() => {
    updateActiveSession((prev) => {
      if (!prev || prev.pausedAt !== null) return prev;
      return { ...prev, pausedAt: Date.now() };
    });
  }, [updateActiveSession]);

  const resumeHike = useCallback(() => {
    updateActiveSession((prev) => {
      if (!prev || prev.pausedAt === null) return prev;
      const pauseDuration = Date.now() - prev.pausedAt;
      return {
        ...prev,
        accumulatedPausedMs: prev.accumulatedPausedMs + pauseDuration,
        pausedAt: null,
      };
    });
  }, [updateActiveSession]);

  const cancelHike = useCallback(() => {
    stopGpsWatch();
    setGpsStatus('idle');
    updateActiveSession(() => null);
  }, [stopGpsWatch, updateActiveSession]);

  const persistCompletedHike = useCallback(async (hike: CompletedHike) => {
    setCompletedHikes((prev) => {
      const updated = [hike, ...prev];
      AsyncStorage.setItem(COMPLETED_HIKES_KEY, JSON.stringify(updated)).catch((err) =>
        console.warn('Erreur sauvegarde rando:', err)
      );
      return updated;
    });
  }, []);

  const finishHike = useCallback(
    async (
      trail: Trail,
      options?: { distanceKm?: number; note?: string }
    ): Promise<CompletedHike | null> => {
      if (!activeSession || activeSession.trailId !== trail.id) return null;

      const durationSeconds = Math.max(1, computeElapsedSeconds(activeSession, Date.now()));
      const hasRealGpsDistance =
        activeSession.gpsPointsCount > 1 && activeSession.gpsDistanceKm >= 0.05;

      const recordedDistance =
        options?.distanceKm !== undefined
          ? Number(options.distanceKm.toFixed(2))
          : hasRealGpsDistance
          ? Number(activeSession.gpsDistanceKm.toFixed(2))
          : trail.distanceKm;

      const ratio = trail.distanceKm > 0 ? Math.min(1, recordedDistance / trail.distanceKm) : 1;
      const recordedElevation = Math.round(trail.elevationGainM * ratio);

      const newHike: CompletedHike = {
        id: `hike_${Date.now()}`,
        trailId: trail.id,
        trailTitle: trail.title,
        difficulty: trail.difficulty,
        region: trail.region,
        distanceKm: recordedDistance,
        elevationGainM: recordedElevation,
        elevationMaxM: trail.elevationMaxM,
        durationSeconds,
        completedAt: new Date().toISOString(),
        gpsTracked: hasRealGpsDistance && options?.distanceKm === undefined,
        note: options?.note?.trim() || undefined,
      };

      stopGpsWatch();
      setGpsStatus('idle');
      updateActiveSession(() => null);
      await persistCompletedHike(newHike);
      return newHike;
    },
    [activeSession, persistCompletedHike, stopGpsWatch, updateActiveSession]
  );

  const logCompletedHike = useCallback(
    async (
      trail: Trail,
      params: { durationMinutes: number; distanceKm?: number; note?: string }
    ): Promise<CompletedHike> => {
      const distanceKm = Number((params.distanceKm ?? trail.distanceKm).toFixed(2));
      const ratio = trail.distanceKm > 0 ? Math.min(1.5, distanceKm / trail.distanceKm) : 1;
      const hike: CompletedHike = {
        id: `hike_${Date.now()}`,
        trailId: trail.id,
        trailTitle: trail.title,
        difficulty: trail.difficulty,
        region: trail.region,
        distanceKm,
        elevationGainM: Math.round(trail.elevationGainM * Math.min(1, ratio)),
        elevationMaxM: trail.elevationMaxM,
        durationSeconds: Math.max(60, Math.round(params.durationMinutes * 60)),
        completedAt: new Date().toISOString(),
        gpsTracked: false,
        note: params.note?.trim() || undefined,
      };
      await persistCompletedHike(hike);
      return hike;
    },
    [persistCompletedHike]
  );

  const deleteCompletedHike = useCallback(async (hikeId: string) => {
    setCompletedHikes((prev) => {
      const updated = prev.filter((h) => h.id !== hikeId);
      AsyncStorage.setItem(COMPLETED_HIKES_KEY, JSON.stringify(updated)).catch(() => {});
      return updated;
    });
  }, []);

  // Hors-ligne
  const isTrailOffline = useCallback(
    (trailId: string) => Boolean(offlineTrails[trailId]),
    [offlineTrails]
  );

  const saveOfflineTrail = useCallback(async (trail: Trail, weather?: TrailWeather) => {
    const record: OfflineTrailRecord = {
      trailId: trail.id,
      savedAt: new Date().toISOString(),
      trailSnapshot: trail,
      weatherSnapshot: weather,
    };
    setOfflineTrails((prev) => {
      const updated = { ...prev, [trail.id]: record };
      AsyncStorage.setItem(OFFLINE_TRAILS_KEY, JSON.stringify(updated)).catch((err) =>
        console.warn('Erreur sauvegarde hors-ligne:', err)
      );
      return updated;
    });
  }, []);

  const removeOfflineTrail = useCallback(async (trailId: string) => {
    setOfflineTrails((prev) => {
      const updated = { ...prev };
      delete updated[trailId];
      AsyncStorage.setItem(OFFLINE_TRAILS_KEY, JSON.stringify(updated)).catch(() => {});
      return updated;
    });
  }, []);

  // Avis & notes réelles
  const addReview = useCallback(
    async (
      trailId: string,
      payload: { authorName: string; rating: number; comment: string }
    ): Promise<TrailReview> => {
      const review: TrailReview = {
        id: `rev_${Date.now()}`,
        trailId,
        authorName: payload.authorName.trim() || 'Randonneur',
        rating: Math.min(5, Math.max(1, Math.round(payload.rating))),
        comment: payload.comment.trim(),
        createdAt: new Date().toISOString(),
      };
      setReviews((prev) => {
        const updated = [review, ...prev];
        AsyncStorage.setItem(REVIEWS_KEY, JSON.stringify(updated)).catch(() => {});
        return updated;
      });
      return review;
    },
    []
  );

  const getReviewsForTrail = useCallback(
    (trailId: string) => reviews.filter((r) => r.trailId === trailId),
    [reviews]
  );

  const getTrailRatingSummary = useCallback(
    (trail: Trail) => {
      const trailReviews = reviews.filter((r) => r.trailId === trail.id);
      if (trailReviews.length === 0) {
        return { rating: trail.rating, reviewsCount: trail.reviewsCount };
      }
      const baseTotal = trail.rating * trail.reviewsCount;
      const userTotal = trailReviews.reduce((acc, r) => acc + r.rating, 0);
      const totalCount = trail.reviewsCount + trailReviews.length;
      return {
        rating: Number(((baseTotal + userTotal) / totalCount).toFixed(1)),
        reviewsCount: totalCount,
      };
    },
    [reviews]
  );

  // Position utilisateur sur demande
  const requestUserLocation = useCallback(async () => {
    setIsLoadingLocation(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        return null;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const coords = {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      };
      setUserCoords(coords);
      return coords;
    } catch (err) {
      console.warn('Impossible de récupérer la position:', err);
      return null;
    } finally {
      setIsLoadingLocation(false);
    }
  }, []);

  const getDistanceFromUserKm = useCallback(
    (trail: Trail) => {
      if (!userCoords) return null;
      return calculateDistanceKm(
        userCoords.latitude,
        userCoords.longitude,
        trail.coordinates.latitude,
        trail.coordinates.longitude
      );
    },
    [userCoords]
  );

  // Statistiques 100% réelles calculées depuis les données persistées
  const stats = useMemo<UserStats>(() => {
    const totalHikes = completedHikes.length;
    const totalDistanceKm = Number(
      completedHikes.reduce((acc, h) => acc + h.distanceKm, 0).toFixed(2)
    );
    const totalElevationGainM = completedHikes.reduce((acc, h) => acc + h.elevationGainM, 0);
    const totalDurationSeconds = completedHikes.reduce((acc, h) => acc + h.durationSeconds, 0);
    const averageSpeedKmH =
      totalDurationSeconds > 0
        ? Number((totalDistanceKm / (totalDurationSeconds / 3600)).toFixed(1))
        : 0;
    const longestHikeKm =
      totalHikes > 0 ? Math.max(...completedHikes.map((h) => h.distanceKm)) : 0;
    const highestPeakM =
      totalHikes > 0 ? Math.max(...completedHikes.map((h) => h.elevationMaxM)) : 0;
    const uniqueTrailsCount = new Set(completedHikes.map((h) => h.trailId)).size;

    const difficultyBreakdown: Record<TrailDifficulty, number> = {
      Facile: 0,
      Modéré: 0,
      Difficile: 0,
      Expert: 0,
    };
    completedHikes.forEach((h) => {
      difficultyBreakdown[h.difficulty] = (difficultyBreakdown[h.difficulty] || 0) + 1;
    });

    return {
      totalHikes,
      totalDistanceKm,
      totalElevationGainM,
      totalDurationSeconds,
      averageSpeedKmH,
      longestHikeKm,
      highestPeakM,
      uniqueTrailsCount,
      offlineCount: Object.keys(offlineTrails).length,
      reviewsCount: reviews.length,
      difficultyBreakdown,
    };
  }, [completedHikes, offlineTrails, reviews]);

  const value = useMemo<TrailActivityContextType>(
    () => ({
      completedHikes,
      offlineTrails,
      reviews,
      activeSession,
      activeElapsedSeconds,
      gpsStatus,
      userCoords,
      isLoadingLocation,
      stats,
      startHike,
      pauseHike,
      resumeHike,
      cancelHike,
      finishHike,
      logCompletedHike,
      deleteCompletedHike,
      isTrailOffline,
      saveOfflineTrail,
      removeOfflineTrail,
      addReview,
      getReviewsForTrail,
      getTrailRatingSummary,
      requestUserLocation,
      getDistanceFromUserKm,
    }),
    [
      completedHikes,
      offlineTrails,
      reviews,
      activeSession,
      activeElapsedSeconds,
      gpsStatus,
      userCoords,
      isLoadingLocation,
      stats,
      startHike,
      pauseHike,
      resumeHike,
      cancelHike,
      finishHike,
      logCompletedHike,
      deleteCompletedHike,
      isTrailOffline,
      saveOfflineTrail,
      removeOfflineTrail,
      addReview,
      getReviewsForTrail,
      getTrailRatingSummary,
      requestUserLocation,
      getDistanceFromUserKm,
    ]
  );

  return <TrailActivityContext.Provider value={value}>{children}</TrailActivityContext.Provider>;
}

export function useTrailActivity() {
  const ctx = useContext(TrailActivityContext);
  if (!ctx) {
    throw new Error('useTrailActivity must be used within a TrailActivityProvider');
  }
  return ctx;
}
