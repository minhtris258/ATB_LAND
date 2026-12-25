import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react';
import { api, getAuthToken } from '../api';
import { formatVND } from '../lib/utils';
import AmenityIcon from '../components/ui/AmenityIcon';
import LocationMapCard from '../components/map/LocationMapCard';

const RENTAL_CATEGORY_LABELS = {
  BOARDING_ROOM: 'Phòng trọ',
  STUDIO: 'Căn hộ Studio',
  MINI_APARTMENT: 'Căn hộ mini',
  WHOLE_HOUSE: 'Nhà nguyên căn',
  SLEEPBOX: 'Sleepbox',
};

function resolveAmenityIconName(name = '', explicitIcon = '') {
  if (explicitIcon) return explicitIcon;
  const q = String(name).toLowerCase();
  if (q.includes('wifi') || q.includes('internet') || q.includes('mạng')) return 'Wifi';
  if (q.includes('điều hòa') || q.includes('máy lạnh') || q.includes('quạt')) return 'Wind';
  if (q.includes('đỗ xe') || q.includes('gửi xe') || q.includes('bãi xe')) return 'Car';
  if (q.includes('ban công') || q.includes('sân thượng')) return 'Sun';
  if (q.includes('máy giặt') || q.includes('giặt')) return 'WashingMachine';
  if (q.includes('bếp') || q.includes('nấu ăn')) return 'ChefHat';
  if (q.includes('bảo vệ') || q.includes('an ninh') || q.includes('vân tay')) return 'ShieldCheck';
  if (q.includes('giường')) return 'BedDouble';
  return 'CheckCircle2';
}

function normalizeAmenities(amenityIds = []) {
  return (amenityIds || [])
    .map((am) => {
      if (typeof am === 'object' && am !== null) {
        return {
          id: String(am._id || am.name),
          name: am.name || '',
          icon: resolveAmenityIconName(am.name, am.icon),
        };
      }
      if (typeof am === 'string' && am.trim()) {
        return { id: am, name: am, icon: resolveAmenityIconName(am) };
      }
      return null;
    })
    .filter((item) => item && item.name);
}

