import AsyncStorage from '@react-native-async-storage/async-storage';
import { DailyForecast, Trail, TrailWeather, WeatherCondition } from '../types/trail';

const WEATHER_CACHE_KEY = '@trailmap_weather_cache_v1';
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

interface OpenMeteoResponse {
  latitude: number;
  longitude: number;
  elevation?: number;
  current?: {
    time: string;
    temperature_2m: number;
    relative_humidity_2m: number;
    apparent_temperature: number;
    weather_code: number;
    wind_speed_10m: number;
    uv_index?: number;
  };
  daily?: {
    time: string[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    weather_code: number[];
    uv_index_max?: number[];
    precipitation_probability_max?: number[];
  };
}

/**
 * Convertit un code météo WMO (Open-Meteo) en condition lisible en français.
 */
export function mapWmoCodeToCondition(code: number): WeatherCondition {
  if (code === 0) return 'Ensoleillé';
  if (code === 1 || code === 2) return 'Éclaircies';
  if (code === 3) return 'Nuageux';
  if (code === 45 || code === 48) return 'Brouillard';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'Pluvieux';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'Neigeux';
  if (code >= 95) return 'Orageux';
  return 'Nuageux';
}

/**
 * Génère un conseil de sécurité randonnée adapté aux conditions réelles et à l'altitude.
 */
export function buildWeatherAdvice(params: {
  temp: number;
  apparentTemp: number;
  condition: WeatherCondition;
  windKmH: number;
  uvIndex: number;
  precipitationProb: number;
  elevationMaxM: number;
}): string {
  const { temp, apparentTemp, condition, windKmH, uvIndex, precipitationProb, elevationMaxM } = params;
  const parts: string[] = [];

  if (condition === 'Orageux') {
    parts.push('Risque d’orage : évitez les crêtes et sommets exposés.');
  } else if (condition === 'Neigeux' || temp <= 1) {
    parts.push('Températures négatives ou neige : crampons, gants et couches thermiques indispensables.');
  } else if (condition === 'Pluvieux' || precipitationProb >= 60) {
    parts.push('Précipitations probables : veste imperméable et vigilance sur roches glissantes.');
  } else if (condition === 'Brouillard') {
    parts.push('Visibilité réduite : gardez votre trace GPS active et restez sur le sentier balisé.');
  }

  if (windKmH >= 35) {
    parts.push(`Rafales soutenues (${Math.round(windKmH)} km/h) sur les zones exposées.`);
  } else if (windKmH >= 20) {
    parts.push('Vent modéré en altitude, prévoyez un coupe-vent.');
  }

  if (apparentTemp <= 5 && temp > 1) {
    parts.push(`Ressenti frais (${Math.round(apparentTemp)}°C) : prévoyez une polaire.`);
  } else if (temp >= 25) {
    parts.push('Forte chaleur : partez tôt et emportez au moins 2L d’eau.');
  }

  if (uvIndex >= 6) {
    parts.push(`UV élevé (${Math.round(uvIndex)}) : crème solaire et lunettes recommandées.`);
  }

  if (parts.length === 0) {
    if (elevationMaxM >= 1800) {
      parts.push('Conditions favorables. En haute montagne, la météo évolue vite : gardez un coupe-vent.');
    } else {
      parts.push('Conditions favorables pour la randonnée. Pensez à emporter suffisamment d’eau.');
    }
  }

  return parts.slice(0, 2).join(' ');
}

function parseOpenMeteoItem(item: OpenMeteoResponse, trail: Trail): TrailWeather {
  const current = item.current;
  const daily = item.daily;

  const temp = current ? Math.round(current.temperature_2m) : trail.weather.temp;
  const apparentTemp = current ? Math.round(current.apparent_temperature) : undefined;
  const condition = current ? mapWmoCodeToCondition(current.weather_code) : trail.weather.condition;
  const windKmH = current ? Math.round(current.wind_speed_10m) : trail.weather.windKmH;
  const humidity = current ? Math.round(current.relative_humidity_2m) : trail.weather.humidity;

  // En soirée/nuit l'indice UV instantané vaut 0 ; on affiche alors le max du jour si utile ou actuel
  const currentUv = current?.uv_index ?? 0;
  const todayMaxUv = daily?.uv_index_max?.[0] ?? trail.weather.uvIndex;
  const uvIndex = Math.round(currentUv > 0 ? currentUv : todayMaxUv);
  const precipitationProb = daily?.precipitation_probability_max?.[0] ?? 0;

  const dailyForecasts: DailyForecast[] =
    daily?.time?.map((dateStr, idx) => ({
      date: dateStr,
      tempMin: Math.round(daily.temperature_2m_min[idx] ?? temp),
      tempMax: Math.round(daily.temperature_2m_max[idx] ?? temp),
      condition: mapWmoCodeToCondition(daily.weather_code[idx] ?? 2),
      precipitationProb: Math.round(daily.precipitation_probability_max?.[idx] ?? 0),
      uvMax: Math.round(daily.uv_index_max?.[idx] ?? 0),
    })) ?? [];

  const advice = buildWeatherAdvice({
    temp,
    apparentTemp: apparentTemp ?? temp,
    condition,
    windKmH,
    uvIndex,
    precipitationProb,
    elevationMaxM: trail.elevationMaxM,
  });

  return {
    temp,
    apparentTemp,
    condition,
    windKmH,
    uvIndex,
    humidity,
    precipitationProb,
    advice,
    isLive: true,
    fetchedAt: new Date().toISOString(),
    elevationM: item.elevation ? Math.round(item.elevation) : undefined,
    daily: dailyForecasts,
  };
}

export async function loadCachedWeatherMap(): Promise<Record<string, TrailWeather>> {
  try {
    const raw = await AsyncStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

async function saveCachedWeatherMap(map: Record<string, TrailWeather>): Promise<void> {
  try {
    await AsyncStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(map));
  } catch (err) {
    console.warn('Impossible de mettre en cache la météo:', err);
  }
}

export function isWeatherFresh(weather?: TrailWeather): boolean {
  if (!weather?.fetchedAt) return false;
  const age = Date.now() - new Date(weather.fetchedAt).getTime();
  return age < CACHE_TTL_MS;
}

/**
 * Récupère la météo réelle en direct pour un sentier via Open-Meteo.
 */
export async function fetchLiveWeatherForTrail(trail: Trail): Promise<TrailWeather> {
  const { latitude, longitude } = trail.coordinates;
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,uv_index` +
    `&daily=temperature_2m_max,temperature_2m_min,weather_code,uv_index_max,precipitation_probability_max` +
    `&timezone=auto&forecast_days=3`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Open-Meteo HTTP ${response.status}`);
  }
  const data = (await response.json()) as OpenMeteoResponse;
  const weather = parseOpenMeteoItem(data, trail);

