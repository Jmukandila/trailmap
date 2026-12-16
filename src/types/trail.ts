export type TrailDifficulty = 'Facile' | 'Modéré' | 'Difficile' | 'Expert';

export type TrailType = 'Boucle' | 'Aller-retour' | 'Point à point';

export interface ElevationPoint {
  km: number;
  altitude: number;
}

export type WeatherCondition =
  | 'Ensoleillé'
  | 'Éclaircies'
  | 'Nuageux'
  | 'Pluvieux'
  | 'Brouillard'
  | 'Neigeux'
  | 'Orageux';

export interface DailyForecast {
  date: string;
  tempMin: number;
  tempMax: number;
  condition: WeatherCondition;
  precipitationProb: number;
  uvMax: number;
}

export interface TrailWeather {
  temp: number;
  apparentTemp?: number;
  condition: WeatherCondition;
  windKmH: number;
  uvIndex: number;
  humidity: number;
  precipitationProb?: number;
  advice: string;
  isLive?: boolean;
  fetchedAt?: string;
  elevationM?: number;
  daily?: DailyForecast[];
}

export interface CompletedHike {
  id: string;
  trailId: string;
  trailTitle: string;
  difficulty: TrailDifficulty;
  region: string;
  distanceKm: number;
  elevationGainM: number;
  elevationMaxM: number;
  durationSeconds: number;
  completedAt: string;
  gpsTracked: boolean;
  note?: string;
}

export interface TrailReview {
  id: string;
  trailId: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface OfflineTrailRecord {
  trailId: string;
  savedAt: string;
  trailSnapshot: Trail;
  weatherSnapshot?: TrailWeather;
}

export interface ActiveHikeSession {
  trailId: string;
  startedAt: number;
  accumulatedPausedMs: number;
  pausedAt: number | null;
  gpsDistanceKm: number;
  lastCoords: {
    latitude: number;
    longitude: number;
  } | null;
  gpsPointsCount: number;
}

export interface Trail {
  id: string;
  title: string;
  subtitle: string;
  region: string;
  location: string;
  difficulty: TrailDifficulty;
  distanceKm: number;
  duration: string;
  durationMinutes: number;
  elevationGainM: number;
  elevationMaxM: number;
  rating: number;
  reviewsCount: number;
  trailType: TrailType;
  imageUrl: string;
  tags: string[];
  description: string;
  coordinates: {
    latitude: number;
    longitude: number;
  };
  highlights: string[];
  weather: TrailWeather;
  elevationProfile: ElevationPoint[];
  gearRecommendations: string[];
  author: {
    name: string;
    role: string;
  };
}
