import { useFeatures } from './features';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef, type ComponentType, type Ref } from 'react';
import { AppState, Dimensions, Pressable, Image, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { fonts, radius } from '../design';
import { useRecitationEngine } from '../recitation';
import { useStore } from '../store';
import { dayPhase, type CompanionProfile, type Mood } from './model';
import { Fallback } from './fallback';
import { voice } from './voice';
import { say } from './dialogue';

type RefView = { injectJavaScript(script: string): void };
/* eslint-disable @typescript-eslint/no-require-imports */
const { WebView } = require('@expo/dom-webview') as {
  WebView: ComponentType<{
    ref: Ref<RefView>;
    style: { flex: number };
    source: { uri: string };
    injectedJavaScript: string;
    scrollEnabled: boolean;
    bounces: boolean;
    onMessage: (e: { nativeEvent: { data: string } }) => void;
    onContentProcessDidTerminate: () => void;
    onRenderProcessGone: () => void;
  }>;
};
// Only the bundled stage receives code. No remote page, Expo bridge, user text or arbitrary actions.
const shell = {
  uri:
    'data:text/html;charset=utf-8,' +
    encodeURIComponent(
      '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no"><body></body>',
    ),
};
let cached: string | undefined;
async function loadStage() {
  if (cached) return cached;
  const asset = await Asset.fromModule(require('../../assets/lulu/stage.txt')).downloadAsync();
  cached = await new File(asset.localUri!).text();
  return cached;
}
const reactions: Record<string, [string, string]> = {
  journal: ['Would you like to write a reflection?', 'هل تود كتابة تأمل؟'],
  flowers: ['Which flower caught your eye?', 'أي زهرة لفتت نظرك؟'],
  lantern: ['A little glow for our garden.', 'نور صغير لحديقتنا.'],
  relaxing: ['That feels lovely.', 'ما ألطف هذه اللمسة.'],
  celebrating: ['One more little hop!', 'قفزة صغيرة أخرى!'],
  stretching: ['A good stretch feels so nice.', 'ما أجمل التمدد.'],
  walking: ['Shall we explore together?', 'هل نستكشف معًا؟'],
  running: ['Right behind you!', 'أنا خلفك!'],
};
type Props = {
  profile: CompanionProfile;
  line: string;
  mood?: Mood;
  onTap?: () => void;
  height?: number;
  preview?: boolean;
  quiet?: boolean;
};
export function Scene(props: Props) {
  const { profile, height = 320, quiet } = props;
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(AppState.currentState === 'active');
  const features = useFeatures();
  const system = useReducedMotion();
  const { playing } = useRecitationEngine();
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setVisible(s === 'active'));
    return () => sub.remove();
  }, []);
  if (profile.species === 'off') return null;
  if (!focused || !visible) return <View style={{ height }} />;
  const still = !!(system || profile.still || playing || quiet);
  if (!features.stage || profile.species === 'light' || profile.quality === 'flat')
    return <Fallback {...props} profile={{ ...profile, still }} line={playing || quiet ? '' : props.line} />;
  return <Stage {...props} height={height} still={still} quiet={playing || quiet} />;
}
function Stage({
  profile,
  line,
  mood = 'idle',
  preview = false,
  height,
  still,
  quiet,
  onTap,
}: Props & { still: boolean; height: number }) {
  const bounds = useRef<ComponentRef<typeof View>>(null);
  const [power, setPower] = useState(false);
  const [fps, report] = useState(0);
  const view = useRef<RefView>(null);
  const [script, setScript] = useState(cached);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState('');
  const [hour, setHour] = useState(new Date().getHours());
  const taps = useRef(0);
  const [journal, offer] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const language = useStore((s) => s.language);
  useEffect(() => {
    let active = true;
    loadStage()
      .then((s) => {
        if (active) setScript(s);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    const tick = setInterval(() => setHour(new Date().getHours()), 60000);
    return () => {
      active = false;
      clearTimeout(timer.current);
      clearInterval(tick);
    };
  }, []);
  useEffect(() => {
    if (ready) return;
    const timeout = setTimeout(() => setFailed(true), 12000);
    return () => clearTimeout(timeout);
  }, [ready]);
  useEffect(() => {
    if (!ready || failed) return;
    let visible = true,
      active = true;
    const check = () =>
      bounds.current?.measureInWindow((_x, y, _w, h) => {
        const now = y + h > 0 && y < Dimensions.get('window').height;
        if (active && now !== visible) {
          visible = now;
          view.current?.injectJavaScript('window.configure({paused:' + !now + '});true;');
        }
      });
    const id = setInterval(check, 850);
    void voice
      ?.lowPower?.()
      .then((v) => {
        if (active) setPower(v);
      })
      .catch(() => {});
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [ready, failed]);
  const phase = profile.phase && profile.phase !== 'auto' ? profile.phase : dayPhase(hour);
  const config = JSON.stringify({
    color: profile.color,
    accessory: profile.accessory,
    phase,
    still,
    preview,
    stats: !!profile.stats && preview,
    journal: !!profile.journal,
    low: power || profile.quality === 'low',
    particles: profile.particles !== false,
    environment: profile.festival ? 'festival' : profile.environment,
    voice: ['listening', 'thinking', 'talking'].includes(mood) ? mood : null,
  });
  useEffect(() => {
    if (ready) view.current?.injectJavaScript('window.configure(' + config + ');true;');
  }, [ready, config]);
  useEffect(() => {
    if (!ready) return;
    if (mood !== 'idle') view.current?.injectJavaScript('window.react(' + JSON.stringify(mood) + ');true;');
    const sub = voice?.addListener('voice', (e) => {
      if (e.state === 'word') view.current?.injectJavaScript('window.word(' + JSON.stringify(e.value) + ');true;');
    });
    return () => sub?.remove();
  }, [ready, mood]);
  function receive(event: string) {
    if (/^fps:[0-9]{1,3}$/.test(event)) {
      report(Number(event.slice(4)));
      return;
    }
    if (event === 'ready') {
      setReady(true);
      return;
    }
    if (event === 'failed') {
      setFailed(true);
      return;
    }
    if (quiet || (!Object.hasOwn(reactions, event) && event !== 'curious')) return;
    offer(event === 'journal');
    void voice?.touch();
    const lines = [
      say('tap', profile.personality, language),
      language === 'ar' ? 'أهلاً بك مجددًا!' : 'It’s good to see you again.',
      language === 'ar' ? 'هل نأخذ لحظة هادئة؟' : 'Shall we take a quiet moment?',
    ];
    setMessage(reactions[event]?.[language === 'ar' ? 1 : 0] ?? lines[taps.current++ % lines.length]!);
    clearTimeout(timer.current);
    timer.current = setTimeout(
      () => {
        setMessage('');
        offer(false);
      },
      event === 'journal' ? 7000 : 2700,
    );
    onTap?.();
  }
  if (failed)
    return (
      <Fallback profile={{ ...profile, still }} mood={mood} height={height} line={quiet ? '' : line} onTap={onTap} />
    );
  return (
    <View
      style={{ height, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: '#e3e4c1' }}
      ref={bounds}
      collapsable={false}
      accessibilityLabel={profile.name}
    >
      {script ? (
        <WebView
          style={{ flex: 1 }}
          ref={view}
          source={shell}
          scrollEnabled={false}
          bounces={false}
          injectedJavaScript={script}
          onMessage={(e) => receive(e.nativeEvent.data)}
          onContentProcessDidTerminate={() => setFailed(true)}
          onRenderProcessGone={() => setFailed(true)}
        />
      ) : null}
      {profile.stats && preview && !still && fps > 0 ? (
        <Text
          pointerEvents="none"
          style={{
            position: 'absolute',
            bottom: 10,
            left: 14,
            color: 'white',
            backgroundColor: '#17372cd9',
            padding: 6,
            borderRadius: 8,
            fontSize: 11,
          }}
        >
          {fps} FPS
        </Text>
      ) : null}
      {!ready ? (
        <Image
          source={require('../../assets/lulu/garden.jpg')}
          style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]}
        />
      ) : null}
      {!quiet && journal ? (
        <Pressable
          accessibilityRole="button"
          style={[styles.bubble, { top: 78 }]}
          onPress={() => router.push('/journey/reflections')}
        >
          <Text style={styles.words}>{language === 'ar' ? 'فتح اليوميات' : 'Open reflections →'}</Text>
        </Pressable>
      ) : null}
      {!quiet && !!(message || line) ? (
        <View pointerEvents="none" style={styles.bubble} accessibilityLiveRegion="polite">
          <Text numberOfLines={height < 250 ? 2 : 3} style={styles.words}>
            {message || line}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  bubble: {
    position: 'absolute',
    top: 13,
    alignSelf: 'center',
    maxWidth: '92%',
    backgroundColor: '#fffdf6f7',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 9,
    boxShadow: '0 3px 12px #40301824',
  },
  words: { textAlign: 'center', fontFamily: fonts.semibold, color: '#244536', fontSize: 14, lineHeight: 19 },
});
