import type {
  Achievement,
  ActivityLog,
  AiCard,
  AiMessage,
  ApiResponse,
  CoachPersonalityId,
  DashboardSummary,
  Exercise,
  FastingLog,
  FastingPreferences,
  FastingType,
  Food,
  HydrationLog,
  ISODate,
  MealLog,
  MeasurementUnits,
  NotificationItem,
  OnboardingProgress,
  PersonalRecord,
  PrayerPreferences,
  PrayerSchedule,
  SubscriptionPlan,
  SubscriptionState,
  ThemePreference,
  UserAchievement,
  UserGoals,
  UserPreferences,
  UserProfile,
  WeightLog,
  Workout,
  WorkoutProgram,
  WorkoutSession,
  WorkoutSetLog,
} from '@sunnahfit/shared';

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;
  readonly requestId?: string;
  readonly details?: unknown;

  constructor(input: { code: string; message: string; status: number; requestId?: string; details?: unknown }) {
    super(input.message);
    this.name = 'ApiClientError';
    this.code = input.code;
    this.status = input.status;
    this.requestId = input.requestId;
    this.details = input.details;
  }
}

export interface ApiClientOptions {
  baseUrl: string;
  getToken?: () => Promise<string | null> | string | null;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  signal?: AbortSignal;
}

export interface AuthSession {
  user: { id: string; email: string; displayName: string; emailVerified?: boolean; preferredName?: string };
  token: string;
  expiresAt: string;
  isDemo: boolean;
  requiresEmailVerification?: boolean;
}

export interface DeviceInfoInput {
  deviceIdentifier?: string;
  deviceName?: string;
  deviceType?: 'mobile' | 'tablet' | 'desktop' | 'unknown';
  platform?: 'ios' | 'android' | 'web' | 'unknown';
}

export interface EmailVerificationInfo {
  required: boolean;
  expiresAt: string;
  delivery: 'dev' | 'resend' | 'unavailable';
  sent: boolean;
  devCode?: string;
}

export interface SignUpResponse extends AuthSession {
  emailVerification?: EmailVerificationInfo;
}

export interface SessionInfo {
  user: { id: string; email: string; displayName: string; emailVerified?: boolean; preferredName?: string };
  expiresAt: string;
  isDemo: boolean;
  onboardingCompleted?: boolean;
  currentStepId?: string;
}

export interface AccountSessionInfo {
  id: string;
  deviceName: string;
  deviceType: string;
  platform: string;
  lastActiveAt: string;
  createdAt: string;
  expiresAt: string;
  isCurrent: boolean;
  isDemo: boolean;
}

export interface ApiConsent {
  id?: string;
  consentType: string;
  granted: boolean;
  version: string;
  source?: string;
  grantedAt?: string | null;
  revokedAt?: string | null;
  createdAt?: string;
}

export interface ExportGrant {
  exportId: string;
  expiresAt: string;
  downloadPath: string;
  oneTime: boolean;
  format: string;
}

export interface GuestMigrationResult {
  migrated: {
    meals: number;
    mealItems?: number;
    hydration: number;
    weights: number;
    fastingLogs: number;
    workoutSessions: number;
    workoutSets?: number;
  };
  skippedDuplicates: {
    meals: number;
    hydration: number;
    weights: number;
    fastingLogs: number;
    workoutSessions: number;
  };
  conflicts: string[];
  preservedTimestamps: boolean;
  alreadyProcessed: boolean;
  profileUpdated?: boolean;
  preferencesUpdated?: boolean;
  onboardingUpdated?: boolean;
}

export interface ProgressOverview {
  period: string;
  weights: WeightLog[];
  activities: ActivityLog[];
  workouts: WorkoutSession[];
  personalRecords: PersonalRecord[];
  hydrationAverageMl: number;
}

export interface AiUsageSummary {
  requests: number;
  inputTokens: number;
  outputTokens: number;
  imageCount: number;
  estimatedCostMicros: number;
  averageLatencyMs: number;
}

export interface FoodAnalysisResult {
  isDemo: true;
  provider: 'mock';
  confidence: number;
  items: Array<{
    foodId: string;
    name: string;
    servingLabel: string;
    grams: number;
    quantity: number;
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    confidence: number;
  }>;
  note: string;
}

