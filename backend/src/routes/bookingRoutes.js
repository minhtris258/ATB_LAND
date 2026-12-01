import { Router } from 'express';
import {
  getAvailability,
  createBooking,
  getBookings,
  getHourlyAvailability,
} from '../controllers/bookingController.js';
import { optionalAuth } from '../middlewares/Auth.js';

const router = Router();

// Các route tĩnh phải nằm trước mọi route có tham số động /:id
router.get('/bookings/hourly-availability', getHourlyAvailability);
router.get('/bookings/availability', getAvailability);
router.get('/bookings', optionalAuth, getBookings);
router.post('/bookings', optionalAuth, createBooking);

export default router;