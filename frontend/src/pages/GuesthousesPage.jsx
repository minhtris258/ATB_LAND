import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { Zap, ChevronDown, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import SearchFilterForm from '../components/ui/SearchFilterForm';
import { api, getAuthToken } from '../api';
import { formatVND } from '../lib/utils';

const MENU_TABS = [
  { key: 'HOTEL', label: 'Khách Sạn', path: '/hotels' },
  { key: 'HOMESTAY', label: 'Homestay', path: '/homestays' },
  { key: 'RESORT', label: 'Resort', path: '/resorts' },
  { key: 'VILLA', label: 'Villa', path: '/villas' },
];

const CATEGORY_LABELS = {
  HOTEL: 'Khách Sạn',
  HOMESTAY: 'Homestay',
  RESORT: 'Resort',
  VILLA: 'Villa',
};

const STAY_PRICE_OPTIONS = [
  { value: 'ALL', label: 'Mọi mức giá' },
  { value: 'UNDER_500K', label: 'Dưới 500k' },
  { value: '500K_TO_1M', label: '500k – 1 triệu' },
  { value: '1M_TO_2M', label: '1 – 2 triệu' },
  { value: 'OVER_2M', label: 'Trên 2 triệu' },
  { value: '2M_TO_4M', label: '2 – 4 triệu / đêm' },
  { value: '4M_TO_6M', label: '4 – 6 triệu / đêm' },
  { value: 'OVER_6M', label: 'Trên 6 triệu / đêm' },
];

const CHECKIN_LABELS = {
  RECEPTION_24_7: 'Sảnh lễ tân 24/7',
  SELF_CHECKIN: 'Tự check-in',
  CONTACT_HOST: 'Liên hệ chủ nhà',
  EXPRESS_CHECKIN: 'Check-in nhanh',
};

const MIN_BUDGET = 0;
const MAX_BUDGET = 8000000;
const BUDGET_STEP = 250000;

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

function normalizeStayType(rawValue) {
  const normalized = String(rawValue || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_\s-]+/g, '');

  if (['hotel', 'khachsan', 'khachsanluutru'].includes(normalized)) return 'HOTEL';
  if (['homestay', 'nhadan'].includes(normalized)) return 'HOMESTAY';
  if (['resort', 'khunghiduong', 'khunghiduongresort'].includes(normalized)) return 'RESORT';
  if (['villa', 'bietthu', 'villabietthu'].includes(normalized)) return 'VILLA';
  return 'HOTEL';
}

function formatCheckInBadge(rawCode) {
  if (!rawCode) return '';
  if (typeof rawCode === 'object') {
    const code = String(rawCode.code || rawCode.value || '').trim().toUpperCase();
    return CHECKIN_LABELS[code] || rawCode.label || rawCode.name || '';
  }
  const upper = String(rawCode).trim().toUpperCase();
  return CHECKIN_LABELS[upper] || String(rawCode).trim();
}

