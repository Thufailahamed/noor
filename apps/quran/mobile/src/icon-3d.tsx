import Ionicons from '@expo/vector-icons/Ionicons';
import type { DuaArt } from '@noor/lifestyle';
import { Image, type ImageSourcePropType, type ImageStyle, type StyleProp } from 'react-native';
import type { IconName } from './ui';

/** Local Blender renders shared with the main tabs. Dua scenes without a render keep their licensed artwork. */
/* eslint-disable @typescript-eslint/no-require-imports -- Metro bundles local assets through a static require. */
const ART: Record<string, ImageSourcePropType> = {
  book: require('../assets/home/surahs.png'),
  bookmarks: require('../assets/quran/bookmarks.png'),
  layers: require('../assets/home/juz.png'),
  compass: require('../assets/home/qibla.png'),
  'hand-left': require('../assets/home/duas.png'),
  search: require('../assets/learn/magnify.png'),
  language: require('../assets/learn/languages.png'),
  mic: require('../assets/inner/voice.png'),
  reader: require('../assets/home/quran.png'),
  'trail-sign': require('../assets/journey/progress.png'),
  moon: require('../assets/home/moon.png'),
  'stats-chart': require('../assets/journey/progress.png'),
  ribbon: require('../assets/journey/milestones.png'),
  create: require('../assets/quran/notes.png'),
  time: require('../assets/quran/history.png'),
  'volume-high': require('../assets/quran/immersive.png'),
  calendar: require('../assets/journey/habits.png'),
  restaurant: require('../assets/prayer/dates.png'),
  school: require('../assets/learn/scholar.png'),
  sparkles: require('../assets/inner/star.png'),
  star: require('../assets/inner/star.png'),
  heart: require('../assets/inner/heart.png'),
  gift: require('../assets/inner/gift.png'),
  water: require('../assets/inner/drop.png'),
  bed: require('../assets/inner/bed.png'),
  'partly-sunny': require('../assets/home/sun.png'),
  'cloudy-night': require('../assets/prayer/dusk.png'),
  navigate: require('../assets/inner/pin.png'),
  names: require('../assets/prayer/names.png'),
  library: require('../assets/learn/volumes.png'),
  'person-circle': require('../assets/inner/profile.png'),
  settings: require('../assets/inner/gear.png'),
  notifications: require('../assets/journey/reminders.png'),
  people: require('../assets/journey/circles.png'),
  ellipse: require('../assets/prayer/counter.png'),
  location: require('../assets/inner/pin.png'),
  diamond: require('../assets/inner/gem.png'),
  'share-social': require('../assets/inner/share.png'),
  'cloud-download': require('../assets/inner/download.png'),
  camera: require('../assets/inner/camera.png'),
  albums: require('../assets/quran/collections.png'),
  headset: require('../assets/quran/immersive.png'),
  leaf: require('../assets/journey/sprout.png'),
  sunny: require('../assets/home/sun.png'),
  business: require('../assets/prayer/mosque.png'),
  bulb: require('../assets/journey/ramadan.png'),
  journal: require('../assets/quran/stand.png'),
  'color-palette': require('../assets/inner/camera.png'),
  bookmark: require('../assets/quran/bookmarks.png'),
  'document-text': require('../assets/quran/notes.png'),
  pencil: require('../assets/quran/notes.png'),
  images: require('../assets/home/moon.png'),
  film: require('../assets/inner/camera.png'),
  download: require('../assets/inner/download.png'),
  options: require('../assets/inner/gear.png'),
  person: require('../assets/inner/profile.png'),
  'add-circle': require('../assets/icons3d/add-circle.png'),
};
/* eslint-enable @typescript-eslint/no-require-imports */

/** The 3D art for an icon, or the flat Ionicon when there is none. */
export function Icon3D({ icon, size, color }: { icon: IconName | 'names'; size: number; color: string }) {
  const art = ART[icon.replace(/-(outline|sharp)$/, '')];
  if (!art && icon !== 'names') return <Ionicons name={icon} size={size * 0.6} color={color} />;
  return (
    <Image
      accessible={false}
      source={art}
      style={{ width: size, height: size }}
      resizeMode="contain"
      accessibilityIgnoresInvertColors
    />
  );
}

/* eslint-disable @typescript-eslint/no-require-imports -- Metro bundles local assets through a static require. */
/** Scene art for the Duas library, keyed by the art names in @noor/lifestyle's duas. */
const SCENE_ART: Record<DuaArt, ImageSourcePropType> = {
  sunrise: require('../assets/prayer/rise.png'),
  night: require('../assets/home/moon.png'),
  house: require('../assets/icons3d/art-house.png'),
  airplane: require('../assets/icons3d/art-airplane.png'),
  food: require('../assets/prayer/dates.png'),
  rain: require('../assets/icons3d/art-rain.png'),
  bandage: require('../assets/icons3d/art-bandage.png'),
  'mending-heart': require('../assets/icons3d/art-mending-heart.png'),
  bulb: require('../assets/journey/ramadan.png'),
  shield: require('../assets/icons3d/art-shield.png'),
  'folded-hands': require('../assets/icons3d/art-folded-hands.png'),
  bed: require('../assets/inner/bed.png'),
  family: require('../assets/journey/circles.png'),
  droplet: require('../assets/inner/drop.png'),
  sun: require('../assets/prayer/noon.png'),
  star: require('../assets/inner/star.png'),
  rainbow: require('../assets/icons3d/art-rainbow.png'),
  heart: require('../assets/inner/heart.png'),
  halo: require('../assets/icons3d/art-halo.png'),
  pensive: require('../assets/icons3d/art-pensive.png'),
  anxious: require('../assets/icons3d/art-anxious.png'),
  angry: require('../assets/icons3d/art-angry.png'),
  sick: require('../assets/icons3d/art-sick.png'),
  luggage: require('../assets/icons3d/art-luggage.png'),
  grad: require('../assets/learn/scholar.png'),
  alarm: require('../assets/quran/history.png'),
  seedling: require('../assets/journey/sprout.png'),
  dove: require('../assets/icons3d/art-dove.png'),
  mosque: require('../assets/prayer/mosque.png'),
  book: require('../assets/home/surahs.png'),
  beads: require('../assets/home/duas.png'),
  kaaba: require('../assets/icons3d/compass.png'),
  palms: require('../assets/icons3d/hand-left.png'),
  moon: require('../assets/home/moon.png'),
};
/* eslint-enable @typescript-eslint/no-require-imports */

export function Art3D({ name, size, style }: { name: DuaArt; size: number; style?: StyleProp<ImageStyle> }) {
  return (
    <Image
      source={SCENE_ART[name]}
      style={[{ width: size, height: size }, style]}
      resizeMode="contain"
      accessibilityIgnoresInvertColors
    />
  );
}
