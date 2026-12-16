import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Modal,
  TextInput,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTrailActivity } from '../../context/TrailActivityContext';
import { TRAILS_DATA } from '../../data/trails';
import { Trail, TrailDifficulty } from '../../types/trail';
import { theme } from '../../constants/theme';
import { formatDurationReadable, formatTimer } from '../../utils/geo';
import { shareUserStats } from '../../utils/share';

const DIFFICULTY_META: { key: TrailDifficulty; color: string; bg: string }[] = [
  { key: 'Facile', color: theme.colors.difficulty.facile.text, bg: theme.colors.difficulty.facile.bg },
  { key: 'Modéré', color: theme.colors.difficulty.modere.text, bg: theme.colors.difficulty.modere.bg },
  { key: 'Difficile', color: theme.colors.difficulty.difficile.text, bg: theme.colors.difficulty.difficile.bg },
  { key: 'Expert', color: theme.colors.difficulty.expert.text, bg: theme.colors.difficulty.expert.bg },
];

export default function StatsScreen() {
  const router = useRouter();
  const {
    completedHikes,
    stats,
    activeSession,
    activeElapsedSeconds,
    logCompletedHike,
    deleteCompletedHike,
    offlineTrails,
  } = useTrailActivity();

  const [logModalVisible, setLogModalVisible] = useState(false);
  const [selectedTrail, setSelectedTrail] = useState<Trail>(TRAILS_DATA[0]);
  const [durationInput, setDurationInput] = useState(String(TRAILS_DATA[0].durationMinutes));
  const [distanceInput, setDistanceInput] = useState(String(TRAILS_DATA[0].distanceKm));
  const [noteInput, setNoteInput] = useState('');

  const activeTrail = activeSession
    ? TRAILS_DATA.find((t) => t.id === activeSession.trailId)
    : undefined;

  const offlineList = Object.values(offlineTrails);

  const handleSelectTrailInModal = (trail: Trail) => {
    setSelectedTrail(trail);
    setDurationInput(String(trail.durationMinutes));
    setDistanceInput(String(trail.distanceKm));
  };

  const handleSubmitManualHike = async () => {
    const mins = parseFloat(durationInput.replace(',', '.'));
    const dist = parseFloat(distanceInput.replace(',', '.'));
    if (isNaN(mins) || mins <= 0 || isNaN(dist) || dist <= 0) {
      Alert.alert('Valeurs invalides', 'Saisissez une durée et une distance positives.');
      return;
    }

    await logCompletedHike(selectedTrail, {
      durationMinutes: mins,
      distanceKm: dist,
      note: noteInput,
    });

    setLogModalVisible(false);
    setNoteInput('');
  };

  const handleConfirmDelete = (hikeId: string, title: string) => {
    Alert.alert(
      'Supprimer cette sortie ?',
      `Retirer "${title}" de votre historique et de vos statistiques ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: () => deleteCompletedHike(hikeId),
        },
      ]
    );
  };

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return iso;
    }
  };

  const maxDiffCount = Math.max(1, ...Object.values(stats.difficultyBreakdown));

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Active Session Shortcut */}
        {activeSession && activeTrail && (
          <Pressable
            style={styles.activeBanner}
            onPress={() =>
              router.push({ pathname: '/trail/[id]', params: { id: activeTrail.id } })
            }
          >
            <View style={styles.activeLeft}>
              <View style={styles.activeDot} />
              <View style={{ flex: 1 }}>
                <Text style={styles.activeLabel}>Sortie en cours</Text>
                <Text style={styles.activeTitle} numberOfLines={1}>
                  {activeTrail.title}
                </Text>
              </View>
            </View>
            <Text style={styles.activeTimer}>{formatTimer(activeElapsedSeconds)}</Text>
          </Pressable>
        )}

        {/* Header Actions */}
        <View style={styles.topRow}>
          <View style={styles.topTextCol}>
            <Text style={styles.pageTitle}>Votre Bilan Réel</Text>
            <Text style={styles.pageSubtitle}>
              Calculé uniquement depuis vos sorties enregistrées
            </Text>
          </View>
          <Pressable
            style={({ pressed }) => [styles.shareBtn, pressed && { opacity: 0.85 }]}
            onPress={() => shareUserStats(stats)}
            accessibilityLabel="Partager mes statistiques"
          >
            <Ionicons name="share-outline" size={18} color={theme.colors.white} />
            <Text style={styles.shareBtnText}>Partager</Text>
          </Pressable>
        </View>

        {/* Primary KPI Grid */}
        <View style={styles.kpiGrid}>
          <View style={styles.kpiCard}>
            <View style={[styles.kpiIconBox, { backgroundColor: theme.colors.primaryLight }]}>
              <Ionicons name="footsteps" size={20} color={theme.colors.primary} />
            </View>
            <Text style={styles.kpiValue}>{stats.totalHikes}</Text>
            <Text style={styles.kpiLabel}>Randonnées</Text>
          </View>

          <View style={styles.kpiCard}>
            <View style={[styles.kpiIconBox, { backgroundColor: '#e0f2fe' }]}>
              <Ionicons name="map" size={20} color="#0284c7" />
            </View>
            <Text style={styles.kpiValue}>{stats.totalDistanceKm.toFixed(1)} km</Text>
            <Text style={styles.kpiLabel}>Distance totale</Text>
          </View>

          <View style={styles.kpiCard}>
            <View style={[styles.kpiIconBox, { backgroundColor: theme.colors.accentLight }]}>
              <Ionicons name="trending-up" size={20} color={theme.colors.accent} />
            </View>
            <Text style={styles.kpiValue}>+{stats.totalElevationGainM} m</Text>
            <Text style={styles.kpiLabel}>Dénivelé D+</Text>
          </View>

          <View style={styles.kpiCard}>
            <View style={[styles.kpiIconBox, { backgroundColor: '#fef3c7' }]}>
              <Ionicons name="time" size={20} color="#d97706" />
            </View>
            <Text style={styles.kpiValue}>
              {stats.totalDurationSeconds > 0
                ? formatDurationReadable(stats.totalDurationSeconds)
                : '0 min'}
            </Text>
            <Text style={styles.kpiLabel}>Temps cumulé</Text>
          </View>
        </View>

        {/* Quick Log Button */}
        <Pressable
          style={({ pressed }) => [styles.logActionBtn, pressed && { opacity: 0.9 }]}
          onPress={() => setLogModalVisible(true)}
        >
          <Ionicons name="add-circle-outline" size={20} color={theme.colors.primary} />
          <Text style={styles.logActionText}>Enregistrer une sortie effectuée</Text>
        </Pressable>

        {/* Records & Averages */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Ionicons name="trophy-outline" size={18} color={theme.colors.accent} />
            <Text style={styles.sectionTitle}>Records & Indicateurs</Text>
          </View>

          <View style={styles.recordsGrid}>
            <View style={styles.recordItem}>
              <Text style={styles.recordLabel}>Allure moyenne</Text>
              <Text style={styles.recordVal}>
                {stats.averageSpeedKmH > 0 ? `${stats.averageSpeedKmH} km/h` : '—'}
              </Text>
            </View>
            <View style={styles.recordItem}>
              <Text style={styles.recordLabel}>Plus longue sortie</Text>
              <Text style={styles.recordVal}>
                {stats.longestHikeKm > 0 ? `${stats.longestHikeKm.toFixed(1)} km` : '—'}
              </Text>
            </View>
            <View style={styles.recordItem}>
              <Text style={styles.recordLabel}>Point culminant</Text>
              <Text style={styles.recordVal}>
                {stats.highestPeakM > 0 ? `${stats.highestPeakM} m` : '—'}
              </Text>
            </View>
            <View style={styles.recordItem}>
              <Text style={styles.recordLabel}>Sentiers explorés</Text>
              <Text style={styles.recordVal}>
                {stats.uniqueTrailsCount} / {TRAILS_DATA.length}
              </Text>
            </View>
            <View style={styles.recordItem}>
              <Text style={styles.recordLabel}>Topos hors-ligne</Text>
              <Text style={styles.recordVal}>{stats.offlineCount}</Text>
            </View>
            <View style={styles.recordItem}>
              <Text style={styles.recordLabel}>Avis publiés</Text>
              <Text style={styles.recordVal}>{stats.reviewsCount}</Text>
            </View>
          </View>
        </View>

        {/* Difficulty Breakdown */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Ionicons name="bar-chart-outline" size={18} color={theme.colors.primary} />
            <Text style={styles.sectionTitle}>Répartition par difficulté</Text>
          </View>

          <View style={styles.barsList}>
            {DIFFICULTY_META.map((item) => {
              const count = stats.difficultyBreakdown[item.key] || 0;
              const widthPct = stats.totalHikes > 0 ? Math.round((count / maxDiffCount) * 100) : 0;
              return (
                <View key={item.key} style={styles.diffRow}>
                  <Text style={styles.diffLabel}>{item.key}</Text>
                  <View style={styles.diffBarTrack}>
                    <View
                      style={[
                        styles.diffBarFill,
                        {
                          width: `${Math.max(count > 0 ? 8 : 0, widthPct)}%`,
                          backgroundColor: item.color,
                        },
                      ]}
                    />
                  </View>
                  <Text style={styles.diffCount}>{count}</Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* Offline Topos List */}
        {offlineList.length > 0 && (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <Ionicons name="cloud-done-outline" size={18} color={theme.colors.primary} />
              <Text style={styles.sectionTitle}>
                Topos sauvegardés hors-ligne ({offlineList.length})
              </Text>
            </View>
            <View style={styles.offlineList}>
              {offlineList.map((rec) => (
                <Pressable
                  key={rec.trailId}
                  style={styles.offlineItem}
                  onPress={() =>
                    router.push({ pathname: '/trail/[id]', params: { id: rec.trailId } })
                  }
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.offlineTitle} numberOfLines={1}>
                      {rec.trailSnapshot.title}
                    </Text>
                    <Text style={styles.offlineMeta}>
                      Sauvegardé le {formatDate(rec.savedAt)} • {rec.trailSnapshot.distanceKm} km
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={theme.colors.textMuted} />
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {/* History */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Ionicons name="calendar-outline" size={18} color={theme.colors.primary} />
            <Text style={styles.sectionTitle}>Historique des sorties ({completedHikes.length})</Text>
          </View>

          {completedHikes.length === 0 ? (
            <View style={styles.emptyHistory}>
              <Ionicons name="compass-outline" size={36} color={theme.colors.textLight} />
              <Text style={styles.emptyHistoryTitle}>Aucune sortie enregistrée</Text>
              <Text style={styles.emptyHistoryText}>
                Démarrez une randonnée depuis une fiche sentier ou enregistrez une sortie ci-dessus pour alimenter vos statistiques réelles.
              </Text>
              <Pressable
                style={styles.exploreCta}
                onPress={() => router.push('/(tabs)')}
              >
                <Text style={styles.exploreCtaText}>Explorer les sentiers</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.historyList}>
              {completedHikes.map((hike) => (
                <View key={hike.id} style={styles.historyItem}>
                  <Pressable
                    style={{ flex: 1 }}
                    onPress={() =>
                      router.push({ pathname: '/trail/[id]', params: { id: hike.trailId } })
                    }
                  >
                    <View style={styles.historyTopRow}>
                      <Text style={styles.historyTitle} numberOfLines={1}>
                        {hike.trailTitle}
                      </Text>
                      <View
                        style={[
                          styles.trackingBadge,
                          hike.gpsTracked ? styles.trackingGps : styles.trackingManual,
                        ]}
                      >
                        <Text
                          style={[
                            styles.trackingBadgeText,
                            hike.gpsTracked
                              ? styles.trackingGpsText
                              : styles.trackingManualText,
                          ]}
                        >
                          {hike.gpsTracked ? 'GPS' : 'Enregistré'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.historyMeta}>
                      {formatDate(hike.completedAt)} • {hike.distanceKm} km • +{hike.elevationGainM}m D+ •{' '}
                      {formatDurationReadable(hike.durationSeconds)}
                    </Text>
                    {hike.note ? <Text style={styles.historyNote}>« {hike.note} »</Text> : null}
                  </Pressable>

                  <Pressable
                    onPress={() => handleConfirmDelete(hike.id, hike.trailTitle)}
                    hitSlop={8}
                    style={styles.deleteBtn}
                    accessibilityLabel="Supprimer cette sortie"
                  >
                    <Ionicons name="trash-outline" size={17} color={theme.colors.danger} />
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Modal pour enregistrer une sortie */}
      <Modal
        visible={logModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setLogModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Enregistrer une randonnée</Text>
              <Pressable onPress={() => setLogModalVisible(false)} hitSlop={8}>
                <Ionicons name="close" size={24} color={theme.colors.text} />
              </Pressable>
            </View>

            <Text style={styles.inputLabel}>Sentier parcouru</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.trailPickerScroll}
            >
              {TRAILS_DATA.map((t) => {
                const active = t.id === selectedTrail.id;
                return (
                  <Pressable
                    key={t.id}
                    style={[styles.trailPickChip, active && styles.trailPickChipActive]}
                    onPress={() => handleSelectTrailInModal(t)}
                  >
                    <Text
                      style={[styles.trailPickText, active && styles.trailPickTextActive]}
                      numberOfLines={1}
                    >
                      {t.title}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.twoCols}>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLabel}>Distance (km)</Text>
                <TextInput
                  style={styles.input}
                  value={distanceInput}
                  onChangeText={setDistanceInput}
                  keyboardType="decimal-pad"
                  placeholder="8.2"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLabel}>Durée (minutes)</Text>
                <TextInput
                  style={styles.input}
                  value={durationInput}
                  onChangeText={setDurationInput}
                  keyboardType="numeric"
                  placeholder="180"
                />
              </View>
            </View>

            <Text style={styles.inputLabel}>Note personnelle (optionnel)</Text>
            <TextInput
              style={[styles.input, styles.noteInput]}
              value={noteInput}
              onChangeText={setNoteInput}
              placeholder="Ex : Super vue au sommet, terrain sec"
              multiline
            />

            <Pressable style={styles.modalSaveBtn} onPress={handleSubmitManualHike}>
              <Ionicons name="checkmark-circle" size={18} color={theme.colors.white} />
              <Text style={styles.modalSaveText}>Ajouter à mes statistiques</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  scrollContent: {
    padding: theme.spacing.md,
    paddingBottom: 40,
  },
  activeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.primaryDark,
    borderRadius: theme.radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 14,
  },
  activeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  activeDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#4ade80',
  },
  activeLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#bbf7d0',
    textTransform: 'uppercase',
  },
  activeTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: theme.colors.white,
  },
  activeTimer: {
    fontSize: 15,
    fontWeight: '800',
    color: theme.colors.white,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    gap: 12,
  },
  topTextCol: {
    flex: 1,
    flexShrink: 1,
  },
  pageTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: theme.colors.text,
  },
  pageSubtitle: {
    fontSize: 12,
    color: theme.colors.textMuted,
    marginTop: 2,
  },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: theme.radius.full,
    flexShrink: 0,
  },
  shareBtnText: {
    color: theme.colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 12,
  },
  kpiCard: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  kpiIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  kpiValue: {
    fontSize: 20,
    fontWeight: '800',
    color: theme.colors.text,
  },
  kpiLabel: {
    fontSize: 12,
    color: theme.colors.textMuted,
    fontWeight: '600',
    marginTop: 2,
  },
  logActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.colors.primaryLight,
    borderWidth: 1,
    borderColor: '#86efac',
    borderRadius: theme.radius.lg,
    paddingVertical: 12,
    marginBottom: theme.spacing.md,
  },
  logActionText: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.colors.primaryDark,
  },
  sectionCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.text,
  },
  recordsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  recordItem: {
    width: '47%',
    flexGrow: 1,
    backgroundColor: theme.colors.surfaceSubtle,
    padding: 10,
    borderRadius: theme.radius.md,
  },
  recordLabel: {
    fontSize: 11,
    color: theme.colors.textMuted,
    fontWeight: '600',
  },
  recordVal: {
    fontSize: 15,
    fontWeight: '800',
    color: theme.colors.text,
    marginTop: 3,
  },
  barsList: {
    gap: 10,
  },
  diffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  diffLabel: {
    width: 64,
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.text,
  },
  diffBarTrack: {
    flex: 1,
    height: 10,
    backgroundColor: theme.colors.surfaceSubtle,
    borderRadius: 5,
    overflow: 'hidden',
  },
  diffBarFill: {
    height: '100%',
    borderRadius: 5,
  },
  diffCount: {
    width: 24,
    textAlign: 'right',
    fontSize: 12,
    fontWeight: '800',
    color: theme.colors.textMuted,
  },
  offlineList: {
    gap: 8,
  },
  offlineItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceSubtle,
    padding: 10,
    borderRadius: theme.radius.md,
    gap: 8,
  },
  offlineTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.text,
  },
  offlineMeta: {
    fontSize: 11,
    color: theme.colors.textMuted,
    marginTop: 2,
  },
  emptyHistory: {
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 10,
  },
  emptyHistoryTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.text,
    marginTop: 8,
  },
  emptyHistoryText: {
    fontSize: 12,
    color: theme.colors.textMuted,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
  exploreCta: {
    marginTop: 14,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: theme.radius.full,
  },
  exploreCtaText: {
    color: theme.colors.white,
    fontWeight: '700',
    fontSize: 12,
  },
  historyList: {
    gap: 10,
  },
  historyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceSubtle,
    padding: 12,
    borderRadius: theme.radius.md,
    gap: 10,
  },
  historyTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  historyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.colors.text,
    flex: 1,
  },
  trackingBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: theme.radius.full,
  },
  trackingGps: {
    backgroundColor: '#dcfce7',
  },
  trackingManual: {
    backgroundColor: '#e2e8f0',
  },
  trackingBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  trackingGpsText: {
    color: theme.colors.primaryDark,
  },
  trackingManualText: {
    color: theme.colors.textMuted,
  },
  historyMeta: {
    fontSize: 12,
    color: theme.colors.textMuted,
    fontWeight: '500',
  },
  historyNote: {
    fontSize: 12,
    color: theme.colors.text,
    fontStyle: 'italic',
    marginTop: 4,
  },
  deleteBtn: {
    padding: 6,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: theme.colors.surface,
    borderTopLeftRadius: theme.radius.xl,
    borderTopRightRadius: theme.radius.xl,
    padding: theme.spacing.lg,
    paddingBottom: 32,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: theme.colors.text,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.textMuted,
    marginBottom: 6,
    marginTop: 8,
  },
  trailPickerScroll: {
    gap: 8,
    paddingBottom: 6,
  },
  trailPickChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: theme.colors.border,
    maxWidth: 200,
  },
  trailPickChipActive: {
    backgroundColor: theme.colors.primaryLight,
    borderColor: theme.colors.primary,
  },
  trailPickText: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.textMuted,
  },
  trailPickTextActive: {
    color: theme.colors.primaryDark,
    fontWeight: '700',
  },
  twoCols: {
    flexDirection: 'row',
    gap: 12,
  },
  input: {
    backgroundColor: theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: theme.colors.text,
    fontWeight: '600',
  },
  noteInput: {
    minHeight: 68,
    textAlignVertical: 'top',
  },
  modalSaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.full,
    paddingVertical: 14,
    marginTop: 18,
  },
  modalSaveText: {
    color: theme.colors.white,
    fontSize: 14,
    fontWeight: '800',
  },
});
