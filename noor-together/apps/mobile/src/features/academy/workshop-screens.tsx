/** Our Shared Vision Workshop screens (Phase 10.2). Private preparation is saved owner-only;
 *  a response is shown to the spouse only after the author explicitly chooses to share it.
 *  The UI never claims a spouse has joined, read or completed anything without server state. */
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { space } from '@noor-together/design-tokens';
import { Button, EmptyState, ErrorState, Loading, Pill, ProgressBar, Row, Section, Stack, Surface, Text, TextField, useToast } from '@noor-together/ui';
import { api, errorText } from '../../lib/api';
import { useAction } from '../../lib/hooks';
import { AcademyCover } from './art';
import { AcademyHero, EditorialNotice, EditorialSection } from './components';
import { useAcademyTheme } from './theme';

export function WorkshopsScreen() {
  const a = useAcademyTheme();
  const q = useQuery({ queryKey: ['academy', 'workshops'], queryFn: () => api.academy.workshops() });
  const start = useAction(async (key: string) => api.academy.startWorkshop(key), {
    invalidate: [['academy']],
    onDone: (run) => router.push({ pathname: '/learn/workshop', params: { id: run.id } }),
  });
  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  return (
    <Stack gap={20}>
      <AcademyHero pathKey="newlywed" eyebrow="GUIDED WORKSHOPS FOR TWO" title="Learn and decide together, gently" body={q.data.notice} showCover={false} />
      <EditorialSection title="Available workshops" subtitle="Prepare privately, share by choice, pause or leave without pressure.">
      {q.data.items.map((w) => (
        <Surface key={w.key} style={{ backgroundColor: a.paper.paper, borderColor: a.paper.border }}>
          <Stack gap={space.sm}>
            <AcademyCover coverKey={w.coverKey} pathKey="workshop" label={w.title} height={148} />
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="label" style={{ color: w.completed ? a.accentGreen : a.accentGold }}>{w.completed ? 'COMPLETED' : w.openRunId ? 'IN PROGRESS' : 'WORKSHOP'}</Text>
              <Pill label={`${w.durationMinutes} min · ${w.objectives.length} goals`} tone="surface" />
            </Row>
            <Text variant="headline" style={{ color: a.paper.text }}>{w.title}</Text>
            <Text variant="small" style={{ color: a.paper.textMuted }}>{w.synopsis}</Text>
            <Row wrap gap={space.sm}>
              {w.openRunId ? (
                <Button size="sm" label="Continue together" icon="play-outline" onPress={() => router.push({ pathname: '/learn/workshop', params: { id: w.openRunId! } })} />
              ) : (
                <Button size="sm" variant="secondary" label="View workshop" icon="reader-outline" onPress={() => router.push({ pathname: '/learn/workshop', params: { key: w.key } })} />
              )}
              {w.openRunId ? <Button size="sm" variant="outline" label="What is this?" onPress={() => router.push({ pathname: '/learn/workshop', params: { key: w.key } })} /> : null}
              {!w.openRunId && !w.completed ? (
                <Button size="sm" label="Invite my spouse" icon="people-outline" loading={start.isPending} onPress={() => start.mutate(w.key)} />
              ) : null}
            </Row>
            {w.completed && !w.openRunId ? (
              <Button size="sm" variant="outline" label="Start again" icon="refresh-outline" loading={start.isPending} onPress={() => start.mutate(w.key)} />
            ) : null}
          </Stack>
        </Surface>
      ))}
      </EditorialSection>
      <Section title="How workshops work">
        <Surface style={{ backgroundColor: a.paper.paper, borderColor: a.paper.border }}>
          <Stack gap={4}>
            <Text variant="small" style={{ color: a.paper.text }}>• You prepare privately; your spouse cannot see private notes.</Text>
            <Text variant="small" style={{ color: a.paper.text }}>• You choose response by response what, if anything, to share.</Text>
            <Text variant="small" style={{ color: a.paper.text }}>• Either spouse can pause or leave without pressure. Nothing here is counselling or a relationship score.</Text>
          </Stack>
        </Surface>
      </Section>
    </Stack>
  );
}

function Stepper({ index, count }: { index: number; count: number }) {
  const a = useAcademyTheme();
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <Text variant="caption" style={{ color: a.paper.textMuted }}>Step {index + 1} of {count}</Text>
      <ProgressBar value={count ? (index + 1) / count : 0} label="" color={a.accentGreen} />
    </Row>
  );
}

