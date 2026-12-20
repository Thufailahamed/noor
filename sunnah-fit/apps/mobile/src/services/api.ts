import { createApiClient } from '@sunnahfit/api-client';
import { mobileConfig } from '@/config';
import { getSessionToken } from './authToken';

/** Shared API client. Session tokens are read from SecureStore at request time. */
export const apiClient = createApiClient({
  baseUrl: mobileConfig.apiUrl,
  getToken: getSessionToken,
});
