import { request } from './client';

export const userApi = {
  getAll(params = {}) {
    const query = new URLSearchParams();
    if (params.role && params.role !== 'ALL') query.set('role', params.role);
    if (params.status && params.status !== 'ALL') query.set('status', params.status);
    if (params.search) query.set('search', params.search);
    const qs = query.toString();
    return request(`/users${qs ? `?${qs}` : ''}`);
  },
  create(payload) {
    return request('/users', { method: 'POST', body: payload });
  },
  update(id, payload) {
    return request(`/users/${id}`, { method: 'PUT', body: payload });
  },
  updateStatus(id, status) {
    return request(`/users/${id}/status`, { method: 'PATCH', body: { status } });
  },
  updateRole(id, role) {
    return request(`/users/${id}/role`, { method: 'PATCH', body: { role } });
  },
  verifyHost(id, isVerified) {
    return request(`/users/${id}/verify-host`, { method: 'PATCH', body: { isVerified } });
  },
  updatePassword(id, newPassword) {
    return request(`/users/${id}/password`, {
      method: 'PATCH',
      body: { newPassword, password: newPassword },
    });
  },
  changeMyPassword(payload) {
    return request('/users/me/change-password', {
      method: 'POST',
      body: payload,
    });
  },
  forgotPassword(payload) {
    return request('/users/forgot-password', {
      method: 'POST',
      body: payload,
    });
  },
  resetPassword(payload) {
    return request('/users/reset-password', {
      method: 'POST',
      body: payload,
    });
  },
  remove(id) {
    return request(`/users/${id}`, { method: 'DELETE' });
  },
  getHostPromotionSummary(hostId = '') {
  const params = hostId ? { hostId } : undefined;
  return request('/users/host-promotion-summary', { params });
},
};