import { TANZIL } from '@noor/quran-content';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Switch, View } from 'react-native';
import { deleteRecitations, downloadRecitation, recitationKey } from '../audio';
import { Stepper } from '../kit';
import { RATES, SLEEP_MINUTES, useRecitationEngine } from '../recitation';
import { Segmented } from '../reader-ui';
import { SIZE_LIMITS, useStore, useT } from '../store';
import { T } from '../ui';
import { useImmersive } from './preferences';
import { TransferCancelled, useTransfers } from './download-jobs';
import { TransferControls } from './transfer-controls';
import { Action } from './ui';

export function PlayerOptions({
  surah,
  ayah,
  ayahCount,
  timed,
  onNavigate,
  hide,
}: {
  surah: number;
  ayah: number;
  ayahCount: number;
  timed: boolean;
  onNavigate: () => void;
  hide: () => void;
}) {
  const [tab, setTab] = useState<'play' | 'look' | 'text'>('play');
  const engine = useRecitationEngine();
  const t = useT();
  const reciter = useStore((s) => s.reciter);
  const reader = useStore((s) => s.reader);
  const dataSaver = useStore((s) => s.immersiveDataSaver);
  const appearance = useImmersive((s) => s.appearance);
  const save = useImmersive((s) => s.saveAppearance);
  const key = reciter ? recitationKey(reciter.id, surah) : '';
  const saved = useStore((s) => Boolean(s.recitations[key]));
  const transfer = useTransfers((state) => state.transfers[`audio:${key}`]);
  const [download, setDownload] = useState<'idle' | 'working' | 'failed'>('idle');
  const downloadCurrent = async () => {
    if (!reciter || download === 'working') return;
    if (saved) {
      deleteRecitations([key]);
      return;
    }
    setDownload('working');
    try {
      await downloadRecitation(reciter, surah);
      setDownload('idle');
    } catch (error) {
      setDownload(error instanceof TransferCancelled ? 'idle' : 'failed');
    }
  };
  const navigate = (path: '/reciters' | '/translations' | '/immersive/themes' | '/immersive/presets') => {
    onNavigate();
    router.push(path);
  };
  return (
    <View style={{ gap: 13 }}>
      <Segmented
        options={[
          { key: 'play', label: 'Playback' },
          { key: 'look', label: 'Scenery' },
          { key: 'text', label: 'Verse' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'play' ? (
        <>
          <Action
            icon="mic-outline"
            title={t('reciters')}
            detail={reciter?.name}
            onPress={() => navigate('/reciters')}
          />
          <Action
            icon="speedometer-outline"
            title={`${t('speed')} · ${engine.rate}×`}
            detail={RATES.map((rate) => `${rate}×`).join('  ·  ')}
            onPress={engine.cycleRate}
          />
          <Action
            icon="play-forward-outline"
            title="Auto-play next Surah"
            detail={engine.continuous ? 'On' : 'Off'}
            onPress={engine.toggleContinuous}
          />
          {timed ? (
            <Action
              icon="repeat-outline"
              title={engine.loop ? 'Turn off repeat' : 'Repeat current ayah'}
              onPress={() => {
                if (engine.loop) engine.setLoopState(null);
                else void engine.play(surah, ayah, true);
              }}
            />
          ) : null}
          <Action
            icon="repeat-outline"
            title={engine.loop?.to === ayahCount ? 'Surah repeat is on' : 'Repeat Surah'}
            onPress={() => {
              if (timed) void engine.play(surah, 1, false, { from: 1, to: ayahCount, times: 0 });
              else engine.playQueue([{ surah, from: 1 }], { repeat: true });
            }}
          />
          {engine.queue ? (
            <Action
              icon="repeat-outline"
              title={engine.queue.repeat ? 'Turn off queue repeat' : 'Repeat queue'}
              onPress={() => engine.setQueueRepeat(!engine.queue?.repeat)}
            />
          ) : null}
          {transfer ? (
            <TransferControls id={`audio:${key}`} transfer={transfer} />
          ) : reciter ? (
            <Action
              icon={saved ? 'checkmark-circle-outline' : 'download-outline'}
              title={download === 'working' ? t('downloading') : saved ? t('deleteDownload') : t('downloadSurah')}
              detail={download === 'failed' ? t('audioFailed') : undefined}
              onPress={() => void downloadCurrent()}
            />
          ) : null}
          <T variant="label">{t('sleepTimer')}</T>
          <Segmented
            options={[
              { key: 'off', label: 'Off' },
              { key: 'surah', label: 'End of Surah' },
            ]}
            value={engine.sleepTimer === null ? 'off' : String(engine.sleepTimer)}
            onChange={(choice) => engine.setSleepTimer(choice === 'off' ? null : 'surah')}
          />
          <Segmented
            options={SLEEP_MINUTES.map((minutes) => ({ key: String(minutes), label: String(minutes) }))}
            value={String(engine.sleepTimer)}
            onChange={(minutes) => {
              const option = SLEEP_MINUTES.find((item) => item === Number(minutes));
              if (option) engine.setSleepTimer(option);
            }}
          />
        </>
      ) : tab === 'look' ? (
        <>
          <Action icon="images-outline" title="Visual themes" onPress={() => navigate('/immersive/themes')} />
          <Action
            icon="color-palette-outline"
            title="Listening presets"
            onPress={() => navigate('/immersive/presets')}
          />
          <T>Brightness</T>
          <Stepper
            label="Brightness"
            min={20}
            max={100}
            step={10}
            value={Math.round(appearance.brightness * 100)}
            format={(value) => `${value}%`}
            onChange={(value) => save({ brightness: value / 100 })}
          />
          <T>Background dimming</T>
          <Stepper
            label="Background dimming"
            min={22}
            max={82}
            step={10}
            value={Math.round(appearance.dimming * 100)}
            format={(value) => `${value}%`}
            onChange={(value) => save({ dimming: value / 100 })}
          />
          <T>Motion</T>
          <Segmented
            options={[
              { key: 'still', label: 'Still' },
              { key: 'slow', label: 'Slow' },
              { key: 'normal', label: 'Normal' },
            ]}
            value={appearance.motion}
            onChange={(motion) => save({ motion })}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <T>Data saver for themes</T>
            <Switch
              accessibilityLabel="Data saver for themes"
              value={dataSaver}
              onValueChange={(immersiveDataSaver) => useStore.getState().update({ immersiveDataSaver })}
            />
          </View>
        </>
      ) : (
        <>
          <T>Verse display</T>
          <Segmented
            options={[
              { key: 'both', label: 'Both' },
              { key: 'arabic', label: 'Arabic' },
              { key: 'translation', label: 'Translation' },
            ]}
            value={appearance.mode}
            onChange={(mode) => save({ mode })}
          />
          <Segmented
            options={[
              { key: 'center', label: 'Centered' },
              { key: 'right', label: 'Right aligned' },
            ]}
            value={appearance.align}
            onChange={(align) => save({ align })}
          />
          <Segmented
            options={[
              { key: 'warm', label: 'Warm white' },
              { key: 'white', label: 'White' },
            ]}
            value={appearance.text}
            onChange={(text) => save({ text })}
          />
          <T>Arabic typeface</T>
          <Segmented
            options={[
              { key: 'amiri', label: 'Amiri Quran' },
              { key: 'naskh', label: 'Noto Naskh' },
            ]}
            value={appearance.font ?? 'amiri'}
            onChange={(font) => save({ font })}
          />
          <T>Arabic text size</T>
          <Stepper
            label="Arabic text size"
            min={SIZE_LIMITS.arabicSize[0]}
            max={SIZE_LIMITS.arabicSize[1]}
            value={reader.arabicSize}
            onChange={(arabicSize) => useStore.getState().setReader({ arabicSize })}
          />
          <T>Translation text size</T>
          <Stepper
            label="Translation text size"
            min={SIZE_LIMITS.translationSize[0]}
            max={SIZE_LIMITS.translationSize[1]}
            value={reader.translationSize}
            onChange={(translationSize) => useStore.getState().setReader({ translationSize })}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <T>Transliteration</T>
            <Switch
              accessibilityLabel="Transliteration"
              value={reader.showTransliteration}
              onValueChange={(showTransliteration) => useStore.getState().setReader({ showTransliteration })}
            />
          </View>
          <Action icon="language-outline" title={t('translations')} onPress={() => navigate('/translations')} />
        </>
      )}
      <Action
        icon="film-outline"
        title="Create a Studio clip"
        onPress={() => {
          onNavigate();
          router.push({ pathname: '/immersive/studio', params: { surah, ayah } });
        }}
      />
      <Action icon="eye-off-outline" title="Hide controls" onPress={hide} />
      <Action
        icon="information-circle-outline"
        title={TANZIL.attribution}
        detail={`${TANZIL.textVersion} · CC BY 3.0`}
        onPress={() => void Linking.openURL(TANZIL.url).catch(() => undefined)}
      />
    </View>
  );
}
