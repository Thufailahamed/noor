import { AYAH_COUNTS, parseReference } from '@noor/quran-content';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { track } from '../../src/analytics/service';
import { loadSurahAudio, recitationKey } from '../../src/audio';
import { TransferCancelled } from '../../src/immersive/download-jobs';
import { usePublishedTopics } from '../../src/immersive/discovery';
import { useImmersive } from '../../src/immersive/preferences';
import { fitJourney, queueIdentity, validPassage, type Passage } from '../../src/immersive/session';
import { Action, PrimaryAction, PassageChoices, Control, ImmersivePage, styles } from '../../src/immersive/ui';
import { Segmented } from '../../src/reader-ui';
import { useRecitationEngine } from '../../src/recitation';
import { useStore } from '../../src/store';

const limits = ['5', '10', '15', '30', '60', 'Custom'] as const;

function readPassage(value: string): Passage | null {
  const match = /^\s*(\d{1,3})(?::(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?)?\s*$/.exec(value);
  if (!match) return null;
  const surah = Number(match[1]);
  const first = match[2] ? parseReference(`${match[1]}:${match[2]}`) : null;
  if (match[2] && !first) return null;
  const passage = { surah, from: first?.ayah ?? 1, to: match[3] ? Number(match[3]) : first?.ayah };
  return validPassage(passage) ? passage : null;
}

export default function ListeningJourneys() {
  const params = useLocalSearchParams<{ topic?: string }>();
  const [selected, select] = useState(params.topic ?? '');
  const [loadedJourney, setLoadedJourney] = useState<string | null>(null);
  const [items, setItems] = useState<Passage[]>([]);
  const [entry, setEntry] = useState('');
  const [name, setName] = useState('');
  const [duration, setDuration] = useState<string>('');
  const [custom, setCustom] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const savedJourneys = useImmersive((state) => state.journeys);
  const position = useImmersive((state) => (loadedJourney ? state.journeyPositions[loadedJourney] : undefined));
  const topics = usePublishedTopics();
  const engine = useRecitationEngine();
  const topic = topics.data?.find((item) => item.id === selected);
  const queue = selected ? (topic?.passages ?? []) : items;
  const minutes = duration ? Number(duration === 'Custom' ? custom : duration) : null;

  const add = () => {
    const passage = readPassage(entry);
    if (!passage) {
      setError('Enter a Surah number or an ayah range such as 1:1–7.');
      return;
    }
    if (items.length >= 50) {
      setError('A journey can contain up to 50 passages.');
      return;
    }
    select('');
    setLoadedJourney(null);
    setItems([...items, passage]);
    setEntry('');
    setError('');
  };

  const start = async (resume = false) => {
    const reciter = useStore.getState().reciter;
    if (!reciter) {
      router.push('/reciters');
      return;
    }
    if (!queue.length || busy) return;
    if (
      minutes !== null &&
      (!Number.isFinite(minutes) || minutes < 1 || minutes > 240 || !Number.isInteger(minutes))
    ) {
      setError('Enter a whole number of minutes between 1 and 240.');
      return;
    }
    let planned = queue;
    if (minutes !== null) {
      setBusy(true);
      setError('');
      try {
        const audio = new Map<number, Awaited<ReturnType<typeof loadSurahAudio>>>();
        const lengths: number[] = [];
        const rate = useStore.getState().rate;
        let elapsed = 0;
        for (const passage of queue) {
          const file = audio.get(passage.surah) ?? (await loadSurahAudio(reciter.id, passage.surah));
          audio.set(passage.surah, file);
          const from = passage.from === 1 ? 0 : file.timings?.[passage.from - 1]?.[0];
          const to = file.timings?.[(passage.to ?? AYAH_COUNTS[passage.surah - 1]!) - 1]?.[1];
          if (from === undefined || to === undefined || to <= from) throw new Error();
          const seconds = (to - from) / (1000 * rate);
          lengths.push(seconds);
          elapsed += seconds;
          if (elapsed >= minutes * 60) break;
        }
        planned = fitJourney(queue, lengths, minutes * 60);
      } catch {
        setError(
          'Verified timings are needed to estimate this session. Choose Full queue or try a different reciter.',
        );
        return;
      } finally {
        setBusy(false);
      }
    }
    if (useStore.getState().reciter?.id !== reciter.id) return;
    engine.setSleepTimer(null);
    const checkpoint = resume && position?.identity === queueIdentity(planned) ? position : undefined;
    engine.playQueue(planned, {
      journeyName: loadedJourney ?? undefined,
      startIndex: checkpoint?.index,
      seconds: checkpoint?.reciter === reciter.id ? checkpoint?.seconds : undefined,
    });
    track('immersive_journey_started', { reviewed: Boolean(selected) });
    router.push('/immersive/player');
  };

  const offline = async () => {
    const reciter = useStore.getState().reciter;
    if (!reciter || busy || !queue.length) return;
    setBusy(true);
    setError('');
    try {
      const { downloadRecitation } = await import('../../src/audio');
      for (const chapter of new Set(queue.map((item) => item.surah))) {
        if (!useStore.getState().recitations[recitationKey(reciter.id, chapter)])
          await downloadRecitation(reciter, chapter);
      }
    } catch (cause) {
      setError(
        cause instanceof TransferCancelled
          ? 'Download cancelled. Completed Surahs are kept.'
          : 'A Surah could not be downloaded. Completed downloads are kept.',
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <ImmersivePage illustration="trail-sign" title="Listening journeys">
      {topics.data?.length ? <Text style={styles.section}>Reviewed journeys</Text> : null}
      {topics.data?.map((item) => (
        <Action
          key={item.id}
          icon="trail-sign-outline"
          title={item.title}
          trailing={selected === item.id ? 'checkmark' : 'chevron-forward'}
          onPress={() => {
            setLoadedJourney(null);
            select(item.id);
            setName(item.title);
          }}
        />
      ))}
      <Text style={styles.section}>Build a journey</Text>
      <TextInput
        style={styles.input}
        placeholder="Surah number or range, e.g. 1:1–7"
        placeholderTextColor={styles.detail.color}
        accessibilityLabel="Surah or ayah range"
        value={entry}
        onChangeText={setEntry}
        onSubmitEditing={add}
        maxLength={25}
      />
      <PrimaryAction icon="add-circle-outline" title="Add passage" onPress={add} />
      {!queue.length && !entry ? (
        <>
          <Text style={styles.section}>Try a passage</Text>
          <PassageChoices ranges onPick={setEntry} />
        </>
      ) : null}
      {queue.map((item, index) => (
        <View
          key={index}
          style={{
            ...styles.panel,
            flexDirection: 'row',
            gap: 10,
            alignItems: 'center',
            justifyContent: 'space-between',
            minHeight: 47,
          }}
        >
          <Text style={styles.actionTitle}>
            {item.to ? `${item.surah}:${item.from}–${item.to}` : `Surah ${item.surah}`}
          </Text>
          {!selected ? (
            <Control
              icon="remove-circle-outline"
              label={`Remove passage ${index + 1}`}
              onPress={() => {
                setLoadedJourney(null);
                setItems(items.filter((_, i) => i !== index));
              }}
            />
          ) : null}
        </View>
      ))}
      {queue.length ? (
        <>
          <Text style={styles.section}>Session length</Text>
          <Segmented
            options={[
              { key: '', label: 'Full queue' },
              ...limits.slice(0, 3).map((value) => ({ key: value, label: `${value}m` })),
            ]}
            value={duration}
            onChange={setDuration}
          />
          <Segmented
            options={limits
              .slice(3)
              .map((value) => ({ key: value, label: value === 'Custom' ? value : `${value}m` }))}
            value={duration}
            onChange={setDuration}
          />
          {duration === 'Custom' ? (
            <TextInput
              style={styles.input}
              keyboardType="number-pad"
              value={custom}
              onChangeText={setCustom}
              maxLength={3}
              placeholder="Minutes"
              accessibilityLabel="Custom session length in minutes"
              placeholderTextColor={styles.detail.color}
            />
          ) : null}
          {duration ? (
            <Text style={styles.detail}>Times are estimates. Each selected passage plays through to its end.</Text>
          ) : null}
          <PrimaryAction
            icon="play-circle-outline"
            title={busy ? 'Preparing journey…' : 'Play journey'}
            onPress={() => void start()}
          />
          {position && !busy ? (
            <Action icon="play-forward-outline" title="Resume saved journey" onPress={() => void start(true)} />
          ) : null}
          <Action
            icon="download-outline"
            title="Download recitation for this journey"
            onPress={() => void offline()}
          />
          {busy ? (
            <Action
              icon="cloud-download-outline"
              title="Manage active downloads"
              onPress={() => router.push('/immersive/downloads')}
            />
          ) : null}
          <TextInput
            style={styles.input}
            placeholder="Journey name"
            placeholderTextColor={styles.detail.color}
            value={name}
            onChangeText={setName}
            maxLength={60}
            accessibilityLabel="Journey name"
          />
          {name.trim() ? (
            <Action
              icon="save-outline"
              title="Save journey"
              onPress={() => {
                if (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > 240)) {
                  setError('Enter a valid session length.');
                  return;
                }
                useImmersive.getState().saveJourney({ name: name.trim(), items: queue, minutes });
                setLoadedJourney(name.trim());
                setError('');
              }}
            />
          ) : null}
        </>
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={styles.detail}>
          {error}
        </Text>
      ) : null}
      {savedJourneys.length ? <Text style={styles.section}>Saved journeys</Text> : null}
      {savedJourneys.map((journey) => (
        <View key={journey.name} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Action
              icon="list-outline"
              title={journey.name}
              detail={`${journey.items.length} passages`}
              onPress={() => {
                select('');
                setName(journey.name);
                setLoadedJourney(journey.name);
                setItems(journey.items);
                const limit = String(journey.minutes ?? '');
                setDuration(!limit || limits.some((value) => value === limit) ? limit : 'Custom');
                setCustom(limit);
              }}
            />
          </View>
          <Control
            icon="trash-outline"
            label={`Remove ${journey.name}`}
            onPress={() => useImmersive.getState().removeJourney(journey.name)}
          />
        </View>
      ))}
    </ImmersivePage>
  );
}
