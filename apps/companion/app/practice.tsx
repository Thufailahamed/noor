import { router } from 'expo-router';
import { useState } from 'react';
import { Scene } from '../src/companion/scene';
import { useCompanion } from '../src/companion/store';
import { useQuran } from '../src/quran';
import { useRecitation } from '../src/recitation';
import { Chips, LinkRow, Note, SectionCard, SubScreen } from '../src/kit';
import { useStore } from '../src/store';
import { Button, T } from '../src/ui';

export default function Practice() {
  const { data, error } = useQuran();
  const { reviews, profile, review } = useCompanion();
  const ar = useStore((s) => s.language) === 'ar';
  const l = (a: string, b: string) => (ar ? b : a);
  const [index, choose] = useState(() => next());
  function next() {
    const now = Date.now();
    const due = Object.entries(reviews)
      .filter(([, r]) => r.due <= now)
      .sort((a, b) => a[1].due - b[1].due)[0];
    return due ? Number(due[0]) : (Array.from({ length: 114 }, (_, i) => i).find((i) => !reviews[i]) ?? -1);
  }
  const [mode, change] = useState<'number' | 'order' | 'listen'>('number');
  const [answer, pick] = useState<number | null>(null);
  const [hint, reveal] = useState(false);
  const audio = useRecitation(index + 1);
  const title = l('Surah practice', 'مراجعة السور');
  const item = data?.surahs[index];
  if (!item)
    return (
      <SubScreen title={title}>
        <T>
          {error
            ? l('Quran verification failed.', 'تعذّر التحقق من المصحف.')
            : index < 0
              ? l('All caught up. Come back for your next review.', 'اكتملت مراجعاتك الآن.')
              : l('Loading…', 'جار التحميل…')}
        </T>
      </SubScreen>
    );
  const name = (i: number) => (ar ? data!.surahs[i]!.nameArabic : data!.surahs[i]!.nameSimple);
  const before = index === 0;
  const prompt =
    mode === 'listen'
      ? l('Which surah do you hear?', 'ما السورة التي تسمعها؟')
      : mode === 'number'
        ? l('Which surah is number ', 'ما اسم السورة رقم ') + (index + 1) + (ar ? '؟' : '?')
        : (before ? l('Which surah comes before ', 'أي سورة تسبق ') : l('Which surah follows ', 'أي سورة تلي ')) +
          name(before ? 1 : index - 1) +
          (ar ? '؟' : '?');
  const correct = answer === index;
  const result = l('Surah ', 'سورة ') + name(index) + ' · ' + (index + 1) + ' / 114';
  return (
    <SubScreen title={title}>
      <Scene
        profile={profile}
        height={270}
        quiet={audio.playing || audio.loading}
        mood={correct ? 'celebrating' : answer !== null ? 'encouraging' : 'learning'}
        line={
          answer === null
            ? prompt
            : correct
              ? l('That’s right!', 'أحسنت!')
              : l('Let’s revisit this one together.', 'لنراجعها معًا.')
        }
      />
      <Chips
        options={(
          [
            { key: 'number', label: l('Number', 'رقم') },
            { key: 'order', label: l('Order', 'ترتيب') },
            { key: 'listen', label: l('Audio', 'استماع') },
          ] as const
        ).map((o) => ({ ...o }))}
        value={mode}
        onChange={(m) => {
          if (audio.active) audio.stop();
          change(m);
        }}
      />
      <SectionCard title={prompt}>
        {mode === 'listen' ? (
          <Button
            label={audio.playing ? l('Pause', 'إيقاف') : l('Play recitation', 'استماع للتلاوة')}
            onPress={audio.toggle}
          />
        ) : null}
        {audio.failure ? (
          <Note>
            {l('Download the recitation in the reader or try again online.', 'حمّل التلاوة أو حاول عند الاتصال.')}
          </Note>
        ) : null}
        {answer === null ? (
          <>
            {[0, 1, 2].map((i) => {
              const candidate = (index + [0, 13, 47][(i + index * 7 + 1) % 3]!) % 114;
              return (
                <Button
                  key={candidate}
                  quiet
                  label={name(candidate)}
                  onPress={() => {
                    if (audio.active) audio.stop();
                    pick(candidate);
                    review(String(index), candidate === index);
                  }}
                />
              );
            })}
            <Button
              quiet
              label={hint ? name(index).slice(0, 3) + '…' : l('Hint', 'تلميح')}
              onPress={() => reveal(true)}
            />
          </>
        ) : (
          <>
            <T>{result}</T>
            <LinkRow
              icon="book-outline"
              title={l('Open in Quran', 'افتح في المصحف')}
              onPress={() => router.push('/surah/' + item.number)}
            />
            <Button
              label={l('Next', 'التالي')}
              onPress={() => {
                choose(next());
                pick(null);
                reveal(false);
              }}
            />
          </>
        )}
      </SectionCard>
      <Note>
        {l(
          'Source · Tanzil Quran metadata. Review intervals increase after correct answers.',
          'المصدر · بيانات تنزيل. تزداد مدة المراجعة بعد الإجابات الصحيحة.',
        )}
      </Note>
    </SubScreen>
  );
}
