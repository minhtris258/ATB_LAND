import express from 'express';
import multer from 'multer';
import { uploadMediaFiles } from '../controllers/uploadController.js';

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 }, // 100MB cho video
});

// Hỗ trợ cả /api/upload/media và /api/upload/images nếu client gọi tên cũ
router.post('/media', upload.array('files', 20), uploadMediaFiles);
router.post('/images', upload.array('files', 20), uploadMediaFiles);

export default router;