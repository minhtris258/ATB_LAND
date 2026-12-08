import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { v2 as cloudinary } from 'cloudinary';

function cleanEnv(val = '') {
  return String(val || '')
    .trim()
    .replace(/^["']+|["']+$/g, '');
}

function getNasStagingDir() {
  const isVercel = Boolean(process.env.VERCEL);
  if (process.env.NAS_STAGING_DIR) {
    return process.env.NAS_STAGING_DIR;
  }
  return isVercel
    ? path.join(os.tmpdir(), 'atb-land-nas-staging')
    : path.resolve(process.cwd(), 'uploads', 'nas-staging');
}

function shouldEnableLocalNas() {
  const isVercel = Boolean(process.env.VERCEL);
  return process.env.ENABLE_LOCAL_NAS_STAGING === 'true' || !isVercel;
}

function configureCloudinary() {
  const rawCloud = process.env.CLOUDINARY_CLOUD_NAME;
  const rawKey = process.env.CLOUDINARY_API_KEY;
  const rawSecret = process.env.CLOUDINARY_API_SECRET;

  const cloudName = cleanEnv(rawCloud);
  const apiKey = cleanEnv(rawKey);
  const apiSecret = cleanEnv(rawSecret);

  console.log('[UPLOAD_DEBUG]', {
    hasVer: Boolean(process.env.VERCEL),
    cloudName: JSON.stringify(cloudName),
    rawCloudName: JSON.stringify(rawCloud),
    hasApiKey: Boolean(apiKey),
    apiKeyLen: apiKey.length,
    hasApiSecret: Boolean(apiSecret),
    apiSecretLen: apiSecret.length,
    cloudinaryKeys: Object.keys(process.env).filter((k) => k.includes('CLOUD')),
  });

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error(
      `Thiếu cấu hình Cloudinary (cloudName=${Boolean(cloudName)}, apiKey=${Boolean(apiKey)}, apiSecret=${Boolean(apiSecret)}).`
    );
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
  });
}

function uploadBufferToCloudinary(file, mediaType) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: `atb-land/${mediaType}s`,
        resource_type: mediaType === 'video' ? 'video' : 'image',
      },
      (err, result) => {
        if (err) return reject(err);
        return resolve(result);
      }
    );
    stream.end(file.buffer);
  });
}

export async function uploadMediaFiles(req, res) {
  try {
    configureCloudinary();

    const files = Array.isArray(req.files) ? req.files : [];
    if (files.length === 0) {
      return res
        .status(400)
        .json({ success: false, message: 'Chưa chọn file ảnh hoặc video.' });
    }

    const enableNas = shouldEnableLocalNas();
    const nasDir = getNasStagingDir();

    if (enableNas) {
      await fs.mkdir(nasDir, { recursive: true }).catch(() => {});
    }

    const uploaded = [];
    for (const file of files) {
      const isVideo = String(file.mimetype || '').startsWith('video/');
      const mediaType = isVideo ? 'video' : 'image';
      let localNasPath = '';

      if (enableNas) {
        const safeName = `${Date.now()}-${String(file.originalname || 'file').replace(
          /[^a-zA-Z0-9._-]/g,
          '_'
        )}`;
        localNasPath = path.join(nasDir, mediaType, safeName);
        await fs.mkdir(path.dirname(localNasPath), { recursive: true }).catch(() => {});

        if (file.buffer) {
          await fs.writeFile(localNasPath, file.buffer).catch(() => {});
        } else if (file.path) {
          await fs.copyFile(file.path, localNasPath).catch(() => {});
        }
      }

      const cloudResult = file.buffer
        ? await uploadBufferToCloudinary(file, mediaType)
        : await cloudinary.uploader.upload(file.path, {
            folder: `atb-land/${mediaType}s`,
            resource_type: mediaType === 'video' ? 'video' : 'image',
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
    console.error('[UPLOAD_MEDIA_ERROR]', error);
    return res.status(500).json({
      success: false,
      message: error?.message || 'Lỗi tải media lên Cloudinary.',
    });
  }
}