import express from 'express';
import {
  getRoomsByAccommodation,
  createRoom,
  updateRoom,
  deleteRoom,
} from '../controllers/roomController.js';
import { authenticate, authorize } from '../middlewares/Auth.js';

const router = express.Router();

router.get('/accommodations/:accommodationId/rooms', getRoomsByAccommodation);

router.post(
  '/accommodations/:accommodationId/rooms',
  authenticate,
  authorize('HOST', 'ADMIN'),
  createRoom
);
router.patch('/rooms/:roomId', authenticate, authorize('HOST', 'ADMIN'), updateRoom);
router.delete('/rooms/:roomId', authenticate, authorize('HOST', 'ADMIN'), deleteRoom);

export default router;