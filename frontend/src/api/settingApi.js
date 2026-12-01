import { request } from './client';

export const settingApi = {
  getProfit() {
    return request('/settings/profit');
  },
  updateGlobalProfit(payload = {}) {
    const nextPayload = { ...payload };
    if (
      nextPayload.defaultProfitPercent !== undefined &&
      nextPayload.defaultProfitPercent !== null &&
      nextPayload.defaultProfitPercent !== ''
    ) {
      nextPayload.defaultProfitPercent = Number(nextPayload.defaultProfitPercent);
    }
    if (nextPayload.applyToExisting !== undefined) {
      nextPayload.applyToExisting = Boolean(nextPayload.applyToExisting);
    }
    return request('/settings/profit', {
      method: 'PATCH',
      body: nextPayload,
    });
  },
};