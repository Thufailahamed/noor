import { type ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReaderPalette } from './reader';
import { paper, readingPalette } from './reading-theme';
import { useT } from './store';
import { IconButton, PaletteContext, T } from './ui';

/* eslint-disable @typescript-eslint/no-require-imports */
export const libraryArt = {
  bookmarks: require('../assets/quran/bookmarks.png'),
  collections: require('../assets/quran/collections.png'),
  notes: require('../assets/quran/notes.png'),
  history: require('../assets/quran/history.png'),
};
const sky = require('../assets/quran/library-sky.webp');
const seal = require('../assets/quran/index-seal.png');
/* eslint-enable @typescript-eslint/no-require-imports */

export function useLibraryTheme() {
  const { palette: p } = useReaderPalette('study');
  return { ...p, ink: p === paper ? '#104B40' : p.text };
}

export function LibraryFrame({ children }: { children: ReactNode }) {
  const p = useLibraryTheme();
  const insets = useSafeAreaInsets();
  return (
    <PaletteContext.Provider value={p}>
      <View style={{ flex: 1, backgroundColor: readingPalette.background, paddingTop: insets.top }}>
        <View style={{ flex: 1, backgroundColor: p.background }}>{children}</View>
      </View>
    </PaletteContext.Provider>
  );
}

export function LibraryHero({
  title,
  label,
  back,
  actions,
  children,
}: {
  title: ReactNode;
  label: string;
  back: () => void;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const t = useT();
  return (
    <View style={styles.hero}>
      <View style={StyleSheet.absoluteFill}>
        <Image accessible={false} source={sky} style={{ width: '100%', height: '100%' }} resizeMode="stretch" />
      </View>
      <View style={styles.toolbar}>
        <IconButton onDark icon="arrow-back" label={t('back')} onPress={back} />
        <View style={{ flex: 1 }} />
        {actions}
      </View>
      <View style={styles.kicker}>
        <View style={styles.rule} />
        <T variant="eyebrow" color="#FFE2A8">
          {label}
        </T>
        <View style={styles.rule} />
      </View>
      {typeof title === 'string' ? (
        <T numberOfLines={1} adjustsFontSizeToFit style={styles.title}>
          {title}
        </T>
      ) : (
        title
      )}
      {children}
    </View>
  );
}

export function AyahSeal({ number }: { number: number }) {
  return (
    <View style={styles.seal}>
      <Image accessible={false} source={seal} style={{ position: 'absolute', width: 46, height: 46 }} />
      <T numberOfLines={1} adjustsFontSizeToFit style={styles.number}>
        {number}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: readingPalette.background, alignItems: 'center', paddingBottom: 100 },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 6,
    alignSelf: 'stretch',
  },
  kicker: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  rule: { height: 1, width: 26, backgroundColor: '#E2C78B99' },
  title: {
    fontFamily: 'CormorantGaramond_700Bold',
    fontSize: 35,
    lineHeight: 50,
    color: '#FFF8E6',
    maxWidth: '76%',
    textAlign: 'center',
  },
  seal: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  number: { color: '#104B40', fontWeight: 'bold', fontSize: 13, maxWidth: 27 },
});
