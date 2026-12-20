import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import {
  Image as ImageIcon,
  ScanBarcode,
  ScanLine,
  ScanText,
  Sparkles,
  X,
  Zap,
  ZapOff,
} from 'lucide-react-native';
import { useTheme } from '@/theme';
import { useToast } from '@/providers/ToastProvider';
import { useHaptics } from '@/hooks/useHaptics';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppButton, IconButton } from '@/components/ui/AppButton';
import { PermissionRequestCard } from '@/components/feedback/Feedback';
import { ScanningPulse } from '@/components/animations';
import { TextInput } from '@/components/forms';

type ScannerMode = 'food' | 'barcode' | 'label' | 'text';

const MODES: Array<{ value: ScannerMode; label: string; icon: typeof ScanLine }> = [
  { value: 'food', label: 'Food', icon: ScanLine },
  { value: 'barcode', label: 'Barcode', icon: ScanBarcode },
  { value: 'label', label: 'Label', icon: ScanText },
  { value: 'text', label: 'Describe', icon: Sparkles },
];

const INSTRUCTIONS: Record<ScannerMode, string> = {
  food: 'Centre the whole plate inside the frame and keep the camera steady.',
  barcode: 'Hold the barcode flat and fill the frame with the bars.',
  label: 'Capture the nutrition facts panel straight on, with good light.',
  text: 'Describe your meal in words. Photo recognition isn’t connected yet.',
};

