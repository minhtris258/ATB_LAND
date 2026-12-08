import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import SearchFilterForm from '../components/ui/SearchFilterForm';
import { api, getAuthToken } from '../api';
import { formatVND } from '../lib/utils';

const FALLBACK_ROOMS = [
  {
    id: 'room-101',
    slug: 'room-101',
    type: 'STUDIO',
    typeLabel: 'Căn hộ Studio',
    title: 'Studio Full Nội Thất Ban Công Rộng Gần Công Viên Cầu Giấy',
    city: 'Hà Nội',
    district: 'Cầu Giấy',
    address: 'Ngõ 120 Trần Thái Tông, Cầu Giấy, Hà Nội',
    price: 4200000,
    priceLabel: '4.200.000 đ / tháng',
    utilitiesInfo: 'Điện 3.800đ/kWh • Nước 100k/người • Giờ giấc tự do',
    area: 32,
    amenities: ['Điều hòa', 'Wifi', 'Ban công', 'Bãi đỗ xe'],
    images: [
      {
        url: 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=900&q=80',
        caption: 'Không gian phòng ngủ & tiếp khách rộng rãi',
      },
    ],
    description:
      'Phòng mới bàn giao, trang bị sẵn giường tủ, điều hòa, nóng lạnh, tủ lạnh, máy giặt chung. Thang máy thẻ từ, khóa vân tay 2 lớp an ninh.',
  },
];

const ROOM_PRICE_OPTIONS = [
  { value: 'ALL', label: 'Mọi mức giá' },
  { value: 'UNDER_2M', label: 'Dưới 2 triệu / tháng' },
  { value: '2M_TO_4M', label: '2 – 4 triệu / tháng' },
  { value: '4M_TO_6M', label: '4 – 6 triệu / tháng' },
  { value: 'OVER_6M', label: 'Trên 6 triệu / tháng' },
];

const TYPE_LABELS = {
  BOARDING_ROOM: 'Phòng trọ khép kín',
  BOARDING: 'Phòng trọ khép kín',
  STUDIO: 'Căn hộ Studio',
  MINI_APARTMENT: 'Căn hộ mini',
  APARTMENT: 'Căn hộ dịch vụ',
  WHOLE_HOUSE: 'Nhà nguyên căn',
  SLEEPBOX: 'Sleepbox',
};
function isVideoUrl(url = '', type = '') {
  if (type === 'video') return true;
  const clean = String(url || '');
  return /\.(mp4|mov|webm|mkv|avi)(\?|$)/i.test(clean) || clean.includes('/video/upload/');
}

function getMediaPosterUrl(url = '', type = '') {
  const clean = String(url || '').trim();
  if (!clean) return '';
  if (!isVideoUrl(clean, type)) return clean;

  // Nếu là video trên Cloudinary: chuyển /video/upload/ thành ảnh .jpg ở giây thứ 1
  if (clean.includes('/video/upload/')) {
    const [base, query] = clean.split('?');
    const withFrame = base.replace('/video/upload/', '/video/upload/so_1/');
    const asJpg = /\.(mp4|mov|webm|mkv|avi)$/i.test(withFrame)
      ? withFrame.replace(/\.(mp4|mov|webm|mkv|avi)$/i, '.jpg')
      : `${withFrame}.jpg`;
    return query ? `${asJpg}?${query}` : asJpg;
  }

  return '';
}
function normalizeRoomTypeParam(rawType) {
  const upper = String(rawType || 'ALL').trim().toUpperCase();
  if (upper === 'BOARDING_ROOM') return 'BOARDING';
  if (upper === 'MINI_APARTMENT') return 'APARTMENT';
  return upper || 'ALL';
}

