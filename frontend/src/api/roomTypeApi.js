import { request } from './client';

export const roomTypeApi = {
  getByAccommodation(accommodationId, params = {}) {
    return request(`/accommodations/${accommodationId}/room-types`, { params });
  },
  create(accommodationId, payload) {
    return request(`/accommodations/${accommodationId}/room-types`, {
      method: 'POST',
      body: payload,
    });
  },
  update(roomTypeId, payload) {
    return request(`/room-types/${roomTypeId}`, { method: 'PATCH', body: payload });
  },
  remove(roomTypeId) {
    return request(`/room-types/${roomTypeId}`, { method: 'DELETE' });
  },
  addUnit(roomTypeId, payload) {
    return request(`/room-types/${roomTypeId}/units`, { method: 'POST', body: payload });
  },
  updateUnit(roomTypeId, unitId, payload) {
    return request(`/room-types/${roomTypeId}/units/${unitId}`, {
      method: 'PATCH',
      body: payload,
    });
  },
  removeUnit(roomTypeId, unitId) {
    return request(`/room-types/${roomTypeId}/units/${unitId}`, {
      method: 'DELETE',
    });
  },
  addRatePackage(roomTypeId, unitId, payload) {
    return request(`/room-types/${roomTypeId}/units/${unitId}/packages`, {
      method: 'POST',
      body: payload,
    });
  },
  updateRatePackage(roomTypeId, unitId, packageId, payload) {
    return request(`/room-types/${roomTypeId}/units/${unitId}/packages/${packageId}`, {
      method: 'PATCH',
      body: payload,
    });
  },
  updatePackageProfit(roomTypeId, unitId, packageId, profitPercent) {
    return request(`/room-types/${roomTypeId}/units/${unitId}/packages/${packageId}/profit`, {
      method: 'PATCH',
      body: {
        profitPercent:
          profitPercent === '' || profitPercent === null ? null : Number(profitPercent),
      },
    });
  },
  removeRatePackage(roomTypeId, unitId, packageId) {
    return request(`/room-types/${roomTypeId}/units/${unitId}/packages/${packageId}`, {
      method: 'DELETE',
    });
  },
};