import type { EntitlementCode, FeatureId, ImplementationStatus } from './features';

export interface ApiErrorBody {
  error: { code: string; message: string; requestId?: string; details?: { path: string; message: string }[] };
}
export interface Page<T> { items: T[]; nextCursor: string | null }
export interface Tokens { accessToken: string; accessExpiresAt: number; refreshToken: string; refreshExpiresAt: number }
export interface SessionUser { id: string; email: string; emailVerified: boolean }
export interface AuthResult { user: SessionUser; tokens: Tokens }
export interface Providers { google: boolean; apple: boolean; emailDelivery: boolean }

export interface Profile {
  displayName: string | null;
  avatarMediaId: string | null;
  language: string;
  timeZone: string;
  birthday: string | null;
}
export interface Preferences {
  appearance: 'system' | 'light' | 'dark';
  season: 'default' | 'ramadan' | 'eid';
  reduceMotion: boolean;
  haptics: boolean;
  quietStart: number | null;
  quietEnd: number | null;
  showPreviews: boolean;
  shareMood: boolean;
  mutedCategories: string[];
  /** Chosen by the person, never inferred. Personal; the spouse never sees it. */
  role: 'husband' | 'wife' | null;
  /** Personal theme. 'auto' follows the role (wife: rose, otherwise ocean). */
  palette: 'auto' | 'ocean' | 'rose';
}
export interface Me {
  user: SessionUser & { hasPassword: boolean; createdAt: number };
  profile: Profile;
  preferences: Preferences;
  onboardedAt: number | null;
  couple: CoupleSummary | null;
  entitlements: EntitlementCode[];
}

export interface CoupleSummary {
  id: string;
  status: 'solo' | 'paired';
  weddingDate: string | null;
  createdAt: number;
  /** role is the partner's own choice, shared so their answers carry their colour. Their theme is never shared. */
  partner: { id: string; displayName: string | null; role: 'husband' | 'wife' | null } | null;
}
export interface Invitation {
  id: string;
  status: 'pending' | 'requested' | 'accepted' | 'rejected' | 'revoked' | 'expired';
  expiresAt: number;
  requester: { displayName: string | null; email: string } | null;
}
export interface CreatedInvitation extends Invitation { code: string; link: string }
export interface PairingStatus {
  couple: CoupleSummary | null;
  outgoing: Invitation | null;
  incoming: { id: string; status: Invitation['status']; inviterName: string | null; expiresAt: number } | null;
}

export interface DailyQuestion {
  id: string;
  date: string;
  question: {
    id: string; category: string; text: string; subcategory?: string; sensitivity?: string;
    estimatedSeconds?: number; illustration?: string | null; followUp?: string | null;
    activityType?: import('./connection').ActivityType; interactionType?: import('./connection').InteractionType;
    choiceOptions?: string[] | null; modes?: import('./connection').ConnectionMode[];
    completionRules?: { mode: string; requireText?: boolean } | null; curated?: boolean;
  };
  mine: { body: string; answeredAt: number } | null;
  /** body stays null until both spouses have answered. */
  partner: { answered: boolean; body: string | null };
  revealed: boolean;
  status?: 'active' | 'skipped' | 'replaced';
  draft?: string;
  reaction?: string | null;
  partnerReaction?: string | null;
  followUps?: { id: string; authorId: string; body: string; createdAt: number }[];
  myExtra?: { mediaId?: string | null; drawingId?: string | null; choice?: string | null };
  partnerExtra?: { mediaId?: string | null; drawingId?: string | null; choice?: string | null } | null;
  mode?: string | null;
  revealStyle?: 'envelopes' | 'pages' | 'scrapbook' | 'cards' | 'bloom' | 'memory';
}
export interface Mood { userId: string; mood: string; note: string | null; createdAt: number; id?: string; visibility?: 'private' | 'shared'; supportPreference?: string | null; intensity?: number | null; whatHappened?: string | null; supportNote?: string | null }
export interface AppNotification { id: string; category: string; route: string | null; readAt: number | null; createdAt: number }
export interface RewardState { coins: number; xp: number; transactions: { id: string; currency: string; amount: number; reason: string; createdAt: number }[] }
export interface Plan { id: string; priceUsd: number; period: 'none' | 'month' | 'year'; entitlements: EntitlementCode[] }
export interface PlannedFeatureError { featureId: FeatureId; status: ImplementationStatus }