function extractCheckInTypes(item) {
  const candidates = [];
  if (Array.isArray(item.checkInTypes)) candidates.push(...item.checkInTypes);
  if (Array.isArray(item.checkInMethods)) candidates.push(...item.checkInMethods);
  if (Array.isArray(item.bookingModes)) candidates.push(...item.bookingModes);
  if (item.checkInType) candidates.push(item.checkInType);
  if (item.selfCheckIn === true) candidates.push('SELF_CHECKIN');

  return Array.from(new Set(candidates.map(formatCheckInBadge).filter(Boolean)));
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

function normalizeAccommodation(item) {
  const rawTypeValue =
    item.category ?? item.type ?? item.stayType ?? item.propertyType ?? 'HOTEL';
  const stayTypeKey = normalizeStayType(rawTypeValue);

  const nightly = Number(
    item.pricing?.minNightlyPrice ?? item.minPackagePrice ?? item.price ?? 0
  );
  const promoInfo = computePromotionPricing(nightly, item.activePromotions);
  const hasDiscount = promoInfo.discountAmount > 0 && promoInfo.discountedPrice < nightly;
  const effectivePrice = hasDiscount ? promoInfo.discountedPrice : nightly;

  const hourly = Number(item.pricing?.hourlyBasePrice ?? item.pricing?.hourlyPrice ?? 0);

  const amenityNames = (item.amenityIds || [])
    .map((am) => (typeof am === 'object' ? am?.name : am))
    .filter(Boolean);

  const checkInBadges = extractCheckInTypes(item);

  return {
    id: String(item._id || item.id),
    slug: item.slug || item._id || item.id,
    type: stayTypeKey,
    typeLabel: CATEGORY_LABELS[stayTypeKey] || String(rawTypeValue),
    title: item.title || 'Cơ sở lưu trú',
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
    originalPrice: nightly,
    hasDiscount,
    discountAmount: promoInfo.discountAmount,
    discountBadge: promoInfo.discountBadge,
    promoName: promoInfo.promoName,
    hourlyBasePrice: hourly,
    starRating: Number(item.specs?.starRating ?? 0),
    bookingModes: Array.isArray(item.bookingModes) ? item.bookingModes : [],
    priceLabel: effectivePrice > 0 ? `${formatVND(effectivePrice)} / đêm` : 'Liên hệ giá phòng',
    originalPriceLabel: nightly > 0 ? `${formatVND(nightly)} / đêm` : '',
    discountAmountLabel: promoInfo.discountAmount > 0 ? `Giảm ${formatVND(promoInfo.discountAmount)}` : '',
    hourlyPrice:
      hourly > 0
        ? `Từ ${formatVND(hourly)} / giờ đầu • Qua đêm 19h–12h`
        : 'Nhận phòng linh hoạt • Không thu cọc trước',
    area: Number(item.specs?.area ?? item.area ?? 0),
    checkInTypes: checkInBadges,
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
    description: item.description || '',
  };
}

function matchPriceRange(price, range) {
  const num = Number(price || 0);
  switch (range) {
    case 'UNDER_500K':
      return num > 0 && num < 500000;
    case '500K_TO_1M':
      return num >= 500000 && num <= 1000000;
    case '1M_TO_2M':
      return num > 1000000 && num <= 2000000;
    case 'OVER_2M':
      return num > 2000000;
    case 'UNDER_2M':
      return num > 0 && num < 2000000;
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
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialCategoryFromPath = useMemo(() => {
    const p = location.pathname.toLowerCase();
    if (p.includes('homestay')) return 'HOMESTAY';
    if (p.includes('resort')) return 'RESORT';
    if (p.includes('villa')) return 'VILLA';
    if (p.includes('hotel')) return 'HOTEL';
    return 'HOTEL';
  }, [location.pathname]);

  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [keyword, setKeyword] = useState(
    () => searchParams.get('q') || searchParams.get('keyword') || ''
  );
  const [stayType, setStayType] = useState(initialCategoryFromPath);
  const [city, setCity] = useState(() => searchParams.get('city') || 'ALL');
  const [district, setDistrict] = useState(() => searchParams.get('district') || 'ALL');
  const [priceRange, setPriceRange] = useState(() => searchParams.get('priceRange') || 'ALL');
  const [subTypeFilter, setSubTypeFilter] = useState(() => searchParams.get('type') || 'ALL');
  const [selectedAmenities, setSelectedAmenities] = useState([]);
  const [sortBy, setSortBy] = useState('featured');
  const [savedIds, setSavedIds] = useState([]);
  const [onlySaved, setOnlySaved] = useState(false);

  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [budgetMin, setBudgetMin] = useState(MIN_BUDGET);
  const [budgetMax, setBudgetMax] = useState(MAX_BUDGET);
  const [smartQuery, setSmartQuery] = useState('');
  const [popularFilters, setPopularFilters] = useState({
    breakfast: false,
    hourly: false,
    selfCheckin: false,
    reception247: false,
    pool: false,
    parking: false,
    star4Plus: false,
    star5: false,
  });

  const [pageSize, setPageSize] = useState(20);
  const [currentPage, setCurrentPage] = useState(1);
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    setCity(searchParams.get('city') || 'ALL');
    setDistrict(searchParams.get('district') || 'ALL');
    setPriceRange(searchParams.get('priceRange') || 'ALL');
    setSubTypeFilter(searchParams.get('type') || 'ALL');
    setKeyword(searchParams.get('q') || searchParams.get('keyword') || '');
    setCurrentPage(1);
  }, [searchParams]);

  useEffect(() => {
    setStayType(initialCategoryFromPath);
    setCurrentPage(1);
  }, [initialCategoryFromPath]);

  const syncQueryParams = (updates = {}) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        Object.entries(updates).forEach(([key, val]) => {
          if (!val || val === 'ALL') {
            next.delete(key);
          } else {
            next.set(key, val);
          }
        });
        return next;
      },
      { replace: true }
    );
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

  const handleSelectMenuTab = (tabKey) => {
    setStayType(tabKey);
    setCurrentPage(1);

    const matchedTab = MENU_TABS.find((t) => t.key === tabKey);
    if (matchedTab?.path && location.pathname !== matchedTab.path) {
      const queryStr = searchParams.toString();
      navigate(`${matchedTab.path}${queryStr ? `?${queryStr}` : ''}`, { replace: true });
    }
  };

  const toggleAmenity = (am) => {
    setSelectedAmenities((prev) =>
      prev.includes(am) ? prev.filter((item) => item !== am) : [...prev, am]
    );
  };

  const togglePopularFilter = (key) => {
    setPopularFilters((prev) => ({ ...prev, [key]: !prev[key] }));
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
    setSavedIds((prev) => (existed ? prev.filter((entry) => entry !== id) : [...prev, id]));

    try {
      if (api.auth?.toggleSavedListing) {
        await api.auth.toggleSavedListing(id, { targetType: 'ACCOMMODATION' });
      }
      showToast(existed ? 'Đã bỏ lưu khỏi danh sách yêu thích' : 'Đã lưu vào danh sách yêu thích');
    } catch (err) {
      setSavedIds((prev) => (existed ? [...prev, id] : prev.filter((entry) => entry !== id)));
      showToast(err?.message || 'Không thể cập nhật danh sách yêu thích');
    }
  };

  const resetAllFilters = () => {
    setKeyword('');
    setCity('ALL');
    setDistrict('ALL');
    setPriceRange('ALL');
    setSubTypeFilter('ALL');
    setSelectedAmenities([]);
    setOnlySaved(false);
    setSortBy('featured');
    setBudgetMin(MIN_BUDGET);
    setBudgetMax(MAX_BUDGET);
    setSmartQuery('');
    setPopularFilters({
      breakfast: false,
      hourly: false,
      selfCheckin: false,
      reception247: false,
      pool: false,
      parking: false,
      star4Plus: false,
      star5: false,
    });
    setCurrentPage(1);
    setSearchParams({}, { replace: true });
  };

  const popularCounts = useMemo(() => {
    const base = listings.filter((item) => (!stayType ? true : item.type === stayType));
    const hasText = (item, words) => {
      const txt = `${item.title} ${item.description} ${item.amenities.join(' ')}`.toLowerCase();
      return words.some((w) => txt.includes(w));
    };

    return {
      breakfast: base.filter((i) => hasText(i, ['ăn sáng', 'bữa sáng', 'breakfast'])).length,
      hourly: base.filter((i) => i.hourlyBasePrice > 0 || i.bookingModes.includes('HOURLY')).length,
      selfCheckin: base.filter((i) => i.checkInTypes.includes('Tự check-in')).length,
      reception247: base.filter((i) => i.checkInTypes.includes('Sảnh lễ tân 24/7')).length,
      pool: base.filter((i) => hasText(i, ['bể bơi', 'hồ bơi', 'pool'])).length,
      parking: base.filter((i) => hasText(i, ['đỗ xe', 'bãi đỗ', 'parking'])).length,
      star4Plus: base.filter((i) => i.starRating >= 4).length,
      star5: base.filter((i) => i.starRating >= 5).length,
    };
  }, [listings, stayType]);

  const filteredList = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const smartTerms = smartQuery
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    const result = listings.filter((item) => {
      if (stayType && item.type !== stayType) return false;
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

      if (budgetMin > MIN_BUDGET && item.price < budgetMin) return false;
      if (budgetMax < MAX_BUDGET && item.price > budgetMax) return false;

      const textBlob = `${item.title} ${item.description} ${item.address} ${item.amenities.join(' ')}`.toLowerCase();
      if (popularFilters.breakfast && !/ăn sáng|bữa sáng|breakfast/.test(textBlob)) return false;
      if (popularFilters.hourly && !(item.hourlyBasePrice > 0 || item.bookingModes.includes('HOURLY'))) {
        return false;
      }
      if (popularFilters.selfCheckin && !item.checkInTypes.includes('Tự check-in')) return false;
      if (popularFilters.reception247 && !item.checkInTypes.includes('Sảnh lễ tân 24/7')) return false;
      if (popularFilters.pool && !/bể bơi|hồ bơi|pool/.test(textBlob)) return false;
      if (popularFilters.parking && !/đỗ xe|bãi đỗ|parking/.test(textBlob)) return false;
      if (popularFilters.star4Plus && item.starRating < 4) return false;
      if (popularFilters.star5 && item.starRating < 5) return false;

      if (subTypeFilter && subTypeFilter !== 'ALL') {
        const sub = subTypeFilter.toUpperCase();
        if (sub === 'HOURLY' && item.hourlyBasePrice <= 0 && !item.bookingModes.includes('HOURLY')) {
          return false;
        }
        if (sub === 'LUXURY' && item.starRating > 0 && item.starRating < 4) return false;
        if (sub === 'DELUXE' && !textBlob.includes('deluxe') && !textBlob.includes('suite')) return false;
        if (sub === 'VILLA' && !textBlob.includes('villa') && !textBlob.includes('bungalow')) return false;
        if (sub === 'BEACH_RESORT' && !textBlob.includes('biển')) return false;
        if (
          sub === 'VIEW_HOMESTAY' &&
          !textBlob.includes('view') &&
          !textBlob.includes('sông') &&
          !textBlob.includes('biển')
        ) {
          return false;
        }
      }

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

      if (smartTerms.length > 0) {
        const matchedSmart = smartTerms.every((term) => textBlob.includes(term));
        if (!matchedSmart) return false;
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
    stayType,
    city,
    district,
    priceRange,
    budgetMin,
    budgetMax,
    popularFilters,
    subTypeFilter,
    onlySaved,
    savedIds,
    selectedAmenities,
    smartQuery,
    keyword,
    sortBy,
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filteredList.length, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredList.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedList = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredList.slice(start, start + pageSize);
  }, [filteredList, safePage, pageSize]);

  const goToDetailPage = (item) => {
    navigate(`/accommodation/${item.slug || item.id}`);
  };

  const activeTabLabel = CATEGORY_LABELS[stayType] || 'Khách Sạn';

  const activeSidebarCount =
    Object.values(popularFilters).filter(Boolean).length +
    (budgetMin > MIN_BUDGET || budgetMax < MAX_BUDGET ? 1 : 0) +
    (smartQuery.trim() ? 1 : 0);

  const popularItems = [
    { key: 'breakfast', label: 'Bao gồm bữa sáng', count: popularCounts.breakfast },
    { key: 'hourly', label: 'Đặt theo giờ / qua đêm', count: popularCounts.hourly },
    { key: 'selfCheckin', label: 'Tự check-in', count: popularCounts.selfCheckin },
    { key: 'reception247', label: 'Sảnh lễ tân 24/7', count: popularCounts.reception247 },
    { key: 'star4Plus', label: 'Từ 4 sao trở lên', count: popularCounts.star4Plus },
    { key: 'star5', label: '5 sao', count: popularCounts.star5 },
    { key: 'pool', label: 'Có bể bơi', count: popularCounts.pool },
    { key: 'parking', label: 'Có bãi đỗ xe', count: popularCounts.parking },
  ];

  const sidebarContent = (
    <aside className="lg:sticky lg:top-24 lg:self-start">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/80 shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
          <h2 className="text-sm font-bold text-slate-900">Chọn lọc theo:</h2>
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
          <p className="text-sm font-bold text-slate-900">Ngân sách của bạn (mỗi đêm)</p>
          <p className="mt-1 text-xs font-medium text-slate-600">
            {formatVND(budgetMin)} – {budgetMax >= MAX_BUDGET ? `${formatVND(MAX_BUDGET)}+` : formatVND(budgetMax)}
          </p>

          <div className="mt-3 space-y-2.5">
            <div>
              <div className="flex justify-between text-[11px] text-slate-500">
                <span>Tối thiểu</span>
                <span>{formatVND(budgetMin)}</span>
              </div>
              <input
                type="range"
                min={MIN_BUDGET}
                max={MAX_BUDGET}
                step={BUDGET_STEP}
                value={budgetMin}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setBudgetMin(Math.min(val, budgetMax));
                }}
                className="mt-1 h-1.5 w-full cursor-pointer accent-blue-600"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-500">
                <span>Tối đa</span>
                <span>{budgetMax >= MAX_BUDGET ? `${formatVND(MAX_BUDGET)}+` : formatVND(budgetMax)}</span>
              </div>
              <input
                type="range"
                min={MIN_BUDGET}
                max={MAX_BUDGET}
                step={BUDGET_STEP}
                value={budgetMax}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setBudgetMax(Math.max(val, budgetMin));
                }}
                className="mt-1 h-1.5 w-full cursor-pointer accent-blue-600"
              />
            </div>
          </div>
        </div>

        <div className="border-b border-slate-200 px-4 py-4">
          <p className="mb-3 text-sm font-bold text-slate-900">Các bộ lọc phổ biến</p>
          <div className="space-y-2.5">
            {popularItems.map((opt) => {
              const checked = !!popularFilters[opt.key];
              return (
                <label
                  key={opt.key}
                  className="flex cursor-pointer items-center justify-between gap-2 text-xs text-slate-700 hover:text-slate-900"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePopularFilter(opt.key)}
                      className="h-4 w-4 shrink-0 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    <span className="truncate">{opt.label}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-[11px] text-slate-400">{opt.count}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="px-4 py-4">
          <div className="mb-2 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Sparkles size={15} className="shrink-0 text-blue-600" />
            <span>Bộ lọc thông minh</span>
          </div>
          <label htmlFor="smart-filter-input" className="block text-xs font-medium text-slate-600">
            Bạn đang tìm kiếm điều gì?
          </label>
          <textarea
            id="smart-filter-input"
            rows={3}
            value={smartQuery}
            onChange={(e) => setSmartQuery(e.target.value)}
            placeholder="Ví dụ: Gần biển, có hồ bơi, yên tĩnh..."
            className="mt-2 w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none transition focus:border-teal-600"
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

      <section className="bg-gradient-to-br from-slate-900 via-teal-900 to-teal-700 pb-14 pt-10 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl border border-slate-100 bg-white p-4 text-slate-800 shadow-xl sm:p-6">
            <div
              role="tablist"
              aria-label="Loại hình lưu trú"
              className="mb-5 flex flex-wrap items-center gap-6 border-b border-slate-200 sm:gap-8"
            >
              {MENU_TABS.map((tab) => {
                const isActive = stayType === tab.key;

                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => handleSelectMenuTab(tab.key)}
                    className={`group -mb-px inline-flex items-center gap-1.5 border-b-2 pb-3 text-base font-bold transition sm:text-lg ${
                      isActive
                        ? 'border-teal-700 text-teal-700'
                        : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <ChevronDown
                      size={16}
                      strokeWidth={2.2}
                      className={`transition-transform duration-200 ${
                        isActive
                          ? 'translate-y-0.5 text-teal-700'
                          : 'text-slate-400 group-hover:text-slate-600'
                      }`}
                    />
                  </button>
                );
              })}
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
              priceOptions={STAY_PRICE_OPTIONS}
              selectedAmenities={selectedAmenities}
              onToggleAmenity={toggleAmenity}
              onResetFilters={resetAllFilters}
              onSearchSubmit={(_e, submittedKeyword) => {
                const kw = (submittedKeyword ?? keyword).trim();
                syncQueryParams({
                  city,
                  district,
                  priceRange,
                  type: subTypeFilter,
                  q: kw || 'ALL',
                });
              }}
              submitLabel="Tìm chỗ ở phù hợp"
            />
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="hidden lg:col-span-3 lg:block" style={{ height: 'stretch' }}>
            {sidebarContent}
          </div>

          <div className="space-y-6 lg:col-span-9">
            {errorMsg && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 sm:text-sm">
                {errorMsg}
              </div>
            )}

            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:p-5">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
                  {activeTabLabel}
                </span>
                <p className="mt-0.5 text-sm font-bold text-slate-900 sm:text-base">
                  {loading
                    ? `Đang tải danh sách ${activeTabLabel.toLowerCase()}...`
                    : `Tìm thấy ${filteredList.length} ${activeTabLabel.toLowerCase()} phù hợp (Trang ${safePage}/${totalPages})`}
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
              <div className="rounded-2xl border border-slate-200 bg-white px-4 py-14 text-center text-sm text-slate-400">
                Đang tải dữ liệu {activeTabLabel.toLowerCase()}...
              </div>
            ) : paginatedList.length > 0 ? (
              <>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {paginatedList.map((item) => {
                    const isSaved = savedIds.includes(item.id);
                    const firstMedia = item.images?.[0];
                    const cover = firstMedia?.url;
                    const primaryCheckIn = item.checkInTypes?.[0];
                    return (
                      <article
                        key={item.id}
                        onClick={() => goToDetailPage(item)}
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
                              {primaryCheckIn && (
                                <span className="inline-flex items-center gap-1 rounded-lg bg-teal-600/95 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-xs">
                                  <Zap size={10} className="fill-current" />
                                  {primaryCheckIn}
                                </span>
                              )}
                              <span className="rounded-lg bg-slate-900/80 px-2 py-0.5 text-[10px] font-bold text-white">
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
                              {item.area > 0 && <span className="shrink-0">{item.area} m²</span>}
                            </div>

                            <h2 className="line-clamp-2 text-sm font-bold text-slate-900 transition group-hover:text-teal-700">
                              {item.title}
                            </h2>

                            {item.address && (
                              <p className="mt-1 line-clamp-1 text-xs text-slate-500">{item.address}</p>
                            )}

                            {item.checkInTypes?.length > 1 && (
                              <div className="mt-2 flex flex-wrap gap-1">
                                {item.checkInTypes.slice(1, 3).map((ci) => (
                                  <span
                                    key={ci}
                                    className="rounded-md bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-800"
                                  >
                                    {ci}
                                  </span>
                                ))}
                              </div>
                            )}

                            <p className="mt-2 inline-block rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              {item.hourlyPrice}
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
                              goToDetailPage(item);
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
                  Không tìm thấy {activeTabLabel.toLowerCase()} phù hợp với bộ lọc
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
              <span className="text-sm font-bold text-slate-900">Bộ lọc chi tiết</span>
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
