import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import SearchFilterForm from '../components/ui/SearchFilterForm';
import { api, getAuthToken } from '../api';
import { formatVND } from '../lib/utils';

const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

const TYPE_LABELS = {
  GUESTHOUSE: 'Nhà nghỉ',
  HOTEL: 'Khách sạn',
  RESORT: 'Resort',
};

const FALLBACK_ACCOMMODATION_IMAGE =
  'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=900&q=80';

function normalizeAccommodationItem(item, index = 0) {
  const id = String(item?._id || item?.id || `acc-${index}`);
  const rawCategory = String(item?.category || item?.type || 'GUESTHOUSE').toUpperCase();
  const type = ['GUESTHOUSE', 'HOTEL', 'RESORT'].includes(rawCategory)
    ? rawCategory
    : 'GUESTHOUSE';

  const rawPrice = Number(
    item?.pricing?.minNightlyPrice ?? item?.price ?? item?.nightlyPrice ?? 0
  ) || 0;

  const amenityNames = Array.isArray(item?.amenityIds)
    ? item.amenityIds
        .map((am) => (typeof am === 'object' ? am?.name : typeof am === 'string' ? am : ''))
        .filter(Boolean)
    : Array.isArray(item?.amenities)
      ? item.amenities.filter(Boolean)
      : [];

  const images =
    Array.isArray(item?.media) && item.media.length > 0
      ? item.media
          .map((m) => ({
            url: typeof m === 'string' ? m : m?.url,
            caption: (typeof m === 'object' && m?.caption) || item?.title || 'Hình ảnh phòng',
          }))
          .filter((img) => Boolean(img.url))
      : Array.isArray(item?.images) && item.images.length > 0
        ? item.images
            .map((m) => ({
              url: typeof m === 'string' ? m : m?.url,
              caption: (typeof m === 'object' && m?.caption) || item?.title || 'Hình ảnh phòng',
            }))
            .filter((img) => Boolean(img.url))
        : [{ url: FALLBACK_ACCOMMODATION_IMAGE, caption: item?.title || 'Cơ sở lưu trú' }];

  const address = [
    item?.location?.addressDetail,
    item?.location?.ward,
    item?.location?.district,
    item?.location?.city,
  ]
    .filter(Boolean)
    .join(', ') || item?.address || '';

  const hourlyPrice =
    item?.pricing?.hourlyPrice ||
    item?.hourlyPrice ||
    (type === 'HOTEL'
      ? 'Nhận phòng từ 14:00'
      : type === 'RESORT'
        ? 'Nghỉ dưỡng trọn gói theo đêm'
        : 'Liên hệ giá theo giờ');

  return {
    id,
    slug: item?.slug || id,
    entityType: 'ACCOMMODATION',
    type,
    typeLabel: TYPE_LABELS[type] || 'Nhà nghỉ',
    title: item?.title || item?.name || 'Cơ sở lưu trú',
    city: item?.location?.city || item?.city || '',
    district: item?.location?.district || item?.location?.ward || item?.district || '',
    address,
    price: rawPrice,
    priceLabel: rawPrice > 0 ? `${formatVND(rawPrice)} / đêm` : 'Liên hệ giá phòng',
    hourlyPrice,
    area: Number(item?.specs?.area ?? item?.area ?? 25) || 25,
    stars: Number(item?.specs?.starRating ?? item?.stars ?? 0) || 0,
    amenities: amenityNames,
    images,
    description:
      item?.description || 'Cơ sở lưu trú được cập nhật trực tiếp trên hệ thống ATB LAND.',
  };
}

function matchPriceRange(price, range) {
  const num = Number(price || 0);
  switch (range) {
    case 'UNDER_2M':
      return num < 2000000;
    case '2M_TO_4M':
      return num >= 2000000 && num <= 4000000;
    case '4M_TO_6M':
      return num > 4000000 && num <= 6000000;
    case 'OVER_6M':
      return num > 6000000;
    default:
      return true;
  }
}

