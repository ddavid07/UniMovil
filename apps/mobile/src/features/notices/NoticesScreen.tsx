import { SurfaceCard, ScreenShell, ActionButton } from '../../shared/ui';
import { colors } from '../../shared/theme';
import { StateBanner, classifyFailure, type Failure } from '../../shared/errors';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  isNoticeActive,
  noticeCategories,
  type NoticeCategory,
  type PublicNotice,
} from '@unimovil/contracts';
import {
  fetchPublicNotices,
  formatNoticeValidity,
  prepareActiveNotices,
} from './domain/notices-client';
import { useActiveReferenceClock } from './useActiveReferenceClock';
import { noticesCopy, noticeCategoryLabels, noticePriorityLabels } from './labels';
import { API_BASE_URL } from '../account/api-config';
import { catalogRepository } from '../campus/data/repository';
import { resolveNoticeCoordinates } from './domain/notice-location';
import type { Place } from '../campus/domain/places';
import { usePreferences } from '../../shared/preferences/PreferencesContext';

export interface NoticesScreenProps {
  initialNotices?: readonly PublicNotice[];
  apiBaseUrl?: string;
}

export function NoticesScreen({
  initialNotices,
  apiBaseUrl = API_BASE_URL,
}: NoticesScreenProps) {
  const router = useRouter();
  const { t } = usePreferences();
  const { noticeId: rawNoticeId } = useLocalSearchParams<{
    noticeId?: string | string[];
  }>();
  const noticeId = Array.isArray(rawNoticeId) ? rawNoticeId[0] : rawNoticeId;
  const [notices, setNotices] = useState<PublicNotice[]>(() =>
    initialNotices ? prepareActiveNotices(initialNotices) : [],
  );
  const [campusPlaces, setCampusPlaces] = useState<readonly Place[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<NoticeCategory | 'all'>(
    'all',
  );
  const [selectedNotice, setSelectedNotice] = useState<PublicNotice | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(() =>
    initialNotices ? new Date().toISOString() : null,
  );
  const [loading, setLoading] = useState(!initialNotices);
  const [errorMessage, setErrorMessage] = useState<Failure | null>(null);

  const loadNotices = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const result = await fetchPublicNotices(apiBaseUrl);
      setNotices(result.notices);
      setLastUpdatedAt(result.fetchedAt);
    } catch (cause) {
      setErrorMessage(classifyFailure(cause));
    } finally {
      setLoading(false);
    }
  }, [apiBaseUrl]);

  useEffect(() => {
    if (!initialNotices) {
      void loadNotices();
    }
  }, [initialNotices, loadNotices]);

  useEffect(() => {
    let isCurrent = true;
    void catalogRepository
      .list()
      .then((places) => {
        if (isCurrent) setCampusPlaces(places);
      })
      .catch(() => undefined);
    return () => {
      isCurrent = false;
    };
  }, []);

  const noticeClock = useActiveReferenceClock(notices);

  useEffect(() => {
    if (!noticeId) return;
    const requestedNotice = notices.find(
      (notice) => notice.publicId === noticeId && isNoticeActive(notice, noticeClock),
    );
    if (requestedNotice) setSelectedNotice(requestedNotice);
  }, [noticeClock, noticeId, notices]);

  useEffect(() => {
    if (selectedNotice && !isNoticeActive(selectedNotice, noticeClock)) {
      setSelectedNotice(null);
    }
  }, [noticeClock, selectedNotice]);

  const visibleNotices = useMemo(
    () =>
      prepareActiveNotices(
        notices,
        selectedCategory === 'all' ? undefined : selectedCategory,
        noticeClock,
      ),
    [noticeClock, notices, selectedCategory],
  );

  const openNoticeInMap = (notice: PublicNotice) => {
    router.push({ pathname: '/', params: { noticeId: notice.publicId } });
  };

  return (
    <ScreenShell onBackToCampus={() => router.replace('/')}>
      <Text accessibilityRole="header" style={styles.title}>
        {t('noticesTitle')}
      </Text>
      <Text style={styles.subtitle}>{noticesCopy.subtitle}</Text>

      {lastUpdatedAt ? (
        <Text style={styles.updatedAt} accessibilityLiveRegion="polite">
          Consulta del servidor:{' '}
          {new Date(lastUpdatedAt).toLocaleString('es-ES', {
            dateStyle: 'short',
            timeStyle: 'short',
          })}
        </Text>
      ) : null}

      <View style={styles.filterRow} accessibilityRole="tablist">
        <Pressable
          accessibilityRole="tab"
          aria-selected={selectedCategory === 'all'}
          accessibilityState={{ selected: selectedCategory === 'all' }}
          onPress={() => {
            setSelectedCategory('all');
            setSelectedNotice(null);
          }}
          style={[
            styles.filterChip,
            selectedCategory === 'all' && styles.filterChipActive,
          ]}
        >
          <Text
            style={[
              styles.filterChipText,
              selectedCategory === 'all' && styles.filterChipTextActive,
            ]}
          >
            {noticesCopy.allCategories}
          </Text>
        </Pressable>

        {noticeCategories.map((category) => {
          const isSelected = selectedCategory === category;
          return (
            <Pressable
              key={category}
              accessibilityRole="tab"
              aria-selected={isSelected}
              accessibilityState={{ selected: isSelected }}
              onPress={() => {
                setSelectedCategory(category);
                setSelectedNotice(null);
              }}
              style={[styles.filterChip, isSelected && styles.filterChipActive]}
            >
              <Text
                style={[
                  styles.filterChipText,
                  isSelected && styles.filterChipTextActive,
                ]}
              >
                {noticeCategoryLabels[category]}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {loading ? (
        <View style={styles.stateBox}>
          <ActivityIndicator accessibilityLabel={noticesCopy.loading} />
          <Text style={styles.stateText}>{noticesCopy.loading}</Text>
        </View>
      ) : errorMessage ? (
        <StateBanner
          state={errorMessage}
          message={errorMessage === 'network' ? noticesCopy.errorFallback : undefined}
          onRetry={loadNotices}
        />
      ) : selectedNotice ? (
        <SurfaceCard
          style={styles.detailCard}
          accessibilityRole={Platform.OS === 'web' ? 'region' : undefined}
        >
          <Pressable
            accessibilityRole="button"
            onPress={() => setSelectedNotice(null)}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>{noticesCopy.backToList}</Text>
          </Pressable>
          <Text style={styles.badge}>
            {noticeCategoryLabels[selectedNotice.category]} ·{' '}
            {noticePriorityLabels[selectedNotice.priority]}
          </Text>
          <Text accessibilityRole="header" style={styles.detailTitle}>
            {selectedNotice.title}
          </Text>
          <Text style={styles.metaText}>
            Zona afectada: {selectedNotice.affectedZone}
          </Text>
          <Text style={styles.metaText}>
            Vigencia:{' '}
            {formatNoticeValidity(selectedNotice.startsAt, selectedNotice.expiresAt)}
          </Text>
          <Text style={styles.metaText}>
            Actualizado:{' '}
            {new Date(selectedNotice.updatedAt).toLocaleString('es-ES', {
              dateStyle: 'short',
              timeStyle: 'short',
            })}
          </Text>
          <Text style={styles.metaText}>Fuente: {selectedNotice.sourceName}</Text>
          <Text style={styles.bodyText}>{selectedNotice.body}</Text>
          <Text style={styles.routingNote}>
            {selectedNotice.affectsRouting
              ? selectedNotice.routeImpactNote || noticesCopy.routingAffected
              : noticesCopy.routingNotAffected}
          </Text>

          {resolveNoticeCoordinates(selectedNotice, campusPlaces) ? (
            <ActionButton
              label={noticesCopy.openMap}
              onPress={() => openNoticeInMap(selectedNotice)}
            />
          ) : (
            <Text style={styles.metaText}>
              La ubicación de este aviso no está disponible en el mapa.
            </Text>
          )}
        </SurfaceCard>
      ) : visibleNotices.length === 0 ? (
        <View style={styles.stateBox}>
          <StateBanner state="empty" message={noticesCopy.empty} />
        </View>
      ) : (
        <View style={styles.list}>
          {visibleNotices.map((notice) => (
            <Pressable
              key={notice.publicId}
              accessibilityRole="button"
              accessibilityLabel={`${notice.title}, ${noticePriorityLabels[notice.priority]}, zona ${notice.affectedZone}`}
              onPress={() => setSelectedNotice(notice)}
              style={[styles.card, notice.isRestriction && styles.restrictionCard]}
            >
              <View style={styles.cardHeader}>
                <Text style={styles.badge}>
                  {notice.isRestriction
                    ? `Restricción · ${noticeCategoryLabels[notice.category]}`
                    : noticeCategoryLabels[notice.category]}
                </Text>
                <Text style={styles.priorityText}>
                  {noticePriorityLabels[notice.priority]}
                </Text>
              </View>
              <Text style={styles.cardTitle}>{notice.title}</Text>
              <Text style={styles.cardSummary}>{notice.summary}</Text>
              <Text style={styles.metaText}>Zona: {notice.affectedZone}</Text>
              <Text style={styles.metaText}>
                {formatNoticeValidity(notice.startsAt, notice.expiresAt)}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.ink,
  },
  subtitle: {
    fontSize: 14,
    color: colors.muted,
  },
  updatedAt: {
    fontSize: 12,
    color: colors.muted,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterChip: {
    minHeight: 44,
    maxWidth: '100%',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.controlBorder,
    backgroundColor: colors.surface,
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterChipText: {
    fontSize: 13,
    color: colors.ink,
  },
  filterChipTextActive: {
    textDecorationLine: 'underline',
    color: colors.surface,
    fontWeight: '600',
  },
  stateBox: {
    padding: 20,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.divider,
    alignItems: 'center',
    gap: 10,
  },
  stateText: {
    fontSize: 14,
    color: colors.muted,
    textAlign: 'center',
  },
  errorText: {
    fontSize: 14,
    color: colors.dangerText,
    textAlign: 'center',
  },
  list: {
    gap: 10,
  },
  card: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.divider,
    gap: 6,
  },
  restrictionCard: {
    borderColor: colors.dangerText,
    borderLeftWidth: 4,
  },
  cardHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  badge: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.primary,
  },
  priorityText: {
    fontSize: 12,
    color: colors.muted,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.ink,
  },
  cardSummary: {
    fontSize: 14,
    color: colors.ink,
  },
  metaText: {
    fontSize: 12,
    color: colors.muted,
  },
  detailCard: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.controlBorder,
    backgroundColor: colors.surface,
    gap: 8,
  },
  detailTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.ink,
  },
  bodyText: {
    fontSize: 14,
    color: colors.ink,
    marginTop: 4,
  },
  routingNote: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.warningText,
    marginTop: 4,
  },
  secondaryButton: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: 4,
  },
  secondaryButtonText: {
    color: colors.primary,
    fontWeight: '600',
    fontSize: 13,
  },
});
