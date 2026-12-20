/** Optional Academy onboarding (Phase 10.2): choose interests, preferred format, session
 *  length, individual/shared leaning, life stage and learning rhythm. Never asks about
 *  private marital difficulties; skippable and editable later in Learning preferences. */
import { useState } from 'react';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { space } from '@noor-together/design-tokens';
import { Button, Loading, ErrorState, Row, Stack, Surface, Text, Pill } from '@noor-together/ui';
import { api, errorText } from '../../lib/api';
import { useAction } from '../../lib/hooks';
import { useAcademyTheme } from './theme';

const FORMATS = [
  { key: 'lessons', label: 'Short lessons' },
  { key: 'stories', label: 'Interactive stories' },
  { key: 'practice', label: 'Skills practice' },
  { key: 'labs', label: 'Simulations & calculators' },
];
const MINUTES = [5, 10, 15, 20];
const STAGES = [
  { value: '', label: 'Prefer not to say' },
  { value: 'preparing', label: 'Preparing for marriage' },
  { value: 'newlywed', label: 'First year of marriage' },
  { value: 'established', label: 'Established marriage' },
  { value: 'parents', label: 'Parenting' },
  { value: 'expecting', label: 'Expecting a baby' },
  { value: 'long_distance', label: 'Long-distance marriage' },
];
const SCHEDULES = [
  { value: 'any', label: 'Flexible' },
  { value: 'morning', label: 'Mornings' },
  { value: 'evening', label: 'Evenings' },
  { value: 'weekend', label: 'Weekends' },
];
const MODES = [
  { value: 'either', label: 'A mix' },
  { value: 'individual', label: 'Mostly on my own' },
  { value: 'shared', label: 'Mostly together' },
];

