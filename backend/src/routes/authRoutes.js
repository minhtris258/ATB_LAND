import express from 'express';
import { register, login, toggleSavedListing, getMe  } from '../controllers/authController.js';
import { authenticateToken } from '../middlewares/Auth.js';

const router = express.Router();

router.post('/auth/register', register);
router.post('/auth/login', login);
router.get('/auth/me', authenticateToken, getMe);
router.post('/auth/saved/:accommodationId', authenticateToken, toggleSavedListing);

export default router;