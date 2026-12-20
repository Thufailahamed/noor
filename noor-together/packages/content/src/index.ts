/** Product catalogs that are not user data. */
import type { GameKey, RoomKey } from '@noor-together/types';

export const questionCategories = ['love', 'communication', 'marriage', 'gratitude', 'faith', 'future', 'family', 'growth', 'fun', 'memories', 'understanding'] as const;

export type GameCategory = 'know' | 'laugh' | 'faith' | 'create';
/** Catalog entry for a game. Cover colours are per game so each has its own identity inside either theme. */
export interface GameEntry {
  key: GameKey; icon: string; mode: 'sync' | 'async' | 'both'; minutes: number; category: GameCategory;
  art: { colors: readonly [string, string]; pattern: 'arches' | 'dots' | 'waves' | 'rings' };
}
export const games: GameEntry[] = [
  { key: 'know-me', icon: 'heart', mode: 'async', minutes: 10, category: 'know', art: { colors: ['#E8789E', '#9A5BC4'], pattern: 'rings' } },
  { key: 'would-you-rather', icon: 'git-compare', mode: 'both', minutes: 5, category: 'laugh', art: { colors: ['#F2A65A', '#E2607A'], pattern: 'waves' } },
  { key: 'more-likely', icon: 'people', mode: 'both', minutes: 5, category: 'laugh', art: { colors: ['#5B8DEF', '#7B5BD6'], pattern: 'dots' } },
  { key: 'guess-answer', icon: 'help-circle', mode: 'async', minutes: 8, category: 'know', art: { colors: ['#3FA7A3', '#3E6FC4'], pattern: 'arches' } },
  { key: 'islamic-trivia', icon: 'moon', mode: 'both', minutes: 10, category: 'faith', art: { colors: ['#2E6B5E', '#1F3F6E'], pattern: 'arches' } },
  { key: 'memory-match', icon: 'grid', mode: 'sync', minutes: 6, category: 'laugh', art: { colors: ['#F0B84F', '#E07A3F'], pattern: 'dots' } },
  { key: 'drawing', icon: 'brush', mode: 'sync', minutes: 10, category: 'create', art: { colors: ['#EF7FA8', '#F5B26B'], pattern: 'waves' } },
  { key: 'dream-home', icon: 'home', mode: 'async', minutes: 15, category: 'create', art: { colors: ['#7FA7E8', '#A98AE0'], pattern: 'arches' } },
  { key: 'date-roulette', icon: 'sync', mode: 'sync', minutes: 3, category: 'laugh', art: { colors: ['#E25D6E', '#F29A5B'], pattern: 'rings' } },
  { key: 'our-story', icon: 'book', mode: 'async', minutes: 12, category: 'create', art: { colors: ['#B07A5B', '#7A5B9A'], pattern: 'waves' } },
  { key: 'secret-message', icon: 'mail', mode: 'async', minutes: 4, category: 'know', art: { colors: ['#6A6FD8', '#C06BB8'], pattern: 'dots' } },
  { key: 'bingo', icon: 'apps', mode: 'async', minutes: 7, category: 'laugh', art: { colors: ['#4FB39A', '#8BC34A'], pattern: 'dots' } },
  { key: 'word-association', icon: 'chatbubbles', mode: 'sync', minutes: 5, category: 'know', art: { colors: ['#4A90D9', '#46B5C8'], pattern: 'waves' } },
  { key: 'puzzle', icon: 'extension-puzzle', mode: 'sync', minutes: 12, category: 'create', art: { colors: ['#8E6FD8', '#5B8DEF'], pattern: 'rings' } },
  { key: 'connect-four', icon: 'grid', mode: 'both', minutes: 5, category: 'laugh', art: { colors: ['#B57A52', '#694630'], pattern: 'dots' } },
  { key: 'mini-golf', icon: 'golf', mode: 'both', minutes: 8, category: 'laugh', art: { colors: ['#73AB78', '#316751'], pattern: 'waves' } },
  { key: 'cooking-together', icon: 'restaurant', mode: 'both', minutes: 4, category: 'create', art: { colors: ['#D98C6D', '#A95A63'], pattern: 'arches' } },
  { key: 'tic-tac-toe', icon: 'grid', mode: 'both', minutes: 5, category: 'laugh', art: { colors: ['#DCA2B6', '#8F5E91'], pattern: 'rings' } },
  { key: 'cozy-bowling', icon: 'bowling-ball', mode: 'both', minutes: 7, category: 'laugh', art: { colors: ['#B97C63', '#695D76'], pattern: 'rings' } },
  { key: 'word-builder', icon: 'text', mode: 'both', minutes: 7, category: 'create', art: { colors: ['#D6B77D', '#548B82'], pattern: 'arches' } },
  { key: 'match-together', icon: 'grid', mode: 'both', minutes: 8, category: 'laugh', art: { colors: ['#94BC93', '#D594B5'], pattern: 'dots' } },
  { key: 'garden-together', icon: 'flower', mode: 'both', minutes: 7, category: 'create', art: { colors: ['#A3BD8A', '#DBA5B7'], pattern: 'waves' } },
  { key: 'treasure-hunt', icon: 'search', mode: 'both', minutes: 7, category: 'laugh', art: { colors: ['#D6B57D', '#8C735C'], pattern: 'arches' } },
  { key: 'escape-room', icon: 'key', mode: 'both', minutes: 7, category: 'laugh', art: { colors: ['#AE92C5', '#655B8C'], pattern: 'rings' } },
  { key: 'cozy-cafe', icon: 'cafe', mode: 'both', minutes: 7, category: 'create', art: { colors: ['#D6A77D', '#A76970'], pattern: 'arches' } },
  { key: 'build-together', icon: 'construct', mode: 'both', minutes: 7, category: 'create', art: { colors: ['#B7C19B', '#C79168'], pattern: 'dots' } },
  { key: 'daily-mini', icon: 'sunny', mode: 'async', minutes: 2, category: 'laugh', art: { colors: ['#F5B942', '#F07C5A'], pattern: 'rings' } },
];
export const gameCategories: readonly GameCategory[] = ['know', 'laugh', 'faith', 'create'];

export const roomIcons: Record<RoomKey, string> = { living: 'tv', bedroom: 'bed', reading: 'book', kitchen: 'restaurant', garden: 'leaf', courtyard: 'flower' };
export const widgets = ['days-married', 'anniversary', 'love-note', 'partner-mood', 'pet', 'home', 'photo', 'dua', 'event', 'goal', 'thinking', 'drawing'] as const;
/** Widgets that show relationship content and therefore need an explicit opt-in. */
export const sensitiveWidgets: readonly string[] = ['love-note', 'partner-mood', 'photo', 'thinking', 'drawing'];
export const courseKeys = ['communication', 'understanding', 'trust', 'appreciation', 'disagreements', 'newlywed', 'distance', 'principles', 'responsibilities', 'boundaries', 'family', 'finances', 'enrichment'] as const;
