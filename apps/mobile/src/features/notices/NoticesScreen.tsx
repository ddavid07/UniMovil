import { StateBanner, classifyFailure, type Failure } from '../../shared/errors';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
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
    <ScrollView contentContainerStyle={styles.container}>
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
        <View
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
            <Pressable
              accessibilityRole="button"
              onPress={() => openNoticeInMap(selectedNotice)}
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>{noticesCopy.openMap}</Text>
            </Pressable>
          ) : (
            <Text style={styles.metaText}>
              La ubicación de este aviso no está disponible en el mapa.
            </Text>
          )}
        </View>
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#111827',
  },
  subtitle: {
    fontSize: 14,
    color: '#4B5563',
  },
  updatedAt: {
    fontSize: 12,
    color: '#6B7280',
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#FFFFFF',
  },
  filterChipActive: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  filterChipText: {
    fontSize: 13,
    color: '#1F2937',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  stateBox: {
    padding: 20,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    gap: 10,
  },
  stateText: {
    fontSize: 14,
    color: '#4B5563',
    textAlign: 'center',
  },
  errorText: {
    fontSize: 14,
    color: '#B91C1C',
    textAlign: 'center',
  },
  list: {
    gap: 10,
  },
  card: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    gap: 6,
  },
  restrictionCard: {
    borderColor: '#DC2626',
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
    color: '#1D4ED8',
  },
  priorityText: {
    fontSize: 12,
    color: '#6B7280',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  cardSummary: {
    fontSize: 14,
    color: '#374151',
  },
  metaText: {
    fontSize: 12,
    color: '#4B5563',
  },
  detailCard: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#FFFFFF',
    gap: 8,
  },
  detailTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
  },
  bodyText: {
    fontSize: 14,
    color: '#1F2937',
    marginTop: 4,
  },
  routingNote: {
    fontSize: 13,
    fontWeight: '600',
    color: '#92400E',
    marginTop: 4,
  },
  primaryButton: {
    backgroundColor: '#1D4ED8',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 6,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 14,
  },
  secondaryButton: {
    alignSelf: 'flex-start',
    minHeight: 36,
    justifyContent: 'center',
    paddingVertical: 4,
  },
  secondaryButtonText: {
    color: '#1D4ED8',
    fontWeight: '600',
    fontSize: 13,
  },
});
