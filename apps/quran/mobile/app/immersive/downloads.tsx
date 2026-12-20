import { router } from 'expo-router';
import { Alert, Switch, Text, View } from 'react-native';
import { deleteRecitations } from '../../src/audio';
import { immersiveStorageUsed, useTransfers } from '../../src/immersive/download-jobs';
import { useImmersive } from '../../src/immersive/preferences';
import { TransferControls } from '../../src/immersive/transfer-controls';
import { Stepper } from '../../src/kit';
import { Action, Control, ImmersivePage, styles } from '../../src/immersive/ui';
import { useQuran } from '../../src/quran';
import { useStore } from '../../src/store';

export default function OfflineListening() {
  const recitations = useStore((state) => state.recitations);
  const data = useQuran().data;
  const transfers = useTransfers((state) => state.transfers);
  const wifiOnly = useImmersive((state) => state.wifiOnly);
  const storageLimit = useImmersive((state) => state.storageLimitMb);
  const downloadedThemes = useImmersive((state) => state.downloadedThemes);
  const options = useImmersive((state) => state.setDownloadOptions);
  const used = immersiveStorageUsed() / 1024 / 1024;
  return (
    <ImmersivePage illustration="cloud-download" title="Offline downloads">
      <View style={styles.panel}>
        <Text style={styles.actionTitle}>Device storage</Text>
        <View style={{ height: 9, borderRadius: 6, backgroundColor: '#EEE3CA' }}>
          <View
            style={{
              height: 9,
              borderRadius: 6,
              backgroundColor: '#257564',
              width: `${Math.min(100, (used / storageLimit) * 100)}%`,
            }}
          />
        </View>
        {Object.entries(transfers).map(([id, transfer]) => (
          <TransferControls key={id} id={id} transfer={transfer} />
        ))}
        <Text style={styles.detail}>
          {Math.round(used)} of {storageLimit} MB used · {downloadedThemes.length} themes saved
        </Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={styles.actionTitle}>Wi-Fi-only downloads</Text>
          <Switch
            value={wifiOnly}
            accessibilityLabel="Wi-Fi-only downloads"
            onValueChange={(wifiOnly) => options({ wifiOnly })}
          />
        </View>
        <Text style={styles.detail}>Offline storage limit</Text>
        <Stepper
          label="Offline storage limit"
          min={256}
          max={4096}
          step={256}
          value={storageLimit}
          format={(value) => `${value} MB`}
          onChange={(storageLimitMb) => options({ storageLimitMb })}
        />
      </View>
      <Text style={styles.section}>Offline library</Text>
      <Text style={styles.detail}>Download a Surah from the player settings to play it offline.</Text>
      {Object.entries(recitations).map(([key, item]) => {
        const surah = Number(key.split(':')[1]);
        const name = data?.surahs[surah - 1]?.nameSimple ?? String(surah);
        return (
          <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Action
                icon="musical-note-outline"
                title={name}
                detail={item.reciter.name}
                onPress={() => {
                  useStore.getState().update({ reciter: item.reciter });
                  router.push({ pathname: '/immersive/player', params: { surah } });
                }}
              />
            </View>
            <Control
              icon="trash-outline"
              label={`Delete ${name} download`}
              onPress={() =>
                Alert.alert('Delete this download?', name, [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Delete', style: 'destructive', onPress: () => deleteRecitations([key]) },
                ])
              }
            />
          </View>
        );
      })}
      <Action icon="language-outline" title="Offline translations" onPress={() => router.push('/translations')} />
      <Action
        icon="images-outline"
        title="Offline visual themes"
        detail="Bundled themes work offline"
        onPress={() => router.push('/immersive/themes')}
      />
    </ImmersivePage>
  );
}
