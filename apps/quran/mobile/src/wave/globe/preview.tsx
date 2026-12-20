/**
 * The Phase 1 globe: a short pre-rendered turn of the Earth, played by the video decoder the app already has.
 * It is a preview of the Living Globe, not its renderer: the light is fixed and it draws no live data.
 */
import { useEvent } from 'expo';
import { VideoView, useVideoPlayer } from 'expo-video';
import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import { dragTime, type GlobeHandle, type GlobeRendererProps } from './contract';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro resolves bundled media through require.
const CLIP = require('../../../assets/wave/earth-turn.mp4') as number;
/** Half speed: one turn in a minute and a half. */
const SPEED = 0.5;
const SEEK_EVERY_MS = 60;

export default function PreviewGlobe({ ref, size, rotating, active, onReady, onFail }: GlobeRendererProps & { ref?: Ref<GlobeHandle> }) {
  const player = useVideoPlayer(CLIP, (p) => {
    p.muted = true;
    p.volume = 0;
    p.audioMixingMode = 'mixWithOthers';
    p.loop = true;
    p.keepScreenOnWhilePlaying = false;
    p.playbackRate = SPEED;
    p.seekTolerance = { toleranceBefore: 0.1, toleranceAfter: 0.1 };
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  const playing = rotating && active;
  const wanted = useRef(playing);
  wanted.current = playing;

  useEffect(() => {
    if (playing) player.play();
    else player.pause();
  }, [player, playing]);
  useEffect(() => {
    if (status === 'readyToPlay') onReady?.();
    if (status === 'error') onFail?.();
  }, [status, onReady, onFail]);
  useImperativeHandle(ref, () => ({
    recenter: () => {
      player.currentTime = 0;
    },
    suspend: () => player.pause(),
    resume: () => {
      if (wanted.current) player.play();
    },
  }), [player]);

  const pan = useMemo(() => {
    let from = 0;
    let last = 0;
    const release = () => {
      if (wanted.current) player.play();
    };
    return PanResponder.create({
      // Only sideways drags: up and down belong to the page.
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        player.pause();
        from = player.currentTime;
      },
      onPanResponderMove: (_, g) => {
        const now = Date.now();
        if (now - last < SEEK_EVERY_MS) return;
        last = now;
        player.currentTime = dragTime(from, g.dx, size);
      },
      onPanResponderRelease: release,
      onPanResponderTerminate: release,
    });
  }, [player, size]);

  return (
    <View style={StyleSheet.absoluteFill} {...pan.panHandlers}>
      <VideoView
        player={player}
        nativeControls={false}
        contentFit="cover"
        surfaceType="textureView"
        allowsVideoFrameAnalysis={false}
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, status !== 'readyToPlay' && { opacity: 0 }]}
      />
    </View>
  );
}