function WorkshopDetail({ workshopKey }: { workshopKey: string }) {
  const a = useAcademyTheme();
  const toast = useToast();
  const q = useQuery({ queryKey: ['academy', 'workshop', workshopKey], queryFn: () => api.academy.workshop(workshopKey) });
  const start = useAction(async () => api.academy.startWorkshop(workshopKey), {
    invalidate: [['academy']],
    onDone: (run) => router.push({ pathname: '/learn/workshop', params: { id: run.id } }),
  });
  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const w = q.data.workshop;
  return (
    <Stack gap={space.md}>
      <Surface style={{ backgroundColor: a.paper.paper, borderColor: a.paper.border }}>
        <Stack gap={space.sm}>
          <AcademyCover coverKey={w.coverKey} pathKey="workshop" label={w.title} height={160} />
          <Text variant="label" style={{ color: a.accentGold }}>WORKSHOP · {w.durationMinutes} MIN</Text>
          <Text variant="headline" style={{ color: a.paper.text }}>{w.title}</Text>
          <Text variant="small" style={{ color: a.paper.textMuted }}>{w.synopsis}</Text>
        </Stack>
      </Surface>
      <Surface style={{ backgroundColor: a.paper.paper, borderColor: a.paper.border }}>
        <Stack gap={space.sm}>
          <Text variant="cardTitle" style={{ color: a.paper.text }}>What you will do</Text>
          {w.objectives.map((o) => <Text key={o} variant="small" style={{ color: a.paper.text }}>• {o}</Text>)}
          <Text variant="cardTitle" style={{ color: a.paper.text }}>Steps</Text>
          {w.steps.map((s, i) => (
            <Row key={s.key} gap={space.sm} style={{ alignItems: 'flex-start' }}>
              <Text variant="caption" style={{ color: a.accentGold, width: 20 }}>{i + 1}</Text>
              <Stack gap={2} style={{ flex: 1 }}>
                <Text variant="small" weight="semibold" style={{ color: a.paper.text }}>{s.title}</Text>
                <Text variant="caption" style={{ color: a.paper.textMuted }}>{s.minutes} min · {s.share === 'explicit' ? 'you choose whether to share' : 'private'}</Text>
              </Stack>
            </Row>
          ))}
          <Button label="Invite my spouse to start" icon="people-outline" loading={start.isPending} onPress={() => {
            start.mutate(undefined as never);
            toast({ message: 'Invitation created. Your spouse will see it when they open the Academy.', tone: 'info' });
          }} />
          <Text variant="caption" style={{ color: a.paper.textMuted }}>Starting does not mean your spouse has joined — status updates only when they accept. {q.data.notice}</Text>
          {w.action ? <Text variant="caption" style={{ color: a.paper.textMuted }}>Optional next step after the workshop: {w.action.label}. Nothing is added to Our Life automatically.</Text> : null}
        </Stack>
      </Surface>
    </Stack>
  );
}

