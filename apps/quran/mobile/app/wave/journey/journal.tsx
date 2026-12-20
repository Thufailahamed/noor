/** Private writing: reflections and intentions. */
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useT } from '../../../src/store';
import { WaveField } from '../../../src/wave/field';
import { useWhen } from '../../../src/wave/hooks';
import { waveScreen } from '../../../src/wave/screen';
import { JOURNAL_MAX, useWave } from '../../../src/wave/store';
import { wave } from '../../../src/wave/tokens';
import type { JournalKind } from '../../../src/wave/types';
import { Confirm, Empty, Notice, Row, W, WaveButton, WavePage } from '../../../src/wave/ui';

function Journal() {
  const t = useT();
  const when = useWhen();
  const params = useLocalSearchParams<{ kind?: string; write?: string }>();
  const kind: JournalKind = params.kind === 'intention' ? 'intention' : 'reflection';
  const entries = useWave((s) => s.journal).filter((e) => e.kind === kind);
  const [draft, setDraft] = useState<{ id?: string; text: string } | null>(params.write ? { text: '' } : null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const title = t(kind === 'intention' ? 'waveIntentions' : 'waveReflections');
  const save = () => {
    if (draft) useWave.getState().saveEntry({ ...draft, kind });
    setDraft(null);
  };
  return (
    <WavePage title={title} fallback="/wave/journey">
      <Notice icon="lock-closed-outline">{t('waveJournalPrivate')}</Notice>
      {draft ? (
        <View style={{ gap: 10 }}>
          <WaveField
            label={title}
            value={draft.text}
            onChangeText={(text) => setDraft({ ...draft, text })}
            placeholder={t(kind === 'intention' ? 'waveJournalPlaceholderIntention' : 'waveJournalPlaceholderReflection')}
            multiline
            autoFocus
            maxLength={JOURNAL_MAX}
            style={{ minHeight: 160 }}
          />
          <WaveButton label={t('save')} disabled={!draft.text.trim()} onPress={save} />
          <WaveButton kind="quiet" label={t('cancel')} onPress={() => setDraft(null)} />
        </View>
      ) : (
        <WaveButton kind="secondary" icon="create-outline" label={t('waveJournalNew')} onPress={() => setDraft({ text: '' })} />
      )}
      {entries.length
        ? entries.map((e) => (
            <View key={e.id} style={{ gap: 4, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: wave.borderStrong }}>
              <Pressable onPress={() => setDraft({ id: e.id, text: e.text })} accessibilityRole="button" accessibilityHint={t('edit')}>
                <W>{e.text}</W>
              </Pressable>
              <Row style={{ justifyContent: 'space-between' }}>
                <W as="meta" color={wave.muted}>
                  {when(e.createdAt)}
                </W>
                <WaveButton kind="quiet" label={t('waveDelete')} onPress={() => setDeleting(e.id)} style={{ paddingHorizontal: 8 }} />
              </Row>
            </View>
          ))
        : draft
          ? null
          : <Empty title={t('waveJournalEmpty')} />}
      <Confirm
        visible={deleting !== null}
        danger
        title={t('waveJournalDeleteTitle')}
        body={t('waveJournalDeleteBody')}
        confirm={t('waveDelete')}
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) useWave.getState().deleteEntry(deleting);
          if (draft?.id === deleting) setDraft(null);
          setDeleting(null);
        }}
      />
    </WavePage>
  );
}

export default waveScreen(Journal, 'journey');
