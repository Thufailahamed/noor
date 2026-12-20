/** Build-time settings with no app imports, so any module can read them without an import cycle. */
const configured = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '');
/** Plain HTTP is accepted only for a server on this machine, for development. */
export const API_URL = configured && /^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$)/.test(configured) ? configured : null;
