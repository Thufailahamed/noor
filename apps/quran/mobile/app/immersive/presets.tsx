import { immersiveProfile } from '@noor/quran-content';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Text, TextInput, View } from 'react-native';
import { authed } from '../../src/account';
import { useStore } from '../../src/store';
import { useImmersive } from '../../src/immersive/preferences';
import { useThemes } from '../../src/immersive/themes';
import { Poster } from '../../src/immersive/backdrop';
import { Action, PrimaryAction, Control, ImmersivePage, styles } from '../../src/immersive/ui';

export default function ListeningPresets() {
  const look = useImmersive((s) => s.appearance);
  const theme = useThemes().find((item) => item.id === look.theme);
  const presets = useImmersive((state) => state.presets);
  const [name, setName] = useState('');
  const [status, setStatus] = useState('');
  const account = useStore((state) => state.account);
  const sync = async (load: boolean) => {
    if (!account) {
      router.push('/account');
      return;
    }
    setStatus('Connecting…');
    try {
      const { appearance, favorites, presets } = useImmersive.getState();
      const response = await authed(
        load ? 'GET' : 'PUT',
        '/immersive/preferences',
        load ? undefined : immersiveProfile.parse({ appearance, favorites, presets }),
      );
      if (useStore.getState().account?.email !== account.email) return;
      if (!response.ok) throw new Error();
      if (!load) {
        setStatus('Appearance saved to your account.');
        return;
      }
      const { data } = (await response.json()) as { data: unknown };
      if (!data) {
        setStatus('Your account has no saved appearance.');
        return;
      }
      useImmersive.setState(immersiveProfile.parse(data));
      setStatus('Appearance loaded from your account.');
    } catch {
      setStatus('Appearance could not be synced.');
    }
  };
  return (
    <ImmersivePage illustration="headset" title="Listening presets">
      <View style={[styles.panel, { flexDirection: 'row', alignItems: 'center' }]}>
        {theme ? (
          <View style={{ width: 74, height: 92, overflow: 'hidden', borderRadius: 14 }}>
            <Poster theme={theme} />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={styles.actionTitle}>{theme?.name ?? 'Automatic scenery'}</Text>
          <Text style={styles.detail}>
            {Math.round(look.brightness * 100)}% brightness · {look.motion} motion
          </Text>
          <Text style={styles.detail}>
            {look.mode === 'both' ? 'Arabic and translation' : look.mode === 'arabic' ? 'Arabic' : 'Translation'}
          </Text>
        </View>
      </View>
      <TextInput
        style={styles.input}
        accessibilityLabel="Preset name"
        placeholder="Preset name"
        placeholderTextColor={styles.detail.color}
        maxLength={50}
        value={name}
        onChangeText={setName}
      />
      {name.trim() ? (
        <PrimaryAction
          icon="save-outline"
          title="Save current appearance"
          onPress={() => {
            useImmersive.getState().savePreset(name.trim());
            setName('');
          }}
        />
      ) : null}
      {presets.map((preset) => (
        <View key={preset.name} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Action
              icon="color-palette-outline"
              title={preset.name}
              onPress={() => {
                useImmersive.getState().saveAppearance(preset.appearance);
                router.back();
              }}
            />
          </View>
          <Control
            label={`Remove ${preset.name}`}
            icon="trash-outline"
            onPress={() => useImmersive.getState().removePreset(preset.name)}
          />
        </View>
      ))}
      <Text style={styles.section}>Account sync</Text>
      <Action icon="cloud-upload-outline" title="Save appearance to account" onPress={() => void sync(false)} />
      <Action
        icon="cloud-download-outline"
        title="Load appearance from account"
        onPress={() => {
          if (!account) {
            router.push('/account');
            return;
          }
          Alert.alert('Load saved appearance?', 'This replaces the local appearance, favorites, and presets.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Load', onPress: () => void sync(true) },
          ]);
        }}
      />
      {status ? (
        <Text accessibilityLiveRegion="polite" style={styles.detail}>
          {status}
        </Text>
      ) : null}
    </ImmersivePage>
  );
}
