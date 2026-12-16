import React from 'react';
import { View, Text, StyleSheet, Pressable, ActivityIndicator } from 'react-native';
import { TrailWeather, WeatherCondition } from '../types/trail';
import { theme } from '../constants/theme';
import { Ionicons } from '@expo/vector-icons';

interface Props {
  weather: TrailWeather;
  isLoading?: boolean;
  onRefresh?: () => void;
}

export function getWeatherIconInfo(
  condition: WeatherCondition
): { name: keyof typeof Ionicons.glyphMap; color: string } {
  switch (condition) {
    case 'Ensoleillé':
      return { name: 'sunny', color: '#f59e0b' };
    case 'Éclaircies':
      return { name: 'partly-sunny', color: '#f59e0b' };
    case 'Nuageux':
      return { name: 'cloud', color: '#64748b' };
    case 'Pluvieux':
      return { name: 'rainy', color: '#0284c7' };
    case 'Brouillard':
      return { name: 'cloud-outline', color: '#94a3b8' };
    case 'Neigeux':
      return { name: 'snow', color: '#38bdf8' };
    case 'Orageux':
      return { name: 'thunderstorm', color: '#7c3aed' };
  }
}

function formatDayLabel(isoDate: string, index: number): string {
  if (index === 0) return 'Auj.';
  if (index === 1) return 'Dem.';
  try {
    const d = new Date(`${isoDate}T12:00:00`);
    return d.toLocaleDateString('fr-FR', { weekday: 'short' });
  } catch {
    return isoDate;
  }
}

function formatTimeHHMM(isoString?: string): string | null {
  if (!isoString) return null;
  try {
    const d = new Date(isoString);
    return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return null;
  }
}

