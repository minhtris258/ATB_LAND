import { Router } from 'express';
import {
  getVouchers,
  createVoucher,
  updateVoucher,
  previewVoucher,
  deleteVoucher,
} from '../controllers/voucherController.js';
import { authenticate, authorize, optionalAuth } from '../middlewares/Auth.js';

const router = Router();

// Các route tĩnh phải nằm trước mọi route có tham số động /:id
router.post('/vouchers/preview', optionalAuth, previewVoucher);

// Host / Admin
router.get('/vouchers', authenticate, authorize('HOST', 'ADMIN'), getVouchers);
router.post('/vouchers', authenticate, authorize('HOST', 'ADMIN'), createVoucher);
router.patch('/vouchers/:id', authenticate, authorize('HOST', 'ADMIN'), updateVoucher);

// Admin
router.delete('/vouchers/:id', authenticate, authorize('ADMIN'), deleteVoucher);

export default router;