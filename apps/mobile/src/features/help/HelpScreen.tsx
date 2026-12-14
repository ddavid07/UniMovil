import { router, type Href } from 'expo-router';
import { useState } from 'react';
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { usePreferences } from '../../shared/preferences/PreferencesContext';
import {
  buildTechnicalDiagnosticSummary,
  getArtifactReleaseMetadata,
  getBundledReleaseNotes,
  getFaqEntries,
  type ArtifactReleaseMetadata,
} from '../../shared/version-info';
import { colors } from '../../shared/theme';

export interface HelpScreenProps {
  metadata?: ArtifactReleaseMetadata;
}

function platformDisplayName(os: string): string {
  if (os === 'web') return 'Web';
  if (os === 'ios') return 'iOS';
  if (os === 'android') return 'Android';
  return os;
}

export function HelpScreen({ metadata }: HelpScreenProps) {
  const { preferences, t } = usePreferences();
  const language = preferences.language;
  const activeMetadata = metadata ?? getArtifactReleaseMetadata();
  const faqEntries = getFaqEntries(language);
  const releaseNotes = getBundledReleaseNotes(language, activeMetadata);
  const [collapsedIds, setCollapsedIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [supportOpenError, setSupportOpenError] = useState('');

  const platformLabel = platformDisplayName(Platform.OS);
  const stageLabel =
    activeMetadata.releaseStage === 'published'
      ? t('helpStagePublished')
      : t('helpStageDevelopment');
  const diagnosticSummary = buildTechnicalDiagnosticSummary({
    platform: platformLabel,
    metadata: activeMetadata,
  });

  function toggleFaq(id: string): void {
    setCollapsedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  async function openSupportChannel(uri: string): Promise<void> {
    setSupportOpenError('');
    try {
      await Linking.openURL(uri);
    } catch {
      setSupportOpenError(t('helpSupportOpenFailed'));
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.topBar}>
        <Pressable accessibilityRole="link" onPress={() => router.replace('/')}>
          <Text style={styles.navLink}>{t('navBackToCampus')}</Text>
        </Pressable>
        <View style={styles.topBarLinks}>
          <Pressable accessibilityRole="link" onPress={() => router.push('/account')}>
            <Text style={styles.navLink}>{t('navAccount')}</Text>
          </Pressable>
          <Pressable accessibilityRole="link" onPress={() => router.push('/incidents')}>
            <Text style={styles.navLink}>{t('navIncidents')}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push('/notices' as Href)}
          >
            <Text style={styles.navLink}>{t('navNotices')}</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.header}>
        <Text style={styles.eyebrow}>{t('helpEyebrow')}</Text>
        <Text accessibilityRole="header" style={styles.pageTitle}>
          {t('helpTitle')}
        </Text>
        <Text style={styles.copy}>{t('helpIntro')}</Text>
      </View>

      <View style={styles.card} testID="artifact-version-card">
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          {t('helpArtifactTitle')}
        </Text>
        <View style={styles.versionRow}>
          <Text style={styles.versionBadge} testID="installed-app-version">
            {activeMetadata.appName} v{activeMetadata.version}
          </Text>
          <Text style={styles.metaChip}>
            {t('helpPlatformLabel')}: {platformLabel}
          </Text>
        </View>
        <Text style={styles.stageNotice} testID="release-stage-notice">
          {stageLabel}
        </Text>
      </View>

      <View style={styles.card} testID="faq-section">
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          {t('helpFaqTitle')}
        </Text>
        <Text style={styles.copy}>{t('helpFaqSubtitle')}</Text>
        <View style={styles.faqList}>
          {faqEntries.map((entry) => {
            const expanded = !collapsedIds.has(entry.id);
            return (
              <View
                key={entry.id}
                style={styles.faqItem}
                testID={`faq-item-${entry.id}`}
              >
                <Pressable
                  accessibilityLabel={entry.question}
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  aria-expanded={expanded}
                  onPress={() => toggleFaq(entry.id)}
                  style={styles.faqQuestionButton}
                >
                  <Text style={styles.faqQuestionText}>{entry.question}</Text>
                  <Text
                    accessibilityElementsHidden
                    importantForAccessibility="no"
                    style={styles.faqToggleIndicator}
                  >
                    {expanded ? '−' : '+'}
                  </Text>
                </Pressable>
                {expanded ? (
                  <View style={styles.faqBody}>
                    <Text style={styles.copy}>{entry.answer}</Text>
                    <View style={styles.limitBox}>
                      <Text style={styles.limitText}>
                        <Text style={styles.limitPrefix}>
                          {t('helpFaqLimitPrefix')}{' '}
                        </Text>
                        {entry.keyLimit}
                      </Text>
                    </View>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </View>

      <View style={styles.card} testID="support-section">
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          {t('helpSupportTitle')}
        </Text>
        {activeMetadata.supportChannel ? (
          <View style={styles.supportConfigured}>
            <Text style={styles.copy}>
              {t('helpSupportResponsiblePrefix')}{' '}
              {activeMetadata.supportChannel.responsibleTeam} (
              {activeMetadata.supportChannel.label})
            </Text>
            <Text selectable style={styles.diagnosticCode} testID="diagnostic-summary">
              {diagnosticSummary}
            </Text>
            <Pressable
              accessibilityRole="link"
              onPress={() =>
                void openSupportChannel(activeMetadata.supportChannel!.contactUri)
              }
              style={styles.primaryButton}
              testID="open-support-channel"
            >
              <Text style={styles.primaryButtonText}>
                {t('helpSupportOpenChannel')}
              </Text>
            </Pressable>
          </View>
        ) : (
          <Text style={styles.copy} testID="support-unconfigured-notice">
            {t('helpSupportUnconfigured')}
          </Text>
        )}
        <View style={styles.warningBox}>
          <Text style={styles.warningText}>{t('helpSupportCredentialsWarning')}</Text>
        </View>
        {supportOpenError ? (
          <Text accessibilityRole="alert" style={styles.errorText}>
            {supportOpenError}
          </Text>
        ) : null}
      </View>

      <View style={styles.card} testID="release-notes-section">
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          {t('helpReleaseNotesTitle')}
        </Text>
        {releaseNotes.map((entry) => (
          <View
            key={entry.version}
            style={styles.releaseEntry}
            testID={`release-note-${entry.version}`}
          >
            <View style={styles.releaseHeaderRow}>
              <Text accessibilityRole="header" style={styles.releaseVersionHeading}>
                {t('helpVersionLabel')} {entry.version} · {entry.date}
              </Text>
              <Text style={styles.metaChip}>
                {entry.stage === 'published'
                  ? t('helpStagePublished')
                  : t('helpStageDevelopment')}
              </Text>
            </View>
            <Text style={styles.copy}>{entry.summary}</Text>

            <Text style={styles.subheading}>{t('helpReleaseHighlightsHeading')}</Text>
            <View style={styles.bulletList}>
              {entry.highlights.map((item, index) => (
                <Text key={`highlight-${index}`} style={styles.bulletItem}>
                  • {item}
                </Text>
              ))}
            </View>

            <Text style={styles.subheading}>{t('helpReleaseLimitsHeading')}</Text>
            <View style={styles.bulletList}>
              {entry.knownLimits.map((limit, index) => (
                <Text key={`limit-${index}`} style={styles.bulletItem}>
                  • {limit}
                </Text>
              ))}
            </View>

            <Text style={styles.subheading}>{t('helpReleaseDataHeading')}</Text>
            <Text style={styles.copy} testID="release-data-preservation">
              {entry.dataPreservationNote}
            </Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {
    width: '100%',
    maxWidth: 900,
    alignSelf: 'center',
    gap: 14,
    padding: 18,
    paddingBottom: 60,
  },
  topBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    minHeight: 42,
  },
  topBarLinks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
  },
  navLink: {
    color: colors.universityRedDark,
    fontSize: 13,
    fontWeight: '700',
  },
  header: {
    gap: 6,
    paddingBottom: 4,
  },
  eyebrow: {
    color: colors.universityRedDark,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  pageTitle: {
    color: colors.ink,
    fontSize: 24,
    fontWeight: '800',
  },
  copy: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
  },
  card: {
    gap: 12,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  sectionTitle: {
    color: colors.ink,
    fontSize: 17,
    fontWeight: '800',
  },
  subheading: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '800',
    marginTop: 4,
  },
  versionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  versionBadge: {
    color: colors.universityRedDark,
    backgroundColor: '#F2E3E7',
    fontSize: 13,
    fontWeight: '800',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  metaChip: {
    color: colors.ink,
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderColor: colors.border,
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  stageNotice: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '600',
  },
  faqList: {
    gap: 10,
  },
  faqItem: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.canvas,
    overflow: 'hidden',
  },
  faqQuestionButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.surface,
  },
  faqQuestionText: {
    flex: 1,
    minWidth: 0,
    color: colors.ink,
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 20,
  },
  faqToggleIndicator: {
    color: colors.universityRedDark,
    fontSize: 16,
    fontWeight: '800',
  },
  faqBody: {
    gap: 10,
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  limitBox: {
    padding: 10,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  limitPrefix: {
    color: colors.ink,
    fontWeight: '800',
  },
  limitText: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
  },
  supportConfigured: {
    gap: 10,
  },
  diagnosticCode: {
    color: colors.ink,
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 10,
    fontSize: 12,
    fontWeight: '600',
  },
  primaryButton: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.universityRedDark,
  },
  primaryButtonText: {
    color: colors.surface,
    fontSize: 13,
    fontWeight: '800',
  },
  warningBox: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderColor: colors.border,
  },
  warningText: {
    color: colors.ink,
    fontSize: 12,
    lineHeight: 18,
  },
  errorText: {
    padding: 12,
    borderRadius: 10,
    color: colors.error,
    backgroundColor: '#FCE8EC',
    fontSize: 13,
  },
  releaseEntry: {
    gap: 10,
  },
  releaseHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  releaseVersionHeading: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '800',
  },
  bulletList: {
    gap: 6,
  },
  bulletItem: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
  },
});
