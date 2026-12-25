import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, Sparkles, X } from 'lucide-react';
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
    originalPrice: 4200000,
    hasDiscount: false,
    discountAmount: 0,
    discountBadge: '',
    priceLabel: '4.200.000 đ / tháng',
    originalPriceLabel: '',
    discountAmountLabel: '',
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

const MIN_RENT = 0;
const MAX_RENT = 15000000;
const RENT_STEP = 500000;

function isVideoUrl(url = '', type = '') {
  if (type === 'video') return true;
  const clean = String(url || '');
  return /\.(mp4|mov|webm|mkv|avi)(\?|$)/i.test(clean) || clean.includes('/video/upload/');
}

function getMediaPosterUrl(url = '', type = '') {
  const clean = String(url || '').trim();
  if (!clean) return '';
  if (!isVideoUrl(clean, type)) return clean;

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

function computePromotionPricing(rawPrice, promotions = []) {
  const basePrice = Math.max(0, Number(rawPrice || 0));
  const list = Array.isArray(promotions) ? promotions : [];

  if (basePrice <= 0 || list.length === 0) {
    return {
      originalPrice: basePrice,
      discountedPrice: basePrice,
      discountAmount: 0,
      discountBadge: '',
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
  };
}

function normalizeRentalRoom(item) {
  const rawType = String(item.category || item.type || 'BOARDING_ROOM').toUpperCase();
  const monthly = Number(item.pricing?.monthlyRent ?? item.price ?? 0);
  const promoInfo = computePromotionPricing(monthly, item.activePromotions);
  const serverSummary = item.promotionSummary;

  const discountAmount =
    promoInfo.discountAmount > 0
      ? promoInfo.discountAmount
      : Number(serverSummary?.discountAmount || 0);
  const hasDiscount = monthly > 0 && discountAmount > 0;
  const effectivePrice = hasDiscount
    ? promoInfo.discountedPrice > 0 && promoInfo.discountedPrice < monthly
      ? promoInfo.discountedPrice
      : Math.max(0, monthly - discountAmount)
    : monthly;
  const discountPercent =
    Number(serverSummary?.discountPercent || 0) ||
    (monthly > 0 ? Math.round((discountAmount / monthly) * 100) : 0);
  const discountBadge =
    promoInfo.discountBadge || (discountPercent > 0 ? `-${discountPercent}%` : '');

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
    price: effectivePrice,
    originalPrice: monthly,
    hasDiscount,
    discountAmount,
    discountBadge,
    priceLabel: effectivePrice > 0 ? `${formatVND(effectivePrice)} / tháng` : 'Liên hệ giá thuê',
    originalPriceLabel: monthly > 0 ? `${formatVND(monthly)} / tháng` : '',
    discountAmountLabel: hasDiscount ? `Giảm ${formatVND(discountAmount)}` : '',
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

  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [rentMin, setRentMin] = useState(MIN_RENT);
  const [rentMax, setRentMax] = useState(MAX_RENT);
  const [smartQuery, setSmartQuery] = useState('');
  const [popularRoomFilters, setPopularRoomFilters] = useState({
    freeHours: false,
    noDeposit: false,
    balcony: false,
    aircon: false,
    parking: false,
    elevator: false,
    wideArea: false,
  });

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

  const togglePopularFilter = (key) => {
    setPopularRoomFilters((prev) => ({ ...prev, [key]: !prev[key] }));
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
    setRentMin(MIN_RENT);
    setRentMax(MAX_RENT);
    setSmartQuery('');
    setPopularRoomFilters({
      freeHours: false,
      noDeposit: false,
      balcony: false,
      aircon: false,
      parking: false,
      elevator: false,
      wideArea: false,
    });
    setCurrentPage(1);
    setSearchParams({}, { replace: true });
  };

  const popularCounts = useMemo(() => {
    const matchText = (item, regex) =>
      regex.test(`${item.title} ${item.description} ${item.utilitiesInfo} ${item.amenities.join(' ')}`.toLowerCase());

    return {
      freeHours: listings.filter((i) => matchText(i, /giờ giấc tự do|tự do|24\/7/)).length,
      noDeposit: listings.filter((i) => matchText(i, /không thu cọc|không cọc/)).length,
      balcony: listings.filter((i) => matchText(i, /ban công|logia|thoáng/)).length,
      aircon: listings.filter((i) => matchText(i, /điều hòa|máy lạnh/)).length,
      parking: listings.filter((i) => matchText(i, /đỗ xe|bãi đỗ|giữ xe/)).length,
      elevator: listings.filter((i) => matchText(i, /thang máy|vân tay/)).length,
      wideArea: listings.filter((i) => Number(i.area || 0) >= 30).length,
    };
  }, [listings]);

  const filteredRooms = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const smartTerms = smartQuery
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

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

      if (rentMin > MIN_RENT && item.price < rentMin) return false;
      if (rentMax < MAX_RENT && item.price > rentMax) return false;

      const textBlob = `${item.title} ${item.description} ${item.address} ${item.utilitiesInfo} ${item.amenities.join(' ')}`.toLowerCase();
      if (popularRoomFilters.freeHours && !/giờ giấc tự do|tự do|24\/7/.test(textBlob)) return false;
      if (popularRoomFilters.noDeposit && !/không thu cọc|không cọc/.test(textBlob)) return false;
      if (popularRoomFilters.balcony && !/ban công|logia|thoáng/.test(textBlob)) return false;
      if (popularRoomFilters.aircon && !/điều hòa|máy lạnh/.test(textBlob)) return false;
      if (popularRoomFilters.parking && !/đỗ xe|bãi đỗ|giữ xe/.test(textBlob)) return false;
      if (popularRoomFilters.elevator && !/thang máy|vân tay/.test(textBlob)) return false;
      if (popularRoomFilters.wideArea && Number(item.area || 0) < 30) return false;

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

      if (smartTerms.length > 0 && !smartTerms.every((term) => textBlob.includes(term))) {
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
    rentMin,
    rentMax,
    popularRoomFilters,
    onlySaved,
    savedIds,
    selectedAmenities,
    smartQuery,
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

  const activeSidebarCount =
    Object.values(popularRoomFilters).filter(Boolean).length +
    (rentMin > MIN_RENT || rentMax < MAX_RENT ? 1 : 0) +
    (smartQuery.trim() ? 1 : 0);

  const popularItems = [
    { key: 'freeHours', label: 'Giờ giấc tự do', count: popularCounts.freeHours },
    { key: 'noDeposit', label: 'Không thu cọc online', count: popularCounts.noDeposit },
    { key: 'balcony', label: 'Có ban công / thoáng', count: popularCounts.balcony },
    { key: 'aircon', label: 'Có điều hòa', count: popularCounts.aircon },
    { key: 'parking', label: 'Có bãi đỗ xe', count: popularCounts.parking },
    { key: 'elevator', label: 'Thang máy / an ninh', count: popularCounts.elevator },
    { key: 'wideArea', label: 'Diện tích từ 30 m²', count: popularCounts.wideArea },
  ];

  const minPercent = ((rentMin - MIN_RENT) / (MAX_RENT - MIN_RENT)) * 100;
  const maxPercent = ((rentMax - MIN_RENT) / (MAX_RENT - MIN_RENT)) * 100;

  const sidebarContent = (
    <aside className="lg:sticky lg:top-24 lg:self-start">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/80 shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
          <h2 className="text-sm font-bold text-slate-900">Chọn lọc phòng trọ:</h2>
          {activeSidebarCount > 0 && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="text-xs font-semibold text-teal-700 hover:underline"
            >
              Xóa ({activeSidebarCount})
            </button>
          )}
        </div>

        <div className="border-b border-slate-200 px-4 py-4">
          <p className="text-sm font-bold text-slate-900">Ngân sách thuê (mỗi tháng)</p>
          <p className="mt-1 text-xs font-medium text-slate-600">
            {formatVND(rentMin)} –{' '}
            {rentMax >= MAX_RENT ? `${formatVND(MAX_RENT)}+` : formatVND(rentMax)}
          </p>

          <div className="relative mt-4 flex h-6 items-center">
            <div className="h-1.5 w-full rounded-full bg-slate-200" />
            <div
              className="absolute h-1.5 rounded-full bg-teal-600"
              style={{
                left: `${minPercent}%`,
                width: `${Math.max(0, maxPercent - minPercent)}%`,
              }}
            />

            <input
              type="range"
              aria-label="Giá thuê tối thiểu"
              min={MIN_RENT}
              max={MAX_RENT}
              step={RENT_STEP}
              value={rentMin}
              onChange={(e) => {
                const val = Number(e.target.value);
                setRentMin(Math.min(val, rentMax - RENT_STEP));
              }}
              className="pointer-events-none absolute inset-0 h-full w-full appearance-none bg-transparent [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:cursor-pointer [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-teal-600 [&::-moz-range-thumb]:shadow [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-teal-600 [&::-webkit-slider-thumb]:shadow"
            />

            <input
              type="range"
              aria-label="Giá thuê tối đa"
              min={MIN_RENT}
              max={MAX_RENT}
              step={RENT_STEP}
              value={rentMax}
              onChange={(e) => {
                const val = Number(e.target.value);
                setRentMax(Math.max(val, rentMin + RENT_STEP));
              }}
              className="pointer-events-none absolute inset-0 h-full w-full appearance-none bg-transparent [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:cursor-pointer [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-teal-600 [&::-moz-range-thumb]:shadow [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-teal-600 [&::-webkit-slider-thumb]:shadow"
            />
          </div>
        </div>

        <div className="border-b border-slate-200 px-4 py-4">
          <p className="mb-3 text-sm font-bold text-slate-900">Tiêu chí phổ biến</p>
          <div className="space-y-2.5">
            {popularItems.map((opt) => {
              const checked = !!popularRoomFilters[opt.key];
              return (
                <label
                  key={opt.key}
                  className="flex cursor-pointer items-center justify-between gap-2 text-xs text-slate-700 hover:text-slate-900"
                >
                  <span className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePopularFilter(opt.key)}
                      className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    <span>{opt.label}</span>
                  </span>
                  <span className="tabular-nums text-[11px] text-slate-400">{opt.count}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="px-4 py-4">
          <div className="mb-2 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Sparkles size={15} className="text-teal-600" />
            <span>Bộ lọc thông minh</span>
          </div>
          <label htmlFor="smart-room-filter" className="block text-xs font-medium text-slate-600">
            Bạn cần phòng trọ như thế nào?
          </label>
          <textarea
            id="smart-room-filter"
            rows={3}
            value={smartQuery}
            onChange={(e) => setSmartQuery(e.target.value)}
            placeholder="Ví dụ: Gần trường đại học, có gác lửng, điện 3.5k..."
            className="mt-2 w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none transition focus:border-teal-600 focus:bg-white"
          />
        </div>
      </div>
    </aside>
  );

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

      <section className="border-b border-slate-200/80 bg-gradient-to-r from-slate-900 via-teal-900 to-teal-700 py-3 text-white shadow-md backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-slate-100 bg-white p-3 text-slate-800 shadow-lg sm:p-4">
            <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-slate-100 pb-3">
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
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition sm:text-sm ${
                    roomType === tab.key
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

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="hidden lg:col-span-3 lg:block" style={{ height: 'stretch' }}>
            {sidebarContent}
          </div>

          <div className="space-y-6 lg:col-span-9">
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
                <button
                  type="button"
                  onClick={() => setMobileFilterOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 lg:hidden"
                >
                  <SlidersHorizontal size={14} />
                  <span>Bộ lọc{activeSidebarCount > 0 ? ` (${activeSidebarCount})` : ''}</span>
                </button>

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
                      {size} phòng/trang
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
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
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

                            <div className="absolute left-2.5 top-2.5 flex flex-col items-start gap-1.5">
                              <span className="rounded-lg bg-slate-900/80 px-2 py-0.5 text-[11px] font-bold text-white">
                                {item.typeLabel}
                              </span>
                              {item.hasDiscount && item.discountBadge && (
                                <span className="rounded-lg bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold text-white shadow-xs">
                                  Ưu đãi {item.discountBadge}
                                </span>
                              )}
                            </div>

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

                        <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-3.5 py-2.5">
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-red-700 sm:text-sm">
                              {item.priceLabel}
                            </div>
                            {item.hasDiscount && item.originalPriceLabel && (
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                <span className="truncate font-medium text-slate-400 line-through">
                                  {item.originalPriceLabel}
                                </span>
                                {item.discountAmountLabel && (
                                  <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                                    {item.discountAmountLabel}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              goToRoomDetail(item);
                            }}
                            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition-all duration-200 hover:bg-teal-700 active:scale-95"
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
                        className={`h-9 min-w-[36px] rounded-xl border px-2.5 text-xs font-bold transition ${
                          pageNum === safePage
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
          </div>
        </div>
      </main>

      {mobileFilterOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Đóng bộ lọc"
            onClick={() => setMobileFilterOpen(false)}
            className="fixed inset-0 bg-slate-900/50"
          />
          <div className="relative z-10 h-full w-80 max-w-[85vw] overflow-y-auto bg-slate-50 p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">Bộ lọc phòng trọ</span>
              <button
                type="button"
                onClick={() => setMobileFilterOpen(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-200"
              >
                <X size={18} />
              </button>
            </div>
            {sidebarContent}
          </div>
        </div>
      )}
    </div>
  );
}