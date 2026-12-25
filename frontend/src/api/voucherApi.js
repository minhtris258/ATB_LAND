import { request } from './client';

export const voucherApi = {
  getAll(params = {}) {
    return request('/vouchers', { params });
  },
  preview(payload) {
    return request('/vouchers/preview', { method: 'POST', body: payload });
  },
  create(payload) {
    return request('/vouchers', { method: 'POST', body: payload });
  },
  update(id, payload) {
    return request(`/vouchers/${id}`, { method: 'PATCH', body: payload });
  },
  remove(id) {
    return request(`/vouchers/${id}`, { method: 'DELETE' });
  },
};