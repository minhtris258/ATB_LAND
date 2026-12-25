export { API_BASE_URL, getAuthToken, request } from './client';
export { authApi, saveAuthSession, clearAuthSession } from './authApi';
export { amenityApi } from './amenityApi';
export { accommodationApi } from './accommodationApi';
export { roomTypeApi } from './roomTypeApi';
export { rentalRoomApi } from './rentalRoomApi';
export { bookingApi } from './bookingApi';
export { promotionApi } from './promotionApi';
export { voucherApi } from './voucherApi';
export { ratingApi } from './ratingApi';
export { mapApi } from './mapApi';
export { uploadApi } from './uploadApi';
export { settingApi } from './settingApi';
export { userApi } from './userApi';
export { uploadMedia } from './upload';

import { authApi } from './authApi';
import { amenityApi } from './amenityApi';
import { accommodationApi } from './accommodationApi';
import { roomTypeApi } from './roomTypeApi';
import { rentalRoomApi } from './rentalRoomApi';
import { bookingApi } from './bookingApi';
import { promotionApi } from './promotionApi';
import { voucherApi } from './voucherApi';
import { ratingApi } from './ratingApi';
import { mapApi } from './mapApi';
import { uploadApi } from './uploadApi';
import { settingApi } from './settingApi';
import { userApi } from './userApi';

export const api = {
  auth: authApi,
  amenities: amenityApi,
  accommodations: accommodationApi,
  roomTypes: roomTypeApi,
  rentalRooms: rentalRoomApi,
  bookings: bookingApi,
  promotions: promotionApi,
  vouchers: voucherApi,
  ratings: ratingApi,
  map: mapApi,
  upload: uploadApi,
  settings: settingApi,
  users: userApi,
};

export default api;