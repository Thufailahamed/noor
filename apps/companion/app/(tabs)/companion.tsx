import { useFeatures } from '../../src/companion/features';
import { router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Share, TextInput, View } from 'react-native';
import { ActivityRow } from '../../src/companion/activity-row';
import { say } from '../../src/companion/dialogue';
import { intent, reply, type Topic } from '../../src/companion/intents';
import { Scene } from '../../src/companion/scene';
import { useCompanion } from '../../src/companion/store';
import { useDay } from '../../src/companion/use-day';
import { allowMic, voice, type VoiceChoice, type VoiceEvent } from '../../src/companion/voice';
import { fill } from '../../src/i18n-life';
import { Chips, LinkRow, Note, SectionCard, SubScreen, Toggle } from '../../src/kit';
import { prayerLabel, useFormatTime } from '../../src/life';
import { openReader } from '../../src/reader';
import { useQuran } from '../../src/quran';
import { useRecitationEngine } from '../../src/recitation';
import { useStore, useT } from '../../src/store';
import { IconButton, T, usePalette } from '../../src/ui';

type Turn = { question: string; answer: ReturnType<typeof reply.parse> };
export default function Companion() {
  const features = useFeatures();
  const t = useT(),
    p = usePalette(),
    time = useFormatTime();
  const { mode } = useLocalSearchParams<{ mode: string }>();
  const language = useStore((s) => s.language),
    position = useStore((s) => s.position);
  const ar = language === 'ar',
    locale = ar ? 'ar-SA' : 'en-US';
  const l = (en: string, arabic: string) => (ar ? arabic : en);
  const { profile, setProfile, memory, remember, clearMemory } = useCompanion();
  const { day, next, activities, done } = useDay();
  const { playing } = useRecitationEngine();
  const quran = useQuran();
  const [turns, save] = useState<Turn[]>([]);
  const [draft, edit] = useState('');
  const [status, set] = useState<VoiceEvent['state']>('idle');
  const [choices, list] = useState<VoiceChoice[]>([]);
  const [quiet, silence] = useState(false);
  const generation = useRef(0);
  const reading = position ? quran.data?.surahs[position.surah - 1] : null;
  const greet = say('greet', profile.personality, language);
  const catalog: Record<Topic, [string, string, Href?]> = {
    prayer: [
      t('cAskPrayer'),
      next
        ? fill(t('cAnsPrayer'), { prayer: t(prayerLabel(next.name, next.day)), time: time(next.time) })
        : t('cAnsNoPlace'),
      next ? '/life/prayer' : '/life/settings',
    ],
    plan: [
      t('cAskPlan'),
      activities.length === done
        ? say('allDone', profile.personality, language)
        : fill(t('cAnsPlan'), { n: activities.length - done }),
      '/journey',
    ],
    read: [
      t('cAskRead'),
      position
        ? fill(t('cAnsRead'), {
            surah: (ar ? reading?.nameArabic : reading?.nameSimple) ?? position.surah,
            ayah: position.ayah,
          })
        : t('cAnsNoRead'),
    ],
    dua: [
      t('cAskDua'),
      l('Would you like to read a dua from the Quran?', 'هل نقرأ دعاء من القرآن؟'),
      '/life/adhkar/quranic',
    ],
    habit: [t('cAskHabit'), t('cAnsHabit'), '/habits'],
    goal: [
      t('cQuranJourney'),
      l('Choose a reading target that fits your day.', 'اختر هدف قراءة يناسب يومك.'),
      '/journey/quran',
    ],
    hifz: [t('cReviewHifz'), l('Choose the verses you want to practise.', 'اختر الآيات التي تريد حفظها.'), '/hifz/add'],
    learn: [
      l('Quick quiz', 'اختبار قصير'),
      l('Shall we practise surah names together?', 'هل نراجع أسماء السور معًا؟'),
      '/practice',
    ],
    reminder: [
      l('Reminders', 'التذكيرات'),
      l('You can choose a time here.', 'يمكنك تحديد الوقت هنا.'),
      '/journey/reminders',
    ],
    reflect: [
      t('cReflections'),
      l('What would you like to remember about today?', 'ماذا تود أن تتذكر من اليوم؟'),
      '/journey/reflections',
    ],
    world: [t('tabWorld'), l('Come explore the garden with me.', 'لنستكشف الحديقة معًا.'), '/world'],
    study: [
      l('Tafsir', 'التفسير'),
      l('Select an ayah in the reader to open its tafsir.', 'اختر آية في المصحف لفتح تفسيرها.'),
      '/quran',
    ],
    fast: [t('cFasting'), l('Your fasting planner is here.', 'هنا خطتك للصيام.'), '/life/fasting'],
    dhikr: [
      t('cTasbih'),
      l('Would you like a quiet moment with the counter?', 'هل تريد لحظة هادئة مع المسبحة؟'),
      '/life/tasbih',
    ],
    greet: ['', greet],
    support: ['', l('Take your time. We can start with one small thing.', 'خذ وقتك. يمكننا البدء بخطوة صغيرة.')],
    scholar: ['', l('A qualified scholar can help with a personal ruling.', 'استعن بعالم مؤهل في مسائل الفتوى.')],
    unknown: [
      '',
      l(
        'I can help you find a tool or plan your day. Try “When is my next prayer?”',
        'أستطيع مساعدتك في تنظيم يومك. جرّب «متى الصلاة القادمة؟»',
      ),
    ],
  };
  const latest = turns.at(-1);
  const answer = latest?.answer;
  const line = answer?.display ?? (mode === 'guide' ? catalog.plan[1] : greet);
  const field = {
    flex: 1,
    minHeight: 46,
    borderWidth: 1,
    borderColor: p.border,
    borderRadius: 16,
    paddingHorizontal: 12,
    color: p.text,
  };
  function stop() {
    generation.current++;
    void voice?.stop();
    set('idle');
  }
  function speak(text: string) {
    if (!features.voice || !voice || playing || quiet || profile.muted) return;
    set('thinking');
    void voice
      .speak(
        text,
        locale,
        profile.speed ?? 0.92,
        profile.voice?.startsWith(language + '|') ? profile.voice.slice(3) : '',
      )
      .catch(() => set('error'));
  }
  function submit(question: string, topic = intent(question), audio = false, second: Topic | null = null) {
    if (!question.trim()) return;
    stop();
    const text = catalog[topic][1];
    const result = reply.parse({
      topic,
      display: text,
      spoken: text,
      animation:
        topic === 'read' ? 'reading' : topic === 'learn' ? 'learning' : topic === 'greet' ? 'greeting' : 'encouraging',
      expression: 'gentle',
      actions: [...new Set([topic, second].filter(Boolean))],
      references: [],
      requiresConfirmation: true,
    });
    save((prev) => [...prev.slice(-19), { question, answer: result }]);
    edit('');
    if (audio) speak(result.spoken);
  }
  async function listen() {
    if (!features.voice || !voice || playing || quiet) return;
    stop();
    const id = generation.current;
    try {
      if (!(await allowMic())) {
        set('error');
        return;
      }
      if (id === generation.current) {
        set('thinking');
        await voice.listen(locale);
      }
    } catch {
      set('error');
    }
  }
  const handler = useRef((e: VoiceEvent) => {
    void e;
  });
  handler.current = ({ state, value }) => {
    if (state === 'word') return;
    if (state === 'partial') edit(value.slice(0, 360));
    else if (state === 'result') submit(value.slice(0, 360), undefined, true);
    else set(state);
  };
  useFocusEffect(
    useCallback(() => {
      const sub = voice?.addListener('voice', (e) => handler.current(e));
      const app = AppState.addEventListener('change', (s) => {
        if (s === 'background') stop();
      });
      return () => {
        sub?.remove();
        app.remove();
        stop();
      };
    }, []),
  );
  useEffect(() => {
    if (playing || quiet || !features.voice) stop();
  }, [playing, quiet, features.voice]);
  useEffect(() => {
    if (status === 'thinking' || status === 'listening' || status === 'speaking') {
      const timer = setTimeout(
        () => {
          stop();
          set('error');
        },
        status === 'speaking' ? 60000 : 18000,
      );
      return () => clearTimeout(timer);
    }
  }, [status]);
  const busy = ['speaking', 'thinking', 'listening'].includes(status);
  const questionKeys: Topic[] = ['prayer', 'plan', 'read', 'dua', 'habit', 'learn', 'hifz'];
  return (
    <SubScreen
      tab
      title={fill(t('cTalk'), { name: profile.name })}
      trailing={
        <IconButton
          icon={quiet ? 'sunny-outline' : 'moon-outline'}
          label={l('Quiet mode', 'وضع هادئ')}
          onPress={() => silence(!quiet)}
        />
      }
    >
      <Scene
        profile={profile}
        quiet={quiet}
        height={quiet ? 460 : 304}
        line={line}
        mood={
          status === 'speaking'
            ? 'talking'
            : status === 'thinking'
              ? 'thinking'
              : status === 'listening'
                ? 'listening'
                : (answer?.animation ?? 'idle')
        }
      />
      {quiet ? (
        <LinkRow title={t('cTodayJourney')} icon="list-outline" onPress={() => router.push('/journey')} />
      ) : (
        <>
          {profile.species === 'off' || playing || line.length > 82 ? <T>{line}</T> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <TextInput
              style={field}
              value={draft}
              onChangeText={edit}
              maxLength={360}
              returnKeyType="send"
              onSubmitEditing={() => submit(draft)}
              placeholderTextColor={p.textSecondary}
              placeholder={l('Ask about your day…', 'اسأل عن يومك…')}
            />
            <IconButton icon="send-outline" label={l('Send', 'إرسال')} onPress={() => submit(draft)} />
            {features.voice && voice && !playing ? (
              <IconButton
                icon={busy ? 'stop-circle-outline' : 'mic-outline'}
                label={busy ? l('Stop', 'إيقاف') : l('Ask by voice', 'اسأل بصوتك')}
                onPress={busy ? stop : listen}
              />
            ) : null}
            {features.voice && voice && !busy && !profile.muted && !playing ? (
              <IconButton icon="volume-medium-outline" label={l('Read aloud', 'استماع')} onPress={() => speak(line)} />
            ) : null}
          </View>
          {status === 'error' ? (
            <Note>
              {l(
                'Check microphone permission and installed speech languages, or type your question.',
                'تحقق من إذن الميكروفون ولغات الصوت المثبتة أو اكتب سؤالك.',
              )}
            </Note>
          ) : busy ? (
            <T>
              {status === 'listening'
                ? l('Listening…', 'أستمع…')
                : status === 'speaking'
                  ? line
                  : l('One moment…', 'لحظة…')}
            </T>
          ) : null}
          {answer?.actions.map((key) => {
            const [title, , href] = catalog[key];
            return key === 'read' ? (
              <LinkRow
                key={key}
                icon="book-outline"
                title={t('cContinue')}
                onPress={() => openReader(position ?? { surah: 1, ayah: 1 }, quran.data?.pages)}
              />
            ) : href ? (
              <LinkRow key={key} title={title} icon="arrow-forward-circle-outline" onPress={() => router.push(href)} />
            ) : null;
          })}
          {answer?.topic === 'plan' || mode === 'guide'
            ? activities
                .filter((a) => !a.done)
                .slice(0, 5)
                .map((a) => <ActivityRow key={a.id} day={day} activity={a} />)
            : null}
          <Chips
            options={questionKeys.map((key) => ({ key, label: catalog[key][0] }))}
            value={answer?.topic ?? null}
            onChange={(key) => submit(catalog[key][0], key)}
          />
          <Note>{l('Answers come from your device.', 'الإجابات من جهازك.')}</Note>
          {turns.length ? (
            <SectionCard
              title={l('This session', 'هذه الجلسة')}
              action={l('Clear', 'مسح')}
              onAction={() => {
                stop();
                save([]);
                edit('');
              }}
            >
              {[...turns].reverse().map((v, i) => (
                <View key={i}>
                  <T variant="label">{v.question}</T>
                  <T secondary>{v.answer.display}</T>
                </View>
              ))}
            </SectionCard>
          ) : null}
          {features.voice && voice ? (
            <SectionCard title={l('Voice', 'الصوت')}>
              <Toggle
                label={l('Mute voice', 'كتم الصوت')}
                value={!!profile.muted}
                onChange={(muted) => {
                  stop();
                  setProfile({ muted });
                }}
              />
              <Chips
                options={[0.78, 0.92, 1.1].map((key) => ({ key, label: key + '×' }))}
                value={profile.speed ?? 0.92}
                onChange={(speed) => setProfile({ speed })}
              />
              <LinkRow
                icon="volume-medium-outline"
                title={l('Installed voices', 'الأصوات المثبتة')}
                onPress={() =>
                  voice
                    ?.voices(locale)
                    .then(list)
                    .catch(() => set('error'))
                }
              />
              {choices.length ? (
                <Chips
                  options={choices.map((v) => ({ key: v.id, label: v.name }))}
                  value={profile.voice?.startsWith(language + '|') ? profile.voice.slice(3) : null}
                  onChange={(id) => setProfile({ voice: language + '|' + id })}
                />
              ) : null}
            </SectionCard>
          ) : null}
          <SectionCard title={l('Memory on this device', 'الذاكرة على جهازك')}>
            <Toggle
              label={l('Use my preferences', 'استخدم تفضيلاتي')}
              value={memory.enabled}
              onChange={(enabled) => remember({ enabled })}
            />
            {memory.enabled ? (
              <>
                <TextInput
                  style={field}
                  value={memory.name}
                  placeholder={l('Preferred name', 'الاسم المفضل')}
                  maxLength={30}
                  onChangeText={(name) => remember({ name })}
                />
                <Chips
                  options={[2, 5, 10, 15].map((key) => ({ key, label: key + l(' min', ' دقائق') }))}
                  value={memory.minutes}
                  onChange={(minutes) => remember({ minutes })}
                />
              </>
            ) : null}
            <LinkRow
              icon="share-outline"
              title={l('Export preferences and this chat', 'تصدير التفضيلات والمحادثة')}
              onPress={() => Share.share({ message: JSON.stringify({ profile, memory, turns }, null, 2) })}
            />
            <LinkRow
              icon="trash-outline"
              title={l('Forget name and duration', 'نسيان الاسم والمدة')}
              onPress={clearMemory}
            />
          </SectionCard>
        </>
      )}
    </SubScreen>
  );
}
