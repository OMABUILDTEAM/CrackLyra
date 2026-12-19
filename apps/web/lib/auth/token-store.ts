const DEV_TOKEN_KEY = "cracklyra.dev_access_token";

export function readStoredDevToken(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const value = window.localStorage.getItem(DEV_TOKEN_KEY);
    return value && value.trim() ? value.trim() : null;
  } catch {
    return null;
  }
}

export function writeStoredDevToken(token: string | null): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    if (token && token.trim()) {
      window.localStorage.setItem(DEV_TOKEN_KEY, token.trim());
    } else {
      window.localStorage.removeItem(DEV_TOKEN_KEY);
    }
  } catch {
    // Ignore storage quota/privacy mode failures.
  }
}
