/**
 * Unified authStore:
 * - Uses secureStore (Keychain/Keystore on native, sessionStorage on web)
 * - Supports BOTH login(accessToken, user, refreshToken) AND loginWithCredentials(email, password)
 * - Restores checkAuth() for Profile / Wallet refresh
 * - Exposes token & _accessToken consistently
 */
import { create } from 'zustand';
import { secureStore } from '../lib/secureStore';
import api from '../lib/axios';

export const useAuthStore = create((set, get) => ({
  user: null,
  role: null,
  token: null,
  _accessToken: null,
  isAuthenticated: false,
  isHydrated: false,

  initFromStorage: async () => {
    try {
      const [user, token] = await Promise.all([
        secureStore.getUser(),
        secureStore.getAccessToken(),
      ]);
      if (user && token) {
        set({
          user,
          role: user.role,
          token,
          _accessToken: token,
          isAuthenticated: true,
          isHydrated: true,
        });
        return;
      }
    } catch (_) {
      // Ignore corrupt storage entries
    }
    set({ isHydrated: true });
  },

  // Compatible with existing Login.jsx, Register.jsx, OTPInput.jsx
  login: async (accessToken, user, refreshToken = null) => {
    const existingRefresh = refreshToken ?? (await secureStore.getRefreshToken());
    await secureStore.saveTokens(accessToken, existingRefresh);
    await secureStore.saveUser(user);
    set({
      user,
      role: user?.role || null,
      token: accessToken,
      _accessToken: accessToken,
      isAuthenticated: Boolean(accessToken && user),
      isHydrated: true,
    });
    return user;
  },

  loginWithCredentials: async (email, password) => {
    const params = new URLSearchParams({ username: email, password });
    const { data } = await api.post('auth/login', params, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
    await get().login(data.access_token, data.user, data.refresh_token || null);
    return data;
  },

  checkAuth: async () => {
    const token = get()._accessToken || (await secureStore.getAccessToken());
    if (!token) return null;
    const { data } = await api.get('users/me');
    await secureStore.saveUser(data);
    set({
      user: data,
      role: data.role,
      token,
      _accessToken: token,
      isAuthenticated: true,
    });
    return data;
  },

  logout: async () => {
    try {
      if (get()._accessToken) {
        await api.post('auth/logout');
      }
    } catch (_) {
      // Ignore network/401 errors during logout
    }
    await secureStore.clearAll();
    set({
      user: null,
      role: null,
      token: null,
      _accessToken: null,
      isAuthenticated: false,
    });
  },

  refreshAccessToken: async () => {
    const refreshToken = await secureStore.getRefreshToken();
    if (!refreshToken) throw new Error('No refresh token');
    const { data } = await api.post('auth/refresh', { refresh_token: refreshToken });
    await secureStore.saveTokens(data.access_token, data.refresh_token || refreshToken);
    if (data.user) {
      await secureStore.saveUser(data.user);
    }
    set({
      token: data.access_token,
      _accessToken: data.access_token,
      user: data.user || get().user,
      role: data.user?.role || get().role,
      isAuthenticated: true,
    });
    return data.access_token;
  },

  updateUser: (user) => {
    secureStore.saveUser(user);
    set({ user, role: user.role });
  },

  getToken: () => get()._accessToken || get().token,
}));
