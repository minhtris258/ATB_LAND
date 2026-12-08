import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { v2 as cloudinary } from 'cloudinary';

console.log('[UPLOAD_DEBUG]', {
  hasVer: Boolean(process.env.VERCEL),
  cloudName: JSON.stringify(process.env.CLOUDINARY_CLOUD_NAME),
  apiKeyLen: (process.env.CLOUDINARY_API_KEY || '').trim().length,
  apiSecretLen: (process.env.CLOUDINARY_API_SECRET || '').trim().length,
  cloudinaryKeys: Object.keys(process.env).filter((k) => k.includes('CLOUD')),
});
const IS_VERCEL = Boolean(process.env.VERCEL);
const ENABLE_LOCAL_NAS =
  process.env.ENABLE_LOCAL_NAS_STAGING === 'true' || !IS_VERCEL;

export const NAS_STAGING_DIR =
  process.env.NAS_STAGING_DIR ||
  (IS_VERCEL
    ? path.join(os.tmpdir(), 'atb-land-nas-staging')
    : path.resolve(process.cwd(), 'uploads', 'nas-staging'));

export async function uploadMediaFiles(req, res) {
  try {
    cloudinary.config({
      cloud_name: (process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
      api_key: (process.env.CLOUDINARY_API_KEY || '').trim(),
      api_secret: (process.env.CLOUDINARY_API_SECRET || '').trim(),
    });

    const files = Array.isArray(req.files) ? req.files : [];
    if (files.length === 0) {
      return res
        .status(400)
        .json({ success: false, message: 'Chưa chọn file ảnh hoặc video.' });
    }

    if (ENABLE_LOCAL_NAS) {
      await fs.mkdir(NAS_STAGING_DIR, { recursive: true }).catch(() => {});
    }

    const uploaded = [];
    for (const file of files) {
      const isVideo = String(file.mimetype || '').startsWith('video/');
      const mediaType = isVideo ? 'video' : 'image';
      let localNasPath = '';

      if (ENABLE_LOCAL_NAS) {
        const safeName = `${Date.now()}-${String(file.originalname || 'file').replace(
          /[^a-zA-Z0-9._-]/g,
          '_'
        )}`;
        localNasPath = path.join(NAS_STAGING_DIR, mediaType, safeName);
        await fs.mkdir(path.dirname(localNasPath), { recursive: true }).catch(() => {});

        if (file.buffer) {
          await fs.writeFile(localNasPath, file.buffer).catch(() => {});
        } else if (file.path) {
          await fs.copyFile(file.path, localNasPath).catch(() => {});
        }
      }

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

      if (file.path) {
        await fs.unlink(file.path).catch(() => {});
      }

      uploaded.push({
        url: cloudResult.secure_url,
        publicId: cloudResult.public_id,
        type: mediaType,
        caption: String(file.originalname || '').replace(/\.[^/.]+$/, ''),
        nasPath: localNasPath,
      });
    }

    return res.status(201).json({ success: true, data: uploaded });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
}