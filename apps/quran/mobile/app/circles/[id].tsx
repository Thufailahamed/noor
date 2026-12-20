import { withJourneyTheme, JourneyPage, JourneyCard } from '../../src/journey-ui';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Share, StyleSheet, View, useWindowDimensions } from 'react-native';
import { track } from '../../src/analytics/service';
import {
  checkinDays,
  checkinOpen,
  circleSummary,
  formatCode,
  inviteLink,
  juzActions,
  juzState,
  nextFree,
  portions,
  type CircleDetail,
  type CircleJuz,
  type JuzAction,
} from '../../src/circle-logic';
import { CircleError, useCircle, useCircleAction } from '../../src/circles';
import { ErrorLine, Field, JuzTile, Legend, SignInPrompt, circleErrorKey } from '../../src/circle-ui';
import type { StringKey } from '../../src/i18n';
import { fill } from '../../src/i18n-life';
import { formatDay } from '../../src/journey';
import { DARK_INK, Pill, useDirection } from '../../src/kit';
import { useToday } from '../../src/life';
import { ProgressRing } from '../../src/progress-ui';
import { useQuran } from '../../src/quran';
import { CheckinMonth, RamadanCheckinCard } from '../../src/ramadan-checkin-ui';
import { openReader } from '../../src/reader';
import { Sheet } from '../../src/reader-ui';
import { useStore, useT } from '../../src/store';
import {
  Button,
  Eyebrow,
  IconButton,
  Mosque,
  Pattern,
  T,
  goldBackground,
  heroBackground,
  usePalette,
} from '../../src/ui';

export default withJourneyTheme(CircleScreen);

function CircleScreen() {
  const t = useT();
  const { id, created } = useLocalSearchParams<{ id: string; created?: string }>();
  const account = useStore((s) => s.account);
  const circle = useCircle(id);

  if (!account) {
    return (
      <JourneyPage illustration="people" eyebrow={t('circles')} title={t('circles')} fallback="/circles">
        <SignInPrompt />
      </JourneyPage>
    );
  }
  if (circle.isPending) {
    return (
      <JourneyPage illustration="people" eyebrow={t('circles')} title={t('circles')} fallback="/circles">
        <ActivityIndicator style={{ marginTop: spacing.xl }} />
      </JourneyPage>
    );
  }
  if (circle.isError) {
    return (
      <JourneyPage illustration="people" eyebrow={t('circles')} title={t('circles')} fallback="/circles">
        <ErrorLine error={circle.error} />
        <Button quiet label={t('retry')} onPress={() => void circle.refetch()} />
      </JourneyPage>
    );
  }
  return <CircleBody detail={circle.data} justCreated={created === '1'} />;
}

