import express from 'express';
import multer from 'multer';
import { uploadMediaFiles } from '../controllers/uploadController.js';

const router = express.Router();
const maxMb = Number(process.env.MAX_UPLOAD_MB || 100);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxMb * 1024 * 1024 },
});

function handleMulterUpload(req, res, next) {
  upload.array('files', 20)(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        success: false,
        message: `File vượt quá giới hạn cho phép (${maxMb}MB).`,
      });
    }
    return res.status(400).json({
      success: false,
      message: err.message || 'Lỗi xử lý file tải lên.',
    });
  });
}

router.post('/media', handleMulterUpload, uploadMediaFiles);
router.post('/images', handleMulterUpload, uploadMediaFiles);

export default router;