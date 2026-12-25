import { Router } from 'express';
import {
  getPromotions,
  createPromotion,
  updatePromotion,
  deletePromotion,
} from '../controllers/promotionController.js';
import { authenticate, authorize, optionalAuth } from '../middlewares/Auth.js';

const router = Router();

// Public (gắn req.user nếu có token hợp lệ)
router.get('/promotions', optionalAuth, getPromotions);

// Host / Admin
router.post('/promotions', authenticate, authorize('HOST', 'ADMIN'), createPromotion);
router.patch('/promotions/:id', authenticate, authorize('HOST', 'ADMIN'), updatePromotion);
router.delete('/promotions/:id', authenticate, authorize('HOST', 'ADMIN'), deletePromotion);

export default router;