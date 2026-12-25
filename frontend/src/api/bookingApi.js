import { request } from './client';

export const bookingApi = {
  checkAvailability(params) {
    return request('/bookings/availability', { params });
  },
  getHourlyAvailability(params) {
    return request('/bookings/hourly-availability', { params });
  },
  create(payload) {
    return request('/bookings', { method: 'POST', body: payload });
  },
  getAll(params = {}) {
    return request('/bookings', { params });
  },
  updateStatus(id, body = {}) {
    return request(`/bookings/${id}/status`, { method: 'PATCH', body });
  },
  update(id, body = {}) {
    return request(`/bookings/${id}`, { method: 'PATCH', body });
  },
  cancel(id, body = {}) {
    return request(`/bookings/${id}/status`, {
      method: 'PATCH',
      body: { status: 'CANCELLED', ...body },
    });
  },
  previewVoucher(payload) {
  return request('/vouchers/preview', { method: 'POST', body: payload });
},
};