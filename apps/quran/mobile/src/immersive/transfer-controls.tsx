import { Text, View } from 'react-native';
import { controlTransfer, type TransferState } from './download-jobs';
import { Control, styles } from './ui';

export function TransferControls({ id, transfer }: { id: string; transfer: TransferState }) {
  const paused = transfer.status === 'paused';
  const completed = transfer.total > 0 ? ` · ${Math.min(100, Math.floor(100 * transfer.written / transfer.total))}%` : '';
  return (
    <View style={{ flexDirection: 'row', gap: 7, alignItems: 'center', minHeight: 54 }}>
      <View style={{ flex: 1 }}>
        <Text style={styles.actionTitle}>{transfer.label}</Text>
        <Text style={styles.detail} accessibilityLiveRegion="polite">{paused ? 'Paused' : 'Downloading'}{completed}</Text>
      </View>
      <Control icon={paused ? 'play-outline' : 'pause-outline'} label={paused ? 'Resume download' : 'Pause download'}
        onPress={() => controlTransfer(id, paused ? 'resume' : 'pause')} />
      <Control icon="close-outline" label="Cancel download" onPress={() => controlTransfer(id, 'cancel')} />
    </View>
  );
}
