import { Alert, Platform, Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Trail, TrailWeather } from '../types/trail';
import { UserStats } from '../context/TrailActivityContext';
import { formatDurationReadable } from './geo';

export interface ShareResult {
  method: 'native' | 'web-share' | 'clipboard' | 'cancelled';
}

async function copyAndNotify(text: string, label: string): Promise<ShareResult> {
  await Clipboard.setStringAsync(text);
  Alert.alert('Copié ! 📋', `${label} copié dans le presse-papiers. Vous pouvez le coller partout.`);
  return { method: 'clipboard' };
}

/**
 * Partage universel (iOS, Android, Web avec fallback presse-papiers garanti).
 */
export async function shareTextUniversal(params: {
  title: string;
  message: string;
  url?: string;
  clipboardLabel?: string;
}): Promise<ShareResult> {
  const { title, message, url, clipboardLabel = 'Le résumé' } = params;

  if (Platform.OS === 'web') {
    const nav = typeof navigator !== 'undefined' ? navigator : undefined;
    if (nav && typeof nav.share === 'function') {
      try {
        await nav.share({ title, text: message, url });
        return { method: 'web-share' };
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          return { method: 'cancelled' };
        }
      }
    }
    return copyAndNotify(message, clipboardLabel);
  }

  try {
    const result = await Share.share({
      title,
      message,
      ...(url ? { url } : {}),
    });
    if (result.action === Share.dismissedAction) {
      return { method: 'cancelled' };
    }
    return { method: 'native' };
  } catch {
    return copyAndNotify(message, clipboardLabel);
  }
}

export async function copyTrailLink(trail: Trail): Promise<void> {
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${trail.coordinates.latitude},${trail.coordinates.longitude}`;
  const text = `${trail.title} (${trail.location}) — ${trail.distanceKm} km • +${trail.elevationGainM}m D+ • ${mapsUrl}`;
  await Clipboard.setStringAsync(text);
  Alert.alert('Lien copié 📋', `Les infos et coordonnées GPS de "${trail.title}" sont dans le presse-papiers.`);
}

export async function shareTrail(trail: Trail, weather?: TrailWeather): Promise<ShareResult> {
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${trail.coordinates.latitude},${trail.coordinates.longitude}`;
  const weatherLine = weather
    ? `\n🌤️ Météo ${weather.isLive ? 'en direct' : 'actuelle'} : ${weather.temp}°C (${weather.condition}), vent ${weather.windKmH} km/h`
    : '';

  const message =
    `🥾 ${trail.title}\n` +
    `📍 ${trail.location} (${trail.region})\n` +
    `📊 ${trail.difficulty} • ${trail.distanceKm} km • ${trail.duration} • +${trail.elevationGainM}m D+ (sommet ${trail.elevationMaxM}m)` +
    `${weatherLine}\n` +
    `🗺️ Départ GPS : ${mapsUrl}\n` +
    `🔗 Ouvrir dans TrailMap : trailmap://trail/${trail.id}`;

  return shareTextUniversal({
    title: `Randonnée : ${trail.title}`,
    message,
    url: mapsUrl,
    clipboardLabel: `La fiche de "${trail.title}"`,
  });
}

export async function shareFavoritesList(trails: Trail[]): Promise<ShareResult> {
  if (trails.length === 0) {
    Alert.alert('Aucun favori', 'Ajoutez au moins un sentier en favori pour partager votre sélection.');
    return { method: 'cancelled' };
  }

  const totalKm = trails.reduce((acc, t) => acc + t.distanceKm, 0).toFixed(1);
  const totalD = trails.reduce((acc, t) => acc + t.elevationGainM, 0);
  const lines = trails
    .map((t, i) => `${i + 1}. ${t.title} (${t.location}) — ${t.distanceKm} km, +${t.elevationGainM}m D+`)
    .join('\n');

  const message =
    `⭐ Ma sélection TrailMap (${trails.length} randonnées • ${totalKm} km • +${totalD}m D+)\n\n` +
    `${lines}`;

  return shareTextUniversal({
    title: 'Mes randonnées favorites TrailMap',
    message,
    clipboardLabel: 'Votre sélection de favoris',
  });
}

export async function shareUserStats(stats: UserStats): Promise<ShareResult> {
  const message =
    `🏔️ Mon bilan randonnée sur TrailMap\n` +
    `🥾 Sorties terminées : ${stats.totalHikes}\n` +
    `📏 Distance cumulée : ${stats.totalDistanceKm.toFixed(1)} km\n` +
    `⛰️ Dénivelé positif total : +${stats.totalElevationGainM} m D+\n` +
    `⏱️ Temps sur les sentiers : ${formatDurationReadable(stats.totalDurationSeconds)}\n` +
    `🚩 Point culminant : ${stats.highestPeakM} m`;

  return shareTextUniversal({
    title: 'Mes statistiques TrailMap',
    message,
    clipboardLabel: 'Votre bilan randonnée',
  });
}
