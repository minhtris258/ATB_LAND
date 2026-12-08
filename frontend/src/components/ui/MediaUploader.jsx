import { useState } from 'react';
import { Upload, Link2, Star, Trash2, Film, ImagePlus } from 'lucide-react';
import { api } from '../../api';

function detectMediaType(url = '', mimeOrType = '') {
  if (mimeOrType === 'video' || mimeOrType.startsWith('video/')) return 'video';
  if (/\.(mp4|mov|webm|mkv|avi)(\?|$)/i.test(url) || url.includes('/video/upload/')) {
    return 'video';
  }
  return 'image';
}

export default function MediaUploader({ mediaList = [], onChange }) {
  const [uploading, setUploading] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  async function handleFileSelect(e) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setUploading(true);
    setErrorMsg('');
    try {
      const uploadFn = api.upload?.uploadMedia || api.upload?.uploadImages;
      if (typeof uploadFn !== 'function') {
        throw new Error('Không tìm thấy hàm uploadMedia / uploadImages trên api.upload');
      }

      const res = await uploadFn(files);
      const uploadedItems = Array.isArray(res?.data) ? res.data : [];

      if (uploadedItems.length === 0) {
        throw new Error('Máy chủ không trả về danh sách media từ Cloudinary.');
      }

      const hasCover = mediaList.some((m) => m.isCover);
      const mapped = uploadedItems.map((item, idx) => {
        const file = files[idx];
        const type = item.type || detectMediaType(item.url, file?.type);
        return {
          url: item.url,
          publicId: item.publicId || '',
          type,
          caption:
            item.caption ||
            file?.name?.replace(/\.[^/.]+$/, '') ||
            (type === 'video' ? 'Video' : 'Hình ảnh'),
          isCover: !hasCover && type === 'image' && idx === 0,
          isVisible: true,
        };
      });

      onChange([...mediaList, ...mapped]);
    } catch (err) {
      setErrorMsg(err?.message || 'Upload Cloudinary thất bại.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  function handleAddUrl() {
    const clean = urlInput.trim();
    if (!clean || clean.startsWith('blob:')) {
      setErrorMsg('Không chấp nhận link blob tạm thời. Vui lòng dán link https:// hoặc tải file lên.');
      return;
    }
    setErrorMsg('');
    const type = detectMediaType(clean);
    const hasCover = mediaList.some((m) => m.isCover);
    onChange([
      ...mediaList,
      {
        url: clean,
        type,
        caption: type === 'video' ? 'Video cơ sở' : 'Hình ảnh cơ sở',
        isCover: !hasCover && type === 'image',
        isVisible: true,
      },
    ]);
    setUrlInput('');
  }

  function setCover(index) {
    onChange(mediaList.map((item, i) => ({ ...item, isCover: i === index })));
  }

  function updateCaption(index, caption) {
    onChange(mediaList.map((item, i) => (i === index ? { ...item, caption } : item)));
  }

  function removeItem(index) {
    const filtered = mediaList.filter((_, i) => i !== index);
    if (filtered.length > 0 && !filtered.some((m) => m.isCover)) {
      const firstImgIdx = filtered.findIndex((m) => detectMediaType(m.url, m.type) === 'image');
      if (firstImgIdx !== -1) filtered[firstImgIdx] = { ...filtered[firstImgIdx], isCover: true };
    }
    onChange(filtered);
  }

  const imageCount = mediaList.filter((m) => detectMediaType(m.url, m.type) === 'image').length;
  const videoCount = mediaList.length - imageCount;

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-700">
          Media ({imageCount} ảnh, {videoCount} video) • Chọn 1 ảnh làm ảnh bìa
        </span>

        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-teal-800">
          <Upload size={14} />
          <span>{uploading ? 'Đang tải lên Cloudinary...' : 'Chọn ảnh / video'}</span>
          <input
            type="file"
            accept="image/*,video/*"
            multiple
            disabled={uploading}
            onChange={handleFileSelect}
            className="hidden"
          />
        </label>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {errorMsg}
        </div>
      )}

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Link2
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="Hoặc dán link ảnh / video Cloudinary (https://...)"
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs outline-none focus:border-teal-600"
          />
        </div>
        <button
          type="button"
          onClick={handleAddUrl}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          <ImagePlus size={14} /> Thêm link
        </button>
      </div>

      {mediaList.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {mediaList.map((item, idx) => {
            const isVideo = detectMediaType(item.url, item.type) === 'video';
            return (
              <div
                key={`${item.url}-${idx}`}
                className={`overflow-hidden rounded-xl border bg-white ${
                  item.isCover ? 'border-teal-600 ring-2 ring-teal-200' : 'border-slate-200'
                }`}
              >
                <div className="relative h-28 w-full bg-slate-900/5">
                  {isVideo ? (
                    <video
                      src={item.url}
                      className="h-full w-full object-cover"
                      muted
                      playsInline
                      preload="metadata"
                    />
                  ) : (
                    <img
                      src={item.url}
                      alt={item.caption || 'Media'}
                      className="h-full w-full object-cover"
                    />
                  )}

                  {isVideo ? (
                    <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-md bg-slate-900/80 px-2 py-0.5 text-[10px] font-bold text-white">
                      <Film size={10} /> Video
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setCover(idx)}
                      className={`absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold shadow-xs ${
                        item.isCover
                          ? 'bg-teal-600 text-white'
                          : 'bg-white/90 text-slate-700 hover:bg-white'
                      }`}
                    >
                      <Star size={10} fill={item.isCover ? 'currentColor' : 'none'} />
                      {item.isCover ? 'Ảnh bìa' : 'Đặt bìa'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => removeItem(idx)}
                    className="absolute right-1.5 top-1.5 rounded-md bg-rose-600/90 p-1 text-white hover:bg-rose-700"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>

                <input
                  type="text"
                  value={item.caption || ''}
                  onChange={(e) => updateCaption(idx, e.target.value)}
                  placeholder="Chú thích..."
                  className="w-full border-t border-slate-100 px-2.5 py-1.5 text-[11px] text-slate-700 outline-none"
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}