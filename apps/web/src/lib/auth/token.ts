const ACCESS_TOKEN_KEY = "cachecraft.accessToken";
const REFRESH_TOKEN_KEY = 'cachecraft.refreshToken';

export const UNAUTHORIZED_EVENT = "cachecraft:unauthorized";

function canUseStorage(): boolean {
  return typeof window !== "undefined";
}

export function readAccessToken(): string | null {
  if (!canUseStorage()) return null;
  return localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function readRefreshToken(): string | null {
  if (!canUseStorage()) return null;
  return localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function writeTokens(
  accessToken: string,
  refreshToken: string,
): void {
  if (!canUseStorage()) return;

  localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
}

export function clearTokens(): void {
  if (!canUseStorage()) return;

  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
}

export function writeAccessToken(token: string): void {
  if (!canUseStorage()) {
    return;
  }

  try {
    window.localStorage.setItem(ACCESS_TOKEN_KEY, token);
  } catch {
    return;
  }
}

export function emitUnauthorized(): void {
  if (!canUseStorage()) return;

  window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
}