function CircleBody({ detail, justCreated }: { detail: CircleDetail; justCreated: boolean }) {
  const t = useT();
  const p = usePalette();
  const { row, align } = useDirection();
  const { width } = useWindowDimensions();
  const today = useToday();
  const language = useStore((s) => s.language);
  const quran = useQuran();
  const action = useCircleAction(detail.circle.id);
  const [sheet, setSheet] = useState<CircleJuz | null>(null);
  const [assigning, setAssigning] = useState<number | null>(null);
  const [editing, setEditing] = useState<'me' | 'circle' | null>(null);
  const draft = useRef('');

  const summary = circleSummary(detail);
  const owner = detail.me.role === 'owner';
  const members = new Map(detail.members.map((m) => [m.id, m]));
  const nameOf = (memberId: string | null) =>
    memberId ? (memberId === detail.me.memberId ? t('circleYou') : members.get(memberId)?.displayName) : undefined;
  const free = nextFree(detail);
  const ramadan = detail.circle.kind === 'ramadan';
  const days = ramadan ? checkinDays(detail, today) : [];
  const todayCell = days.find((d) => d.today);
  const open = checkinOpen(detail, today);
  const tile = Math.floor((Math.min(width, 720) - 2 * spacing.lg - 5 * 8) / 6);

  const run = (method: string, path: string, body?: unknown, after?: () => void) =>
    action.mutate(
      { method, path, body },
      {
        onSuccess: after,
        onError: (error) => {
          Alert.alert(t(circleErrorKey(error)));
          if (error instanceof CircleError && error.reason === 'not_found') router.replace('/circles');
        },
      },
    );

  const readJuz = (juz: number) => {
    const start = quran.data?.juzs[juz - 1];
    if (start) openReader(start, quran.data?.pages);
  };

  const doAction = (j: CircleJuz, a: JuzAction) => {
    setSheet(null);
    const base = `/juz/${j.juz}`;
    if (a === 'read') return readJuz(j.juz);
    if (a === 'claim') return run('POST', `${base}/claim`);
    if (a === 'release') return run('DELETE', `${base}/claim`);
    if (a === 'complete')
      return run('POST', `${base}/complete`, undefined, () =>
        track('circle_juz_completed', { kind: detail.circle.kind }),
      );
    if (a === 'uncomplete') return run('DELETE', `${base}/complete`);
    if (a === 'assign') return setAssigning(j.juz);
  };

  const ACTION_LABEL: Record<
    JuzAction,
    {
      key: StringKey;
      icon:
        | 'book-outline'
        | 'hand-left-outline'
        | 'checkmark-circle-outline'
        | 'arrow-undo-outline'
        | 'return-down-back-outline'
        | 'person-add-outline';
    }
  > = {
    read: { key: 'circleActionRead', icon: 'book-outline' },
    claim: { key: 'circleActionClaim', icon: 'hand-left-outline' },
    complete: { key: 'circleActionComplete', icon: 'checkmark-circle-outline' },
    uncomplete: { key: 'circleActionUncomplete', icon: 'arrow-undo-outline' },
    release: { key: 'circleActionRelease', icon: 'return-down-back-outline' },
    assign: { key: 'circleActionAssign', icon: 'person-add-outline' },
  };

  const shareInvite = () =>
    void Share.share({
      message: fill(t('circleInviteMessage'), {
        name: detail.circle.name,
        link: inviteLink(detail.circle.inviteCode),
        code: formatCode(detail.circle.inviteCode),
      }),
    });

  const confirm = (title: StringKey, body: string, label: StringKey, onYes: () => void) =>
    Alert.alert(t(title), body, [
      { text: t('cancel'), style: 'cancel' },
      { text: t(label), style: 'destructive', onPress: onYes },
    ]);

  const leave = () =>
    confirm(
      'circleLeave',
      `${t('circleLeaveBody')}${owner && detail.members.length > 1 ? `\n\n${t('circleLeaveOwner')}` : ''}`,
      'circleLeave',
      () => run('DELETE', '/members/me', undefined, () => router.replace('/circles')),
    );

  const saveName = () => {
    const value = draft.current.trim();
    if (!value) return setEditing(null);
    if (editing === 'me') run('PUT', '/me', { displayName: value }, () => setEditing(null));
    else run('PUT', '', { name: value }, () => setEditing(null));
  };

  const { list, former } = portions(detail);
  const mineOpen = summary.myOpen;

  return (
    <JourneyPage
      illustration="people"
      eyebrow={t(ramadan ? 'circleRamadan' : 'circleKhatam')}
      title={detail.circle.name}
      fallback="/circles"
      trailing={
        action.isPending ? (
          <ActivityIndicator color={p.accent} />
        ) : (
          <IconButton icon="share-social-outline" label={t('circleInviteShare')} onPress={shareInvite} />
        )
      }
    >
      {/* Hero: the group's progress, not anyone's rank. */}
      <View style={[styles.hero, { backgroundImage: heroBackground(p), flexDirection: row }]}>
        <Pattern />
        <Mosque
          color="rgba(229, 208, 172, 0.10)"
          scale={0.7}
          style={{ position: 'absolute', bottom: 0, right: -20 }}
        />
        <ProgressRing
          progress={summary.done / 30}
          size={104}
          stroke={9}
          trackColor="rgba(249, 244, 236, 0.14)"
          fillColor="#E5D0AC"
        >
          <T style={{ fontFamily: fonts.extrabold, fontSize: 26, lineHeight: 30 }} color={p.onHero}>
            {summary.done}
          </T>
          <T variant="caption" color={p.accentSoft} style={{ fontSize: 11 }}>
            / 30
          </T>
        </ProgressRing>
        <View style={{ flex: 1, gap: 6 }}>
          <Eyebrow color={p.accentSoft}>{fill(t('circleRound'), { n: detail.circle.round })}</Eyebrow>
          <T variant="title" color={p.onHero} style={{ textAlign: align }}>
            {fill(t('circleJuzDone'), { n: summary.done })}
          </T>
          <View style={{ flexDirection: row, flexWrap: 'wrap', gap: 6 }}>
            <Pill
              tone="hero"
              icon="people-outline"
              label={
                detail.members.length === 1
                  ? t('circleOneMember')
                  : fill(t('circleMembers'), { n: detail.members.length })
              }
            />
            {detail.circle.roundsCompleted ? (
              <Pill
                tone="hero"
                icon="ribbon-outline"
                label={fill(t('circleRoundsDone'), { n: detail.circle.roundsCompleted })}
              />
            ) : null}
          </View>
        </View>
      </View>

      {justCreated && detail.members.length === 1 ? (
        <InviteCard detail={detail} onShare={shareInvite} owner={owner} onReset={() => undefined} prominent />
      ) : null}

      {summary.complete ? (
        <View style={[styles.complete, { backgroundImage: goldBackground }]}>
          <Ionicons name="sparkles" size={22} color={DARK_INK} />
          <T variant="title" color={DARK_INK}>
            {t('circleComplete')}
          </T>
          <T color={DARK_INK} style={{ textAlign: 'center' }}>
            {t('circleCompleteBody')}
          </T>
          {owner ? (
            <Button label={t('circleNextRound')} icon="repeat" onPress={() => run('POST', '/rounds')} />
          ) : null}
        </View>
      ) : null}

      {ramadan ? (
        <>
          {open && todayCell ? <RamadanCheckinCard day={today} dayNumber={todayCell.night} /> : null}
          <JourneyCard title={t('circleCheckinTitle')}>
            {open && todayCell ? (
              <>
                <T variant="title" style={{ textAlign: align }}>
                  {fill(t('circleCheckinCount'), { n: todayCell.count, total: detail.members.length })}
                </T>
                <View style={{ flexDirection: row, flexWrap: 'wrap', gap: 8 }}>
                  {detail.members.map((m) => {
                    const checked = (detail.checkins[today] ?? []).includes(m.id);
                    return (
                      <View
                        key={m.id}
                        style={[
                          styles.person,
                          { flexDirection: row, backgroundColor: checked ? `${p.accent}1A` : p.surfaceMuted },
                        ]}
                      >
                        <Ionicons
                          name={checked ? 'checkmark-circle' : 'ellipse-outline'}
                          size={15}
                          color={checked ? p.accent : p.textSecondary}
                        />
                        <T variant="caption" style={{ fontFamily: fonts.semibold }}>
                          {m.id === detail.me.memberId ? t('circleYou') : m.displayName}
                        </T>
                      </View>
                    );
                  })}
                </View>
                <T variant="caption" secondary style={{ textAlign: align }}>
                  {t('circleCheckinNote')}
                </T>
              </>
            ) : days.length && today > days[days.length - 1]!.day ? (
              <T secondary style={{ textAlign: align }}>
                {fill(t('circleCheckinEnded'), { n: days.filter((d) => d.count > 0).length })}
              </T>
            ) : (
              <T secondary style={{ textAlign: align }}>
                {t('circleCheckinClosed')}
                {detail.circle.startDay ? ` ${formatDay(detail.circle.startDay, language)}` : ''}
              </T>
            )}
          </JourneyCard>
          {days.length ? (
            <JourneyCard title={t('circleMonth')}>
              <CheckinMonth
                cells={days.map((d) => ({ night: d.night, value: d.count, future: d.future, today: d.today }))}
                max={detail.members.length}
              />
              <T variant="caption" secondary style={{ textAlign: align }}>
                {t('circleMonthLegend')}
              </T>
            </JourneyCard>
          ) : null}
        </>
      ) : null}

      {/* Your portion first: the thing to do today. */}
      {!summary.complete ? (
        <JourneyCard title={t('circleYourPortion')}>
          {mineOpen.length ? (
            mineOpen.map((juz) => (
              <View key={juz} style={{ flexDirection: row, gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <Button
                    tone="gold"
                    icon="book-outline"
                    label={fill(t('circleReadJuz'), { n: juz })}
                    onPress={() => readJuz(juz)}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    icon="checkmark"
                    label={fill(t('circleMarkRead'), { n: juz })}
                    onPress={() =>
                      run('POST', `/juz/${juz}/complete`, undefined, () =>
                        track('circle_juz_completed', { kind: detail.circle.kind }),
                      )
                    }
                  />
                </View>
              </View>
            ))
          ) : (
            <>
              <T secondary style={{ textAlign: align }}>
                {free ? t('circleNoPortion') : t('circleAllTaken')}
              </T>
              {free ? (
                <Button
                  tone="gold"
                  icon="hand-left-outline"
                  label={fill(t('circleTakeNext'), { n: free })}
                  onPress={() => run('POST', `/juz/${free}/claim`)}
                />
              ) : null}
            </>
          )}
          {summary.myDone.length ? (
            <Pill
              icon="checkmark-done"
              label={`${fill(t('circleReadCount'), { n: summary.myDone.length })}: ${summary.myDone.join(', ')}`}
            />
          ) : null}
        </JourneyCard>
      ) : null}

      <JourneyCard title={t('circleJuzGrid')}>
        <View style={{ flexDirection: row, flexWrap: 'wrap', gap: 8 }}>
          {detail.juz.map((j) => (
            <JuzTile
              key={j.juz}
              juz={j.juz}
              state={juzState(detail, j)}
              holder={nameOf(j.memberId)}
              size={tile}
              onPress={() => setSheet(j)}
            />
          ))}
        </View>
        <Legend />
      </JourneyCard>

      <JourneyCard title={t('circlePortions')}>
        {list.map(({ member, open: taken, done }) => (
          <View key={member.id} style={[styles.member, { flexDirection: row, borderColor: p.border }]}>
            <View
              style={[
                styles.avatar,
                { backgroundColor: member.id === detail.me.memberId ? p.accentSoft : p.surfaceMuted },
              ]}
            >
              <T
                style={{ fontFamily: fonts.bold, fontSize: 14 }}
                color={member.id === detail.me.memberId ? DARK_INK : p.text}
              >
                {[...member.displayName.trim()][0]?.toUpperCase() ?? '?'}
              </T>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <View style={{ flexDirection: row, alignItems: 'center', gap: 6 }}>
                <T variant="label" numberOfLines={1} style={{ flexShrink: 1, textAlign: align }}>
                  {member.displayName}
                  {member.id === detail.me.memberId ? ` (${t('circleYou')})` : ''}
                </T>
                {member.role === 'owner' ? (
                  <Ionicons name="star" size={12} color={p.accent} accessibilityLabel={t('circleOwner')} />
                ) : null}
              </View>
              <View style={{ flexDirection: row, flexWrap: 'wrap', gap: 5 }}>
                {taken.length + done.length === 0 ? (
                  <T variant="caption" secondary>
                    {t('circleNothingYet')}
                  </T>
                ) : null}
                {done.map((n) => (
                  <View key={`d${n}`} style={[styles.chip, { backgroundImage: goldBackground }]}>
                    <T style={styles.chipText} color={DARK_INK}>
                      {n} ✓
                    </T>
                  </View>
                ))}
                {taken.map((n) => (
                  <View key={`o${n}`} style={[styles.chip, { backgroundColor: p.surfaceMuted }]}>
                    <T style={styles.chipText}>{n}</T>
                  </View>
                ))}
              </View>
            </View>
            {owner && member.id !== detail.me.memberId ? (
              <Pressable
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`${t('circleRemove')}: ${member.displayName}`}
                onPress={() =>
                  confirm(
                    'circleRemove',
                    fill(t('circleRemoveBody'), { name: member.displayName }),
                    'circleRemove',
                    () => run('DELETE', `/members/${member.id}`),
                  )
                }
              >
                <Ionicons name="person-remove-outline" size={18} color={p.textSecondary} />
              </Pressable>
            ) : null}
          </View>
        ))}
        {former.length ? (
          <T variant="caption" secondary style={{ textAlign: align }}>
            {fill(t('circleFormer'), { list: former.join(', ') })}
          </T>
        ) : null}
      </JourneyCard>

      <InviteCard
        detail={detail}
        owner={owner}
        onShare={shareInvite}
        onReset={() =>
          confirm('circleInviteReset', t('circleInviteResetBody'), 'circleInviteReset', () =>
            run('POST', '/invite'),
          )
        }
      />

      <JourneyCard title={t('circleSettings')}>
        {editing ? (
          <View style={{ gap: spacing.sm }}>
            <Field
              key={editing}
              label={t(editing === 'me' ? 'circleChangeName' : 'circleRename')}
              defaultValue={editing === 'me' ? detail.me.displayName : detail.circle.name}
              maxLength={editing === 'me' ? 40 : 60}
              autoFocus
              onChangeText={(v) => (draft.current = v)}
              onSubmitEditing={(e) => {
                draft.current = e.nativeEvent.text;
                saveName();
              }}
            />
            <View style={{ flexDirection: row, gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <Button quiet label={t('cancel')} onPress={() => setEditing(null)} />
              </View>
              <View style={{ flex: 1 }}>
                <Button tone="gold" label={t('circleSave')} onPress={saveName} />
              </View>
            </View>
          </View>
        ) : (
          <View style={{ gap: spacing.xs }}>
            <SettingRow
              icon="person-outline"
              label={t('circleChangeName')}
              detail={detail.me.displayName}
              onPress={() => {
                draft.current = detail.me.displayName;
                setEditing('me');
              }}
            />
            {owner ? (
              <SettingRow
                icon="create-outline"
                label={t('circleRename')}
                detail={detail.circle.name}
                onPress={() => {
                  draft.current = detail.circle.name;
                  setEditing('circle');
                }}
              />
            ) : null}
            <SettingRow icon="exit-outline" label={t('circleLeave')} onPress={leave} danger />
            {owner ? (
              <SettingRow
                icon="trash-outline"
                label={t('circleDelete')}
                danger
                onPress={() =>
                  confirm('circleDelete', t('circleDeleteBody'), 'circleDelete', () =>
                    run('DELETE', '', undefined, () => router.replace('/circles')),
                  )
                }
              />
            ) : null}
          </View>
        )}
      </JourneyCard>
      {action.error && !action.isPending ? <ErrorLine error={action.error} /> : null}

      <Sheet
        visible={sheet !== null}
        onClose={() => setSheet(null)}
        title={sheet ? fill(t('circleJuzSheet'), { n: sheet.juz }) : undefined}
        subtitle={sheet ? juzSubtitle(sheet) : undefined}
      >
        {sheet ? (
          <View style={{ gap: spacing.sm }}>
            {juzActions(detail, sheet).map((a) => (
              <Pressable
                key={a}
                onPress={() => doAction(sheet, a)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.sheetRow,
                  { flexDirection: row, backgroundColor: p.surface, borderColor: p.border },
                  pressed && { opacity: 0.75 },
                ]}
              >
                <Ionicons name={ACTION_LABEL[a].icon} size={20} color={p.accent} />
                <T variant="label" style={{ flex: 1, textAlign: align }}>
                  {t(ACTION_LABEL[a].key)}
                </T>
              </Pressable>
            ))}
          </View>
        ) : null}
      </Sheet>

      <Sheet
        visible={assigning !== null}
        onClose={() => setAssigning(null)}
        title={assigning ? fill(t('circleAssignTo'), { n: assigning }) : undefined}
      >
        <View style={{ gap: spacing.sm }}>
          {detail.members.map((m) => (
            <Pressable
              key={m.id}
              onPress={() => {
                const juz = assigning;
                setAssigning(null);
                if (juz) run('POST', `/juz/${juz}/claim`, { memberId: m.id });
              }}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.sheetRow,
                { flexDirection: row, backgroundColor: p.surface, borderColor: p.border },
                pressed && { opacity: 0.75 },
              ]}
            >
              <Ionicons name="person-outline" size={18} color={p.accent} />
              <T variant="label" style={{ flex: 1, textAlign: align }}>
                {m.displayName}
                {m.id === detail.me.memberId ? ` (${t('circleYou')})` : ''}
              </T>
            </Pressable>
          ))}
        </View>
      </Sheet>
    </JourneyPage>
  );

  function juzSubtitle(j: CircleJuz): string {
    const start = quran.data?.juzs[j.juz - 1];
    const surah = start ? quran.data?.surahs[start.surah - 1]?.nameSimple : undefined;
    const where = start ? `${surah ?? start.surah} ${start.surah}:${start.ayah}` : '';
    const who = j.completed
      ? j.memberId
        ? fill(t('circleJuzReadBy'), { name: nameOf(j.memberId) ?? '' })
        : t('circleJuzReadByFormer')
      : j.memberId
        ? fill(t('circleJuzHeldBy'), { name: nameOf(j.memberId) ?? '' })
        : t('circleJuzFree');
    return where ? `${where} · ${who}` : who;
  }
}