export default function GuesthousesPage() {
  const navigate = useNavigate();
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [stayType, setStayType] = useState('ALL');
  const [city, setCity] = useState('ALL');
  const [district, setDistrict] = useState('ALL');
  const [priceRange, setPriceRange] = useState('ALL');
  const [selectedAmenities, setSelectedAmenities] = useState([]);
  const [sortBy, setSortBy] = useState('featured');
  const [savedIds, setSavedIds] = useState([]);
  const [savingId, setSavingId] = useState('');
  const [onlySaved, setOnlySaved] = useState(false);

  // State Modal chi tiết & đặt giữ phòng
  const [selectedItem, setSelectedItem] = useState(null);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [bookingForm, setBookingForm] = useState({
    fullName: '',
    phone: '',
    checkInDate: '',
    stayMode: 'QUA_DEM',
  });
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  }, []);

  const loadAccommodations = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const token = getAuthToken();
      const [accRes, meRes] = await Promise.all([
        api.accommodations.getAll(),
        token && api.auth?.me ? api.auth.me().catch(() => null) : Promise.resolve(null),
      ]);

      const rawList = Array.isArray(accRes?.data)
        ? accRes.data
        : Array.isArray(accRes)
          ? accRes
          : [];

      const stayOnly = rawList
        .map(normalizeAccommodationItem)
        .filter((item) => ['GUESTHOUSE', 'HOTEL', 'RESORT'].includes(item.type));

      setListings(stayOnly);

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
      setErrorMsg(err?.message || 'Không thể tải danh sách cơ sở lưu trú từ hệ thống.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadAccommodations().catch(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [loadAccommodations]);

  useEffect(() => {
    let cancelled = false;

    async function loadAccommodations() {
      setLoading(true);
      setErrorMsg('');
      try {
        const token = getAuthToken();
        const [accRes, meRes] = await Promise.all([
          api.accommodations.getAll(),
          token && api.auth?.me ? api.auth.me().catch(() => null) : Promise.resolve(null),
        ]);

        if (cancelled) return;

        const rawItems = Array.isArray(accRes?.data)
          ? accRes.data
          : Array.isArray(accRes)
            ? accRes
            : [];
        setListings(rawItems.map(normalizeAccommodation));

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
        if (!cancelled) {
          setErrorMsg(err?.message || 'Không thể tải danh sách lưu trú từ máy chủ.');
          setListings([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadAccommodations();
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleAmenity = (am) => {
    setSelectedAmenities((prev) =>
      prev.includes(am) ? prev.filter((item) => item !== am) : [...prev, am]
    );
  };

  const toggleSaved = async (item, e) => {
    if (e) e.stopPropagation();
    const id = String(item.id);
    const token = getAuthToken();

    if (!token) {
      showToast('Vui lòng đăng nhập để lưu chỗ ở vào tài khoản');
      navigate('/login');
      return;
    }
    if (savingId === id) return;
    const existed = savedIds.includes(id);

    setSavedIds((prev) => (existed ? prev.filter((x) => x !== id) : [...prev, id]));
    setSavingId(id);

    try {
      if (api.auth?.toggleSavedListing) {
        const res = await api.auth.toggleSavedListing(id, {
          targetType: item.entityType,
        });
        const updatedList = res?.data?.savedListings || res?.savedListings;
        if (Array.isArray(updatedList)) {
          setSavedIds(
            updatedList.map((entry) =>
              String(typeof entry === 'object' ? entry._id || entry.listingId : entry)
            )
          );
        }
      }
      showToast(existed ? 'Đã bỏ lưu khỏi danh sách yêu thích' : 'Đã lưu vào danh sách yêu thích');
    } catch (err) {
      setSavedIds((prev) => (existed ? [...prev, id] : prev.filter((x) => x !== id)));
      showToast(err?.message || 'Không thể cập nhật danh sách yêu thích');
    } finally {
      setSavingId('');
    }
  };

  const resetAllFilters = () => {
    setStayType('ALL');
    setCity('ALL');
    setDistrict('ALL');
    setPriceRange('ALL');
    setSelectedAmenities([]);
    setOnlySaved(false);
    setSortBy('featured');
    setCurrentPage(1);
  };

  const filteredList = useMemo(() => {
    const result = listings.filter((item) => {
      if (stayType !== 'ALL' && item.type !== stayType) return false;
      if (city !== 'ALL' && !String(item.city || '').toLowerCase().includes(city.toLowerCase())) {
        return false;
      }
      if (district !== 'ALL' && item.district !== district) return false;
      if (!matchPriceRange(item.price, priceRange)) return false;
      if (onlySaved && !savedIds.includes(item.id)) return false;
      if (
        selectedAmenities.length > 0 &&
        !selectedAmenities.every((am) =>
          (item.amenities || []).some((itemAm) =>
            String(itemAm).toLowerCase().includes(String(am).toLowerCase())
          )
        )
      ) {
        return false;
      }
      return true;
    });

    if (sortBy === 'price-asc') return [...result].sort((a, b) => a.price - b.price);
    if (sortBy === 'price-desc') return [...result].sort((a, b) => b.price - a.price);
    if (sortBy === 'area-desc') return [...result].sort((a, b) => b.area - a.area);
    return result;
  }, [listings, stayType, city, district, priceRange, onlySaved, savedIds, selectedAmenities, sortBy]);

  const handleBookingSubmit = async (e) => {
    e.preventDefault();
    if (!bookingForm.fullName.trim() || !bookingForm.phone.trim()) {
      showToast('Vui lòng nhập họ tên và số điện thoại liên hệ');
      return;
    }
    if (!selectedItem) return;

    const payload = {
      accommodationId: selectedItem.id,
      listingId: selectedItem.id,
      listingType: selectedItem.entityType,
      category: selectedItem.type,
      fullName: bookingForm.fullName.trim(),
      phone: bookingForm.phone.trim(),
      checkInDate: bookingForm.checkInDate || null,
      stayMode: bookingForm.stayMode,
    };

    setSubmittingBooking(true);
    try {
      if (api.bookings?.create) {
        await api.bookings.create(payload);
      } else {
        const token = getAuthToken();
        const res = await fetch(`${API_BASE_URL}/api/bookings`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData?.message || 'Gửi yêu cầu giữ phòng thất bại');
        }
      }

      showToast(
        `Đã gửi yêu cầu giữ phòng tại "${selectedItem.title}"! Chủ cơ sở sẽ gọi xác nhận.`
      );
      setBookingForm({ fullName: '', phone: '', checkInDate: '', stayMode: 'QUA_DEM' });
      setSelectedItem(null);
    } catch (err) {
      showToast(err?.message || 'Không thể gửi yêu cầu giữ phòng');
    } finally {
      setSubmittingBooking(false);
    }
  };

  const goToDetailPage = (item) => {
    navigate(`/accommodation/${item.slug || item.id}`);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 antialiased">
      {/* Toast thông báo */}
      <div className="pointer-events-none fixed right-4 top-5 z-50 flex w-full max-w-sm flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="rounded-xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-lg sm:text-sm"
          >
            {t.message}
          </div>
        ))}
      </div>


      {/* Banner đầu trang Nhà nghỉ */}
      <section className="bg-gradient-to-br from-slate-900 via-teal-900 to-teal-700 pt-10 pb-14 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-white text-slate-800 rounded-3xl shadow-xl p-4 sm:p-6 border border-slate-100">
            <div className="flex flex-wrap items-center gap-2 pb-4 mb-4 border-b border-slate-100">
              {[
                { key: 'ALL', label: `Tất cả (${listings.length})` },
                { key: 'HOTEL', label: 'Khách sạn' },
                { key: 'HOMESTAY', label: 'Homestay' },
                { key: 'RESORT', label: 'Resort' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStayType(tab.key)}
                  className={`rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
                    stayType === tab.key
                      ? 'bg-teal-700 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-teal-50 hover:text-teal-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <SearchFilterForm
              city={city}
              onCityChange={(e) => {
                setCity(e.target.value);
                setDistrict('ALL');
              }}
              district={district}
              onDistrictChange={setDistrict}
              priceRange={priceRange}
              onPriceRangeChange={setPriceRange}
              selectedAmenities={selectedAmenities}
              onToggleAmenity={toggleAmenity}
              onResetFilters={resetAllFilters}
              submitLabel="Tìm chỗ ở phù hợp"
            />
          </div>
        </div>
      </section>

      {/* Danh sách kết quả */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8">
        {errorMsg && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 flex items-center justify-between gap-4">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={loadAccommodations}
              className="shrink-0 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
            >
              Tải lại
            </button>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
              Khách sạn • Homestay • Resort 
            </span>

            <p className="text-sm sm:text-base font-bold text-slate-900 mt-0.5">
              {loading
                ? 'Đang tải dữ liệu từ hệ thống...'
                : `Tìm thấy ${filteredList.length} cơ sở lưu trú phù hợp`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-bold">
              {[20, 40].map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => setPageSize(size)}
                  className={`rounded-lg px-2.5 py-1.5 transition ${
                    pageSize === size
                      ? 'bg-teal-700 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {size} chỗ/trang
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setOnlySaved((prev) => !prev)}
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                onlySaved
                  ? 'border-rose-300 bg-rose-50 text-rose-600'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-rose-50'
              }`}
            >
              <span>Đã lưu ({savedIds.length})</span>
            </button>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sắp xếp"
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-teal-600 sm:text-sm"
            >
              <option value="featured">Đề xuất nổi bật</option>
              <option value="price-asc">Giá: Thấp đến cao</option>
              <option value="price-desc">Giá: Cao đến thấp</option>
              <option value="area-desc">Diện tích: Rộng nhất</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="bg-white rounded-2xl border border-slate-200 overflow-hidden animate-pulse"
              >
                <div className="h-48 bg-slate-200" />
                <div className="p-4 space-y-3">
                  <div className="h-3 bg-slate-200 rounded w-1/3" />
                  <div className="h-4 bg-slate-200 rounded w-4/5" />
                  <div className="h-3 bg-slate-200 rounded w-2/3" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredList.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredList.map((item) => {
              const isSaved = savedIds.includes(item.id);
              const cover = item.images?.[0]?.url || FALLBACK_ACCOMMODATION_IMAGE;
              return (
                <article
                  key={item.id}
                  onClick={() => {
                    setSelectedItem(item);
                    setPhotoIndex(0);
                  }}
                  className="group cursor-pointer bg-white rounded-2xl border border-slate-200 hover:border-teal-500 shadow-xs hover:shadow-lg transition overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="relative h-48 bg-slate-100 overflow-hidden">
                      <img
                        src={cover}
                        alt={item.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-slate-900/80 text-white text-xs font-bold">
                        {item.typeLabel}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => toggleSaved(item, e)}
                        disabled={savingId === item.id}
                        aria-label="Lưu yêu thích"
                        className="absolute top-3 right-3 p-2 rounded-full bg-white/90 hover:bg-white shadow-sm transition disabled:opacity-60"
                      >
                        Xem chi tiết →
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

                    <div className="p-4">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-500 mb-1.5">
                        <span>{[item.district, item.city].filter(Boolean).join(', ')}</span>
                        <span>{item.area} m²</span>
                      </div>
                      <h2 className="text-base font-bold text-slate-900 group-hover:text-teal-700 transition line-clamp-2">
                        {item.title}
                      </h2>
                      {item.address && (
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2">{item.address}</p>
                      )}
                      {item.hourlyPrice && (
                        <p className="text-xs font-semibold text-amber-700 bg-amber-50 inline-block px-2 py-0.5 rounded-md mt-2">
                          {item.hourlyPrice}
                        </p>
                      )}

                      {item.amenities.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-3">
                          {item.amenities.map((am) => (
                            <span
                              key={am}
                              className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-medium"
                            >
                              {am}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="px-4 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-sm font-extrabold text-teal-700">{item.priceLabel}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/nha-nghi/${item.slug || item.id}`);
                      }}
                      className="text-xs font-bold text-slate-700 group-hover:text-teal-700"
                    >
                      Giữ phòng ngay →
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-14 text-center">
            <h3 className="text-base font-bold text-slate-900">
              Không tìm thấy cơ sở lưu trú phù hợp với bộ lọc
            </h3>
            <p className="mt-1 text-xs text-slate-500 sm:text-sm">
              Bạn hãy thử bỏ bớt tiện ích hoặc chọn khu vực khác.
            </p>
            <button
              type="button"
              onClick={resetAllFilters}
              className="mt-4 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-800 sm:text-sm"
            >
              Đặt lại bộ lọc
            </button>
          </div>
        )}
      </main>

      {/* Modal chi tiết & giữ phòng nhanh */}
      {selectedItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-5 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-3xl max-w-3xl w-full shadow-2xl border border-slate-100 overflow-hidden my-auto">
            <div className="px-5 sm:px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-100 text-teal-700">
                  {selectedItem.typeLabel}
                </span>
                <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 mt-1">
                  {selectedItem.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                aria-label="Đóng"
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-200/70"
              >
                ✕
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-5 max-h-[82vh] overflow-y-auto">
              <div className="relative aspect-[16/9] rounded-2xl bg-slate-100 overflow-hidden">
                <img
                  src={currentPhoto?.url || FALLBACK_ACCOMMODATION_IMAGE}
                  alt={currentPhoto?.caption || selectedItem.title}
                  className="w-full h-full object-cover"
                />
                {activePhotos.length > 1 && (
                  <div className="absolute bottom-3 right-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setPhotoIndex((i) => (i - 1 + activePhotos.length) % activePhotos.length)
                      }
                      className="px-3 py-1.5 rounded-lg bg-white/90 text-xs font-bold shadow"
                    >
                      ← Trước
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhotoIndex((i) => (i + 1) % activePhotos.length)}
                      className="px-3 py-1.5 rounded-lg bg-white/90 text-xs font-bold shadow"
                    >
                      Sau →
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xl font-extrabold text-teal-700">{selectedItem.priceLabel}</p>
                  {selectedItem.hourlyPrice && (
                    <p className="text-xs font-semibold text-amber-700">{selectedItem.hourlyPrice}</p>
                  )}
                </div>
                <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                  Không thu cọc trực tuyến
                </span>
              </div>

              {selectedItem.address && (
                <p className="text-sm text-slate-600">{selectedItem.address}</p>
              )}
              {selectedItem.description && (
                <p className="text-sm text-slate-600 leading-relaxed">{selectedItem.description}</p>
              )}

              {/* Form giữ phòng nhanh */}
              <form
                onSubmit={handleBookingSubmit}
                className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3"
              >
                <h4 className="text-sm font-extrabold text-slate-900">
                  Đặt giữ phòng nhanh (Thanh toán khi nhận phòng)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    placeholder="Họ và tên khách hàng *"
                    value={bookingForm.fullName}
                    onChange={(e) =>
                      setBookingForm((prev) => ({ ...prev, fullName: e.target.value }))
                    }
                    className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-teal-600"
                  />
                  <input
                    type="tel"
                    placeholder="Số điện thoại liên hệ *"
                    value={bookingForm.phone}
                    onChange={(e) =>
                      setBookingForm((prev) => ({ ...prev, phone: e.target.value }))
                    }
                    className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-teal-600"
                  />
                  <input
                    type="date"
                    value={bookingForm.checkInDate}
                    onChange={(e) =>
                      setBookingForm((prev) => ({ ...prev, checkInDate: e.target.value }))
                    }
                    className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-teal-600"
                  />
                  <select
                    value={bookingForm.stayMode}
                    onChange={(e) =>
                      setBookingForm((prev) => ({ ...prev, stayMode: e.target.value }))
                    }
                    className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-teal-600"
                  >
                    <option value="QUA_DEM">Thuê qua đêm</option>
                    <option value="THEO_GIO">Thuê theo giờ</option>
                    <option value="NHIEU_NGAY">Thuê nhiều ngày</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={submittingBooking}
                  className="w-full py-2.5 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white font-bold text-sm transition"
                >
                  {submittingBooking ? 'Đang gửi yêu cầu...' : 'Xác nhận giữ phòng'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}