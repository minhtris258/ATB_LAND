import fs from 'fs/promises';
import path from 'path';
import { v2 as cloudinary } from 'cloudinary';

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Thư mục lưu file cục bộ chờ đồng bộ lên NAS sau này
export const NAS_STAGING_DIR =
  process.env.NAS_STAGING_DIR || path.resolve(process.cwd(), 'uploads', 'nas-staging');

export async function uploadMediaFiles(req, res) {
  try {
    const files = Array.isArray(req.files) ? req.files : [];
    if (files.length === 0) {
      return res.status(400).json({ success: false, message: 'Chưa chọn file ảnh hoặc video.' });
    }

    await fs.mkdir(NAS_STAGING_DIR, { recursive: true });

    const uploaded = [];
    for (const file of files) {
      const isVideo = file.mimetype.startsWith('video/');
      const mediaType = isVideo ? 'video' : 'image';

      // 1. Giữ bản sao file trên disk (NAS staging) nếu dùng memoryStorage
      const safeName = `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const localNasPath = path.join(NAS_STAGING_DIR, mediaType, safeName);
      await fs.mkdir(path.dirname(localNasPath), { recursive: true });

      if (file.buffer) {
        await fs.writeFile(localNasPath, file.buffer);
      } else if (file.path) {
        await fs.copyFile(file.path, localNasPath);
      }

      // 2. Upload lên Cloudinary
      const cloudResult = file.buffer
        ? await new Promise((resolve, reject) => {
            const stream = cloudinary.uploader.upload_stream(
              {
                folder: `atb-land/${mediaType}s`,
                resource_type: isVideo ? 'video' : 'image',
              },
              (err, result) => (err ? reject(err) : resolve(result))
            );
            stream.end(file.buffer);
          })
        : await cloudinary.uploader.upload(file.path, {
            folder: `atb-land/${mediaType}s`,
            resource_type: isVideo ? 'video' : 'image',
          });

      // Nếu dùng diskStorage tạm, xóa file temp sau khi đã copy sang NAS_STAGING_DIR
      if (file.path) {
        await fs.unlink(file.path).catch(() => {});
      }

      uploaded.push({
        url: cloudResult.secure_url,
        publicId: cloudResult.public_id,
        type: mediaType,
        caption: file.originalname.replace(/\.[^/.]+$/, ''),
        nasPath: localNasPath,
      });
    }

    return res.status(201).json({ success: true, data: uploaded });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
}