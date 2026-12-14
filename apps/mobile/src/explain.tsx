/**
 * AI explanation of one ayah from the chosen tafsir. Answers are held in memory only, like the
 * commentary they come from.
 */
import { fonts, radius, spacing } from '@noor/design-system';
import { explanationSchema } from '@noor/quran-content';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { AccountError, authed } from './account';
import { usePremium } from './billing';
import { premiumOffered } from './premium-prompt';
import type { StringKey } from './i18n';
import { useStore, useT } from './store';
import { Button, T, goldBackground, softShadow, usePalette } from './ui';

class ExplainError extends Error {
  constructor(readonly key: StringKey) {
    super(key);
  }
}

const ERRORS: Record<string, StringKey> = {
  ai_not_configured: 'explainNotConfigured',
  content_not_configured: 'explainNotConfigured',
  ai_quota_exhausted: 'explainQuota',
  rate_limited: 'accountBusy',
};

function failure(error: unknown): StringKey {
  if (error instanceof ExplainError) return error.key;
  if (error instanceof AccountError) {
    if (error.reason === 'expired') return 'accountExpired';
    if (error.reason === 'not_configured') return 'explainNotConfigured';
    if (error.reason === 'offline') return 'explainOffline';
  }
  return 'explainFailed';
}

export function Explain({ source, surah, ayah }: { source: number; surah: number; ayah: number }) {
  const t = useT();
  const p = usePalette();
  const account = useStore((s) => s.account);
  const premium = usePremium();
  const language = useStore((s) => s.language);
  const query = useQuery({
    queryKey: ['explain', account?.id ?? account?.email, source, surah, ayah, language],
    queryFn: async () => {
      // The server may spend a minute on the model.
      const response = await authed('POST', '/ai/explain', { source, surah, ayah, language }, 100_000);
      const body = (await response.json()) as {
        data?: unknown;
        error?: { code?: string };
      };
      if (!response.ok) throw new ExplainError(ERRORS[body.error?.code ?? ''] ?? 'explainFailed');
      const parsed = explanationSchema.parse(body.data);
      useStore.getState().recordAiExplain();
      return parsed;
    },
    // Only on request: every call is counted.
    enabled: false,
    staleTime: Infinity,
    gcTime: Infinity,
    networkMode: 'always',
    retry: false,
  });

  const answer = query.data;
  const note = (text: string, alert?: boolean) => (
    <T variant="caption" secondary accessibilityRole={alert ? 'alert' : undefined}>
      {text}
    </T>
  );

  const head = (
    <View style={styles.head}>
      <View style={[styles.icon, { backgroundImage: goldBackground }]}>
        <Ionicons name="sparkles" size={18} color="#1A1307" />
      </View>
      <View style={{ flex: 1 }}>
        <T variant="title" style={{ fontSize: 17 }}>
          {t('explain')}
        </T>
        <T variant="caption" secondary style={{ fontSize: 12 }}>
          Claude (Anthropic)
        </T>
      </View>
    </View>
  );

  return (
    <View style={[styles.card, { backgroundColor: p.surface, borderColor: `${p.accent}55`, boxShadow: softShadow(p) }]}>
      <View style={[styles.glow, { backgroundImage: goldBackground }]} />
      {head}
      {!account ? (
        <>
          {note(t('explainConsent'))}
          <Button tone="gold" icon="log-in-outline" label={t('explainSignIn')} onPress={() => router.push('/account')} />
        </>
      ) : query.isFetching ? (
        <View style={[styles.working, { backgroundColor: p.surfaceMuted }]}>
          <ActivityIndicator color={p.accent} />
          <T variant="caption" secondary style={{ flex: 1 }}>
            {t('explainWorking')}
          </T>
        </View>
      ) : answer ? (
        answer.status === 'insufficient' ? (
          note(t('explainInsufficient'))
        ) : (
          <>
            <T variant="caption" color={p.accent} style={{ fontFamily: fonts.semibold }}>
              {t('explainLabel')}
            </T>
            {answer.paragraphs.map((paragraph, index) => (
              <View key={index} style={{ gap: 8 }}>
                <T selectable style={{ fontSize: 16, lineHeight: 26 }}>
                  {paragraph.text}
                </T>
                <View style={[styles.quote, { backgroundColor: p.surfaceMuted, borderColor: p.accent }]}>
                  <T variant="eyebrow" color={p.accent} style={{ textTransform: 'uppercase', fontSize: 10 }}>
                    {t('explainQuote')}
                  </T>
                  <T variant="caption" secondary selectable style={{ fontStyle: 'italic' }}>
                    “{paragraph.quote}”
                  </T>
                </View>
              </View>
            ))}
            {answer.partial ? note(t('explainPartial')) : null}
            {note(answer.sourceName)}
          </>
        )
      ) : (
        <>
          {query.isError ? note(t(failure(query.error)), true) : null}
          {premiumOffered && !premium && query.error instanceof ExplainError && query.error.key === 'explainQuota' ? (
            <Button tone="gold" label={t('subscriptionTitle')} onPress={() => router.push('/subscription')} />
          ) : (
            <Button tone="gold" icon="sparkles" label={t('explain')} onPress={() => void query.refetch()} />
          )}
          {note(t('explainConsent'))}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: 1, padding: spacing.md, gap: spacing.md, overflow: 'hidden' },
  glow: { position: 'absolute', top: -70, right: -70, width: 160, height: 160, borderRadius: 80, opacity: 0.14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', boxShadow: '0px 6px 14px rgba(193, 154, 89, 0.35)' },
  working: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.md },
  quote: { borderLeftWidth: 2, borderRadius: 6, padding: 10, gap: 4 },
});