function InviteCard({
  detail,
  owner,
  onShare,
  onReset,
  prominent,
}: {
  detail: CircleDetail;
  owner: boolean;
  onShare: () => void;
  onReset: () => void;
  prominent?: boolean;
}) {
  const t = useT();
  const p = usePalette();
  const { row, align } = useDirection();
  return (
    <JourneyCard title={t('circleInvite')}>
      <View
        style={[
          styles.code,
          {
            backgroundColor: prominent ? `${p.accent}14` : p.surfaceMuted,
            borderColor: prominent ? p.accent : 'transparent',
          },
        ]}
      >
        <T
          selectable
          style={{ fontFamily: fonts.extrabold, fontSize: 28, letterSpacing: 4, textAlign: 'center' }}
          accessibilityLabel={`${t('circleCode')} ${detail.circle.inviteCode.split('').join(' ')}`}
        >
          {formatCode(detail.circle.inviteCode)}
        </T>
      </View>
      <T variant="caption" secondary style={{ textAlign: align }}>
        {t('circleInviteBody')}
      </T>
      <View style={{ flexDirection: row, gap: spacing.sm }}>
        <View style={{ flex: 2 }}>
          <Button tone="gold" icon="share-social-outline" label={t('circleInviteShare')} onPress={onShare} />
        </View>
        {owner && !prominent ? (
          <View style={{ flex: 1 }}>
            <Button quiet label={t('circleInviteReset')} onPress={onReset} />
          </View>
        ) : null}
      </View>
    </JourneyCard>
  );
}