/** Full-screen camera experience. No photo leaves the device in this demonstration flow. */
export default function ScannerScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string }>();
  const initialMode: ScannerMode = ['food', 'barcode', 'label', 'text'].includes(params.mode ?? '')
    ? (params.mode as ScannerMode)
    : 'food';
  const { colors, spacing, radii } = useTheme();
  const toast = useToast();
  const haptics = useHaptics();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const [mode, setMode] = useState<ScannerMode>(initialMode);
  const [torch, setTorch] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [description, setDescription] = useState('');

  const modeLabel = useMemo(() => MODES.find((item) => item.value === mode)?.label ?? 'Food', [mode]);

  const goToSample = (nextMode: ScannerMode = mode) => {
    haptics.selection();
    router.push(`/scanner/result?sample=1&mode=${nextMode}${description ? `&description=${encodeURIComponent(description)}` : ''}` as never);
  };

  const pickFromGallery = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.7,
      });
      if (!result.canceled && result.assets[0]?.uri) {
        haptics.light();
        router.push(`/scanner/result?uri=${encodeURIComponent(result.assets[0].uri)}&mode=${mode}` as never);
      }
    } catch {
      toast.showToast('Could not open your photo library. Use the sample image instead.', { variant: 'error' });
    }
  };

  const capture = async () => {
    if (capturing) return;
    setCapturing(true);
    try {
      const photo = await cameraRef.current?.takePictureAsync({ quality: 0.7, skipProcessing: true });
      if (!photo?.uri) throw new Error('No photo');
      haptics.medium();
      router.push(`/scanner/result?uri=${encodeURIComponent(photo.uri)}&mode=${mode}` as never);
    } catch {
      toast.showToast('Camera capture isn’t available here. Use the sample image to preview the flow.', {
        variant: 'info',
        durationMs: 3600,
      });
    } finally {
      setCapturing(false);
    }
  };

  if (!permission) {
    return (
      <View style={{ flex: 1, backgroundColor: '#041C17', alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color="#C7F76A" size="large" />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={{ flex: 1, backgroundColor: '#041C17' }}>
        <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom', 'left', 'right']}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8 }}>
            <AppText variant="cardTitle" color="#F5F8F6">
              Food scanner
            </AppText>
            <IconButton icon={X} accessibilityLabel="Close scanner" variant="dark" onPress={() => router.back()} />
          </View>
          <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 20 }}>
            <PermissionRequestCard
              icon={ScanLine}
              statusLabel={permission.canAskAgain ? 'Camera permission' : 'Camera unavailable'}
              title="Scan food with your camera"
              body="Sunnah Fit uses the camera only when you choose to scan food. Photos stay on this device in this demonstration flow and are never uploaded."
              primaryLabel="Allow camera"
              onPrimary={() => void requestPermission()}
              secondaryLabel="Use sample image"
              onSecondary={() => goToSample()}
            />
          </View>
        </SafeAreaView>
      </View>
    );
  }

  if (mode === 'text') {
    return (
      <View style={{ flex: 1, backgroundColor: '#041C17' }}>
        <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom', 'left', 'right']}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8, marginBottom: 16 }}>
            <AppText variant="cardTitle" color="#F5F8F6">
              Describe your meal
            </AppText>
            <IconButton icon={X} accessibilityLabel="Close scanner" variant="dark" onPress={() => router.back()} />
          </View>
          <View style={{ paddingHorizontal: 20, gap: 16 }}>
            <TextInput
              label="Meal description"
              placeholder="e.g. Grilled chicken with rice and salad"
              value={description}
              onChangeText={setDescription}
              multiline
              hint="Text description produces a clearly marked sample analysis."
            />
            <AppButton label="Create sample analysis" icon={Sparkles} onPress={() => goToSample('text')} />
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {MODES.filter((item) => item.value !== 'text').map((item) => (
                <Pressable
                  key={item.value}
                  onPress={() => setMode(item.value)}
                  accessibilityRole="button"
                  accessibilityLabel={`Switch to ${item.label} mode`}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    minHeight: 44,
                    paddingHorizontal: 14,
                    borderRadius: radii.pill,
                    backgroundColor: 'rgba(255,255,255,0.08)',
                  }}
                >
                  <AppIcon icon={item.icon} size={16} color="#C7F76A" />
                  <AppText variant="label" weight="semibold" color="#F5F8F6">
                    {item.label}
                  </AppText>
                </Pressable>
              ))}
            </View>
            <AppText variant="caption" color="#8CA398">
              Real AI food recognition is not connected yet. No image or text is sent to an external AI service.
            </AppText>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="back" enableTorch={torch} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.22)' }]} pointerEvents="none" />
      <SafeAreaView style={styles.flex} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.topBar}>
          <IconButton icon={X} accessibilityLabel="Close scanner" variant="dark" onPress={() => router.back()} />
          <View style={{ alignItems: 'center' }}>
            <AppText variant="cardTitle" color="#FFFFFF">
              {modeLabel} scanner
            </AppText>
            <AppText variant="caption" color="rgba(255,255,255,0.72)">
              Sample analysis · local only
            </AppText>
          </View>
          <IconButton
            icon={torch ? ZapOff : Zap}
            accessibilityLabel={torch ? 'Turn flash off' : 'Turn flash on'}
            variant="dark"
            onPress={() => {
              haptics.selection();
              setTorch((current) => !current);
            }}
          />
        </View>

        <View style={styles.frameWrap} pointerEvents="none">
          <View style={styles.frame}>
            <View style={[styles.corner, styles.topLeft]} />
            <View style={[styles.corner, styles.topRight]} />
            <View style={[styles.corner, styles.bottomLeft]} />
            <View style={[styles.corner, styles.bottomRight]} />
            <ScanningPulse style={styles.scanLine}>
              <View style={{ height: 2, backgroundColor: '#C7F76A', borderRadius: 2 }} />
            </ScanningPulse>
          </View>
          <View style={styles.instructionPill}>
            <AppText variant="caption" color="#F5F8F6" align="center">
              {INSTRUCTIONS[mode]}
            </AppText>
          </View>
        </View>

        <View style={styles.bottomArea}>
          <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center', marginBottom: spacing[4] }}>
            {MODES.map((item) => {
              const selected = mode === item.value;
              return (
                <Pressable
                  key={item.value}
                  onPress={() => {
                    haptics.selection();
                    setMode(item.value);
                  }}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${item.label} scanner mode`}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    minHeight: 40,
                    paddingHorizontal: 12,
                    borderRadius: radii.pill,
                    backgroundColor: selected ? '#C7F76A' : 'rgba(8,13,11,0.6)',
                    borderWidth: 1,
                    borderColor: selected ? '#C7F76A' : 'rgba(255,255,255,0.18)',
                  }}
                >
                  <AppIcon icon={item.icon} size={14} color={selected ? '#0A261C' : '#F5F8F6'} />
                  <AppText variant="caption" weight="semibold" color={selected ? '#0A261C' : '#F5F8F6'}>
                    {item.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.captureRow}>
            <IconButton icon={ImageIcon} accessibilityLabel="Choose photo from gallery" variant="dark" onPress={() => void pickFromGallery()} />
            <Pressable
              onPress={() => void capture()}
              accessibilityRole="button"
              accessibilityLabel="Capture photo"
              disabled={capturing}
              style={styles.captureOuter}
            >
              <View style={styles.captureInner}>
                {capturing ? <ActivityIndicator color="#FFFFFF" /> : <AppIcon icon={ScanLine} size={26} color="#FFFFFF" />}
              </View>
            </Pressable>
            <IconButton icon={Sparkles} accessibilityLabel="Use sample image" variant="dark" onPress={() => goToSample()} />
          </View>
          <AppText variant="caption" color="rgba(255,255,255,0.72)" align="center" style={{ marginTop: spacing[2] }}>
            Capture or choose a photo for a clearly marked sample analysis. Nothing is uploaded.
          </AppText>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  flex: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 6,
  },
  frameWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  frame: {
    width: '100%',
    maxWidth: 360,
    aspectRatio: 0.92,
    borderRadius: 28,
    overflow: 'hidden',
  },
  corner: { position: 'absolute', width: 34, height: 34, borderColor: '#C7F76A' },
  topLeft: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 18 },
  topRight: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 18 },
  bottomLeft: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 18 },
  bottomRight: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 18 },
  scanLine: { position: 'absolute', left: 22, right: 22, top: '48%' },
  instructionPill: {
    marginTop: 18,
    backgroundColor: 'rgba(8,13,11,0.72)',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 16,
    maxWidth: 340,
  },
  bottomArea: { paddingHorizontal: 18, paddingBottom: 8 },
  captureRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 26 },
  captureOuter: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  captureInner: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: '#007A50',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
