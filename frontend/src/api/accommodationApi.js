import { request } from './client';

export const accommodationApi = {
  getAll(params = {}) {
    return request('/accommodations', { params });
  },
  getMine() {
    return request('/accommodations/mine');
  },
  getById(idOrSlug, params = {}) {
    return request(`/accommodations/${idOrSlug}`, { params });
  },
  getDetail(idOrSlug, params = {}) {
    return request(`/accommodations/${idOrSlug}`, { params });
  },
  create(payload) {
    return request('/accommodations', { method: 'POST', body: payload });
  },
  update(id, payload) {
    return request(`/accommodations/${id}`, { method: 'PATCH', body: payload });
  },
  updateStatus(id, status) {
    return request(`/accommodations/${id}/status`, { method: 'PATCH', body: { status } });
  },
  updateProfit(id, defaultProfitPercent) {
    return request(`/accommodations/${id}/profit`, {
      method: 'PATCH',
      body: { defaultProfitPercent: Number(defaultProfitPercent) },
    });
  },
  bulkUpdateProfit(category, defaultProfitPercent) {
    return request('/accommodations/bulk-profit', {
      method: 'PATCH',
      body: { category, defaultProfitPercent: Number(defaultProfitPercent) },
    });
  },
  report(id, payload = {}) {
    return request(`/accommodations/${id}/report`, { method: 'POST', body: payload });
  },
};