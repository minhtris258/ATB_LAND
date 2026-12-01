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
} from '../controllers/accommodationController.js';
import { authenticate, authorize } from '../middlewares/Auth.js';

const router = Router();

// Public
router.get('/accommodations', getAccommodations);
router.get('/accommodations/mine', authenticate, getMyAccommodations);
router.get('/accommodations/:idOrSlug', getAccommodationDetail);
router.post('/accommodations/:id/report', reportAccommodation);

// Host / Admin

router.post('/accommodations', authenticate, authorize('HOST', 'ADMIN'), createAccommodation);
router.patch('/accommodations/:id/status', authenticate, authorize('ADMIN'), updateAccommodationStatus);
router.patch('/accommodations/:id/profit',authenticate, authorize('ADMIN'), updateAccommodationProfit);
router.patch('accommodations/bulk-profit',authenticate, authorize('ADMIN'), bulkUpdateAccommodationProfit);//Cập nhật hàng loạt % lợi nhuận theo loại hình (ALL | HOTEL | RESORT | HOMESTAY)


export default router;