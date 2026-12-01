import { Router } from 'express';
import {
  getRoomTypesByAccommodation,
  createRoomType,
  updateRoomType,
  addRoomUnitToRoomType,
  addRatePackageToUnit,
  updateRatePackageInUnit,
  deleteRatePackageFromUnit,
  deleteRoomType,
  updatePackageProfit,
} from '../controllers/roomTypeController.js';
import { authenticate, authorize } from '../middlewares/Auth.js';

const router = Router();

router.get('/accommodations/:accommodationId/room-types', getRoomTypesByAccommodation);

router.post(
  '/accommodations/:accommodationId/room-types',
  authenticate,
  authorize('HOST', 'ADMIN'),
  createRoomType
);

router.patch('/room-types/:roomTypeId', authenticate, authorize('HOST', 'ADMIN'), updateRoomType);
router.delete('/room-types/:roomTypeId', authenticate, authorize('HOST', 'ADMIN'), deleteRoomType);

router.post(
  '/room-types/:roomTypeId/units',
  authenticate,
  authorize('HOST', 'ADMIN'),
  addRoomUnitToRoomType
);

router.post(
  '/room-types/:roomTypeId/units/:unitId/packages',
  authenticate,
  authorize('HOST', 'ADMIN'),
  addRatePackageToUnit
);

router.patch(
  '/room-types/:roomTypeId/units/:unitId/packages/:packageId',
  authenticate,
  authorize('HOST', 'ADMIN'),
  updateRatePackageInUnit
);

router.delete(
  '/room-types/:roomTypeId/units/:unitId/packages/:packageId',
  authenticate,
  authorize('HOST', 'ADMIN'),
  deleteRatePackageFromUnit
);

router.patch(
  '/room-types/:roomTypeId/units/:unitId/packages/:packageId/profit',
  authenticate,
  authorize('ADMIN'),
  updatePackageProfit
);

export default router;