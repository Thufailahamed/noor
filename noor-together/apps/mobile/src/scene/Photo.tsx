import { useRef, useState, useEffect, type RefObject } from 'react';
import { Alert, Image, StyleSheet, TurboModuleRegistry, View } from 'react-native';
import { Button, Row, Stack, Text, useTheme } from '@noor-together/ui';
import { requireOptionalNativeModule } from 'expo';

export function usePhoto(target: RefObject<React.ComponentRef<typeof View> | null>) {
  const [image, setImage] = useState<string>();
  const [working, setWorking] = useState(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  useEffect(
    () => () => {
      if (image)
        (require('react-native-view-shot') as typeof import('react-native-view-shot')).releaseCapture(image);
    },
    [image],
  );
  const supported = Boolean(TurboModuleRegistry.get('RNViewShot') && requireOptionalNativeModule('ExpoSharing'));

  async function shutter() {
    if (!supported || working || !target.current) return;
    setWorking(true);
    try {
      const { captureRef, releaseCapture } =
        require('react-native-view-shot') as typeof import('react-native-view-shot');
      const uri = await captureRef(target.current, { format: 'png', result: 'tmpfile' });
      if (active.current) setImage(uri);
      else releaseCapture(uri);
    } catch {
      Alert.alert('Photo unavailable', 'Please try again when the room is visible.');
    } finally {
      setWorking(false);
    }
  }

  async function share() {
    if (!image || working) return;
    setWorking(true);
    try {
      const sharing = require('expo-sharing') as typeof import('expo-sharing');
      if (!(await sharing.isAvailableAsync())) throw new Error();
      await sharing.shareAsync(image, { mimeType: 'image/png', UTI: 'public.png' });
    } catch {
      Alert.alert('Sharing is unavailable on this device.');
    } finally {
      setWorking(false);
    }
  }

  return {
    supported,
    image,
    working,
    shutter,
    share,
    discard: () => setImage(undefined),
  };
}

export function PhotoPreview({
  image,
  working,
  onShare,
  onDiscard,
}: {
  image: string;
  working: boolean;
  onShare: () => void;
  onDiscard: () => void;
}) {
  const { colors, scheme } = useTheme();
  return (
    <View
      style={{
        backgroundColor: scheme === 'dark' ? 'rgba(34, 30, 44, 0.94)' : 'rgba(255, 255, 255, 0.94)',
        borderRadius: 22,
        padding: 12,
        borderWidth: StyleSheet.hairlineWidth * 2,
        borderColor: scheme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(28,39,60,0.08)',
        shadowColor: '#1B2235',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: scheme === 'dark' ? 0.35 : 0.1,
        shadowRadius: 14,
        elevation: 4,
      }}
    >
      <Row gap={14} style={{ alignItems: 'center' }}>
        <View
          style={{
            padding: 4,
            borderRadius: 16,
            backgroundColor: colors.surfaceMuted,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.border,
          }}
        >
          <Image
            accessibilityLabel="Room photo preview"
            source={{ uri: image }}
            style={{ width: 92, height: 92, borderRadius: 12 }}
          />
        </View>
        <Stack gap={8} style={{ flex: 1 }}>
          <Stack gap={1}>
            <Text variant="small" weight="bold">
              Snapshot ready
            </Text>
            <Text variant="caption" muted>
              Save or share this moment
            </Text>
          </Stack>
          <Row gap={8} wrap>
            <Button label="Share" icon="share-outline" size="sm" disabled={working} onPress={onShare} />
            <Button
              label="Discard"
              variant="outline"
              size="sm"
              disabled={working}
              onPress={onDiscard}
            />
          </Row>
        </Stack>
      </Row>
    </View>
  );
}

export function Photo({ target }: { target: RefObject<React.ComponentRef<typeof View> | null> }) {
  const photo = usePhoto(target);
  if (!photo.supported) return null;
  return photo.image ? (
    <PhotoPreview
      image={photo.image}
      working={photo.working}
      onShare={photo.share}
      onDiscard={photo.discard}
    />
  ) : (
    <Button
      label="Take a photo"
      variant="secondary"
      icon="camera-outline"
      size="sm"
      disabled={photo.working}
      onPress={photo.shutter}
    />
  );
}
