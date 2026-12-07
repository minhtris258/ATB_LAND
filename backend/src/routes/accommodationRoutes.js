import { Router } from 'express';
import {
  getAccommodations,
  getAccommodationDetail,
  createAccommodation,
  reportAccommodation,
  updateAccommodationStatus,
  updateAccommodationProfit,
  bulkUpdateAccommodationProfit,
  getMyAccommodations,
  updateAccommodation,
} from '../controllers/accommodationController.js';
import { authenticate, authorize, optionalAuth } from '../middlewares/Auth.js';

const router = Router();

// Public (gắn req.user nếu có token hợp lệ)
router.get('/accommodations', optionalAuth, getAccommodations);
router.get('/accommodations/mine', authenticate, getMyAccommodations);
router.get('/accommodations/:idOrSlug', getAccommodationDetail);
router.post('/accommodations/:id/report', reportAccommodation);

// Host / Admin
router.post('/accommodations', authenticate, authorize('HOST', 'ADMIN'), createAccommodation);
router.patch('/accommodations/:id/status', authenticate, authorize('ADMIN'), updateAccommodationStatus);
router.patch('/accommodations/:id/profit', authenticate, authorize('ADMIN'), updateAccommodationProfit);
router.patch(
  '/accommodations/bulk-profit',
  authenticate,
  authorize('ADMIN'),
  bulkUpdateAccommodationProfit
);
router.patch('/accommodations/:id', authenticate, authorize('HOST', 'ADMIN'), updateAccommodation);
router.put('/accommodations/:id', authenticate, authorize('HOST', 'ADMIN'), updateAccommodation);

export default router;