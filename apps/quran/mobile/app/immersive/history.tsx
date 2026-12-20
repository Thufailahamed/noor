import { router } from 'expo-router';
import { Alert, Text, Pressable } from 'react-native';
import { useImmersive } from '../../src/immersive/preferences';
import { Action, ImmersivePage, styles } from '../../src/immersive/ui';
import { useQuran } from '../../src/quran';

export default function ListeningHistory() {
  const history = useImmersive((state) => state.history);
  const data = useQuran().data;
  return (
    <ImmersivePage illustration="time" title="Listening history">
      {history.length ? <Text style={styles.section}>Recently played</Text> : null}
      {history.map((position) => (
        <Action
          key={`${position.reciter}:${position.surah}`}
          icon="headset-outline"
          trailing="play"
          title={data?.surahs[position.surah - 1]?.nameSimple ?? String(position.surah)}
          detail={`Surah ${position.surah} · Ayah ${position.ayah} · ${new Date(position.at).toLocaleDateString()}`}
          onPress={() =>
            router.push({
              pathname: '/immersive/player',
              params: { surah: position.surah, ayah: position.ayah, resume: '1' },
            })
          }
        />
      ))}
      {history.length ? (
        <Pressable
          accessibilityRole="button"
          style={{ alignSelf: 'center', padding: 14 }}
          onPress={() =>
            Alert.alert(
              'Clear listening history?',
              'This removes the Immersive listening positions saved on this device.',
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Clear history', style: 'destructive', onPress: useImmersive.getState().clearHistory },
              ],
            )
          }
        >
          <Text style={[styles.detail, { color: '#954B35' }]}>Clear listening history</Text>
        </Pressable>
      ) : (
        <Text style={styles.detail}>Your listening history will appear here.</Text>
      )}
    </ImmersivePage>
  );
}
