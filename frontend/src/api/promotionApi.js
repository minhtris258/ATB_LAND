import { request } from './client';

export const promotionApi = {
  getAll(params = {}) {
    return request('/promotions', { params });
  },
  create(payload) {
    return request('/promotions', { method: 'POST', body: payload });
  },
  update(id, payload) {
    return request(`/promotions/${id}`, { method: 'PATCH', body: payload });
  },
  remove(id) {
    return request(`/promotions/${id}`, { method: 'DELETE' });
  },
};