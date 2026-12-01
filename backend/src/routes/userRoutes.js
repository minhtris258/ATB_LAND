import { Router } from 'express';
import {
  getAllUsers,
  createUser,
  updateUser,
  updateUserRole,
  updateUserStatus,
  verifyHostUser,
  deleteUser,
} from '../controllers/userController.js';
import { authenticate, authorize } from '../middlewares/Auth.js';

const router = Router();

router.use(authenticate, authorize('ADMIN'));

router.get('/', getAllUsers);
router.post('/', createUser);
router.put('/:id', updateUser);
router.patch('/:id/role', updateUserRole);
router.patch('/:id/status', updateUserStatus);
router.patch('/:id/verify-host', verifyHostUser);
router.delete('/:id', deleteUser);

export default router;