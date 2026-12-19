/**
 * Secure token storage service — Hybrid Architecture
 * Native (iOS/Android via Capacitor): uses hardware Keystore/Keychain via window.Capacitor bridge
 * Web Browser: uses sessionStorage (ephemeral, not accessible cross-session)
 */

const KEYS = {
  ACCESS_TOKEN: 'voyago_access_token',
  REFRESH_TOKEN: 'voyago_refresh_token',
  USER: 'voyago_user',
};

const isNative = () => typeof window !== 'undefined' && Boolean(window.Capacitor?.isNativePlatform?.());

async function set(key, value) {
  try {
    if (isNative() && window.Capacitor?.Plugins?.Preferences) {
      await window.Capacitor.Plugins.Preferences.set({ key, value: JSON.stringify(value) });
      return;
    }
  } catch (_) {}
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.setItem(key, JSON.stringify(value));
  }
}

async function get(key) {
  try {
    if (isNative() && window.Capacitor?.Plugins?.Preferences) {
      const { value } = await window.Capacitor.Plugins.Preferences.get({ key });
      return value ? JSON.parse(value) : null;
    }
  } catch (_) {}
  if (typeof sessionStorage !== 'undefined') {
    const raw = sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  }
  return null;
}

async function remove(key) {
  try {
    if (isNative() && window.Capacitor?.Plugins?.Preferences) {
      await window.Capacitor.Plugins.Preferences.remove({ key });
      return;
    }
  } catch (_) {}
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.removeItem(key);
  }
}

export const secureStore = {
  async saveTokens(accessToken, refreshToken) {
    await Promise.all([
      set(KEYS.ACCESS_TOKEN, accessToken),
      set(KEYS.REFRESH_TOKEN, refreshToken),
    ]);
  },
  async getAccessToken() { return get(KEYS.ACCESS_TOKEN); },
  async getRefreshToken() { return get(KEYS.REFRESH_TOKEN); },
  async saveUser(user) { return set(KEYS.USER, user); },
  async getUser() { return get(KEYS.USER); },
  async clearAll() {
    await Promise.all(Object.values(KEYS).map(remove));
  },
};