function normalizeRentalRoom(item) {
  const rawType = String(item.category || item.type || 'BOARDING_ROOM').toUpperCase();
  const monthly = Number(item.pricing?.monthlyRent ?? item.price ?? 0);
  const elec = item.pricing?.electricityPrice
    ? `Điện ${formatVND(item.pricing.electricityPrice)}/kWh`
    : 'Điện thỏa thuận';
  const water = item.pricing?.waterPrice
    ? `Nước ${formatVND(item.pricing.waterPrice)}/m³`
    : 'Nước thỏa thuận';

  const amenityNames = (item.amenityIds || [])
    .map((am) => (typeof am === 'object' ? am?.name : am))
    .filter(Boolean);

  return {
    id: String(item._id || item.id),
    slug: item.slug || item._id || item.id,
    type: rawType,
    typeLabel: TYPE_LABELS[rawType] || rawType,
    title: item.title || 'Phòng trọ & Căn hộ',
    city: item.location?.city || '',
    district: item.location?.district || item.location?.ward || '',
    address: [
      item.location?.addressDetail,
      item.location?.ward,
      item.location?.district,
      item.location?.city,
    ]
      .filter(Boolean)
      .join(', '),
    price: monthly,
    priceLabel: monthly > 0 ? `${formatVND(monthly)} / tháng` : 'Liên hệ giá thuê',
    utilitiesInfo: `${elec} • ${water} • Không thu cọc online`,
    area: Number(item.specs?.area ?? item.area ?? 25),
    amenities: amenityNames,
    images: Array.isArray(item.media)
      ? item.media
        .filter((m) => m?.url && m.isVisible !== false)
        .map((m) => ({
          url: m.url,
          type: m.type || (isVideoUrl(m.url) ? 'video' : 'image'),
          posterUrl: getMediaPosterUrl(m.url, m.type),
          caption: m.caption || item.title || 'Cơ sở lưu trú',
        }))
      : [],
    description:
      item.description || 'Phòng trọ & căn hộ cho thuê dài hạn trên hệ thống ATB LAND.',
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

export default function RoomsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [keyword, setKeyword] = useState(
    () => searchParams.get('q') || searchParams.get('keyword') || ''
  );

  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [roomType, setRoomType] = useState(() =>
    normalizeRoomTypeParam(searchParams.get('type'))
  );
  const [city, setCity] = useState(() => searchParams.get('city') || 'ALL');
  const [district, setDistrict] = useState(() => searchParams.get('district') || 'ALL');
  const [priceRange, setPriceRange] = useState(() => searchParams.get('priceRange') || 'ALL');
  const [selectedAmenities, setSelectedAmenities] = useState([]);
  const [sortBy, setSortBy] = useState('featured');
  const [savedIds, setSavedIds] = useState([]);
  const [onlySaved, setOnlySaved] = useState(false);

  const [pageSize, setPageSize] = useState(20);
  const [currentPage, setCurrentPage] = useState(1);
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    setRoomType(normalizeRoomTypeParam(searchParams.get('type')));
    setCity(searchParams.get('city') || 'ALL');
    setDistrict(searchParams.get('district') || 'ALL');
    setPriceRange(searchParams.get('priceRange') || 'ALL');
    setKeyword(searchParams.get('q') || searchParams.get('keyword') || '');
    setCurrentPage(1);
  }, [searchParams]);
  const syncQueryParams = (updates = {}) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, val]) => {
      if (!val || val === 'ALL') {
        next.delete(key);
      } else {
        next.set(key, val);
      }
    });
    setSearchParams(next, { replace: true });
  };

  const showToast = (message) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  };

  useEffect(() => {
    let cancelled = false;

    async function loadRooms() {
      setLoading(true);
      setErrorMsg('');
      try {
        const token = getAuthToken();
        const [rentalRes, meRes] = await Promise.all([
          api.rentalRooms.getAll(),
          token && api.auth?.me ? api.auth.me().catch(() => null) : Promise.resolve(null),
        ]);

        if (cancelled) return;

        const rawItems = Array.isArray(rentalRes?.data)
          ? rentalRes.data
          : Array.isArray(rentalRes)
            ? rentalRes
            : [];
        const normalized = rawItems.map(normalizeRentalRoom);
        setListings(normalized.length > 0 ? normalized : FALLBACK_ROOMS);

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
          setErrorMsg(err?.message || 'Không thể tải danh sách phòng trọ từ máy chủ.');
          setListings(FALLBACK_ROOMS);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadRooms();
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
      showToast('Vui lòng đăng nhập để lưu chỗ ở yêu thích');
      navigate('/login');
      return;
    }

    const existed = savedIds.includes(id);
    setSavedIds((prev) =>
      existed ? prev.filter((entry) => entry !== id) : [...prev, id]
    );

    try {
      if (api.auth?.toggleSavedListing) {
        await api.auth.toggleSavedListing(id, { targetType: 'RENTAL_ROOM' });
      }
      showToast(existed ? 'Đã bỏ lưu khỏi danh sách yêu thích' : 'Đã lưu vào danh sách yêu thích');
    } catch (err) {
      setSavedIds((prev) =>
        existed ? [...prev, id] : prev.filter((entry) => entry !== id)
      );
      showToast(err?.message || 'Không thể cập nhật danh sách yêu thích');
    }
  };

  const resetAllFilters = () => {
    setKeyword('');
    setRoomType('ALL');
    setCity('ALL');
    setDistrict('ALL');
    setPriceRange('ALL');
    setSelectedAmenities([]);
    setOnlySaved(false);
    setSortBy('featured');
    setCurrentPage(1);
    setSearchParams({}, { replace: true });
  };

  const filteredRooms = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const result = listings.filter((item) => {
      if (roomType !== 'ALL') {
        if (roomType === 'BOARDING' && !['BOARDING', 'BOARDING_ROOM'].includes(item.type)) {
          return false;
        }
        if (roomType === 'APARTMENT' && !['APARTMENT', 'MINI_APARTMENT'].includes(item.type)) {
          return false;
        }
        if (!['BOARDING', 'APARTMENT'].includes(roomType) && item.type !== roomType) {
          return false;
        }
      }
      if (city !== 'ALL' && !String(item.city || '').toLowerCase().includes(city.toLowerCase())) {
        return false;
      }
      if (
        district !== 'ALL' &&
        !String(item.district || '').toLowerCase().includes(district.toLowerCase()) &&
        !String(item.address || '').toLowerCase().includes(district.toLowerCase())
      ) {
        return false;
      }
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

      if (q) {
        const matched = [
          item.title,
          item.address,
          item.city,
          item.district,
          item.id,
          item.description,
        ]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(q));
        if (!matched) return false;
      }

      return true;
    });

    if (sortBy === 'price-asc') return [...result].sort((a, b) => a.price - b.price);
    if (sortBy === 'price-desc') return [...result].sort((a, b) => b.price - a.price);
    if (sortBy === 'area-desc') return [...result].sort((a, b) => b.area - a.area);
    return result;
  }, [
    listings,
    roomType,
    city,
    district,
    priceRange,
    onlySaved,
    savedIds,
    selectedAmenities,
    keyword,
    sortBy,
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filteredRooms.length, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredRooms.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedRooms = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRooms.slice(start, start + pageSize);
  }, [filteredRooms, safePage, pageSize]);

  const goToRoomDetail = (item) => {
    navigate(`/rental-rooms/${item.slug || item.id}`);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 antialiased">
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

      <section className="bg-gradient-to-br from-slate-900 via-teal-900 to-teal-700 pb-14 pt-10 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl border border-slate-100 bg-white p-4 text-slate-800 shadow-xl sm:p-6">
            <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-slate-100 pb-4">
              {[
                { key: 'ALL', label: `Tất cả (${listings.length})` },
                { key: 'BOARDING', label: 'Phòng trọ khép kín' },
                { key: 'STUDIO', label: 'Căn hộ Studio' },
                { key: 'APARTMENT', label: 'Căn hộ dịch vụ' },
                { key: 'WHOLE_HOUSE', label: 'Nhà nguyên căn' },
                { key: 'SLEEPBOX', label: 'Sleepbox' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setRoomType(tab.key);
                    syncQueryParams({ type: tab.key });
                  }}
                  className={`rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${roomType === tab.key
                    ? 'bg-teal-700 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-teal-50 hover:text-teal-700'
                    }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <SearchFilterForm
              keyword={keyword}
              onKeywordChange={(nextKeyword) => {
                setKeyword(nextKeyword);
                setCurrentPage(1);
              }}
              city={city}
              onCityChange={(e) => {
                const nextCity = e.target.value;
                setCity(nextCity);
                setDistrict('ALL');
                syncQueryParams({ city: nextCity, district: 'ALL' });
              }}
              district={district}
              onDistrictChange={(nextDist) => {
                setDistrict(nextDist);
                syncQueryParams({ district: nextDist });
              }}
              priceRange={priceRange}
              onPriceRangeChange={(nextPrice) => {
                setPriceRange(nextPrice);
                syncQueryParams({ priceRange: nextPrice });
              }}
              priceOptions={ROOM_PRICE_OPTIONS}
              selectedAmenities={selectedAmenities}
              onToggleAmenity={toggleAmenity}
              onResetFilters={resetAllFilters}
              onSearchSubmit={(_e, submittedKeyword) => {
                const kw = (submittedKeyword ?? keyword).trim();
                syncQueryParams({
                  city,
                  district,
                  priceRange,
                  type: roomType,
                  q: kw || 'ALL',
                });
              }}
              submitLabel="Tìm phòng trọ phù hợp"
            />
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        {errorMsg && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800 sm:text-sm">
            {errorMsg}
          </div>
        )}

        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:p-5">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
              Quỹ phòng cho thuê theo tháng
            </span>
            <p className="mt-0.5 text-sm font-bold text-slate-900 sm:text-base">
              {loading
                ? 'Đang tải danh sách phòng trọ...'
                : `Tìm thấy ${filteredRooms.length} phòng trọ & căn hộ (Trang ${safePage}/${totalPages})`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-bold">
              {[20, 40].map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => setPageSize(size)}
                  className={`rounded-lg px-2.5 py-1.5 transition ${pageSize === size
                    ? 'bg-teal-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  {size} phòng/trang
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setOnlySaved((prev) => !prev)}
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${onlySaved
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
              <option value="price-asc">Giá thuê: Thấp đến cao</option>
              <option value="price-desc">Giá thuê: Cao đến thấp</option>
              <option value="area-desc">Diện tích: Rộng nhất</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-14 text-center text-sm text-slate-400">
            Đang tải dữ liệu phòng trọ &amp; căn hộ...
          </div>
        ) : paginatedRooms.length > 0 ? (
          <>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {paginatedRooms.map((item) => {
                const isSaved = savedIds.includes(item.id);
                const firstMedia = item.images?.[0];
                const cover = firstMedia?.url;
                return (
                  <article
                    key={item.id}
                    onClick={() => goToRoomDetail(item)}
                    className="group flex cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition hover:border-teal-500 hover:shadow-lg"
                  >
                    <div>
                      <div className="relative h-44 overflow-hidden bg-slate-100">
                        {cover ? (
                          firstMedia?.type === 'video' || isVideoUrl(cover, firstMedia?.type) ? (
                            firstMedia?.posterUrl ? (
                              <img
                                src={firstMedia.posterUrl}
                                alt={item.title}
                                loading="lazy"
                                className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                              />
                            ) : (
                              <video
                                src={`${cover}#t=1`}
                                muted
                                playsInline
                                preload="metadata"
                                className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                              />
                            )
                          ) : (
                            <img
                              src={cover}
                              alt={item.title}
                              loading="lazy"
                              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                            />
                          )
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-teal-700 to-slate-800 text-xs font-bold text-white">
                            ATB LAND
                          </div>
                        )}
                        <span className="absolute left-2.5 top-2.5 rounded-lg bg-slate-900/80 px-2 py-0.5 text-[11px] font-bold text-white">
                          {item.typeLabel}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => toggleSaved(item, e)}
                          aria-label="Lưu yêu thích"
                          className="absolute right-2.5 top-2.5 rounded-full bg-white/90 p-2 shadow-xs transition hover:bg-white"
                        >
                          <svg
                            className={`h-4 w-4 ${isSaved ? 'fill-current text-rose-500' : 'text-slate-400'}`}
                            viewBox="0 0 24 24"
                            fill={isSaved ? 'currentColor' : 'none'}
                            stroke="currentColor"
                            strokeWidth="2"
                          >
                            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                          </svg>
                        </button>
                      </div>

                      <div className="p-3.5">
                        <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
                          <span className="truncate">
                            {[item.district, item.city].filter(Boolean).join(', ')}
                          </span>
                          <span className="shrink-0">{item.area} m²</span>
                        </div>
                        <h2 className="line-clamp-2 text-sm font-bold text-slate-900 transition group-hover:text-teal-700">
                          {item.title}
                        </h2>
                        <p className="mt-1 line-clamp-1 text-xs text-slate-500">{item.address}</p>
                        <p className="mt-2 inline-block rounded-md bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-800">
                          {item.utilitiesInfo}
                        </p>

                        <div className="mt-2.5 flex flex-wrap gap-1">
                          {(item.amenities || []).slice(0, 3).map((am) => (
                            <span
                              key={am}
                              className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600"
                            >
                              {am}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-3.5 py-2.5">
                      <span className="text-xs font-bold text-red-700 sm:text-sm">
                        {item.priceLabel}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          goToRoomDetail(item);
                        }}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition-all duration-200 hover:bg-teal-700 active:scale-95"
                      >
                        Xem chi tiết →
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ← Trang trước
                </button>

                {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => setCurrentPage(pageNum)}
                    className={`h-9 min-w-[36px] rounded-xl border px-2.5 text-xs font-bold transition ${pageNum === safePage
                      ? 'border-teal-700 bg-teal-700 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-teal-500'
                      }`}
                  >
                    {pageNum}
                  </button>
                ))}

                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Trang sau →
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-14 text-center">
            <h3 className="text-base font-bold text-slate-900">
              Không tìm thấy phòng trọ phù hợp với bộ lọc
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
    </div>
  );
}