import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { usePreferences } from '../../shared/preferences/PreferencesContext';
import { colors, radius, spacing, typography } from '../../shared/theme';
import { ActionButton, ScreenShell, SurfaceCard } from '../../shared/ui';
import {
  buildTechnicalDiagnosticSummary,
  getArtifactReleaseMetadata,
  getBundledReleaseNotes,
  getFaqEntries,
  type ArtifactReleaseMetadata,
} from '../../shared/version-info';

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
    <ScreenShell onBackToCampus={() => router.replace('/')}>
      <View style={styles.topBar}>
        <View style={styles.topBarLinks}>
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push('/account')}
            style={styles.navLinkTouch}
          >
            <Text style={styles.navLink}>{t('navAccount')}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push('/incidents')}
            style={styles.navLinkTouch}
          >
            <Text style={styles.navLink}>{t('navIncidents')}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push('/notices' as Href)}
            style={styles.navLinkTouch}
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

      <SurfaceCard style={styles.card} testID="artifact-version-card">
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
      </SurfaceCard>

      <SurfaceCard style={styles.card} testID="faq-section">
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
                  style={({ pressed }) => [
                    styles.faqQuestionButton,
                    pressed && styles.faqQuestionPressed,
                  ]}
                >
                  <Text style={styles.faqQuestionText}>{entry.question}</Text>
                  <Text
                    accessible={false}
                    accessibilityElementsHidden
                    importantForAccessibility="no"
                    aria-hidden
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
      </SurfaceCard>

      <SurfaceCard style={styles.card} testID="support-section">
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
            <ActionButton
              label={t('helpSupportOpenChannel')}
              onPress={() =>
                void openSupportChannel(activeMetadata.supportChannel!.contactUri)
              }
              testID="open-support-channel"
              variant="primary"
            />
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
          <View
            accessible
            accessibilityLiveRegion="assertive"
            accessibilityRole="alert"
            style={styles.errorBanner}
          >
            <Text style={styles.errorText}>{supportOpenError}</Text>
          </View>
        ) : null}
      </SurfaceCard>

      <SurfaceCard style={styles.card} testID="release-notes-section">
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
      </SurfaceCard>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: spacing.sm,
  },
  topBarLinks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.md,
  },
  navLinkTouch: {
    minHeight: 44,
    justifyContent: 'center',
  },
  navLink: {
    ...typography.action,
    color: colors.brandStrong,
    textDecorationLine: 'underline',
  },
  header: {
    gap: spacing.xs,
  },
  eyebrow: {
    ...typography.caption,
    color: colors.brandStrong,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  pageTitle: {
    ...typography.title,
    color: colors.ink,
  },
  copy: {
    ...typography.secondary,
    color: colors.muted,
  },
  card: {
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  sectionTitle: {
    ...typography.heading,
    color: colors.ink,
  },
  subheading: {
    ...typography.secondary,
    color: colors.ink,
    fontWeight: '700',
    marginTop: spacing.xs,
  },
  versionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  versionBadge: {
    ...typography.secondary,
    color: colors.brandStrong,
    backgroundColor: colors.brandSoft,
    fontWeight: '700',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  metaChip: {
    ...typography.caption,
    color: colors.ink,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.controlBorder,
    fontWeight: '600',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  stageNotice: {
    ...typography.caption,
    color: colors.muted,
    fontWeight: '600',
  },
  faqList: {
    gap: spacing.sm,
  },
  faqItem: {
    borderWidth: 1,
    borderColor: colors.controlBorder,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    overflow: 'hidden',
  },
  faqQuestionButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
  },
  faqQuestionPressed: {
    backgroundColor: colors.primarySoft,
  },
  faqQuestionText: {
    ...typography.secondary,
    flex: 1,
    minWidth: 0,
    color: colors.ink,
    fontWeight: '700',
  },
  faqToggleIndicator: {
    ...typography.heading,
    color: colors.primary,
  },
  faqBody: {
    gap: spacing.sm,
    padding: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  limitBox: {
    padding: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  limitPrefix: {
    color: colors.ink,
    fontWeight: '700',
  },
  limitText: {
    ...typography.caption,
    color: colors.muted,
  },
  supportConfigured: {
    gap: spacing.sm,
  },
  diagnosticCode: {
    ...typography.caption,
    color: colors.ink,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.controlBorder,
    borderRadius: radius.sm,
    padding: spacing.md,
    fontWeight: '600',
  },
  warningBox: {
    padding: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  warningText: {
    ...typography.caption,
    color: colors.ink,
  },
  errorBanner: {
    padding: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.dangerSoft,
    borderLeftWidth: 4,
    borderLeftColor: colors.dangerText,
  },
  errorText: {
    ...typography.secondary,
    color: colors.dangerText,
    fontWeight: '600',
  },
  releaseEntry: {
    gap: spacing.sm,
  },
  releaseHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  releaseVersionHeading: {
    ...typography.action,
    color: colors.ink,
  },
  bulletList: {
    gap: spacing.xs,
  },
  bulletItem: {
    ...typography.secondary,
    color: colors.muted,
  },
});
