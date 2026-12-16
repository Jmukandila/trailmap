import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  Pressable,
  Linking,
  Alert,
  Modal,
  TextInput,
} from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TRAILS_DATA } from '../../data/trails';
import { theme } from '../../constants/theme';
import { DifficultyBadge } from '../../components/DifficultyBadge';
import { ElevationChart } from '../../components/ElevationChart';
import { WeatherCard } from '../../components/WeatherCard';
import { useFavorites } from '../../context/FavoritesContext';
import { useWeather } from '../../context/WeatherContext';
import { useTrailActivity } from '../../context/TrailActivityContext';
import { isWeatherFresh } from '../../services/weatherService';
import { copyTrailLink, shareTrail } from '../../utils/share';
import { formatTimer } from '../../utils/geo';
import { Ionicons } from '@expo/vector-icons';

export default function TrailDetailScreen() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { isFavorite, toggleFavorite } = useFavorites();
  const { getWeatherForTrail, loadingTrailIds, refreshTrailWeather } = useWeather();
  const {
    activeSession,
    activeElapsedSeconds,
    gpsStatus,
    startHike,
    pauseHike,
    resumeHike,
    cancelHike,
    finishHike,
    isTrailOffline,
    saveOfflineTrail,
    removeOfflineTrail,
    offlineTrails,
    addReview,
    getReviewsForTrail,
    getTrailRatingSummary,
    getDistanceFromUserKm,
  } = useTrailActivity();

  const trail = TRAILS_DATA.find((item) => item.id === id);

  const [finishModalVisible, setFinishModalVisible] = useState(false);
  const [finishDistanceInput, setFinishDistanceInput] = useState('');
  const [finishNoteInput, setFinishNoteInput] = useState('');

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewAuthor, setReviewAuthor] = useState('');
  const [reviewComment, setReviewComment] = useState('');

  useEffect(() => {
    if (!trail) return;
    const current = getWeatherForTrail(trail);
    if (!isWeatherFresh(current)) {
      refreshTrailWeather(trail);
    }
  }, [trail, getWeatherForTrail, refreshTrailWeather]);

  if (!trail) {
    return (
      <View style={styles.notFoundContainer}>
        <Ionicons name="alert-circle-outline" size={54} color={theme.colors.danger} />
        <Text style={styles.notFoundTitle}>Sentier introuvable</Text>
        <Text style={styles.notFoundText}>
          Ce sentier n’existe pas ou a été déplacé.
        </Text>
        <Pressable style={styles.backButton} onPress={() => router.back()}>
          <Text style={styles.backButtonText}>Retour aux sentiers</Text>
        </Pressable>
      </View>
    );
  }

  const favorite = isFavorite(trail.id);
  const offline = isTrailOffline(trail.id);
  const liveWeather = getWeatherForTrail(trail);
  const weather =
    !liveWeather.isLive && offlineTrails[trail.id]?.weatherSnapshot
      ? offlineTrails[trail.id].weatherSnapshot!
      : liveWeather;
  const isWeatherLoading = Boolean(loadingTrailIds[trail.id]);
  const ratingSummary = getTrailRatingSummary(trail);
  const userReviews = getReviewsForTrail(trail.id);
  const distanceFromUserKm = getDistanceFromUserKm(trail);

  const isThisTrailActive = activeSession?.trailId === trail.id;
  const isAnotherTrailActive = Boolean(activeSession && activeSession.trailId !== trail.id);

  const handleShare = () => {
    shareTrail(trail, weather);
  };

  const handleOpenMaps = () => {
    const { latitude, longitude } = trail.coordinates;
    const url = `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
    Linking.openURL(url).catch(() => {
      Alert.alert('Erreur', 'Impossible d’ouvrir l’application de cartographie.');
    });
  };

  const handleToggleOffline = async () => {
    if (offline) {
      await removeOfflineTrail(trail.id);
      Alert.alert(
        'Cache supprimé',
        `"${trail.title}" a été retiré de vos topos hors-ligne.`
      );
    } else {
      await saveOfflineTrail(trail, weather);
      Alert.alert(
        'Topo enregistré hors-ligne ✓',
        `"${trail.title}" et sa dernière météo (${weather.temp}°C) sont désormais sauvegardés localement.`
      );
    }
  };

  const handleStartTrail = async () => {
    if (isAnotherTrailActive) {
      Alert.alert(
        'Une sortie est déjà en cours',
        'Voulez-vous remplacer la sortie en cours par ce sentier ?',
        [
          { text: 'Annuler', style: 'cancel' },
          {
            text: 'Remplacer',
            onPress: () => startHike(trail),
          },
        ]
      );
      return;
    }
    await startHike(trail);
  };

  const openFinishModal = () => {
    const hasGps =
      activeSession && activeSession.gpsPointsCount > 1 && activeSession.gpsDistanceKm >= 0.05;
    setFinishDistanceInput(
      hasGps ? activeSession!.gpsDistanceKm.toFixed(2) : String(trail.distanceKm)
    );
    setFinishNoteInput('');
    setFinishModalVisible(true);
  };

  const handleConfirmFinish = async () => {
    const parsedDist = parseFloat(finishDistanceInput.replace(',', '.'));
    const validDist = !isNaN(parsedDist) && parsedDist > 0 ? parsedDist : trail.distanceKm;

    const saved = await finishHike(trail, {
      distanceKm: validDist,
      note: finishNoteInput,
    });
    setFinishModalVisible(false);

    if (saved) {
      Alert.alert(
        'Randonnée enregistrée ! 🏔️',
        `${saved.distanceKm} km et +${saved.elevationGainM}m D+ ajoutés à vos statistiques réelles.`,
        [
          { text: 'Rester ici', style: 'cancel' },
          { text: 'Voir mes stats', onPress: () => router.push('/(tabs)/stats') },
        ]
      );
    }
  };

  const handleCancelActiveHike = () => {
    Alert.alert(
      'Annuler la sortie en cours ?',
      'Le chronomètre et la trace en cours ne seront pas enregistrés.',
      [
        { text: 'Continuer', style: 'cancel' },
        { text: 'Annuler la sortie', style: 'destructive', onPress: cancelHike },
      ]
    );
  };

  const handleSubmitReview = async () => {
    if (reviewComment.trim().length < 3) {
      Alert.alert('Avis trop court', 'Ajoutez un bref commentaire sur votre expérience.');
      return;
    }
    await addReview(trail.id, {
      authorName: reviewAuthor,
      rating: reviewRating,
      comment: reviewComment,
    });
    setReviewComment('');
    setReviewAuthor('');
    setReviewRating(5);
    Alert.alert('Merci ! ⭐', 'Votre avis a été enregistré et la note du sentier mise à jour.');
  };

  const getGpsStatusText = () => {
    switch (gpsStatus) {
      case 'active':
        return `GPS actif • ${(activeSession?.gpsDistanceKm ?? 0).toFixed(2)} km mesurés`;
      case 'requesting':
        return 'Connexion GPS en cours...';
      case 'denied':
        return 'Mode chrono (permission GPS refusée)';
      case 'unavailable':
        return 'Mode chrono (GPS indisponible)';
      default:
        return 'Suivi en cours';
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: trail.title,
          headerRight: () => (
            <View style={styles.headerRightRow}>
              <Pressable
                onPress={handleShare}
                hitSlop={8}
                style={styles.headerIconBtn}
                accessibilityLabel="Partager le sentier"
              >
                <Ionicons name="share-outline" size={22} color={theme.colors.text} />
              </Pressable>
              <Pressable
                onPress={() => toggleFavorite(trail.id)}
                hitSlop={8}
                style={styles.headerIconBtn}
                accessibilityLabel={favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
              >
                <Ionicons
                  name={favorite ? 'heart' : 'heart-outline'}
                  size={24}
                  color={favorite ? theme.colors.danger : theme.colors.text}
                />
              </Pressable>
            </View>
          ),
        }}
      />

      <View style={styles.wrapper}>
        <ScrollView
          style={styles.container}
          contentContainerStyle={[
            styles.contentContainer,
            { paddingBottom: 90 + Math.max(insets.bottom, 16) },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Hero Image */}
          <View style={styles.heroContainer}>
            <Image source={{ uri: trail.imageUrl }} style={styles.heroImage} resizeMode="cover" />
            <View style={styles.heroBadges}>
              <DifficultyBadge difficulty={trail.difficulty} size="medium" />
              <View style={styles.typeBadge}>
                <Text style={styles.typeBadgeText}>{trail.trailType}</Text>
              </View>
            </View>
          </View>

          {/* Live Active Hike Card */}
          {isThisTrailActive && activeSession && (
            <View style={styles.liveTrackerCard}>
              <View style={styles.liveTrackerTop}>
                <View style={styles.liveBadge}>
                  <View
                    style={[
                      styles.liveDot,
                      activeSession.pausedAt !== null && { backgroundColor: '#f59e0b' },
                    ]}
                  />
                  <Text style={styles.liveBadgeText}>
                    {activeSession.pausedAt !== null ? 'EN PAUSE' : 'SORTIE EN COURS'}
                  </Text>
                </View>
                <Pressable onPress={handleCancelActiveHike} hitSlop={8}>
                  <Text style={styles.cancelTrackerText}>Abandonner</Text>
                </Pressable>
              </View>

              <View style={styles.liveTrackerBody}>
                <View>
                  <Text style={styles.liveTimer}>{formatTimer(activeElapsedSeconds)}</Text>
                  <Text style={styles.liveGpsText}>{getGpsStatusText()}</Text>
                </View>
                <View style={styles.liveControls}>
                  <Pressable
                    style={styles.liveControlBtn}
                    onPress={activeSession.pausedAt !== null ? resumeHike : pauseHike}
                  >
                    <Ionicons
                      name={activeSession.pausedAt !== null ? 'play' : 'pause'}
                      size={18}
                      color={theme.colors.primaryDark}
                    />
                  </Pressable>
                  <Pressable style={styles.liveFinishBtn} onPress={openFinishModal}>
                    <Ionicons name="checkmark-circle" size={18} color={theme.colors.white} />
                    <Text style={styles.liveFinishText}>Terminer</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          )}

          {/* Title & Region */}
          <View style={styles.mainInfoSection}>
            <View style={styles.locationRow}>
              <Ionicons name="location" size={16} color={theme.colors.primary} />
              <Text style={styles.locationText}>{trail.location} • {trail.region}</Text>
            </View>

            <Text style={styles.title}>{trail.title}</Text>
            <Text style={styles.subtitle}>{trail.subtitle}</Text>

            {/* Rating + Share quick actions */}
            <View style={styles.ratingAndShareRow}>
              <View style={styles.ratingRow}>
                <View style={styles.starsBox}>
                  <Ionicons name="star" size={16} color="#f59e0b" />
                  <Text style={styles.ratingScore}>{ratingSummary.rating}</Text>
                </View>
                <Text style={styles.reviewsCount}>
                  {ratingSummary.reviewsCount} avis
                </Text>
              </View>

              <View style={styles.quickShareGroup}>
                <Pressable
                  style={styles.quickSharePill}
                  onPress={() => copyTrailLink(trail)}
                  hitSlop={6}
                >
                  <Ionicons name="copy-outline" size={14} color={theme.colors.primaryDark} />
                  <Text style={styles.quickShareText}>Copier GPS</Text>
                </Pressable>
                <Pressable
                  style={styles.quickSharePill}
                  onPress={handleShare}
                  hitSlop={6}
                >
                  <Ionicons name="share-social-outline" size={14} color={theme.colors.primaryDark} />
                  <Text style={styles.quickShareText}>Partager</Text>
                </Pressable>
              </View>
            </View>
          </View>

          {/* Quick Metrics Bar */}
          <View style={styles.metricsBanner}>
            <View style={styles.metricCard}>
              <Ionicons name="map-outline" size={20} color={theme.colors.primary} />
              <Text style={styles.metricVal}>{trail.distanceKm} km</Text>
              <Text style={styles.metricDesc}>Distance</Text>
            </View>

            <View style={styles.metricDivider} />

            <View style={styles.metricCard}>
              <Ionicons name="time-outline" size={20} color={theme.colors.primary} />
              <Text style={styles.metricVal}>{trail.duration}</Text>
              <Text style={styles.metricDesc}>Durée est.</Text>
            </View>

            <View style={styles.metricDivider} />

            <View style={styles.metricCard}>
              <Ionicons name="trending-up" size={20} color={theme.colors.primary} />
              <Text style={styles.metricVal}>+{trail.elevationGainM}m</Text>
              <Text style={styles.metricDesc}>Dénivelé D+</Text>
            </View>

            <View style={styles.metricDivider} />

            <View style={styles.metricCard}>
              <Ionicons name="flag-outline" size={20} color={theme.colors.primary} />
              <Text style={styles.metricVal}>{trail.elevationMaxM}m</Text>
              <Text style={styles.metricDesc}>Altitude max</Text>
            </View>
          </View>

          {/* Live Weather Widget */}
          <View style={styles.sectionHorizontalPad}>
            <WeatherCard
              weather={weather}
              isLoading={isWeatherLoading}
              onRefresh={() => refreshTrailWeather(trail)}
            />
          </View>

          {/* Elevation Profile Chart */}
          <View style={styles.sectionHorizontalPad}>
            <ElevationChart
              profile={trail.elevationProfile}
              elevationGainM={trail.elevationGainM}
              elevationMaxM={trail.elevationMaxM}
            />
          </View>

          {/* Highlights */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <Ionicons name="sparkles" size={18} color={theme.colors.accent} />
              <Text style={styles.sectionTitle}>Points forts du parcours</Text>
            </View>
            <View style={styles.highlightsList}>
              {trail.highlights.map((highlight, index) => (
                <View key={index} style={styles.highlightRow}>
                  <View style={styles.checkCircle}>
                    <Ionicons name="checkmark" size={12} color={theme.colors.primary} />
                  </View>
                  <Text style={styles.highlightText}>{highlight}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* Description & Topo */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <Ionicons name="book-outline" size={18} color={theme.colors.primary} />
              <Text style={styles.sectionTitle}>Description & Topo-Guide</Text>
            </View>
            <Text style={styles.descriptionText}>{trail.description}</Text>

            <View style={styles.authorRow}>
              <View style={styles.authorAvatar}>
                <Ionicons name="person" size={16} color={theme.colors.primary} />
              </View>
              <View>
                <Text style={styles.authorName}>{trail.author.name}</Text>
                <Text style={styles.authorRole}>{trail.author.role}</Text>
              </View>
            </View>
          </View>

          {/* Recommended Gear */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <Ionicons name="shield-checkmark-outline" size={18} color={theme.colors.primary} />
              <Text style={styles.sectionTitle}>Équipement conseillé</Text>
            </View>
            <View style={styles.gearList}>
              {trail.gearRecommendations.map((gear, index) => (
                <View key={index} style={styles.gearItem}>
                  <Ionicons name="checkmark-circle-outline" size={16} color={theme.colors.primary} />
                  <Text style={styles.gearText}>{gear}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* GPS Coordinates & Map Launcher */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <Ionicons name="navigate-outline" size={18} color={theme.colors.primary} />
              <Text style={styles.sectionTitle}>Coordonnées GPS du départ</Text>
            </View>
            <Text style={styles.coordsText}>
              Lat : {trail.coordinates.latitude.toFixed(4)}° | Lon : {trail.coordinates.longitude.toFixed(4)}°
              {distanceFromUserKm !== null
                ? `  •  À ${distanceFromUserKm < 1 ? '<1' : Math.round(distanceFromUserKm)} km de vous`
                : ''}
            </Text>
            <Pressable
              style={({ pressed }) => [styles.mapButton, pressed && styles.mapButtonPressed]}
              onPress={handleOpenMaps}
            >
              <Ionicons name="navigate" size={18} color={theme.colors.white} />
              <Text style={styles.mapButtonText}>Itinéraire vers le point de départ</Text>
            </Pressable>
          </View>

          {/* User Reviews & Ratings */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <Ionicons name="chatbubbles-outline" size={18} color={theme.colors.primary} />
              <Text style={styles.sectionTitle}>Avis des randonneurs</Text>
            </View>

            <View style={styles.reviewForm}>
              <Text style={styles.reviewFormTitle}>Donner votre avis</Text>
              <View style={styles.starsPicker}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <Pressable key={star} onPress={() => setReviewRating(star)} hitSlop={6}>
                    <Ionicons
                      name={star <= reviewRating ? 'star' : 'star-outline'}
                      size={24}
                      color="#f59e0b"
                    />
                  </Pressable>
                ))}
              </View>
              <TextInput
                style={styles.reviewInput}
                value={reviewAuthor}
                onChangeText={setReviewAuthor}
                placeholder="Votre prénom (optionnel)"
                placeholderTextColor={theme.colors.textLight}
              />
              <TextInput
                style={[styles.reviewInput, { minHeight: 60, textAlignVertical: 'top' }]}
                value={reviewComment}
                onChangeText={setReviewComment}
                placeholder="Conditions du sentier, conseils..."
                placeholderTextColor={theme.colors.textLight}
                multiline
              />
              <Pressable style={styles.reviewSubmitBtn} onPress={handleSubmitReview}>
                <Text style={styles.reviewSubmitText}>Publier mon avis</Text>
              </Pressable>
            </View>

            {userReviews.length > 0 && (
              <View style={styles.reviewsList}>
                {userReviews.map((rev) => (
                  <View key={rev.id} style={styles.reviewItem}>
                    <View style={styles.reviewItemHeader}>
                      <Text style={styles.reviewAuthor}>{rev.authorName}</Text>
                      <View style={styles.reviewStarsRow}>
                        <Ionicons name="star" size={13} color="#f59e0b" />
                        <Text style={styles.reviewScoreText}>{rev.rating}/5</Text>
                      </View>
                    </View>
                    <Text style={styles.reviewCommentText}>{rev.comment}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        </ScrollView>

        {/* Floating Bottom Action Bar */}
        <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <Pressable
            style={({ pressed }) => [
              styles.secondaryActionBtn,
              offline && styles.offlineActiveBtn,
              pressed && styles.actionBtnPressed,
            ]}
            onPress={handleToggleOffline}
          >
            <Ionicons
              name={offline ? 'cloud-done' : 'download-outline'}
              size={20}
              color={offline ? theme.colors.primaryDark : theme.colors.text}
            />
            <Text
              style={[
                styles.secondaryActionText,
                offline && { color: theme.colors.primaryDark },
              ]}
            >
              {offline ? 'Enregistré' : 'Hors-ligne'}
            </Text>
          </Pressable>

          {isThisTrailActive && activeSession ? (
            <Pressable
              style={({ pressed }) => [
                styles.primaryActionBtn,
                { backgroundColor: theme.colors.accent },
                pressed && styles.actionBtnPressed,
              ]}
              onPress={openFinishModal}
            >
              <Ionicons name="flag" size={20} color={theme.colors.white} />
              <Text style={styles.primaryActionText}>
                Terminer ({formatTimer(activeElapsedSeconds)})
              </Text>
            </Pressable>
          ) : (
            <Pressable
              style={({ pressed }) => [styles.primaryActionBtn, pressed && styles.actionBtnPressed]}
              onPress={handleStartTrail}
            >
              <Ionicons name="footsteps" size={20} color={theme.colors.white} />
              <Text style={styles.primaryActionText}>Démarrer la rando</Text>
            </Pressable>
          )}
        </View>
      </View>

      {/* Modal de validation fin de randonnée */}
      <Modal
        visible={finishModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setFinishModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Terminer la randonnée</Text>
              <Pressable onPress={() => setFinishModalVisible(false)} hitSlop={8}>
                <Ionicons name="close" size={24} color={theme.colors.text} />
              </Pressable>
            </View>

            <View style={styles.summaryPill}>
              <Ionicons name="time-outline" size={18} color={theme.colors.primaryDark} />
              <Text style={styles.summaryPillText}>
                Durée mesurée : {formatTimer(activeElapsedSeconds)}
              </Text>
            </View>

            <Text style={styles.modalLabel}>Distance parcourue (km)</Text>
            <TextInput
              style={styles.modalInput}
              value={finishDistanceInput}
              onChangeText={setFinishDistanceInput}
              keyboardType="decimal-pad"
            />
            <Text style={styles.modalHint}>
              {activeSession && activeSession.gpsDistanceKm >= 0.05
                ? `Mesurée par GPS : ${activeSession.gpsDistanceKm.toFixed(2)} km`
                : `Pré-remplie avec la distance du topo (${trail.distanceKm} km) si test en intérieur.`}
            </Text>

            <Text style={styles.modalLabel}>Note sur la sortie (optionnel)</Text>
            <TextInput
              style={[styles.modalInput, { minHeight: 64, textAlignVertical: 'top' }]}
              value={finishNoteInput}
              onChangeText={setFinishNoteInput}
              placeholder="Ex : Très belle météo, vue dégagée"
              multiline
            />

            <Pressable style={styles.modalConfirmBtn} onPress={handleConfirmFinish}>
              <Ionicons name="checkmark-circle" size={18} color={theme.colors.white} />
              <Text style={styles.modalConfirmText}>Enregistrer dans mes statistiques</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  container: {
    flex: 1,
  },
  contentContainer: {
    paddingBottom: 110,
  },
  sectionHorizontalPad: {
    paddingHorizontal: theme.spacing.md,
  },
  headerRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerIconBtn: {
    padding: 4,
  },
  heroContainer: {
    width: '100%',
    height: 240,
    position: 'relative',
    backgroundColor: theme.colors.surfaceSubtle,
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroBadges: {
    position: 'absolute',
    bottom: 16,
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  typeBadge: {
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: theme.radius.full,
  },
  typeBadgeText: {
    color: theme.colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
  liveTrackerCard: {
    backgroundColor: theme.colors.primaryDark,
    marginHorizontal: theme.spacing.md,
    marginTop: theme.spacing.md,
    borderRadius: theme.radius.lg,
    padding: 14,
  },
  liveTrackerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#4ade80',
  },
  liveBadgeText: {
    color: '#bbf7d0',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  cancelTrackerText: {
    color: '#fecaca',
    fontSize: 12,
    fontWeight: '700',
  },
  liveTrackerBody: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  liveTimer: {
    fontSize: 28,
    fontWeight: '800',
    color: theme.colors.white,
  },
  liveGpsText: {
    fontSize: 12,
    color: '#dcfce7',
    marginTop: 2,
  },
  liveControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  liveControlBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveFinishBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: theme.colors.accent,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: theme.radius.full,
  },
  liveFinishText: {
    color: theme.colors.white,
    fontSize: 12,
    fontWeight: '800',
  },
  mainInfoSection: {
    padding: theme.spacing.md,
    backgroundColor: theme.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 6,
  },
  locationText: {
    fontSize: 13,
    color: theme.colors.primary,
    fontWeight: '600',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: theme.colors.text,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    color: theme.colors.textMuted,
    lineHeight: 20,
    marginBottom: 12,
  },
  ratingAndShareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  starsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fef3c7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: theme.radius.sm,
  },
  ratingScore: {
    fontSize: 13,
    fontWeight: '800',
    color: '#b45309',
  },
  reviewsCount: {
    fontSize: 12,
    color: theme.colors.textMuted,
  },
  quickShareGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  quickSharePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: theme.radius.full,
  },
  quickShareText: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.primaryDark,
  },
  metricsBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: theme.colors.surface,
    paddingVertical: 14,
    paddingHorizontal: 8,
    marginVertical: theme.spacing.md,
    marginHorizontal: theme.spacing.md,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  metricCard: {
    alignItems: 'center',
    flex: 1,
  },
  metricVal: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.colors.text,
    marginTop: 4,
  },
  metricDesc: {
    fontSize: 10,
    color: theme.colors.textMuted,
    marginTop: 2,
  },
  metricDivider: {
    width: 1,
    height: 30,
    backgroundColor: theme.colors.border,
  },
  sectionCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.md,
    marginHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.colors.text,
  },
  highlightsList: {
    gap: 8,
  },
  highlightRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  checkCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: theme.colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  highlightText: {
    fontSize: 13,
    color: theme.colors.text,
    flex: 1,
    lineHeight: 18,
  },
  descriptionText: {
    fontSize: 14,
    color: theme.colors.text,
    lineHeight: 22,
    marginBottom: 16,
  },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.colors.surfaceSubtle,
  },
  authorAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorName: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.text,
  },
  authorRole: {
    fontSize: 11,
    color: theme.colors.textMuted,
  },
  gearList: {
    gap: 8,
  },
  gearItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  gearText: {
    fontSize: 13,
    color: theme.colors.text,
    flex: 1,
  },
  coordsText: {
    fontSize: 12,
    color: theme.colors.textMuted,
    marginBottom: 12,
    fontFamily: 'monospace',
  },
  mapButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
    paddingVertical: 12,
    borderRadius: theme.radius.md,
    gap: 8,
  },
  mapButtonPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.99 }],
  },
  mapButtonText: {
    color: theme.colors.white,
    fontWeight: '700',
    fontSize: 13,
  },
  reviewForm: {
    gap: 10,
    backgroundColor: theme.colors.surfaceSubtle,
    padding: 12,
    borderRadius: theme.radius.md,
  },
  reviewFormTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.text,
  },
  starsPicker: {
    flexDirection: 'row',
    gap: 8,
  },
  reviewInput: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: theme.colors.text,
  },
  reviewSubmitBtn: {
    backgroundColor: theme.colors.primary,
    paddingVertical: 10,
    borderRadius: theme.radius.full,
    alignItems: 'center',
  },
  reviewSubmitText: {
    color: theme.colors.white,
    fontSize: 13,
    fontWeight: '700',
  },
  reviewsList: {
    marginTop: 12,
    gap: 10,
  },
  reviewItem: {
    backgroundColor: theme.colors.surfaceSubtle,
    padding: 10,
    borderRadius: theme.radius.md,
  },
  reviewItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  reviewAuthor: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.text,
  },
  reviewStarsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  reviewScoreText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#b45309',
  },
  reviewCommentText: {
    fontSize: 13,
    color: theme.colors.text,
    lineHeight: 18,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: theme.colors.surface,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 8,
  },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surfaceSubtle,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: theme.radius.full,
    borderWidth: 1,
    borderColor: theme.colors.border,
    gap: 6,
  },
  offlineActiveBtn: {
    backgroundColor: theme.colors.primaryLight,
    borderColor: '#86efac',
  },
  secondaryActionText: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.text,
  },
  primaryActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
    paddingVertical: 12,
    borderRadius: theme.radius.full,
    gap: 8,
    shadowColor: theme.colors.primaryDark,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  primaryActionText: {
    color: theme.colors.white,
    fontWeight: '700',
    fontSize: 14,
  },
  actionBtnPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.98 }],
  },
  notFoundContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: theme.colors.background,
  },
  notFoundTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: theme.colors.text,
    marginTop: 16,
    marginBottom: 8,
  },
  notFoundText: {
    fontSize: 14,
    color: theme.colors.textMuted,
    textAlign: 'center',
    marginBottom: 24,
  },
  backButton: {
    backgroundColor: theme.colors.primary,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: theme.radius.full,
  },
  backButtonText: {
    color: theme.colors.white,
    fontWeight: '700',
    fontSize: 14,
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
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: theme.colors.text,
  },
  summaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.colors.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: theme.radius.md,
    marginBottom: 14,
  },
  summaryPillText: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.colors.primaryDark,
  },
  modalLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.textMuted,
    marginBottom: 6,
    marginTop: 8,
  },
  modalInput: {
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
  modalHint: {
    fontSize: 11,
    color: theme.colors.textMuted,
    marginTop: 4,
    marginBottom: 6,
  },
  modalConfirmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.full,
    paddingVertical: 14,
    marginTop: 18,
  },
  modalConfirmText: {
    color: theme.colors.white,
    fontSize: 14,
    fontWeight: '800',
  },
});
