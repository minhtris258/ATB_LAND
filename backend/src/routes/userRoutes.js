import { Router } from 'express';
import {
  getAllUsers,
  createUser,
  updateUser,
  updateUserRole,
  updateUserStatus,
  verifyHostUser,
  adminUpdateUserPassword,
  changeMyPassword,
  forgotPassword,
  resetPassword,
  deleteUser,
  getHostPromotionSummary
} from '../controllers/userController.js';
import { authenticate, authorize } from '../middlewares/Auth.js';

const router = Router();

// Quên mật khẩu (Public)
router.post('/users/forgot-password', forgotPassword);
router.post('/users/reset-password', resetPassword);

// User / Host / Admin tự đổi mật khẩu (yêu cầu nhập lại mật khẩu cũ)
router.post('/users/me/change-password', authenticate, changeMyPassword);
router.patch('/users/me/change-password', authenticate, changeMyPassword);

// Admin quản lý người dùng & đổi mật khẩu user
router.get('/users', authenticate, authorize('ADMIN'), getAllUsers);
router.post('/users', authenticate, authorize('ADMIN'), createUser);
router.get('/users/host-promotion-summary', authenticate, authorize('HOST', 'ADMIN'), getHostPromotionSummary);
router.put('/users/:id', authenticate, authorize('ADMIN'), updateUser);
router.patch('/users/:id/role', authenticate, authorize('ADMIN'), updateUserRole);
router.patch('/users/:id/status', authenticate, authorize('ADMIN'), updateUserStatus);
router.patch('/users/:id/verify-host', authenticate, authorize('ADMIN'), verifyHostUser);
router.patch('/users/:id/password', authenticate, authorize('ADMIN'), adminUpdateUserPassword);
router.delete('/users/:id', authenticate, authorize('ADMIN'), deleteUser);

export default router;