import { useEvent } from 'expo';
import { VideoView, useVideoPlayer } from 'expo-video';
import { StyleSheet } from 'react-native';

export default function SilentLoop({ uri }: { uri: string | number }) {
  const player = useVideoPlayer(typeof uri === 'number' ? uri : { uri, useCaching: uri.startsWith('https:') }, (instance) => {
    instance.muted = true;
    instance.volume = 0;
    instance.audioMixingMode = 'mixWithOthers';
    instance.loop = true;
    instance.keepScreenOnWhilePlaying = false;
    instance.play();
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  if (status === 'error') return null;
  return <VideoView player={player} nativeControls={false} contentFit="cover" surfaceType="textureView"
    pointerEvents="none" style={[StyleSheet.absoluteFill, status !== 'readyToPlay' && { opacity: 0 }]} />;
}

