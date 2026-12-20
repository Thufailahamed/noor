import { isValidAyah } from '@noor/quran-content';
import { Redirect, useLocalSearchParams } from 'expo-router';

/**
 * Handles Universal Links / App Links like `https://alnoor.dev/ayah/2/255` or `noor://ayah/2/255`
 * and forwards directly into the Surah reader at that ayah.
 */
export default function AyahDeepLink() {
  const params = useLocalSearchParams<{ surah?: string; ayah?: string }>();
  const surah = Number(params.surah);
  const ayah = Number(params.ayah);
  if (isValidAyah(surah, ayah)) {
    return <Redirect href={`/surah/${surah}?ayah=${ayah}`} />;
  }
  return <Redirect href="/(tabs)/home" />;
}
