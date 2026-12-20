/** Prepares a circle on this device. */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import type { StringKey } from '../../../src/i18n';
import { useT } from '../../../src/store';
import { CIRCLE_TYPE_LABEL, CIRCLE_TYPE_LIST } from '../../../src/wave/circles';
import { WaveField } from '../../../src/wave/field';
import { waveScreen } from '../../../src/wave/screen';
import { circleFormSchema, useWave } from '../../../src/wave/store';
import type { CircleType } from '../../../src/wave/types';
import { Choices, Notice, W, WaveButton, WavePage } from '../../../src/wave/ui';

const ERRORS: Record<string, StringKey> = { short: 'waveCircleErrorShort', long: 'waveCircleErrorLong', characters: 'waveCircleErrorCharacters' };

function NewCircle() {
  const t = useT();
  const { type: wanted } = useLocalSearchParams<{ type?: string }>();
  const [name, setName] = useState('');
  const [type, setType] = useState<CircleType>(CIRCLE_TYPE_LIST.find((k) => k === wanted) ?? 'family-fajr');
  const [intention, setIntention] = useState('');
  const [errors, setErrors] = useState<{ name?: StringKey; intention?: StringKey }>({});
  const [full, setFull] = useState(false);

  const create = () => {
    const parsed = circleFormSchema.safeParse({ name, type, intention });
    if (!parsed.success) {
      const fields = parsed.error.flatten().fieldErrors;
      setErrors({ name: fields.name?.[0] ? ERRORS[fields.name[0]] : undefined, intention: fields.intention?.[0] ? ERRORS[fields.intention[0]] : undefined });
      return;
    }
    const circle = useWave.getState().createCircle(parsed.data);
    if (!circle) return setFull(true);
    router.replace({ pathname: '/wave/circles/[id]', params: { id: circle.id } });
  };

  return (
    <WavePage title={t('waveCircleNew')} lead={t('waveCirclePreviewNote')} fallback="/wave/circles">
      <WaveField
        label={t('waveCircleName')}
        hint={t('waveCircleNameHint')}
        value={name}
        onChangeText={(v) => {
          setName(v);
          setErrors((e) => ({ ...e, name: undefined }));
        }}
        maxLength={60}
        error={errors.name && t(errors.name)}
        returnKeyType="done"
      />
      <View style={{ gap: 8 }}>
        <W as="card">{t('waveCircleType')}</W>
        <Choices label={t('waveCircleType')} value={type} onChange={setType} options={CIRCLE_TYPE_LIST.map((k) => ({ key: k, label: t(CIRCLE_TYPE_LABEL[k]) }))} />
      </View>
      <WaveField
        label={t('waveCircleIntention')}
        hint={t('waveCircleIntentionHint')}
        value={intention}
        onChangeText={(v) => {
          setIntention(v);
          setErrors((e) => ({ ...e, intention: undefined }));
        }}
        maxLength={160}
        multiline
        error={errors.intention && t(errors.intention)}
      />
      {full ? <Notice icon="alert-circle-outline">{t('waveCircleFull')}</Notice> : null}
      <WaveButton label={t('waveCircleCreate')} onPress={create} />
    </WavePage>
  );
}

export default waveScreen(NewCircle, 'lanternCircles');
