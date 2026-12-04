import { request } from './client';

export function saveAuthSession({ token, user }) {
  if (token) localStorage.setItem('token', token);
  if (user) localStorage.setItem('user', JSON.stringify(user));
  window.dispatchEvent(new Event('auth-changed'));
}

export function clearAuthSession() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  sessionStorage.removeItem('token');
  window.dispatchEvent(new Event('auth-changed'));
}

function readLocalUser() {
  try {
    const raw = localStorage.getItem('user');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.user || parsed?.data || parsed || null;
  } catch {
    return null;
  }
}

export const authApi = {
  register(payload) {
    return request('/auth/register', { method: 'POST', body: payload });
  },

  async registerAndLogin(payload) {
    const res = await request('/auth/register', { method: 'POST', body: payload });
    let token = res.token || res.data?.token;
    let user = res.user || res.data?.user;

    if (!token && payload?.email && payload?.password) {
      const loginRes = await this.login({
        identifier: payload.email,
        email: payload.email,
        password: payload.password,
      });
      token = loginRes.token || loginRes.data?.token;
      user = loginRes.user || loginRes.data?.user || user;
    }

    const finalUser = {
      ...(user || {}),
      email: user?.email || payload?.email,
      role: user?.role || payload?.role || 'GUEST',
      savedListings: Array.isArray(user?.savedListings) ? user.savedListings : [],
    };

    saveAuthSession({ token, user: finalUser });
    return { ...res, token, user: finalUser };
  },

  async login(payload) {
    const res = await request('/auth/login', { method: 'POST', body: payload });
    const token = res.token || res.data?.token;
    let user = res.user || res.data?.user;

    if (token) {
      saveAuthSession({ token, user });
      try {
        const meRes = await request('/auth/me');
        const meUser = meRes?.user || meRes?.data?.user || meRes?.data || null;
        if (meUser) {
          user = {
            ...(user || {}),
            ...meUser,
            savedListings: Array.isArray(meUser.savedListings)
              ? meUser.savedListings
              : Array.isArray(user?.savedListings)
                ? user.savedListings
                : [],
          };
          saveAuthSession({ token, user });
        }
      } catch {
        // Giữ nguyên user từ phản hồi /auth/login nếu chưa có /auth/me
      }
    }

    return { ...res, token, user };
  },

  async me() {
    const res = await request('/auth/me');
    const currentUser = readLocalUser();
    const fetchedUser = res?.user || res?.data?.user || res?.data || null;
    if (fetchedUser && currentUser) {
      saveAuthSession({
        user: {
          ...currentUser,
          ...fetchedUser,
          savedListings: Array.isArray(fetchedUser.savedListings)
            ? fetchedUser.savedListings
            : currentUser.savedListings || [],
        },
      });
    }
    return res;
  },

  logout() {
    clearAuthSession();
  },

  async toggleSavedListing(accommodationId, options = {}) {
    const res = await request(`/auth/saved/${accommodationId}`, {
      method: 'POST',
      ...(options && Object.keys(options).length > 0 ? { body: options } : {}),
    });

    const currentUser = readLocalUser();
    if (currentUser) {
      let nextSaved = Array.isArray(res?.savedListings)
        ? res.savedListings
        : Array.isArray(currentUser.savedListings)
          ? [...currentUser.savedListings]
          : [];

      if (!Array.isArray(res?.savedListings)) {
        const idStr = String(accommodationId);
        const existed = nextSaved.some(
          (entry) => String(typeof entry === 'object' ? entry._id || entry.id : entry) === idStr
        );
        nextSaved = existed
          ? nextSaved.filter(
              (entry) => String(typeof entry === 'object' ? entry._id || entry.id : entry) !== idStr
            )
          : [...nextSaved, idStr];
      }

      saveAuthSession({
        user: {
          ...currentUser,
          savedListings: nextSaved,
        },
      });
    }

    return res;
  },
};