function toLocalDateStr(dateObj) {
  const yyyy = dateObj.getFullYear();
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const dd = String(dateObj.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getDateOffset(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toLocalDateStr(d);
}

function isVideoMedia(itemOrUrl = '') {
  if (typeof itemOrUrl === 'object' && itemOrUrl !== null) {
    if (itemOrUrl.type === 'video') return true;
    return isVideoMedia(itemOrUrl.url || '');
  }
  const url = String(itemOrUrl || '');
  return /\.(mp4|mov|webm|mkv|avi)(\?|$)/i.test(url) || url.includes('/video/upload/');
}

function computePromotionPricing(rawPrice, promotions = []) {
  const basePrice = Math.max(0, Number(rawPrice || 0));
  const list = Array.isArray(promotions) ? promotions : [];

  if (basePrice <= 0 || list.length === 0) {
    return {
      originalPrice: basePrice,
      discountedPrice: basePrice,
      discountAmount: 0,
      discountBadge: '',
      promoName: '',
    };
  }

  let running = basePrice;
  let totalDiscount = 0;
  const badges = [];

  for (const promo of list) {
    if (!promo || running <= 0) continue;
    let d = 0;
    if (promo.discountType === 'PERCENT') {
      const pct = Number(promo.discountValue || 0);
      d = (running * pct) / 100;
      if (promo.maxDiscountAmount !== null && promo.maxDiscountAmount !== undefined) {
        d = Math.min(d, Number(promo.maxDiscountAmount));
      }
      if (pct > 0) badges.push(`-${pct}%`);
    } else {
      d = Number(promo.discountValue || 0);
      if (d > 0) badges.push(`-${formatVND(d)}`);
    }

    d = Math.max(0, Math.min(running, Math.round(d)));
    running -= d;
    totalDiscount += d;
  }

  return {
    originalPrice: basePrice,
    discountedPrice: Math.max(0, running),
    discountAmount: totalDiscount,
    discountBadge: badges[0] || (totalDiscount > 0 ? `-${formatVND(totalDiscount)}` : ''),
    promoName: list[0]?.name || '',
  };
}

async function fetchRentalRoomDetailSafe(idOrSlug, fallbackItem) {
  const client = api?.rentalRooms;
  const fn = client?.getById || client?.getDetail || client?.getOne;
  if (typeof fn === 'function') {
    const res = await fn.call(client, idOrSlug).catch(() => null);
    if (res?.data) return res.data;
  }
  return fallbackItem;
}

function normalizeRentalRoom(raw) {
  const visibleMedia = Array.isArray(raw.media)
    ? raw.media.filter((m) => m && m.url && m.isVisible !== false)
    : [];

  const gallery =
    visibleMedia.length > 0
      ? visibleMedia.map((m, idx) => ({
          label: m.caption || `${raw.title} (${idx + 1})`,
          url: m.url,
          type: m.type || (isVideoMedia(m.url) ? 'video' : 'image'),
        }))
      : [
          {
            label: raw.title || 'Phòng trọ & Căn hộ',
            url: 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=900&q=80',
            type: 'image',
          },
        ];

  const hostObj = typeof raw.hostId === 'object' ? raw.hostId : null;
  const hostDisplayName = hostObj
    ? [hostObj.fullName, hostObj.phone].filter(Boolean).join(' • ')
    : 'Chủ trọ ATB LAND (Xác thực chính chủ)';

  const cat = String(raw.category || 'BOARDING_ROOM').toUpperCase();

  const geoCoords = Array.isArray(raw?.location?.geo?.coordinates)
    ? raw.location.geo.coordinates
    : Array.isArray(raw?.location?.coordinates)
      ? raw.location.coordinates
      : null;
  const longitude =
    geoCoords && geoCoords.length >= 2
      ? Number(geoCoords[0])
      : (raw?.location?.lng ?? raw?.location?.longitude ?? null);
  const latitude =
    geoCoords && geoCoords.length >= 2
      ? Number(geoCoords[1])
      : (raw?.location?.lat ?? raw?.location?.latitude ?? null);

  const originalRent = Number(raw.pricing?.monthlyRent || 0);
  const promoInfo = computePromotionPricing(originalRent, raw.activePromotions);
  const serverSummary = raw.promotionSummary;
  const discountAmount =
    promoInfo.discountAmount > 0
      ? promoInfo.discountAmount
      : Number(serverSummary?.discountAmount || 0);
  const hasDiscount = originalRent > 0 && discountAmount > 0;
  const monthlyRent = hasDiscount
    ? promoInfo.discountedPrice > 0 && promoInfo.discountedPrice < originalRent
      ? promoInfo.discountedPrice
      : Math.max(0, originalRent - discountAmount)
    : originalRent;
  const discountPercent =
    Number(serverSummary?.discountPercent || 0) ||
    (originalRent > 0 ? Math.round((discountAmount / originalRent) * 100) : 0);
  const discountBadge =
    promoInfo.discountBadge || (discountPercent > 0 ? `-${discountPercent}%` : '');

  return {
    id: String(raw._id),
    slug: raw.slug || raw._id,
    category: cat,
    categoryLabel: RENTAL_CATEGORY_LABELS[cat] || 'Phòng trọ & Căn hộ',
    title: raw.title || 'Phòng trọ & Căn hộ',
    hostName: hostDisplayName,
    city: raw.location?.city || '',
    address: [
      raw.location?.addressDetail,
      raw.location?.ward,
      raw.location?.district,
      raw.location?.city,
    ]
      .filter(Boolean)
      .join(', '),
    latitude,
    longitude,
    monthlyRent,
    originalRent,
    hasDiscount,
    discountAmount,
    discountBadge,
    promoName: promoInfo.promoName,
    electricityPrice: raw.pricing?.electricityPrice
      ? `${formatVND(raw.pricing.electricityPrice)}/kWh`
      : 'Theo thỏa thuận',
    waterPrice: raw.pricing?.waterPrice
      ? `${formatVND(raw.pricing.waterPrice)}/m³`
      : 'Theo thỏa thuận',
    depositPolicy: 'Không thu cọc online • Làm việc trực tiếp với chủ trọ',
    area: Number(raw.specs?.area || 25),
    availableRooms: Number(raw.specs?.availableRooms ?? 1),
    description: raw.description || 'Phòng trọ & căn hộ cho thuê dài hạn trên hệ thống ATB LAND.',
    amenities: normalizeAmenities(raw.amenityIds),
    gallery,
    fallbackImage:
      'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=900&q=80',
  };
}

export default function RentalRoomDetailPage() {
  const navigate = useNavigate();
  const { slug } = useParams();

  const [otherRooms, setOtherRooms] = useState([]);
  const [activeItem, setActiveItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [photoIndex, setPhotoIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxZoomed, setLightboxZoomed] = useState(false);

  const [showAllAmenitiesMobile, setShowAllAmenitiesMobile] = useState(false);

  const [viewDate, setViewDate] = useState(getDateOffset(1));
  const [viewSlot, setViewSlot] = useState('09:00 - 10:30');
  const [submitting, setSubmitting] = useState(false);

  const [savedIds, setSavedIds] = useState([]);
  const [savingFavorite, setSavingFavorite] = useState(false);
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    setShowAllAmenitiesMobile(false);
  }, [slug]);

  function showToast(message, isError = false) {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, isError }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3500);
  }

  useEffect(() => {
    let cancelled = false;

    async function loadRentalDetail() {
      setLoading(true);
      setErrorMsg('');
      try {
        const token = getAuthToken();
        const [rentalRes, meRes] = await Promise.all([
          api.rentalRooms.getAll(),
          token && api.auth?.me ? api.auth.me().catch(() => null) : Promise.resolve(null),
        ]);
        if (cancelled) return;

        const rawList = rentalRes.data || [];
        const matched =
          rawList.find((x) => String(x.slug) === String(slug) || String(x._id) === String(slug)) ||
          rawList[0];

        const detailData = matched?._id
          ? await fetchRentalRoomDetailSafe(matched._id, matched)
          : matched;
        if (cancelled) return;

        const detailRaw = detailData
          ? {
              ...matched,
              ...detailData,
              activePromotions:
                detailData?.activePromotions || matched?.activePromotions || [],
            }
          : null;

        setActiveItem(detailRaw ? normalizeRentalRoom(detailRaw) : null);
        setOtherRooms(rawList.map(normalizeRentalRoom));
        setPhotoIndex(0);
        setLightboxOpen(false);
        setLightboxZoomed(false);
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });

        const serverSaved =
          meRes?.data?.savedListings || meRes?.user?.savedListings || meRes?.savedListings || [];
        if (Array.isArray(serverSaved)) {
          setSavedIds(
            serverSaved.map((entry) =>
              String(typeof entry === 'object' ? entry._id || entry.listingId : entry)
            )
          );
        }
      } catch (err) {
        if (!cancelled) setErrorMsg(err.message || 'Không thể tải thông tin phòng trọ.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadRentalDetail();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const gallery = activeItem?.gallery || [];
  const safePhotoIndex = Math.max(0, Math.min(photoIndex, Math.max(0, gallery.length - 1)));
  const currentPhoto = gallery[safePhotoIndex] || gallery[0];

  useEffect(() => {
    if (!lightboxOpen) {
      setLightboxZoomed(false);
      return;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setLightboxOpen(false);
      } else if (e.key === 'ArrowLeft' && gallery.length > 1) {
        setPhotoIndex((i) => (i - 1 + gallery.length) % gallery.length);
        setLightboxZoomed(false);
      } else if (e.key === 'ArrowRight' && gallery.length > 1) {
        setPhotoIndex((i) => (i + 1) % gallery.length);
        setLightboxZoomed(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [lightboxOpen, gallery.length]);

  async function handleToggleSaved() {
    if (!activeItem) return;
    const token = getAuthToken();
    if (!token) {
      showToast('Vui lòng đăng nhập để lưu phòng yêu thích', true);
      navigate('/login');
      return;
    }
    if (savingFavorite) return;
    const id = activeItem.id;
    const existed = savedIds.includes(id);
    setSavedIds((prev) => (existed ? prev.filter((x) => x !== id) : [...prev, id]));
    setSavingFavorite(true);
    try {
      if (api.auth?.toggleSavedListing) {
        await api.auth.toggleSavedListing(id, { targetType: 'RENTAL_ROOM' });
      }
      showToast(existed ? 'Đã bỏ lưu yêu thích' : 'Đã lưu vào danh sách yêu thích');
    } catch (err) {
      setSavedIds((prev) => (existed ? [...prev, id] : prev.filter((x) => x !== id)));
      showToast(err.message || 'Không thể cập nhật yêu thích', true);
    } finally {
      setSavingFavorite(false);
    }
  }

  async function handleViewingSubmit(e) {
    e.preventDefault();
    if (!activeItem) return;
    const token = getAuthToken();
    if (!token) {
      showToast('Vui lòng đăng nhập tài khoản để đặt lịch xem phòng', true);
      navigate('/login');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.bookings.create({
        bookingType: 'VIEWING',
        rentalRoomId: activeItem.id,
        viewingSchedule: {
          appointmentTime: `${viewDate}T09:00:00`,
          timeSlot: viewSlot,
        },
      });
      const code = res?.data?.bookingCode || res?.data?._id || 'ATB-VIEW';
      showToast(`Đã đặt lịch hẹn xem phòng ${code} (${viewDate} • ${viewSlot})!`);
    } catch (err) {
      showToast(err.message || 'Không thể đặt lịch xem phòng.', true);
    } finally {
      setSubmitting(false);
    }
  }

  const otherFiltered = useMemo(
    () => otherRooms.filter((x) => x.id !== activeItem?.id).slice(0, 6),
    [otherRooms, activeItem?.id]
  );

  const normalizedDescription = useMemo(
    () =>
      String(activeItem?.description || '')
        .replace(/\r\n/g, '\n')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .join('\n'),
    [activeItem?.description]
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 antialiased">
      <div className="pointer-events-none fixed right-4 top-5 z-50 flex w-full max-w-sm flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-2xl border-l-4 bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-xl sm:text-sm ${
              t.isError ? 'border-rose-500' : 'border-emerald-500'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>

      {lightboxOpen && currentPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xem ảnh phóng to"
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-50 flex flex-col bg-slate-950/55 text-white backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6"
          >
            <div className="min-w-0">
              <div className="truncate text-xs font-bold text-white sm:text-sm">
                {currentPhoto.label || activeItem?.title}
              </div>
              <div className="text-[11px] text-slate-400">
                Ảnh {safePhotoIndex + 1} / {gallery.length}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLightboxZoomed((z) => !z)}
                title={lightboxZoomed ? 'Thu nhỏ' : 'Phóng to'}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/20"
              >
                {lightboxZoomed ? <ZoomOut size={15} /> : <ZoomIn size={15} />}
                <span className="hidden sm:inline">{lightboxZoomed ? 'Thu nhỏ' : 'Phóng to'}</span>
              </button>

              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label="Đóng xem ảnh"
                className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition hover:border-rose-500 hover:bg-rose-600"
              >
                <X size={16} />
                <span className="hidden sm:inline">Đóng</span>
              </button>
            </div>
          </div>

          <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-auto p-4 sm:p-8">
            {gallery.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPhotoIndex((i) => (i - 1 + gallery.length) % gallery.length);
                  setLightboxZoomed(false);
                }}
                aria-label="Ảnh trước"
                className="fixed left-3 top-1/2 z-10 -translate-y-1/2 rounded-full border border-white/15 bg-slate-900/80 p-3 text-white shadow-lg transition hover:bg-teal-600 sm:left-6"
              >
                <ChevronLeft size={24} />
              </button>
            )}

            {isVideoMedia(currentPhoto) ? (
              <video
                key={`lightbox-${currentPhoto.url}`}
                src={currentPhoto.url}
                controls
                autoPlay
                playsInline
                onClick={(e) => e.stopPropagation()}
                className="max-h-[74vh] max-w-[92vw] rounded-xl bg-black shadow-2xl"
              />
            ) : (
              <img
                src={currentPhoto.url || activeItem?.fallbackImage}
                alt={currentPhoto.label || activeItem?.title}
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxZoomed((z) => !z);
                }}
                className={`select-none rounded-xl object-contain shadow-2xl transition-transform duration-300 ${
                  lightboxZoomed
                    ? 'max-h-none max-w-none scale-125 cursor-zoom-out sm:scale-150'
                    : 'max-h-[74vh] max-w-[92vw] cursor-zoom-in'
                }`}
              />
            )}

            {gallery.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPhotoIndex((i) => (i + 1) % gallery.length);
                  setLightboxZoomed(false);
                }}
                aria-label="Ảnh tiếp theo"
                className="fixed right-3 top-1/2 z-10 -translate-y-1/2 rounded-full border border-white/15 bg-slate-900/80 p-3 text-white shadow-lg transition hover:bg-teal-600 sm:right-6"
              >
                <ChevronRight size={24} />
              </button>
            )}
          </div>

          {gallery.length > 1 && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex shrink-0 items-center justify-center gap-2 overflow-x-auto border-t border-white/10 bg-black/50 px-4 py-3"
            >
              {gallery.map((g, idx) => (
                <button
                  key={`${g.url}-${idx}`}
                  type="button"
                  onClick={() => {
                    setPhotoIndex(idx);
                    setLightboxZoomed(false);
                  }}
                  className={`h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                    idx === safePhotoIndex
                      ? 'scale-105 border-teal-400 opacity-100'
                      : 'border-transparent opacity-55 hover:opacity-90'
                  }`}
                >
                  {isVideoMedia(g) ? (
                    <video
                      src={g.url}
                      muted
                      playsInline
                      preload="metadata"
                      className="h-full w-full bg-slate-950 object-cover"
                    />
                  ) : (
                    <img
                      src={g.url || activeItem?.fallbackImage}
                      alt={g.label || `Ảnh ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <section className="mx-auto max-w-7xl px-4 pb-12 pt-8 sm:px-6 sm:pt-10 lg:px-8">
        <div className="rounded-3xl border border-slate-200 bg-white shadow-lg">
          <div className="flex flex-col justify-between gap-3 rounded-t-3xl border-b border-slate-200 bg-slate-50 px-5 py-4 text-left sm:px-7 lg:flex-row lg:items-center">
            <div>
              <button
                type="button"
                onClick={() => navigate(-1)}
                className="text-xs font-bold text-teal-700 hover:underline"
              >
                ← Quay lại
              </button>
              <h1 className="mt-0.5 text-xl font-extrabold text-slate-900 sm:text-2xl">
                {loading
                  ? 'Đang tải chi tiết phòng trọ...'
                  : activeItem?.title || 'Không tìm thấy phòng trọ'}
              </h1>
            </div>
            <button
              type="button"
              disabled={savingFavorite || !activeItem}
              onClick={handleToggleSaved}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-rose-50 hover:text-rose-600"
            >
              {activeItem && savedIds.includes(activeItem.id) ? '♥ Đã lưu yêu thích' : '♡ Lưu yêu thích'}
            </button>
          </div>

          {errorMsg ? (
            <div className="p-8 text-center text-sm font-medium text-rose-600">{errorMsg}</div>
          ) : loading || !activeItem ? (
            <div className="p-12 text-center text-sm text-slate-400">Đang tải dữ liệu...</div>
          ) : (
            <div className="grid grid-cols-1 gap-7 p-5 sm:p-7 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-8">
                <div
                  onClick={() => setLightboxOpen(true)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setLightboxOpen(true);
                    }
                  }}
                  title="Bấm để xem ảnh phóng to"
                  className="group relative aspect-[16/9] cursor-zoom-in overflow-hidden rounded-2xl border border-slate-200 bg-slate-100"
                >
                  {isVideoMedia(currentPhoto) ? (
                    <video
                      key={currentPhoto.url}
                      src={currentPhoto.url}
                      controls
                      playsInline
                      preload="metadata"
                      onClick={(e) => e.stopPropagation()}
                      className="h-full w-full bg-slate-950 object-contain"
                    />
                  ) : (
                    <img
                      src={currentPhoto?.url || activeItem.fallbackImage}
                      alt={currentPhoto?.label || activeItem.title}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                    />
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setLightboxOpen(true);
                    }}
                    className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-slate-950/75 px-3 py-1.5 text-xs font-bold text-white shadow-md backdrop-blur-xs transition hover:bg-teal-700"
                  >
                    <ZoomIn size={14} />
                    <span>Phóng to</span>
                  </button>

                  {gallery.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPhotoIndex((i) => (i - 1 + gallery.length) % gallery.length);
                        }}
                        className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2.5 text-slate-800 shadow-md transition hover:bg-white"
                      >
                        <ChevronLeft size={20} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPhotoIndex((i) => (i + 1) % gallery.length);
                        }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2.5 text-slate-800 shadow-md transition hover:bg-white"
                      >
                        <ChevronRight size={20} />
                      </button>
                    </>
                  )}

                  <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-center justify-between">
                    <span className="rounded-full bg-slate-950/75 px-3 py-1 text-xs font-semibold text-white">
                      {currentPhoto?.label}
                    </span>
                    <span className="rounded-full bg-slate-950/75 px-3 py-1 text-xs font-bold text-white">
                      {safePhotoIndex + 1} / {gallery.length}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-4">
                  <span className="rounded-full bg-teal-100 px-3 py-1 text-xs font-bold text-teal-800">
                    {activeItem.categoryLabel}
                  </span>
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                    ✓ Xác thực chính chủ
                  </span>
                  {activeItem.hasDiscount && activeItem.discountBadge && (
                    <span className="rounded-full bg-rose-100 px-3 py-1 text-xs font-extrabold text-rose-700">
                      Ưu đãi {activeItem.discountBadge}
                    </span>
                  )}
                </div>

                <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
                  <div className="text-sm font-extrabold text-slate-900">
                    Chi phí &amp; quy định thuê phòng trọ
                  </div>
                  <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                    <div className="rounded-xl border border-slate-200 bg-white p-3">
                      <div className="text-slate-500">Giá thuê tháng</div>
                      <div className="mt-0.5 text-sm font-extrabold text-red-700">
                        {formatVND(activeItem.monthlyRent)}/tháng
                      </div>
                      {activeItem.hasDiscount && activeItem.originalRent > 0 && (
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="text-slate-400 line-through">
                            {formatVND(activeItem.originalRent)}/tháng
                          </span>
                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-bold text-emerald-700">
                            Giảm {formatVND(activeItem.discountAmount)}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-3">
                      <div className="text-slate-500">Điện / Nước</div>
                      <div className="mt-0.5 font-bold text-slate-800">
                        {activeItem.electricityPrice} • {activeItem.waterPrice}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-3">
                      <div className="text-slate-500">Chính sách cọc</div>
                      <div className="mt-0.5 font-bold text-emerald-700">
                        {activeItem.depositPolicy}
                      </div>
                    </div>
                  </div>
                </div>

                

                {activeItem.amenities?.length > 0 && (
                  <div>
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <h2 className="text-base font-extrabold text-slate-900">
                        Tiện ích nổi bật
                      </h2>
                      {activeItem.amenities.length > 3 && (
                        <button
                          type="button"
                          onClick={() => setShowAllAmenitiesMobile((prev) => !prev)}
                          className="text-xs font-bold text-teal-700 hover:underline md:hidden"
                        >
                          {showAllAmenitiesMobile
                            ? 'Thu gọn'
                            : `Xem thêm (+${activeItem.amenities.length - 3})`}
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {activeItem.amenities.map((am, idx) => {
                        const hiddenOnMobile = !showAllAmenitiesMobile && idx >= 3;
                        return (
                          <span
                            key={am.id}
                            className={`inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50/80 px-3 py-1.5 text-xs font-semibold text-teal-800 ${
                              hiddenOnMobile ? 'hidden md:inline-flex' : ''
                            }`}
                          >
                            <AmenityIcon name={am.icon} size={14} className="text-teal-700" />
                            <span>{am.name}</span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}
                <LocationMapCard
                  title={`Vị trí ${activeItem.title}`}
                  address={activeItem.address}
                  latitude={activeItem.latitude}
                  longitude={activeItem.longitude}
                />
                <div>
                  <h2 className="mb-1 text-base font-extrabold text-slate-900">
                    Mô tả phòng &amp; vị trí
                  </h2>
                  <p className="mb-2 text-xs font-semibold text-teal-700 sm:text-sm">
                    Địa chỉ: {activeItem.address}
                  </p>

                  <details className="group">
                    <summary className="relative cursor-pointer list-none text-sm leading-relaxed text-slate-600 [&::-webkit-details-marker]:hidden">
                      <div className="relative">
                        <div className="whitespace-pre-line line-clamp-3 group-open:line-clamp-none">
                          {normalizedDescription}
                        </div>

                        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex h-12 items-end justify-center bg-gradient-to-t from-white via-white/85 to-transparent pb-0.5 group-open:hidden">
                          <span className="pointer-events-auto rounded-full border border-slate-200 bg-white/95 px-3 py-0.5 text-xs font-bold text-teal-700 shadow-2xs hover:underline">
                            Xem thêm
                          </span>
                        </div>
                      </div>

                      <span className="mt-1.5 hidden text-xs font-bold text-teal-700 hover:underline group-open:inline-block">
                        Thu gọn
                      </span>
                    </summary>
                  </details>
                </div>
                
              </div>

              <div className="lg:col-span-4 lg:sticky lg:top-24 lg:self-start">
                <form
                  onSubmit={handleViewingSubmit}
                  className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-5 shadow-xs"
                >
                  <div className="flex items-baseline justify-between gap-2 border-b border-slate-200 pb-3">
                    <div>
                      <div className="text-2xl font-extrabold text-red-700">
                        {formatVND(activeItem.monthlyRent)}
                        <span className="text-xs font-medium text-slate-500">/tháng</span>
                      </div>
                      {activeItem.hasDiscount && activeItem.originalRent > 0 && (
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="font-medium text-slate-400 line-through">
                            {formatVND(activeItem.originalRent)}/tháng
                          </span>
                          <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-extrabold text-rose-700">
                            {activeItem.discountBadge}
                          </span>
                        </div>
                      )}
                    </div>
                    <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                      Còn {activeItem.availableRooms} phòng
                    </span>
                  </div>

                  <div className="space-y-1 text-xs text-slate-600">
                    <div>
                      Chủ trọ: <strong className="text-slate-800">{activeItem.hostName}</strong>
                    </div>
                    <div>
                      Diện tích: <strong className="text-slate-800">{activeItem.area} m²</strong>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label
                        htmlFor="viewing-date"
                        className="mb-1 block text-xs font-bold text-slate-700"
                      >
                        Ngày hẹn xem phòng
                      </label>
                      <input
                        id="viewing-date"
                        type="date"
                        min={getDateOffset(0)}
                        value={viewDate}
                        onChange={(e) => setViewDate(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-teal-600"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="viewing-slot"
                        className="mb-1 block text-xs font-bold text-slate-700"
                      >
                        Khung giờ xem phòng
                      </label>
                      <select
                        id="viewing-slot"
                        value={viewSlot}
                        onChange={(e) => setViewSlot(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-teal-600"
                      >
                        <option value="09:00 - 10:30">09:00 - 10:30</option>
                        <option value="10:30 - 12:00">10:30 - 12:00</option>
                        <option value="14:00 - 15:30">14:00 - 15:30</option>
                        <option value="16:00 - 17:30">16:00 - 17:30</option>
                        <option value="18:00 - 19:30">18:00 - 19:30</option>
                      </select>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-extrabold text-white shadow-md transition hover:bg-teal-800 disabled:opacity-60"
                  >
                    {submitting ? 'Đang gửi lịch hẹn...' : 'Đặt lịch xem phòng'}
                  </button>

                  <p className="text-[11px] leading-relaxed text-slate-500">
                    {activeItem.depositPolicy}
                  </p>
                </form>
              </div>

              
            </div>
          )}

          {!loading && otherFiltered.length > 0 && (
            <div className="border-t border-slate-200 px-5 py-6 sm:px-7">
              <h2 className="mb-4 text-base font-extrabold text-slate-900">
                Phòng trọ &amp; căn hộ tương tự
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {otherFiltered.map((room) => (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => navigate(`/rental-rooms/${room.slug || room.id}`)}
                    className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-left transition hover:border-teal-500"
                  >
                    <img
                      src={room.gallery?.[0]?.url || room.fallbackImage}
                      alt={room.title}
                      className="h-16 w-20 shrink-0 rounded-xl object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold text-slate-900">{room.title}</div>
                      <div className="truncate text-xs text-slate-500">{room.address}</div>
                      <div className="mt-0.5 text-xs font-extrabold text-teal-700">
                        {formatVND(room.monthlyRent)}/tháng
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
