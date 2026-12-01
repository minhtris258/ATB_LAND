import { Router } from 'express';
import { getProfitSetting, updateGlobalProfitSetting } from '../controllers/settingController.js';
import { authenticate, authorize } from '../middlewares/Auth.js';

const router = Router();
router.get('/profit', authenticate, getProfitSetting);
router.patch('/profit', authenticate, authorize('ADMIN'), updateGlobalProfitSetting);
export default router;