  const existingCache = await loadCachedWeatherMap();
  await saveCachedWeatherMap({ ...existingCache, [trail.id]: weather });

  return weather;
}

/**
 * Récupère la météo réelle de tous les sentiers en une seule requête batch Open-Meteo.
 */
export async function fetchLiveWeatherForAllTrails(
  trails: Trail[]
): Promise<Record<string, TrailWeather>> {
  if (trails.length === 0) return {};

  const lats = trails.map((t) => t.coordinates.latitude).join(',');
  const lngs = trails.map((t) => t.coordinates.longitude).join(',');

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lngs}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,uv_index` +
    `&daily=temperature_2m_max,temperature_2m_min,weather_code,uv_index_max,precipitation_probability_max` +
    `&timezone=auto&forecast_days=3`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Open-Meteo batch HTTP ${response.status}`);
  }

  const raw = await response.json();
  const items: OpenMeteoResponse[] = Array.isArray(raw) ? raw : [raw];

  const result: Record<string, TrailWeather> = {};
  trails.forEach((trail, idx) => {
    const item = items[idx];
    if (item) {
      result[trail.id] = parseOpenMeteoItem(item, trail);
    }
  });

  const existingCache = await loadCachedWeatherMap();
  const merged = { ...existingCache, ...result };
  await saveCachedWeatherMap(merged);

  return merged;
}
