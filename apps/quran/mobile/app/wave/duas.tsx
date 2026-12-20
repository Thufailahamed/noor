/** Dua Ripples: send one short wish, or answer one with Ameen. */
import Ionicons from '@expo/vector-icons/Ionicons';
import { spacing } from '@noor/design-system';
import { randomUUID } from 'expo-crypto';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useT } from '../../src/store';
import { DUA_TEMPLATES, duaTemplate, duaWait } from '../../src/wave/duas';
import { useFill, useNumber, useRemote, useWaveDirection } from '../../src/wave/hooks';
import { pulse } from '../../src/wave/lifecycle';
import { REGION_LABEL } from '../../src/wave/regions';
import { waveScreen } from '../../src/wave/screen';
import { remote, type FailureReason } from '../../src/wave/services';
import { wave } from '../../src/wave/tokens';
import type { DuaRipple, DuaTemplateId } from '../../src/wave/types';
import { Notice, RemoteView, Row, SectionTitle, W, WaveButton, WavePage } from '../../src/wave/ui';

/** When this app run sent duas. The server will hold the real limit. */
const sentAt: number[] = [];

function Duas() {
  const t = useT();
  const say = useFill();
  const number = useNumber();
  const { row } = useWaveDirection();
  const [chosen, setChosen] = useState<DuaTemplateId>('accept');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | FailureReason>('idle');
  const incoming = useRemote(['duas'], (o) => remote.duas.incoming(o));
  const closed = incoming.state === 'failed' && incoming.reason === 'unavailable';
  const wait = duaWait(sentAt, Date.now());

  const send = async () => {
    if (duaWait(sentAt, Date.now())) return setState('rate-limited');
    setState('sending');
    const result = await remote.duas.send({ template: chosen, requestId: randomUUID() });
    if (!result.ok) return setState(result.reason);
    sentAt.push(Date.now());
    pulse();
    setState('sent');
  };

  return (
    <WavePage title={t('waveDuas')} lead={t('waveDuaLead')} identity="dhikr" tag={t('wavePreview')}>
      <SectionTitle>{t('waveDuaChoose')}</SectionTitle>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('waveDuaChoose')}>
        {DUA_TEMPLATES.map((d, i) => {
          const selected = d.id === chosen;
          return (
            <Pressable
              key={d.id}
              onPress={() => {
                setChosen(d.id);
                setState('idle');
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={t(d.text)}
              style={({ pressed }) => [styles.option, { flexDirection: row }, i < DUA_TEMPLATES.length - 1 && styles.divided, pressed && { opacity: 0.6 }]}
            >
              <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={20} color={selected ? wave.gold : wave.control} />
              <W style={{ flex: 1 }} color={selected ? wave.text : wave.secondary}>
                {t(d.text)}
              </W>
            </Pressable>
          );
        })}
      </View>
      <W as="support" color={wave.muted}>
        {duaTemplate(chosen)?.kind === 'sourced' ? `${t('waveDuaKindSourced')}: ${duaTemplate(chosen)?.source}` : t('waveDuaKindWish')}
      </W>
      <WaveButton label={t(state === 'sent' ? 'waveDuaSent' : 'waveDuaSend')} onPress={() => void send()} busy={state === 'sending'} disabled={closed || incoming.state === 'loading' || state === 'sent'} />
      <View accessibilityLiveRegion="polite">
        {closed || state === 'unavailable' ? (
          <Notice>{t('waveDuaUnavailable')}</Notice>
        ) : state === 'sent' ? (
          <Notice icon="checkmark-circle-outline">{t('waveDuaSentBody')}</Notice>
        ) : state === 'rate-limited' ? (
          <Notice icon="time-outline">{say('waveDuaLimited', { count: number(Math.max(1, Math.ceil(wait / 60_000))) })}</Notice>
        ) : state === 'offline' ? (
          <Notice icon="cloud-offline-outline">{t('waveOffline')}</Notice>
        ) : state !== 'idle' && state !== 'sending' ? (
          <Notice icon="alert-circle-outline">{t('waveFailed')}</Notice>
        ) : null}
      </View>

      <SectionTitle>{t('waveDuaIncoming')}</SectionTitle>
      <RemoteView value={incoming} unavailable={t('waveDuaIncomingEmpty')} lines={2}>
        {(list) => (list.length ? list.map((d) => <Incoming key={d.id} dua={d} />) : <Notice>{t('waveDuaIncomingEmpty')}</Notice>)}
      </RemoteView>

      <SectionTitle>{t('waveDuaPrivacy')}</SectionTitle>
      <View>
        <Notice icon="chatbox-ellipses-outline">{t('waveDuaPrivacy1')}</Notice>
        <Notice icon="person-outline">{t('waveDuaPrivacy2')}</Notice>
        <Notice icon="eye-off-outline">{t('waveDuaPrivacy3')}</Notice>
      </View>
    </WavePage>
  );
}

/** A dua that arrived: its words, a wide region, and Ameen. Nothing leads back to its sender. */
function Incoming({ dua }: { dua: DuaRipple }) {
  const t = useT();
  const say = useFill();
  const [done, setDone] = useState(dua.acknowledged);
  const template = duaTemplate(dua.template);
  if (!template) return null;
  const ameen = async () => {
    pulse();
    setDone(true);
    if (!(await remote.duas.ameen(dua.id)).ok) setDone(false);
  };
  return (
    <View style={styles.incoming}>
      <W as="section">{t(template.text)}</W>
      <W as="support" color={wave.secondary}>
        {dua.from ? say('waveDuaFrom', { region: t(REGION_LABEL[dua.from]) }) : t('waveDuaFromSomewhere')}
      </W>
      <Row style={{ justifyContent: 'space-between', marginTop: 4 }}>
        <W as="meta" color={wave.muted} style={{ flex: 1 }}>
          {t('waveDuaAmeenHint')}
        </W>
        <WaveButton kind="secondary" label={t(done ? 'waveDuaAmeenDone' : 'waveDuaAmeen')} disabled={done} onPress={() => void ameen()} />
      </Row>
    </View>
  );
}

export default waveScreen(Duas, 'duaRipples');

const styles = StyleSheet.create({
  option: { minHeight: 52, alignItems: 'center', gap: 12, paddingVertical: 10 },
  divided: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: wave.borderStrong },
  incoming: { gap: 6, backgroundColor: wave.surface, borderRadius: 16, padding: spacing.md },
});