function SettingRow({
  icon,
  label,
  detail,
  onPress,
  danger,
}: {
  icon: 'person-outline' | 'create-outline' | 'exit-outline' | 'trash-outline';
  label: string;
  detail?: string;
  onPress: () => void;
  danger?: boolean;
}) {
  const p = usePalette();
  const { row, align, rtl } = useDirection();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        { flexDirection: row, alignItems: 'center', gap: spacing.md, paddingVertical: 10 },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Ionicons name={icon} size={19} color={danger ? '#B3412F' : p.accent} />
      <View style={{ flex: 1 }}>
        <T variant="label" color={danger ? '#B3412F' : p.text} style={{ textAlign: align }}>
          {label}
        </T>
        {detail ? (
          <T variant="caption" secondary numberOfLines={1} style={{ textAlign: align }}>
            {detail}
          </T>
        ) : null}
      </View>
      <Ionicons name={rtl ? 'chevron-back' : 'chevron-forward'} size={16} color={p.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: {
    borderRadius: radius.xl,
    padding: spacing.lg,
    overflow: 'hidden',
    gap: spacing.lg,
    alignItems: 'center',
    boxShadow: '0px 18px 40px rgba(10, 49, 39, 0.32)',
  },
  complete: { borderRadius: radius.xl, padding: spacing.lg, alignItems: 'center', gap: spacing.sm },
  person: { alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  member: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatar: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  chip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  chipText: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 16 },
  code: { borderRadius: radius.lg, paddingVertical: spacing.md, borderWidth: 1.5 },
  sheetRow: { alignItems: 'center', gap: spacing.md, padding: 14, borderRadius: 14, borderWidth: 1 },
});
