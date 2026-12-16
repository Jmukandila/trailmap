import React from 'react';
import { View, Text, StyleSheet, FlatList, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useFavorites } from '../../context/FavoritesContext';
import { useTrailActivity } from '../../context/TrailActivityContext';
import { TrailCard } from '../../components/TrailCard';
import { EmptyState } from '../../components/EmptyState';
import { shareFavoritesList } from '../../utils/share';
import { theme } from '../../constants/theme';
import { Ionicons } from '@expo/vector-icons';

export default function FavoritesScreen() {
  const router = useRouter();
  const { favoriteTrails, favoritesCount } = useFavorites();
  const { stats } = useTrailActivity();

  const totalDistance = favoriteTrails.reduce((acc, t) => acc + t.distanceKm, 0);
  const totalElevation = favoriteTrails.reduce((acc, t) => acc + t.elevationGainM, 0);

  const renderHeader = () => {
    if (favoritesCount === 0) return null;

    return (
      <View style={styles.headerWrapper}>
        <View style={styles.statsBanner}>
          <View style={styles.statColumn}>
            <View style={styles.statIconRow}>
              <Ionicons name="bookmark" size={16} color={theme.colors.primary} />
              <Text style={styles.statValue}>{favoritesCount}</Text>
            </View>
            <Text style={styles.statLabel}>Favoris</Text>
          </View>

          <View style={styles.statDivider} />

          <View style={styles.statColumn}>
            <View style={styles.statIconRow}>
              <Ionicons name="map" size={16} color={theme.colors.primary} />
              <Text style={styles.statValue}>{totalDistance.toFixed(1)} km</Text>
            </View>
            <Text style={styles.statLabel}>À parcourir</Text>
          </View>

          <View style={styles.statDivider} />

          <View style={styles.statColumn}>
            <View style={styles.statIconRow}>
              <Ionicons name="trending-up" size={16} color={theme.colors.primary} />
              <Text style={styles.statValue}>+{totalElevation} m</Text>
            </View>
            <Text style={styles.statLabel}>Dénivelé prévu</Text>
          </View>
        </View>

        <View style={styles.actionRow}>
          <View style={styles.offlineChip}>
            <Ionicons name="cloud-done-outline" size={14} color={theme.colors.primaryDark} />
            <Text style={styles.offlineChipText}>
              {stats.offlineCount} topo{stats.offlineCount > 1 ? 's' : ''} hors-ligne
            </Text>
          </View>

          <Pressable
            style={({ pressed }) => [styles.shareBtn, pressed && styles.shareBtnPressed]}
            onPress={() => shareFavoritesList(favoriteTrails)}
          >
            <Ionicons name="share-social-outline" size={15} color={theme.colors.white} />
            <Text style={styles.shareBtnText}>Partager ma liste</Text>
          </Pressable>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={favoriteTrails}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <TrailCard
            trail={item}
            onSelectTag={() => router.push('/(tabs)')}
          />
        )}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={renderHeader() ?? undefined}
        ListEmptyComponent={
          <EmptyState
            icon="heart-outline"
            title="Aucun sentier favori"
            description="Enregistre tes randonnées coups de cœur en appuyant sur le cœur pour les retrouver facilement."
            actionLabel="Explorer les sentiers"
            onAction={() => router.push('/(tabs)')}
          />
        }
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  listContent: {
    padding: theme.spacing.md,
    paddingBottom: 40,
  },
  headerWrapper: {
    marginBottom: theme.spacing.md,
    gap: 10,
  },
  statsBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.xl,
    paddingVertical: 16,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: theme.colors.border,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  statColumn: {
    alignItems: 'center',
    flex: 1,
  },
  statIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 4,
  },
  statValue: {
    fontSize: 16,
    fontWeight: '800',
    color: theme.colors.text,
  },
  statLabel: {
    fontSize: 11,
    color: theme.colors.textMuted,
    fontWeight: '600',
  },
  statDivider: {
    width: 1,
    height: 32,
    backgroundColor: theme.colors.borderDark,
    opacity: 0.6,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  offlineChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: theme.radius.full,
  },
  offlineChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.primaryDark,
  },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: theme.radius.full,
  },
  shareBtnPressed: {
    opacity: 0.88,
  },
  shareBtnText: {
    color: theme.colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
});