export const WeatherCard: React.FC<Props> = ({ weather, isLoading = false, onRefresh }) => {
  const iconInfo = getWeatherIconInfo(weather.condition);
  const updatedAt = formatTimeHHMM(weather.fetchedAt);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.titleBlock}>
          <View style={styles.titleRow}>
            <Ionicons name="partly-sunny" size={20} color={theme.colors.primary} />
            <Text style={styles.title}>Météo du Sentier</Text>
          </View>
          <View style={styles.sourceRow}>
            <View
              style={[
                styles.statusDot,
                { backgroundColor: weather.isLive ? '#16a34a' : '#f59e0b' },
              ]}
            />
            <Text style={styles.sourceText}>
              {weather.isLive
                ? `En direct • Open-Meteo${updatedAt ? ` (${updatedAt})` : ''}`
                : 'Données de référence (hors-ligne)'}
            </Text>
          </View>
        </View>

        <View style={styles.headerRight}>
          <View style={styles.conditionBadge}>
            <Ionicons name={iconInfo.name} size={15} color={iconInfo.color} />
            <Text style={styles.conditionText}>{weather.condition}</Text>
          </View>
          {onRefresh && (
            <Pressable
              onPress={onRefresh}
              disabled={isLoading}
              hitSlop={8}
              style={({ pressed }) => [styles.refreshBtn, pressed && styles.refreshBtnPressed]}
              accessibilityLabel="Actualiser la météo en direct"
            >
              {isLoading ? (
                <ActivityIndicator size="small" color={theme.colors.primary} />
              ) : (
                <Ionicons name="refresh" size={16} color={theme.colors.primary} />
              )}
            </Pressable>
          )}
        </View>
      </View>

      <View style={styles.mainRow}>
        <View style={styles.tempGroup}>
          <Text style={styles.temp}>{weather.temp}°C</Text>
          <Text style={styles.tempLabel}>
            {weather.apparentTemp !== undefined
              ? `Ressenti ${weather.apparentTemp}°C`
              : 'Température actuelle'}
          </Text>
        </View>

        <View style={styles.metricsGrid}>
          <View style={styles.metricItem}>
            <Ionicons name="speedometer-outline" size={16} color={theme.colors.textMuted} />
            <Text style={styles.metricValue}>{weather.windKmH} km/h</Text>
            <Text style={styles.metricLabel}>Vent</Text>
          </View>
          <View style={styles.metricItem}>
            <Ionicons name="sunny-outline" size={16} color={theme.colors.textMuted} />
            <Text style={styles.metricValue}>UV {weather.uvIndex}</Text>
            <Text style={styles.metricLabel}>Indice</Text>
          </View>
          <View style={styles.metricItem}>
            <Ionicons name="water-outline" size={16} color={theme.colors.textMuted} />
            <Text style={styles.metricValue}>{weather.humidity}%</Text>
            <Text style={styles.metricLabel}>Humidité</Text>
          </View>
          {weather.precipitationProb !== undefined && (
            <View style={styles.metricItem}>
              <Ionicons name="umbrella-outline" size={16} color={theme.colors.textMuted} />
              <Text style={styles.metricValue}>{weather.precipitationProb}%</Text>
              <Text style={styles.metricLabel}>Pluie</Text>
            </View>
          )}
        </View>
      </View>

      {/* Prévisions 3 jours réelles */}
      {weather.daily && weather.daily.length > 0 && (
        <View style={styles.forecastRow}>
          {weather.daily.slice(0, 3).map((day, idx) => {
            const dayIcon = getWeatherIconInfo(day.condition);
            return (
              <View key={day.date} style={styles.forecastItem}>
                <Text style={styles.forecastDay}>{formatDayLabel(day.date, idx)}</Text>
                <Ionicons name={dayIcon.name} size={18} color={dayIcon.color} />
                <Text style={styles.forecastTemp}>
                  {day.tempMax}° <Text style={styles.forecastTempMin}>/ {day.tempMin}°</Text>
                </Text>
                <Text style={styles.forecastRain}>{day.precipitationProb}% pluie</Text>
              </View>
            );
          })}
        </View>
      )}

      <View style={styles.adviceBox}>
        <Ionicons name="information-circle" size={18} color={theme.colors.primary} />
        <Text style={styles.adviceText}>{weather.advice}</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
    gap: 8,
  },
  titleBlock: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.colors.text,
  },
  sourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 3,
    marginLeft: 28,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  sourceText: {
    fontSize: 10,
    color: theme.colors.textMuted,
    fontWeight: '600',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  conditionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: theme.colors.surfaceSubtle,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.radius.full,
  },
  conditionText: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.text,
  },
  refreshBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: theme.colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshBtnPressed: {
    opacity: 0.75,
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  tempGroup: {
    justifyContent: 'center',
  },
  temp: {
    fontSize: 32,
    fontWeight: '800',
    color: theme.colors.text,
  },
  tempLabel: {
    fontSize: 11,
    color: theme.colors.textMuted,
    marginTop: -2,
    fontWeight: '500',
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  metricItem: {
    alignItems: 'center',
  },
  metricValue: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.text,
    marginTop: 2,
  },
  metricLabel: {
    fontSize: 10,
    color: theme.colors.textMuted,
  },
  forecastRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: theme.colors.surfaceSubtle,
  },
  forecastItem: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceSubtle,
    borderRadius: theme.radius.md,
    paddingVertical: 8,
    paddingHorizontal: 4,
    gap: 3,
  },
  forecastDay: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.text,
  },
  forecastTemp: {
    fontSize: 12,
    fontWeight: '800',
    color: theme.colors.text,
  },
  forecastTempMin: {
    fontWeight: '500',
    color: theme.colors.textMuted,
  },
  forecastRain: {
    fontSize: 10,
    color: theme.colors.textMuted,
    fontWeight: '500',
  },
  adviceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.primaryLight,
    padding: 10,
    borderRadius: theme.radius.md,
    gap: 8,
  },
  adviceText: {
    fontSize: 12,
    color: theme.colors.primaryDark,
    flex: 1,
    lineHeight: 16,
    fontWeight: '500',
  },
});
