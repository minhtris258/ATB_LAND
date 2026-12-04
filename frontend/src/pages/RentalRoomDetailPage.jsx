import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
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

function normalizeRentalRoom(raw) {
  const gallery =
    Array.isArray(raw.media) && raw.media.length > 0
      ? raw.media.map((m, idx) => ({
          label: m.caption || `${raw.title} (${idx + 1})`,
          url: m.url,
        }))
      : [
          {
            label: raw.title || 'Phòng trọ & Căn hộ',
            url: 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=900&q=80',
          },
        ];

  const hostObj = typeof raw.hostId === 'object' ? raw.hostId : null;
  const hostDisplayName = hostObj
    ? [hostObj.fullName, hostObj.phone].filter(Boolean).join(' • ')
    : 'Chủ trọ ATB LAND (Xác thực chính chủ)';

  const cat = String(raw.category || 'BOARDING_ROOM').toUpperCase();

  // Hỗ trợ cả định dạng GeoJSON coordinates [lng, lat] lẫn lat/lng trực tiếp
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
    monthlyRent: Number(raw.pricing?.monthlyRent || 0),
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

        setActiveItem(matched ? normalizeRentalRoom(matched) : null);
        setOtherRooms(rawList.map(normalizeRentalRoom));
        setPhotoIndex(0);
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

  const gallery = activeItem?.gallery || [];
  const safePhotoIndex = Math.max(0, Math.min(photoIndex, Math.max(0, gallery.length - 1)));
  const currentPhoto = gallery[safePhotoIndex] || gallery[0];

  const otherFiltered = useMemo(
    () => otherRooms.filter((x) => x.id !== activeItem?.id).slice(0, 6),
    [otherRooms, activeItem?.id]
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

      <section className="mx-auto max-w-7xl px-4 pb-12 pt-8 sm:px-6 sm:pt-10 lg:px-8">
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-lg">
          <div className="flex flex-col justify-between self-start text-left gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4 sm:px-7 lg:flex-row lg:items-center">
            <div>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="text-xs font-bold text-teal-700 hover:underline"
              >
                ← Quay lại trang chủ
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
                <div className="relative aspect-[16/9] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                  <img
                    src={currentPhoto?.url || activeItem.fallbackImage}
                    alt={currentPhoto?.label || activeItem.title}
                    className="h-full w-full object-cover"
                  />
                  {gallery.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setPhotoIndex((i) => (i - 1 + gallery.length) % gallery.length)
                        }
                        className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2.5 text-slate-800 shadow-md"
                      >
                        <ChevronLeft size={20} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPhotoIndex((i) => (i + 1) % gallery.length)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2.5 text-slate-800 shadow-md"
                      >
                        <ChevronRight size={20} />
                      </button>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-4">
                  <span className="rounded-full bg-teal-100 px-3 py-1 text-xs font-bold text-teal-800">
                    {activeItem.categoryLabel}
                  </span>
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                    ✓ Xác thực chính chủ
                  </span>
                </div>

                <div>
                  <h2 className="mb-1 text-base font-extrabold text-slate-900">
                    Mô tả phòng &amp; vị trí
                  </h2>
                  <p className="mb-2 text-xs font-semibold text-teal-700 sm:text-sm">
                    Địa chỉ: {activeItem.address}
                  </p>
                  <p className="text-sm leading-relaxed text-slate-600">{activeItem.description}</p>
                </div>

                <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
                  <div className="text-sm font-extrabold text-slate-900">
                    Chi phí &amp; quy định thuê phòng trọ
                  </div>
                  <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                    <div className="rounded-xl border border-slate-200 bg-white p-3">
                      <div className="text-slate-500">Giá thuê tháng</div>
                      <div className="mt-0.5 text-sm font-extrabold text-teal-700">
                        {formatVND(activeItem.monthlyRent)}/tháng
                      </div>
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
                    <h2 className="mb-2.5 text-base font-extrabold text-slate-900">
                      Tiện ích nổi bật
                    </h2>
                    <div className="flex flex-wrap gap-2">
                      {activeItem.amenities.map((am) => (
                        <span
                          key={am.id}
                          className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50/80 px-3 py-1.5 text-xs font-semibold text-teal-800"
                        >
                          <AmenityIcon name={am.icon} size={14} className="text-teal-700" />
                          <span>{am.name}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <LocationMapCard
                  title={`Vị trí ${activeItem.title}`}
                  address={activeItem.address}
                  latitude={activeItem.latitude}
                  longitude={activeItem.longitude}
                />
              </div>

              <div className="lg:col-span-4">
                <div className="sticky top-20 space-y-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-5 shadow-xs">
                  <div className="flex items-baseline justify-between gap-2 border-b border-slate-200 pb-3">
                    <div>
                      <div className="text-2xl font-extrabold text-teal-700">
                        {formatVND(activeItem.monthlyRent)}
                        <span className="text-xs font-medium text-slate-500">/tháng</span>
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        Điện {activeItem.electricityPrice} • Nước {activeItem.waterPrice}
                      </div>
                    </div>
                    <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                      Không cọc online
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                      <div className="text-slate-400">Diện tích</div>
                      <div className="mt-0.5 font-bold text-slate-800">{activeItem.area} m²</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                      <div className="text-slate-400">Phòng trống</div>
                      <div className="mt-0.5 font-bold text-slate-800">
                        {activeItem.availableRooms} phòng
                      </div>
                    </div>
                  </div>

                  <form onSubmit={handleViewingSubmit} className="space-y-3 pt-1">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor="rental-view-date"
                          className="mb-1 block text-xs font-bold text-slate-700"
                        >
                          Ngày xem *
                        </label>
                        <input
                          id="rental-view-date"
                          type="date"
                          required
                          value={viewDate}
                          onChange={(e) => setViewDate(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-teal-600 sm:text-sm"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="rental-view-slot"
                          className="mb-1 block text-xs font-bold text-slate-700"
                        >
                          Khung giờ *
                        </label>
                        <select
                          id="rental-view-slot"
                          value={viewSlot}
                          onChange={(e) => setViewSlot(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs outline-none focus:border-teal-600 sm:text-sm"
                        >
                          <option value="09:00 - 10:30">09:00 - 10:30</option>
                          <option value="14:00 - 15:30">14:00 - 15:30</option>
                          <option value="17:30 - 19:00">17:30 - 19:00</option>
                        </select>
                      </div>
                    </div>

                    <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-xs">
                      <div className="font-bold text-slate-800">
                        Hẹn xem phòng miễn phí • Không thu cọc online
                      </div>
                      <div className="mt-0.5 text-slate-600">
                        Giá thuê:{' '}
                        <strong className="text-teal-700">
                          {formatVND(activeItem.monthlyRent)}/tháng
                        </strong>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-extrabold text-white shadow-md transition hover:bg-teal-800 disabled:opacity-60"
                    >
                      {submitting ? 'Đang gửi lịch hẹn...' : 'Đặt lịch hẹn xem phòng'}
                    </button>
                  </form>

                  <div className="border-t border-slate-200 pt-2 text-xs text-slate-500">
                    Chủ cho thuê:{' '}
                    <strong className="text-emerald-700">{activeItem.hostName}</strong>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {otherFiltered.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
          <h2 className="mb-4 text-lg font-extrabold text-slate-900">
            Phòng trọ &amp; căn hộ khác
          </h2>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
            {otherFiltered.map((room) => (
              <article
                key={room.id}
                onClick={() => navigate(`/rental-rooms/${room.slug || room.id}`)}
                className="cursor-pointer overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs transition hover:shadow-md"
              >
                <img
                  src={room.gallery?.[0]?.url || room.fallbackImage}
                  alt={room.title}
                  className="aspect-[16/10] w-full object-cover"
                />
                <div className="p-4">
                  <div className="text-sm font-extrabold text-teal-700">
                    {formatVND(room.monthlyRent)}/tháng
                  </div>
                  <h3 className="mt-1 line-clamp-2 text-base font-bold text-slate-900">
                    {room.title}
                  </h3>
                  <p className="mt-1 line-clamp-1 text-xs text-slate-500">{room.address}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}