import { Router } from 'express';
import {
  getAvailability,
  createBooking,
  getBookings,
  getHourlyAvailability,
  updateBooking,
  updateBookingStatus,
} from '../controllers/bookingController.js';
import { authenticateToken, optionalAuth } from '../middlewares/Auth.js';

const router = Router();

// Các route tĩnh phải nằm trước mọi route có tham số động /:id
router.get('/bookings/hourly-availability', getHourlyAvailability);
router.get('/bookings/availability', getAvailability);
router.get('/bookings', optionalAuth, getBookings);
router.post('/bookings', optionalAuth, createBooking);

// Cập nhật trạng thái & chỉnh sửa / hủy đặt phòng (Admin hoặc Host sở hữu)
router.patch('/bookings/:id/status', authenticateToken, updateBookingStatus);
router.patch('/bookings/:id', authenticateToken, updateBooking);

export default router;