export function createApiClient(options: ApiClientOptions) {
  const base = options.baseUrl.replace(/\/$/, '');
  const fetchImpl = options.fetchImpl ?? fetch;

  async function request<T>(path: string, init: RequestOptions = {}): Promise<T> {
    const url = new URL(`${base}/api/v1${path}`);
    if (init.query) {
      for (const [key, value] of Object.entries(init.query)) {
        if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
      }
    }
    const headers: Record<string, string> = { accept: 'application/json' };
    if (init.body !== undefined) headers['content-type'] = 'application/json';
    const token = options.getToken ? await options.getToken() : null;
    if (token) headers.authorization = `Bearer ${token}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 15_000);
    const onAbort = () => controller.abort();
    init.signal?.addEventListener('abort', onAbort);
    let response: Response;
    try {
      response = await fetchImpl(url.toString(), {
        method: init.method ?? (init.body !== undefined ? 'POST' : 'GET'),
        headers,
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
        signal: controller.signal,
      });
    } catch (error) {
      clearTimeout(timeout);
      if (error instanceof Error && error.name === 'AbortError') {
        throw new ApiClientError({ code: 'REQUEST_TIMEOUT', message: 'The request timed out.', status: 0 });
      }
      throw new ApiClientError({ code: 'NETWORK_ERROR', message: 'Unable to reach Sunnah Fit.', status: 0 });
    } finally {
      clearTimeout(timeout);
      init.signal?.removeEventListener('abort', onAbort);
    }

    let payload: ApiResponse<T> | null;
    try {
      payload = (await response.json()) as ApiResponse<T>;
    } catch {
      payload = null;
    }
    if (!payload) {
      throw new ApiClientError({
        code: 'INVALID_RESPONSE',
        message: 'The server returned an unreadable response.',
        status: response.status,
      });
    }
    if (!payload.success) {
      throw new ApiClientError({
        code: payload.error.code,
        message: payload.error.message,
        status: response.status,
        requestId: payload.error.requestId,
        details: payload.error.details,
      });
    }
    return payload.data;
  }

  async function requestForm<T>(path: string, form: FormData): Promise<T> {
    const url = new URL(`${base}/api/v1${path}`);
    const headers: Record<string, string> = { accept: 'application/json' };
    const token = options.getToken ? await options.getToken() : null;
    if (token) headers.authorization = `Bearer ${token}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 25_000);
    let response: Response;
    try {
      response = await fetchImpl(url.toString(), {
        method: 'POST',
        headers,
        body: form,
        signal: controller.signal,
      });
    } catch (error) {
      clearTimeout(timeout);
      if (error instanceof Error && error.name === 'AbortError') {
        throw new ApiClientError({ code: 'REQUEST_TIMEOUT', message: 'The request timed out.', status: 0 });
      }
      throw new ApiClientError({ code: 'NETWORK_ERROR', message: 'Unable to reach Sunnah Fit.', status: 0 });
    } finally {
      clearTimeout(timeout);
    }
    let payload: ApiResponse<T> | null;
    try {
      payload = (await response.json()) as ApiResponse<T>;
    } catch {
      payload = null;
    }
    if (!payload) {
      throw new ApiClientError({
        code: 'INVALID_RESPONSE',
        message: 'The server returned an unreadable response.',
        status: response.status,
      });
    }
    if (!payload.success) {
      throw new ApiClientError({
        code: payload.error.code,
        message: payload.error.message,
        status: response.status,
        requestId: payload.error.requestId,
        details: payload.error.details,
      });
    }
    return payload.data;
  }

  async function requestBinary(path: string): Promise<{ contentType: string; bytes: ArrayBuffer }> {
    const url = new URL(`${base}/api/v1${path}`);
    const headers: Record<string, string> = {};
    const token = options.getToken ? await options.getToken() : null;
    if (token) headers.authorization = `Bearer ${token}`;
    const response = await fetchImpl(url.toString(), { method: 'GET', headers });
    if (!response.ok) {
      let payload: ApiResponse<unknown> | null;
      try {
        payload = (await response.json()) as ApiResponse<unknown>;
      } catch {
        payload = null;
      }
      if (payload && !payload.success) {
        throw new ApiClientError({
          code: payload.error.code,
          message: payload.error.message,
          status: response.status,
          requestId: payload.error.requestId,
        });
      }
      throw new ApiClientError({ code: 'REQUEST_FAILED', message: 'The request failed.', status: response.status });
    }
    return {
      contentType: response.headers.get('content-type') ?? 'application/octet-stream',
      bytes: await response.arrayBuffer(),
    };
  }

  return {
    request,
    requestForm,
    requestBinary,
    health: () => request<{ status: string; environment: string; database: boolean; timestamp: string }>('/health'),

    auth: {
      demo: (displayName?: string) =>
        request<SignUpResponse>('/auth/demo', { body: displayName ? { displayName } : {} }),
      register: (input: {
        email: string;
        password: string;
        displayName: string;
        preferredName?: string;
        timezone?: string;
        locale?: string;
        acceptTerms?: boolean;
        acceptPrivacy?: boolean;
        device?: DeviceInfoInput;
      }) => request<SignUpResponse>('/auth/register', { body: input }),
      signUp: (input: {
        email: string;
        password: string;
        displayName: string;
        preferredName?: string;
        timezone?: string;
        locale?: string;
        acceptTerms?: boolean;
        acceptPrivacy?: boolean;
        device?: DeviceInfoInput;
      }) => request<SignUpResponse>('/auth/sign-up', { body: input }),
      login: (input: { email: string; password: string; device?: DeviceInfoInput }) =>
        request<SignUpResponse>('/auth/login', { body: input }),
      signIn: (input: { email: string; password: string; device?: DeviceInfoInput }) =>
        request<SignUpResponse>('/auth/sign-in', { body: input }),
      logout: () => request<{ signedOut: boolean }>('/auth/logout', { method: 'POST' }),
      signOut: () => request<{ signedOut: boolean }>('/auth/sign-out', { method: 'POST' }),
      signOutAll: (keepCurrent = false) =>
        request<{ signedOut: boolean; revokedSessions: number }>('/account/sign-out-all', {
          body: { keepCurrent },
        }),
      session: () => request<SessionInfo>('/auth/session'),
      refresh: (device?: DeviceInfoInput) =>
        request<SignUpResponse & { refreshed: boolean }>('/auth/refresh', { body: device ? { device } : {} }),
      forgotPassword: (email: string) =>
        request<{ accepted: boolean; message: string; devResetCode?: string; expiresAt?: string }>(
          '/auth/forgot-password',
          { body: { email } },
        ),
      resetPassword: (
        input: { token: string; password: string } | { email: string; code: string; password: string },
      ) => request<{ reset: boolean; sessionsRevoked?: number }>('/auth/reset-password', { body: input }),
      verifyEmail: (input: string | { token: string } | { email: string; code: string }) =>
        request<{ verified: boolean; alreadyVerified?: boolean; user?: AuthSession['user'] }>('/auth/verify-email', {
          body: typeof input === 'string' ? { token: input } : input,
        }),
      resendVerification: (email: string) =>
        request<{ accepted: boolean; message: string; retryAfterSeconds?: number; devCode?: string; expiresAt?: string }>(
          '/auth/resend-verification',
          { body: { email } },
        ),
      oauthGoogle: (input: {
        idToken?: string;
        code?: string;
        redirectUri?: string;
        codeVerifier?: string;
        nonce?: string;
        device?: DeviceInfoInput;
      }) => request<SignUpResponse>('/auth/oauth/google', { body: input }),
      oauthApple: (input: {
        identityToken: string;
        nonce?: string;
        fullName?: { givenName?: string; familyName?: string };
        email?: string;
        device?: DeviceInfoInput;
      }) => request<SignUpResponse>('/auth/oauth/apple', { body: input }),
      linkGoogle: (input: { idToken?: string; code?: string; redirectUri?: string; codeVerifier?: string }) =>
        request<{ linked: boolean; provider: string }>('/auth/link/google', { body: input }),
      linkApple: (input: { identityToken: string; nonce?: string }) =>
        request<{ linked: boolean; provider: string }>('/auth/link/apple', { body: input }),
      oauthUnavailable: (provider: 'google' | 'apple') =>
        request<never>(`/auth/oauth/${provider}`, { method: 'POST' }),
    },

    profile: {
      get: () => request<UserProfile>('/profile'),
      update: (input: Partial<UserProfile>) => request<UserProfile>('/profile', { method: 'PATCH', body: input }),
      uploadAvatar: (file: Blob | { uri: string; name: string; type: string }, filename = 'avatar.jpg') => {
        const form = new FormData();
        if (typeof Blob !== 'undefined' && file instanceof Blob) {
          form.append('file', file, filename);
        } else {
          const nativeFile = file as { uri: string; name: string; type: string };
          form.append('file', nativeFile as unknown as Blob, nativeFile.name || filename);
        }
        return requestForm<{ assetId: string; url: string; contentType: string; sizeBytes: number }>(
          '/profile/avatar',
          form,
        );
      },
      deleteAvatar: () => request<{ deleted: boolean }>('/profile/avatar', { method: 'DELETE' }),
      downloadAvatar: () => requestBinary('/profile/avatar'),
    },
    users: {
      me: () => request<UserProfile>('/users/me'),
      export: () => request<Record<string, unknown>>('/users/me/export'),
      deleteMe: (confirmation: 'DELETE') =>
        request<{ deleted: boolean }>('/users/me', { method: 'DELETE', body: { confirmation } }),
    },
    onboarding: {
      get: () => request<OnboardingProgress & { answers?: unknown[] }>('/onboarding'),
      save: (input: OnboardingProgress) => request<OnboardingProgress>('/onboarding', { method: 'PUT', body: input }),
      patch: (input: Record<string, unknown>) =>
        request<OnboardingProgress & { answers?: unknown[] }>('/onboarding', { method: 'PATCH', body: input }),
      complete: (input: Record<string, unknown> = {}) =>
        request<OnboardingProgress & { answers?: unknown[] }>('/onboarding/complete', { body: input }),
    },
    preferences: {
      get: () => request<UserPreferences & { personalizationReady?: boolean }>('/preferences'),
      update: (input: Partial<UserPreferences>) => request<UserPreferences>('/preferences', { method: 'PATCH', body: input }),
      fitness: {
        get: () => request<Record<string, unknown>>('/preferences/fitness'),
        update: (input: Record<string, unknown>) =>
          request<Record<string, unknown>>('/preferences/fitness', { method: 'PATCH', body: input }),
      },
      nutrition: {
        get: () => request<Record<string, unknown>>('/preferences/nutrition'),
        update: (input: Record<string, unknown>) =>
          request<Record<string, unknown>>('/preferences/nutrition', { method: 'PATCH', body: input }),
      },
      prayer: {
        get: () => request<Record<string, unknown>>('/preferences/prayer'),
        update: (input: Record<string, unknown>) =>
          request<Record<string, unknown>>('/preferences/prayer', { method: 'PATCH', body: input }),
      },
      fasting: {
        get: () => request<Record<string, unknown>>('/preferences/fasting'),
        update: (input: Record<string, unknown>) =>
          request<Record<string, unknown>>('/preferences/fasting', { method: 'PATCH', body: input }),
      },
      ramadan: {
        get: () => request<Record<string, unknown>>('/preferences/ramadan'),
        update: (input: Record<string, unknown>) =>
          request<Record<string, unknown>>('/preferences/ramadan', { method: 'PATCH', body: input }),
      },
      routine: {
        get: () => request<Record<string, unknown>>('/preferences/routine'),
        update: (input: Record<string, unknown>) =>
          request<Record<string, unknown>>('/preferences/routine', { method: 'PATCH', body: input }),
      },
      notifications: {
        get: () => request<Record<string, unknown>>('/preferences/notifications'),
        update: (input: Record<string, unknown>) =>
          request<Record<string, unknown>>('/preferences/notifications', { method: 'PATCH', body: input }),
      },
      constraints: {
        get: () => request<Record<string, unknown>>('/preferences/constraints'),
        update: (input: Record<string, unknown>) =>
          request<Record<string, unknown>>('/preferences/constraints', { method: 'PATCH', body: input }),
      },
    },
    account: {
      identities: () => request<Array<{ provider: string; connectedAt: string }>>('/account/identities'),
      sessions: () => request<AccountSessionInfo[]>('/account/sessions'),
      revokeSession: (id: string) =>
        request<{ revoked: boolean; sessionId: string }>(`/account/sessions/${id}`, { method: 'DELETE' }),
      signOutAll: (keepCurrent = false) =>
        request<{ signedOut: boolean; revokedSessions: number }>('/account/sign-out-all', {
          body: { keepCurrent },
        }),
      requestExport: () => request<ExportGrant>('/account/export', { body: {} }),
      downloadExport: (downloadPath: string) => {
        const normalized = downloadPath.replace(/^\/api\/v1/, '');
        return request<Record<string, unknown>>(normalized, { method: 'GET' });
      },
      delete: (input: { confirmation: 'DELETE'; password?: string; reason?: string }) =>
        request<{ deleted: boolean; deletionRequestId: string }>('/account', {
          method: 'DELETE',
          body: input,
        }),
      changeEmail: (input: { email: string; password?: string }) =>
        request<{
          changed: boolean;
          email: string;
          requiresEmailVerification: boolean;
          emailVerification?: EmailVerificationInfo;
        }>('/account/email', { body: input }),
      changePassword: (input: { currentPassword?: string; newPassword: string }) =>
        request<{ changed: boolean; revokedOtherSessions: number }>('/account/password', { body: input }),
      consents: () => request<ApiConsent[]>('/account/consents'),
      recordConsent: (input: { consentType: string; granted: boolean; version: string }) =>
        request<{ recorded: boolean }>('/account/consents', { body: input }),
    },
    sync: {
      status: () =>
        request<{
          serverTime: string;
          accountId: string;
          pendingOperations: number;
          totalOperations: number;
          lastSyncedAt: string | null;
          guestMigrationSupported: boolean;
        }>('/sync/status'),
      guestMigration: (input: Record<string, unknown>) =>
        request<GuestMigrationResult>('/sync/guest-migration', { body: input }),
    },
    goals: {
      get: () => request<UserGoals>('/goals'),
      update: (input: Partial<UserGoals>) => request<UserGoals>('/goals', { method: 'PUT', body: input }),
    },
    dashboard: {
      get: (localDate?: ISODate) => request<DashboardSummary>('/dashboard', { query: { localDate } }),
    },
    foods: {
      list: (query?: { q?: string; category?: string; cuisine?: string; limit?: number; offset?: number }) =>
        request<Food[]>('/foods', { query }),
      get: (id: string) => request<Food>(`/foods/${id}`),
    },
    meals: {
      list: (localDate: ISODate) => request<MealLog[]>('/meals', { query: { localDate } }),
      create: (input: unknown) => request<MealLog>('/meals', { body: input }),
      remove: (id: string) => request<{ deleted: boolean }>(`/meals/${id}`, { method: 'DELETE' }),
    },
    nutrition: {
      summary: (localDate: ISODate) => request<Record<string, unknown>>('/nutrition', { query: { localDate } }),
    },
    hydration: {
      list: (localDate: ISODate) => request<HydrationLog[]>('/hydration', { query: { localDate } }),
      create: (input: { amountMl: number; localDate: ISODate; timezone?: string; source?: string }) =>
        request<HydrationLog>('/hydration', { body: input }),
    },
    recipes: {
      list: () => request<Array<Record<string, unknown>>>('/recipes'),
    },
    mealPlans: {
      list: () => request<Array<Record<string, unknown>>>('/meal-plans'),
    },
    exercises: {
      list: (query?: { muscleGroup?: string; equipment?: string; limit?: number; offset?: number }) =>
        request<Exercise[]>('/exercises', { query }),
      get: (id: string) => request<Exercise>(`/exercises/${id}`),
    },
    workouts: {
      list: (query?: { level?: string; location?: string; limit?: number; offset?: number }) =>
        request<Workout[]>('/workouts', { query }),
      get: (id: string) => request<Workout>(`/workouts/${id}`),
      programs: () => request<WorkoutProgram[]>('/workouts/programs'),
    },
    workoutSessions: {
      list: (limit = 20) => request<WorkoutSession[]>('/workout-sessions', { query: { limit } }),
      create: (input: { workoutId: string; localDate: ISODate; timezone?: string }) =>
        request<WorkoutSession>('/workout-sessions', { body: input }),
      get: (id: string) => request<WorkoutSession>(`/workout-sessions/${id}`),
      update: (id: string, input: { status?: string; durationSeconds?: number; sets?: WorkoutSetLog[]; notes?: string }) =>
        request<WorkoutSession>(`/workout-sessions/${id}`, { method: 'PATCH', body: input }),
      complete: (id: string, input: { durationSeconds: number; sets: WorkoutSetLog[]; notes?: string }) =>
        request<WorkoutSession>(`/workout-sessions/${id}/complete`, { body: input }),
    },
    progress: {
      overview: (period: '7d' | '30d' | '90d' | '1y' | 'all') =>
        request<ProgressOverview>('/progress', { query: { period } }),
    },
    weight: {
      list: (limit = 90) => request<WeightLog[]>('/weight', { query: { limit } }),
      create: (input: { weightKg: number; localDate: ISODate; timezone?: string; note?: string }) =>
        request<WeightLog>('/weight', { body: input }),
    },
    fasting: {
      get: (localDate?: ISODate) =>
        request<{ preferences: FastingPreferences; logs: FastingLog[] }>('/fasting', { query: { localDate } }),
      updatePreferences: (input: Partial<FastingPreferences>) =>
        request<FastingPreferences>('/fasting/preferences', { method: 'PUT', body: input }),
      log: (input: { localDate: ISODate; fastingType: FastingType; status: string; note?: string }) =>
        request<FastingLog>('/fasting/logs', { body: input }),
    },
    prayer: {
      get: (localDate?: ISODate) =>
        request<{ schedule: PrayerSchedule; preferences: PrayerPreferences }>('/prayer', { query: { localDate } }),
      updatePreferences: (input: Partial<PrayerPreferences>) =>
        request<PrayerPreferences>('/prayer/preferences', { method: 'PUT', body: input }),
    },
    ramadan: {
      get: (localDate?: ISODate) => request<Record<string, unknown>>('/ramadan', { query: { localDate } }),
      updatePreferences: (input: Record<string, unknown>) =>
        request<Record<string, unknown>>('/ramadan/preferences', { method: 'PUT', body: input }),
    },
    coach: {
      personalities: () => request<Array<Record<string, unknown>>>('/coach/personalities'),
      send: (input: { conversationId?: string; personalityId: CoachPersonalityId; message: string }) =>
        request<{ conversationId: string; reply: AiMessage; card?: AiCard }>('/coach/messages', { body: input }),
    },
    ai: {
      analyzeFood: (input: { mode: 'food' | 'barcode' | 'label' | 'text'; description?: string; hasImage?: boolean }) =>
        request<FoodAnalysisResult>('/ai/food-analysis', { body: input }),
      usage: () => request<AiUsageSummary>('/ai/usage'),
    },
    subscriptions: {
      plans: () => request<SubscriptionPlan[]>('/subscriptions/plans'),
      current: () => request<SubscriptionState>('/subscriptions/current'),
      select: (planId: string) => request<SubscriptionState>('/subscriptions/select', { body: { planId } }),
      restore: () => request<never>('/subscriptions/restore', { method: 'POST' }),
    },
    notifications: {
      list: () => request<NotificationItem[]>('/notifications'),
      markRead: (input: { ids?: string[]; all?: boolean }) =>
        request<{ updated: number }>('/notifications/read', { body: input }),
    },
    achievements: {
      list: () => request<Array<{ achievement: Achievement; progress: UserAchievement }>>('/achievements'),
    },
    settings: {
      get: () => request<UserPreferences>('/settings'),
      update: (input: Partial<UserPreferences>) => request<UserPreferences>('/settings', { method: 'PUT', body: input }),
    },
  };
}

export type SunnahApiClient = ReturnType<typeof createApiClient>;

// Additional convenience types kept here for UI settings forms.
export type ThemePreferenceInput = ThemePreference;
export type UnitsInput = MeasurementUnits;