export function AcademyOnboardingScreen() {
  const a = useAcademyTheme();
  const paths = useQuery({ queryKey: ['academy', 'paths'], queryFn: () => api.academy.paths() });
  const [step, setStep] = useState(0);
  const [interests, setInterests] = useState<string[]>([]);
  const [formats, setFormats] = useState<string[]>(['lessons']);
  const [minutes, setMinutes] = useState<number | null>(10);
  const [stage, setStage] = useState('');
  const [schedule, setSchedule] = useState<'any' | 'morning' | 'evening' | 'weekend'>('any');
  const [mode, setMode] = useState<'individual' | 'shared' | 'either'>('either');
  const save = useAction(async (input: Record<string, unknown>) => api.academy.updatePreferences(input), {
    invalidate: [['academy']],
    onDone: () => router.replace('/learn/dashboard'),
  });
  const skip = useAction(async () => api.academy.updatePreferences({}), {
    invalidate: [['academy']],
    onDone: () => router.replace('/learn/dashboard'),
  });

  if (paths.isLoading) return <Loading layout="cards" />;
  if (paths.isError || !paths.data) return <ErrorState message={errorText(paths.error)} onRetry={() => void paths.refetch()} />;
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const finish = () => save.mutate({
    interests, preferredFormats: formats, preferredMinutes: minutes, lifeStage: stage || null,
    preferredSchedule: schedule, preferredMode: mode, personalizationEnabled: true,
  });

  return (
    <Stack gap={space.md}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Text variant="label" style={{ color: a.accentGold }}>OPTIONAL · {step + 1} OF 4</Text>
        <Button size="sm" variant="tertiary" label="Skip for now" onPress={() => skip.mutate(undefined as never)} />
      </Row>
      <Surface style={{ backgroundColor: a.paper.paper, borderColor: a.paper.border }}>
        <Stack gap={space.sm}>
          <Text variant="headline" style={{ color: a.paper.text }}>
            {step === 0 ? 'What would you like to learn?' : step === 1 ? 'How do you like to learn?' : step === 2 ? 'A little about your season' : 'Ready when you are'}
          </Text>
          <Text variant="small" style={{ color: a.paper.textMuted }}>
            {step === 0 ? 'Pick any interests. Recommendations use only what you choose here — never your journal, worship, moods or private activity.' : step === 1 ? 'Choose a format and a comfortable session length. You can change either later.' : step === 2 ? 'This is optional and never inferred. It only helps order educational suggestions; we never ask about private marital difficulties.' : 'Your choices stay editable in Learning preferences. Reset or disable personalization at any time.'}
          </Text>

          {step === 0 ? (
            <Row wrap gap={4}>
              {paths.data.items.filter((p) => !p.sensitive).map((p) => (
                <Button key={p.key} size="sm" variant={interests.includes(p.key) ? 'primary' : 'outline'} label={p.title} onPress={() => setInterests((v) => toggle(v, p.key))} />
              ))}
            </Row>
          ) : null}

          {step === 1 ? (
            <Stack gap={space.sm}>
              <Text variant="small" weight="semibold" style={{ color: a.paper.text }}>Preferred learning format</Text>
              <Row wrap gap={4}>
                {FORMATS.map((f) => <Button key={f.key} size="sm" variant={formats.includes(f.key) ? 'primary' : 'outline'} label={f.label} onPress={() => setFormats((v) => toggle(v, f.key))} />)}
              </Row>
              <Text variant="small" weight="semibold" style={{ color: a.paper.text }}>Session length</Text>
              <Row wrap gap={4}>
                {MINUTES.map((m) => <Button key={m} size="sm" variant={minutes === m ? 'primary' : 'outline'} label={`${m} min`} onPress={() => setMinutes(m)} />)}
              </Row>
            </Stack>
          ) : null}

          {step === 2 ? (
            <Stack gap={space.sm}>
              <Text variant="small" weight="semibold" style={{ color: a.paper.text }}>Life stage (optional)</Text>
              <Row wrap gap={4}>
                {STAGES.map((s) => <Button key={s.value} size="sm" variant={stage === s.value ? 'primary' : 'outline'} label={s.label} onPress={() => setStage(s.value)} />)}
              </Row>
              <Text variant="small" weight="semibold" style={{ color: a.paper.text }}>When do you usually have a few quiet minutes?</Text>
              <Row wrap gap={4}>
                {SCHEDULES.map((s) => <Button key={s.value} size="sm" variant={schedule === s.value ? 'primary' : 'outline'} label={s.label} onPress={() => setSchedule(s.value as typeof schedule)} />)}
              </Row>
              <Text variant="small" weight="semibold" style={{ color: a.paper.text }}>Do you prefer learning alone or with your spouse?</Text>
              <Row wrap gap={4}>
                {MODES.map((m) => <Button key={m.value} size="sm" variant={mode === m.value ? 'primary' : 'outline'} label={m.label} onPress={() => setMode(m.value as typeof mode)} />)}
              </Row>
            </Stack>
          ) : null}

          {step === 3 ? (
            <Stack gap={space.sm}>
              <Row wrap gap={4}>
                <Pill label={`${interests.length} interest${interests.length === 1 ? '' : 's'}`} tone="surface" />
                <Pill label={`${minutes ?? 10} min`} tone="surface" />
                <Pill label={formats.map((f) => FORMATS.find((x) => x.key === f)?.label ?? f).join(' · ') || 'Any format'} tone="surface" />
                <Pill label={SCHEDULES.find((s) => s.value === schedule)?.label ?? schedule} tone="surface" />
              </Row>
              <Text variant="small" style={{ color: a.paper.textMuted }}>After saving, your Academy home shows a deterministic starting point based on these choices. Personalization can be switched off any time in Learning preferences.</Text>
              <Text variant="small" style={{ color: a.paper.textMuted }}>You can reset or turn off personalization at any time in Learning preferences. Nothing here is shared with your spouse.</Text>
            </Stack>
          ) : null}

          <Row wrap gap={space.sm}>
            {step > 0 ? <Button size="sm" variant="outline" label="Back" onPress={() => setStep((s) => s - 1)} /> : null}
            {step < 3 ? (
              <Button size="sm" label="Next" trailingIcon="arrow-forward-outline" onPress={() => setStep((s) => Math.min(3, s + 1))} />
            ) : (
              <Button size="sm" label="Save & see my Academy home" icon="checkmark-outline" loading={save.isPending} onPress={finish} />
            )}
          </Row>
        </Stack>
      </Surface>
      <Text variant="caption" style={{ color: a.paper.textMuted }}>You are never asked to disclose private marital difficulties. Skipping leaves your preferences unchanged.</Text>
    </Stack>
  );
}
