import { withJourneyTheme, JourneyPage } from '../../src/journey-ui';
import Ionicons from '@expo/vector-icons/Ionicons';
import { spacing } from '@noor/design-system';
import { RESOURCES } from '@noor/lifestyle';
import { Linking, View } from 'react-native';
import { fill } from '../../src/i18n-life';
import { formatDay } from '../../src/journey';
import { Note, useDirection } from '../../src/kit';
import { useStore, useT } from '../../src/store';
import { Card, T, usePalette } from '../../src/ui';

export default withJourneyTheme(Resources);
function Resources() {
  const t = useT();
  const p = usePalette();
  const { row, align } = useDirection();
  const language = useStore((s) => s.language);

  return (
    <JourneyPage illustration="library" eyebrow={t('resourcesSubtitle')} title={t('resources')} fallback="/life">
      <Note>{t('resourcesNote')}</Note>
      {RESOURCES.map((r) => (
        <Card
          key={r.id}
          onPress={() => void Linking.openURL(r.url)}
          accessibilityLabel={`${r.name}, ${r[language]}`}
          style={{ gap: 9, borderRadius: 22 }}
        >
          <View
            style={{
              flexDirection: row,
              alignItems: 'center',
              gap: spacing.sm,
            }}
          >
            <T
              variant="label"
              color={p.primary}
              style={{
                flex: 1,
                textAlign: align,
                fontFamily: 'CormorantGaramond_700Bold',
                fontSize: 23,
                lineHeight: 27,
              }}
            >
              {r.name}
            </T>
            <Ionicons name="open-outline" size={16} color={p.accent} />
          </View>
          <T variant="caption" style={{ textAlign: align }}>
            {r[language]}
          </T>
          <T variant="caption" secondary style={{ textAlign: align, fontSize: 11 }}>
            {r.url.replace(/^https?:\/\/(www\.)?/, '')} · {r.languages} ·{' '}
            {fill(t('resourcesChecked'), {
              date: formatDay(r.checked, language, {
                month: 'short',
                year: 'numeric',
              }),
            })}
          </T>
        </Card>
      ))}
    </JourneyPage>
  );
}
