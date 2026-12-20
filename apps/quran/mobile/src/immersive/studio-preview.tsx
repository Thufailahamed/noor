import { VideoView, useVideoPlayer } from 'expo-video';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';

export default function StudioPreview({ uri, aspect }: { uri: string; aspect: number }) {
  const player = useVideoPlayer(uri, (video) => { video.audioMixingMode = 'doNotMix'; });
  useFocusEffect(useCallback(() => () => player.pause(), [player]));
  return (
    <View style={{ aspectRatio: aspect, width: '100%', backgroundColor: '#000', borderRadius: 14, overflow: 'hidden' }}>
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls surfaceType="textureView" />
    </View>
  );
}