function WorkshopRun({ runId }: { runId: string }) {
  const a = useAcademyTheme();
  const toast = useToast();
  const q = useQuery({ queryKey: ['academy', 'workshop-run', runId], queryFn: () => api.academy.workshopRun(runId) });
  const act = useAction(async (b: { action: string; baseRevision?: number; currentStep?: number }) => api.academy.workshopAction(runId, b), { invalidate: [['academy']] });
  const save = useAction(async (b: { stepKey: string; body: string; visibility: 'private' | 'shared' }) => api.academy.saveWorkshopResponse(runId, b.stepKey, { body: b.body, visibility: b.visibility }), { invalidate: [['academy']] });
  const [stepIndex, setStepIndex] = useState(0);
  const [draft, setDraft] = useState('');
  const run = q.data;

  useEffect(() => {
    if (run) setStepIndex(Math.min(run.currentStep, Math.max(0, run.steps.length - 1)));
  }, [run?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError || !run) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const step = run.steps[stepIndex] ?? run.steps[0];
  if (!step) return <EmptyState art="empty" title="No steps" body="This workshop has no steps yet." />;
  const own = run.ownResponses.find((r) => r.stepKey === step.key);
  const partner = run.partnerShared.find((r) => r.stepKey === step.key);
  const canRespond = run.status !== 'cancelled' && run.status !== 'completed' && step.kind !== 'intro' && step.kind !== 'summary' && run.myJoined;
  const isWaiting = run.status === 'invited' && run.isHost;
  const myComplete = run.myCompleted;
  const partnerDone = run.partnerCompleted;

  const submitDraft = (visibility: 'private' | 'shared') => {
    save.mutate({ stepKey: step.key, body: draft, visibility }, {
      onSuccess: () => toast({ message: visibility === 'shared' ? 'Shared with your spouse. You can make it private again.' : 'Saved privately.', tone: 'success' }),
    });
  };

  return (
    <Stack gap={space.md}>
      <Surface style={{ backgroundColor: a.paper.paper, borderColor: a.paper.border }}>
        <Stack gap={space.sm}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="label" style={{ color: a.accentGold }}>WORKSHOP · {run.status.toUpperCase()}</Text>
            <Pill label={run.isHost ? 'You invited your spouse' : 'Your spouse invited you'} tone="surface" />
          </Row>
          <Text variant="headline" style={{ color: a.paper.text }}>{run.title}</Text>
          <Stepper index={stepIndex} count={run.steps.length} />
          <Row wrap gap={4}>
            {run.steps.map((s, i) => (
              <Button key={s.key} size="sm" variant={i === stepIndex ? 'primary' : 'outline'} label={`${i + 1}. ${s.title.length > 18 ? `${s.title.slice(0, 17)}…` : s.title}`} onPress={() => { setStepIndex(i); setDraft(''); }} />
            ))}
          </Row>
        </Stack>
      </Surface>

      {isWaiting ? (
        <Surface style={{ backgroundColor: a.paper.paperMuted, borderColor: a.paper.border }}>
          <Stack gap={4}>
            <Text weight="semibold" style={{ color: a.paper.text }}>Waiting for your spouse to accept</Text>
            <Text variant="small" style={{ color: a.paper.textMuted }}>You can prepare privately while you wait. Your spouse’s status changes only when they accept — the app never marks them as present early.</Text>
            <Button size="sm" variant="outline" label="Cancel invitation" loading={act.isPending} onPress={() => act.mutate({ action: 'cancel', baseRevision: run.revision })} />
          </Stack>
        </Surface>
      ) : null}
      {run.status === 'invited' && !run.isHost ? (
        <Surface style={{ backgroundColor: a.paper.selected, borderColor: a.paper.selectedBorder }}>
          <Stack gap={space.sm}>
            <Text weight="semibold" style={{ color: a.paper.text }}>Your spouse invited you to this workshop</Text>
            <Text variant="small" style={{ color: a.paper.textMuted }}>Accept only when you are comfortable. You can pause or leave at any time.</Text>
            <Row gap={space.sm}>
              <Button size="sm" label="Accept" icon="checkmark-outline" loading={act.isPending} onPress={() => act.mutate({ action: 'accept', baseRevision: run.revision })} />
              <Button size="sm" variant="outline" label="Decline" loading={act.isPending} onPress={() => act.mutate({ action: 'decline', baseRevision: run.revision })} />
            </Row>
          </Stack>
        </Surface>
      ) : null}

      {run.status === 'cancelled' ? (
        <Surface style={{ backgroundColor: a.paper.paperMuted, borderColor: a.paper.border }}>
          <Stack gap={4}>
            <Text weight="semibold" style={{ color: a.paper.text }}>This workshop was ended</Text>
            <Text variant="small" style={{ color: a.paper.textMuted }}>No pressure and no penalty. Your private notes remain yours; you can start again whenever you both wish.</Text>
            <Button size="sm" variant="secondary" label="Back to workshops" onPress={() => router.replace('/learn/workshops')} />
          </Stack>
        </Surface>
      ) : null}

      <Surface style={{ backgroundColor: a.paper.paper, borderColor: a.paper.border }}>
        <Stack gap={space.sm}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="label" style={{ color: a.accentGold }}>STEP {stepIndex + 1} · {step.minutes} MIN</Text>
            <Pill label={step.share === 'explicit' ? (step.optional ? 'Optional share' : 'You choose to share') : 'Private'} tone="surface" />
          </Row>
          <Text variant="headline" style={{ color: a.paper.text }}>{step.title}</Text>
          <Text style={{ fontSize: 17, lineHeight: 26, color: a.paper.text }}>{step.prompt}</Text>
          <Text variant="small" style={{ color: a.paper.textMuted }}>{step.guidance}</Text>

          {canRespond ? (
            <>
              <TextField label="Your response" value={draft || own?.body || ''} onChangeText={setDraft} multiline maxLength={step.maxLength} placeholder="Write in your own words. Only you can see this until you choose to share." />
              <Row wrap gap={space.sm}>
                <Button size="sm" label={own ? 'Save private response' : 'Save privately'} icon="lock-closed-outline" loading={save.isPending} disabled={!(draft || own?.body || '').trim()} onPress={() => submitDraft('private')} />
                {step.share === 'explicit' ? (
                  <Button size="sm" variant="secondary" label={own?.visibility === 'shared' ? 'Keep shared' : 'Save & share with spouse'} icon="people-outline" loading={save.isPending} disabled={!(draft || own?.body || '').trim()} onPress={() => submitDraft('shared')} />
                ) : null}
              </Row>
              {own ? <Text variant="caption" style={{ color: a.paper.textMuted }}>Your saved response is currently {own.visibility === 'shared' ? 'shared with your spouse' : 'private to you'}.{own.visibility === 'shared' ? ' Use “Save private response” to make it private again.' : ''}</Text> : null}
            </>
          ) : null}
          {step.kind === 'intro' ? <Button size="sm" variant="secondary" label="Begin preparing privately" onPress={() => setStepIndex(Math.min(run.steps.length - 1, stepIndex + 1))} /> : null}
          {step.kind === 'summary' ? (
            <Stack gap={space.sm}>
              <Text variant="small" style={{ color: a.paper.textMuted }}>
                {run.myCompleted ? 'You marked your side complete.' : 'Mark your side complete when you feel finished.'}{' '}
                {run.partnerCompleted ? 'Your spouse marked their side complete.' : 'Your spouse has not marked their side complete yet.'}
              </Text>
              {!run.myCompleted && run.status !== 'cancelled' ? <Button size="sm" label="Mark my side complete" icon="checkmark-circle-outline" loading={act.isPending} onPress={() => act.mutate({ action: 'complete', baseRevision: run.revision })} /> : null}
              {run.status === 'completed' ? (
                <Surface style={{ backgroundColor: a.paper.selected, borderColor: a.paper.selectedBorder }}>
                  <Stack gap={4}>
                    <Text weight="semibold" style={{ color: a.paper.text }}>Workshop complete</Text>
                    <Text variant="small" style={{ color: a.paper.textMuted }}>Both of you finished your side. This is a participation record only — not a score, diagnosis or guarantee.</Text>
                    {run.action ? <Button size="sm" variant="secondary" label={run.action.label} icon="arrow-forward-outline" onPress={() => router.push(run.action!.route as never)} /> : null}
                  </Stack>
                </Surface>
              ) : null}
            </Stack>
          ) : null}

          {partner ? (
            <Surface style={{ backgroundColor: a.paper.selected, borderColor: a.paper.selectedBorder }}>
              <Stack gap={2}>
                <Text variant="label" style={{ color: a.accentGreen }}>SHARED BY YOUR SPOUSE</Text>
                <Text variant="small" style={{ color: a.paper.text }}>{partner.body}</Text>
              </Stack>
            </Surface>
          ) : step.share === 'explicit' && run.myJoined && run.partnerJoined ? (
            <Text variant="caption" style={{ color: a.paper.textMuted }}>Your spouse has not shared a response for this step. They may keep it private or add it later — that is always their choice.</Text>
          ) : null}
        </Stack>
      </Surface>

      {run.status !== 'cancelled' ? (
        <Surface style={{ backgroundColor: a.paper.paper, borderColor: a.paper.border }}>
          <Stack gap={space.sm}>
            <Row wrap gap={space.sm}>
              <Button size="sm" variant="outline" label="Previous step" disabled={stepIndex === 0} onPress={() => setStepIndex(Math.max(0, stepIndex - 1))} />
              <Button size="sm" variant="outline" label="Next step" disabled={stepIndex >= run.steps.length - 1} onPress={() => setStepIndex(Math.min(run.steps.length - 1, stepIndex + 1))} />
            </Row>
            {run.status === 'active' && run.myJoined && run.partnerJoined ? (
              <Row wrap gap={space.sm}>
                <Button size="sm" variant="secondary" label="Move shared step forward" icon="arrow-forward-outline" loading={act.isPending} disabled={stepIndex >= run.steps.length - 1} onPress={() => act.mutate({ action: 'advance', baseRevision: run.revision, currentStep: stepIndex + 1 })} />
                <Button size="sm" variant="outline" label="Pause" loading={act.isPending} onPress={() => act.mutate({ action: 'pause', baseRevision: run.revision })} />
              </Row>
            ) : null}
            {run.status === 'paused' ? (
              <Button size="sm" label="Resume together" loading={act.isPending} onPress={() => act.mutate({ action: 'resume', baseRevision: run.revision })} />
            ) : null}
            {['active', 'paused'].includes(run.status) ? (
              <Button size="sm" variant="outline" label="Leave without pressure" loading={act.isPending} onPress={() => act.mutate({ action: 'leave', baseRevision: run.revision })} />
            ) : null}
            {run.myCompleted && !partnerDone && run.status !== 'completed' ? <Text variant="caption" style={{ color: a.paper.textMuted }}>Your side is complete. Your spouse can finish at their own pace.</Text> : null}
          </Stack>
        </Surface>
      ) : null}
      <Text variant="caption" style={{ color: a.paper.textMuted }}>{run.notice}</Text>
      <Button size="sm" variant="tertiary" label="Refresh" icon="refresh-outline" onPress={() => void q.refetch()} />
    </Stack>
  );
}

export function WorkshopScreen() {
  const { id, key } = useLocalSearchParams<{ id?: string; key?: string }>();
  if (id) return <WorkshopRun runId={id} />;
  return <WorkshopDetail workshopKey={key ?? 'our-shared-vision'} />;
}
