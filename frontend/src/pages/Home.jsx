import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import HeroSearch from '../components/layout/user/HeroSearch';
import { api, getAuthToken } from '../api';
import { formatVND } from '../lib/utils';
import VIETNAM_LOCALES from '../data/vietnam-locales.json';
import CustomerFaqSection from '../components/ui/CustomerFaqSection';
import NearbyMapSection from '../components/map/NearbyMapSection';

const PRIORITY_CITY_ORDER = [
  'Hà Nội',
  'TP. Hồ Chí Minh',
  'Hồ Chí Minh',
  'Huế',
  'Thừa Thiên Huế',
  'Đà Nẵng',
  'Khánh Hòa',
  'Lâm Đồng',
  'Quảng Ninh',
  'Bà Rịa - Vũng Tàu',
];

const FALLBACK_CITY_IMAGE =
  'https://images.unsplash.com/photo-1555921015-5532091f6026?auto=format&fit=crop&w=800&q=80';

const FALLBACK_STAY_IMAGE =
  'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=900&q=80';

const FALLBACK_ROOM_IMAGE =
  'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=900&q=80';

const ACCOMMODATION_CATEGORY_LABELS = {
  HOMESTAY: 'Homestay',
  HOTEL: 'Khách sạn',
  RESORT: 'Resort',
};

const CHECKIN_LABELS = {
  RECEPTION_24_7: 'Sảnh lễ tân 24/7',
  SELF_CHECKIN: 'Tự check-in',
  CONTACT_HOST: 'Liên hệ chủ nhà',
  EXPRESS_CHECKIN: 'Check-in nhanh',
};

const CHECKIN_FILTER_OPTIONS = [
  { value: 'ALL', label: 'Mọi kiểu check-in' },
  { value: 'RECEPTION_24_7', label: 'Sảnh lễ tân 24/7' },
  { value: 'SELF_CHECKIN', label: 'Tự check-in' },
  { value: 'CONTACT_HOST', label: 'Liên hệ chủ nhà' },
  { value: 'EXPRESS_CHECKIN', label: 'Check-in nhanh' },
];

const STAY_SUBTYPE_TABS = [
  { key: 'ALL', label: 'Tất cả lưu trú' },
  { key: 'HOTEL', label: 'Khách sạn' },
  { key: 'HOMESTAY', label: 'Homestay' },
  { key: 'RESORT', label: 'Resort' },
];

const FLASH_SALE_DISCOUNT_OPTIONS = [
  { value: 'ALL', label: 'Mọi mức giảm' },
  { value: '15', label: 'Giảm ≥ 15%' },
  { value: '30', label: 'Giảm ≥ 30%' },
  { value: '50', label: 'Giảm ≥ 50%' },
];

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

function normalizeGeoText(val = '') {
  return String(val)
    .toLowerCase()
    .replace(/^(thành phố|tp\.?|tỉnh|quận|huyện|thị xã|phường|xã|thị trấn|đặc khu)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatCheckInLabel(rawCode) {
  if (!rawCode) return '';
  if (typeof rawCode === 'object') {
    const code = String(rawCode.code || rawCode.value || '').trim().toUpperCase();
    return CHECKIN_LABELS[code] || rawCode.label || rawCode.name || '';
  }
  const upper = String(rawCode).trim().toUpperCase();
  return CHECKIN_LABELS[upper] || String(rawCode).trim();
}

function normalizeCheckInCode(rawCode) {
  if (!rawCode) return '';
  const text =
    typeof rawCode === 'object'
      ? String(rawCode.code || rawCode.value || rawCode.label || rawCode.name || '')
      : String(rawCode);
  const upper = text.trim().toUpperCase();
  if (CHECKIN_LABELS[upper]) return upper;

  const matchedEntry = Object.entries(CHECKIN_LABELS).find(
    ([, label]) => label.toLowerCase() === text.trim().toLowerCase()
  );
  return matchedEntry ? matchedEntry[0] : upper;
}

function extractCheckInInfo(raw = {}) {
  const candidates = [];
  if (Array.isArray(raw.checkInTypes)) candidates.push(...raw.checkInTypes);
  if (Array.isArray(raw.checkInMethods)) candidates.push(...raw.checkInMethods);
  if (Array.isArray(raw.bookingModes)) candidates.push(...raw.bookingModes);
  if (raw.checkInType) candidates.push(raw.checkInType);
  if (raw.selfCheckIn === true) candidates.push('SELF_CHECKIN');

  const codes = Array.from(new Set(candidates.map(normalizeCheckInCode).filter(Boolean)));
  const labels = Array.from(new Set(candidates.map(formatCheckInLabel).filter(Boolean)));
  return { codes, labels };
}

function getCityPriorityRank(name = '') {
  const clean = normalizeGeoText(name);
  const idx = PRIORITY_CITY_ORDER.findIndex((p) => clean.includes(normalizeGeoText(p)));
  return idx === -1 ? 999 : idx;
}

function resolveRegionLabel(cityName = '') {
  const n = String(cityName).toLowerCase();
  if (
    n.includes('hà nội') ||
    n.includes('hải phòng') ||
    n.includes('quảng ninh') ||
    n.includes('bắc ninh') ||
    n.includes('hưng yên') ||
    n.includes('hải dương') ||
    n.includes('nam định') ||
    n.includes('thái bình') ||
    n.includes('ninh bình') ||
    n.includes('vĩnh phúc') ||
    n.includes('phú thọ') ||
    n.includes('thái nguyên') ||
    n.includes('lào cai') ||
    n.includes('hà giang') ||
    n.includes('cao bằng') ||
    n.includes('lạng sơn') ||
    n.includes('sơn la') ||
    n.includes('điện biên') ||
    n.includes('hòa bình') ||
    n.includes('tuyên quang') ||
    n.includes('bắc kạn') ||
    n.includes('yên bái')
  ) {
    return 'Miền Bắc';
  }
  if (
    n.includes('hồ chí minh') ||
    n.includes('cần thơ') ||
    n.includes('bình dương') ||
    n.includes('đồng nai') ||
    n.includes('vũng tàu') ||
    n.includes('long an') ||
    n.includes('tiền giang') ||
    n.includes('bến tre') ||
    n.includes('vĩnh long') ||
    n.includes('trà vinh') ||
    n.includes('đồng tháp') ||
    n.includes('an giang') ||
    n.includes('kiên giang') ||
    n.includes('hậu giang') ||
    n.includes('sóc trăng') ||
    n.includes('bạc liêu') ||
    n.includes('cà mau') ||
    n.includes('tây ninh') ||
    n.includes('bình phước')
  ) {
    return 'Miền Nam';
  }
  return 'Miền Trung';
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

function getDetailRoute(item) {
  const identifier = item.slug || item.id;
  return item.entityType === 'RENTAL_ROOM'
    ? `/rental-rooms/${identifier}`
    : `/accommodation/${identifier}`;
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

function normalizeMediaList(media, fallbackTitle, fallbackUrl) {
  if (!Array.isArray(media) || media.length === 0) {
    return [{ url: fallbackUrl, type: 'image', posterUrl: fallbackUrl, caption: fallbackTitle }];
  }
  const normalized = media
    .filter((m) => m?.url && m.isVisible !== false)
    .map((m) => {
      const type = m.type || (isVideoUrl(m.url) ? 'video' : 'image');
      return {
        url: m.url,
        type,
        posterUrl: getMediaPosterUrl(m.url, type) || fallbackUrl,
        caption: m.caption || fallbackTitle,
      };
    });

  return normalized.length > 0
    ? normalized
    : [{ url: fallbackUrl, type: 'image', posterUrl: fallbackUrl, caption: fallbackTitle }];
}

function normalizeAccommodation(item) {
  const rawPrice = Number(item.pricing?.minNightlyPrice || item.minPackagePrice || 0);
  const promoInfo = computePromotionPricing(rawPrice, item.activePromotions);
  const serverSummary = item.promotionSummary;
  const hasDiscount =
    (promoInfo.discountAmount > 0 && promoInfo.discountedPrice < rawPrice) ||
    Boolean(serverSummary && Number(serverSummary.discountAmount || 0) > 0);
  const discountAmount =
    promoInfo.discountAmount > 0
      ? promoInfo.discountAmount
      : Number(serverSummary?.discountAmount || 0);
  const effectivePrice = hasDiscount
    ? promoInfo.discountedPrice > 0 && promoInfo.discountedPrice < rawPrice
      ? promoInfo.discountedPrice
      : Math.max(0, rawPrice - discountAmount)
    : rawPrice;
  const discountPercent =
    Number(serverSummary?.discountPercent || 0) ||
    (rawPrice > 0 ? Math.round((discountAmount / rawPrice) * 100) : 0);

  const amenityNames = (item.amenityIds || [])
    .map((am) => (typeof am === 'object' ? am.name : ''))
    .filter(Boolean);

  const catCode = String(item.category || 'HOTEL').toUpperCase();
  const checkInInfo = extractCheckInInfo(item);

  return {
    id: String(item._id),
    slug: item.slug || item._id,
    entityType: 'ACCOMMODATION',
    category: catCode,
    categoryLabel: ACCOMMODATION_CATEGORY_LABELS[catCode] || catCode,
    checkInCodes: checkInInfo.codes,
    checkInTypes: checkInInfo.labels,
    isFeaturedHome: Boolean(item.isFeaturedHome),
    title: item.title || 'Cơ sở lưu trú',
    city: item.location?.city || '',
    ward: item.location?.ward || '',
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
    originalPrice: rawPrice,
    hasDiscount,
    discountAmount,
    discountPercent,
    discountBadge: promoInfo.discountBadge || (discountPercent > 0 ? `-${discountPercent}%` : ''),
    promoName: promoInfo.promoName,
    priceLabel: effectivePrice > 0 ? `${formatVND(effectivePrice)} / đêm` : 'Liên hệ giá phòng',
    originalPriceLabel: rawPrice > 0 ? `${formatVND(rawPrice)} / đêm` : '',
    area: Number(item.specs?.area || 30),
    maxGuestsCapacity: Number(item.maxGuestsCapacity || 0),
    stars: Number(item.specs?.starRating || 4),
    amenities: amenityNames,
    images: normalizeMediaList(item.media, item.title, FALLBACK_STAY_IMAGE),
    fallbackImage: FALLBACK_STAY_IMAGE,
    description: item.description || 'Cơ sở lưu trú được cập nhật trực tiếp trên hệ thống ATB LAND.',
  };
}

function normalizeRentalRoom(item) {
  const monthly = Number(item.pricing?.monthlyRent || 0);
  const promoInfo = computePromotionPricing(monthly, item.activePromotions);
  const serverSummary = item.promotionSummary;
  const hasDiscount =
    (promoInfo.discountAmount > 0 && promoInfo.discountedPrice < monthly) ||
    Boolean(serverSummary && Number(serverSummary.discountAmount || 0) > 0);
  const discountAmount =
    promoInfo.discountAmount > 0
      ? promoInfo.discountAmount
      : Number(serverSummary?.discountAmount || 0);
  const effectivePrice = hasDiscount
    ? promoInfo.discountedPrice > 0 && promoInfo.discountedPrice < monthly
      ? promoInfo.discountedPrice
      : Math.max(0, monthly - discountAmount)
    : monthly;
  const discountPercent =
    Number(serverSummary?.discountPercent || 0) ||
    (monthly > 0 ? Math.round((discountAmount / monthly) * 100) : 0);

  const amenityNames = (item.amenityIds || [])
    .map((am) => (typeof am === 'object' ? am.name : ''))
    .filter(Boolean);

  return {
    id: String(item._id),
    slug: item.slug || item._id,
    entityType: 'RENTAL_ROOM',
    category: 'ROOM',
    categoryLabel: 'Phòng trọ',
    checkInCodes: [],
    checkInTypes: [],
    isFeaturedHome: Boolean(item.isFeaturedHome),
    rentalCategory: item.category || 'BOARDING_ROOM',
    title: item.title || 'Phòng trọ & Căn hộ',
    city: item.location?.city || '',
    ward: item.location?.ward || '',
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
    discountPercent,
    discountBadge: promoInfo.discountBadge || (discountPercent > 0 ? `-${discountPercent}%` : ''),
    promoName: promoInfo.promoName,
    priceLabel: effectivePrice > 0 ? `${formatVND(effectivePrice)} / tháng` : 'Liên hệ giá thuê',
    originalPriceLabel: monthly > 0 ? `${formatVND(monthly)} / tháng` : '',
    area: Number(item.specs?.area || 25),
    maxGuestsCapacity: Number(item.maxGuestsCapacity || item.specs?.maxOccupants || 2),
    amenities: amenityNames,
    images: normalizeMediaList(item.media, item.title, FALLBACK_ROOM_IMAGE),
    fallbackImage: FALLBACK_ROOM_IMAGE,
    description: item.description || 'Phòng trọ & căn hộ cho thuê dài hạn trên hệ thống ATB LAND.',
  };
}

function getViewportTier() {
  if (typeof window === 'undefined') return 'DESKTOP';
  const w = window.innerWidth;
  if (w >= 1024) return 'DESKTOP';
  if (w >= 768) return 'TABLET';
  return 'MOBILE';
}

export default function Home() {
  const navigate = useNavigate();
  const cityScrollRef = useRef(null);

  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [category, setCategory] = useState('ALL');
  const [staySubType, setStaySubType] = useState('ALL');
  const [checkInFilter, setCheckInFilter] = useState('ALL');
  const [city, setCity] = useState('ALL');
  const [district, setDistrict] = useState('ALL');
  const [checkInDate, setCheckInDate] = useState('');
  const [checkOutDate, setCheckOutDate] = useState('');
  const [guests, setGuests] = useState('ALL');
  const [priceRange, setPriceRange] = useState('ALL');
  const [selectedAmenities, setSelectedAmenities] = useState([]);
  const [sortBy, setSortBy] = useState('featured');
  const [savedIds, setSavedIds] = useState([]);
  const [savingId, setSavingId] = useState('');
  const [onlySaved, setOnlySaved] = useState(false);
  const [flashSaleOnly, setFlashSaleOnly] = useState(false);
  const [minDiscountPercent, setMinDiscountPercent] = useState('ALL');
  const [brokenMediaIds, setBrokenMediaIds] = useState({});
  const [toasts, setToasts] = useState([]);

  const [showAllFeaturedCities, setShowAllFeaturedCities] = useState(false);
  const [showAllStays, setShowAllStays] = useState(false);
  const [showAllHotels, setShowAllHotels] = useState(false);
  const [showAllHomestays, setShowAllHomestays] = useState(false);
  const [showAllResorts, setShowAllResorts] = useState(false);
  const [showAllRooms, setShowAllRooms] = useState(false);
  const [viewportTier, setViewportTier] = useState(getViewportTier);
  const [keyword, setKeyword] = useState('');

  const showToast = (message) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2800);
  };

  useEffect(() => {
    const handleResize = () => {
      setViewportTier(getViewportTier());
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadInitialData() {
      setLoading(true);
      setErrorMsg('');
      try {
        const token = getAuthToken();
        const [accRes, rentalRes, meRes] = await Promise.all([
          api.accommodations.getAll(),
          api.rentalRooms.getAll(),
          token && api.auth?.me ? api.auth.me().catch(() => null) : Promise.resolve(null),
        ]);

        if (cancelled) return;

        const accList = (accRes.data || []).map(normalizeAccommodation);
        const rentalList = (rentalRes.data || []).map(normalizeRentalRoom);
        setListings([...rentalList, ...accList]);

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
          setErrorMsg(err.message || 'Không thể tải danh sách chỗ ở từ máy chủ.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadInitialData();
    return () => {
      cancelled = true;
    };
  }, []);

  const flashSaleListings = useMemo(() => {
    const minPct = minDiscountPercent === 'ALL' ? 0 : Number(minDiscountPercent);
    return [...listings]
      .filter((item) => {
        if (!item.hasDiscount || item.originalPrice <= 0) return false;
        if (minPct > 0 && Number(item.discountPercent || 0) < minPct) return false;
        return true;
      })
      .sort((a, b) => {
        const pctA = a.discountPercent || a.discountAmount / a.originalPrice;
        const pctB = b.discountPercent || b.discountAmount / b.originalPrice;
        return pctB - pctA || b.discountAmount - a.discountAmount;
      })
      .slice(0, 8);
  }, [listings, minDiscountPercent]);

  const recommendedAccommodations = useMemo(() => {
    const staysOnly = listings.filter((item) => item.entityType === 'ACCOMMODATION');
    const featured = staysOnly.filter((item) => item.isFeaturedHome);
    return (featured.length > 0 ? featured : staysOnly).slice(0, 8);
  }, [listings]);

  const recommendedRentalRooms = useMemo(() => {
    const rentalsOnly = listings.filter((item) => item.entityType === 'RENTAL_ROOM');
    const featured = rentalsOnly.filter((item) => item.isFeaturedHome);
    return (featured.length > 0 ? featured : rentalsOnly).slice(0, 8);
  }, [listings]);

  const featuredCitiesAll = useMemo(() => {
    const rawList = Array.isArray(VIETNAM_LOCALES) ? VIETNAM_LOCALES : [];
    const mapped = rawList
      .map((loc, index) => {
        const displayName = loc.Name || loc.FullName || '';
        const fullName = loc.FullName || displayName;
        if (!displayName) return null;

        const subItems = Array.isArray(loc.Districts)
          ? loc.Districts
          : Array.isArray(loc.Wards)
            ? loc.Wards
            : [];
        const districtHint = subItems
          .slice(0, 4)
          .map((d) => d.Name || d.FullName)
          .filter(Boolean);

        return {
          code: loc.Code || String(index),
          name: displayName,
          fullName,
          queryCity: displayName,
          region: resolveRegionLabel(fullName),
          districts:
            districtHint.length > 0
              ? districtHint.join(', ')
              : `Trung tâm ${displayName} và các khu vực lân cận`,
          image: loc.image || loc.Image || FALLBACK_CITY_IMAGE,
          rank: getCityPriorityRank(displayName),
          originalIndex: index,
        };
      })
      .filter(Boolean);

    return mapped.sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      return a.originalIndex - b.originalIndex;
    });
  }, []);

  const cityInitialLimit =
    viewportTier === 'DESKTOP' ? 8 : viewportTier === 'TABLET' ? 6 : 4;

  const visibleFeaturedCities = useMemo(() => {
    return showAllFeaturedCities
      ? featuredCitiesAll
      : featuredCitiesAll.slice(0, cityInitialLimit);
  }, [featuredCitiesAll, showAllFeaturedCities, cityInitialLimit]);

  const availableDistricts = useMemo(() => {
    const normCity = normalizeGeoText(city);
    const fromListings = listings
      .filter(
        (item) =>
          city === 'ALL' || normalizeGeoText(item.city).includes(normCity)
      )
      .flatMap((item) => [item.ward, item.district])
      .filter(Boolean);

    const rawList = Array.isArray(VIETNAM_LOCALES) ? VIETNAM_LOCALES : [];
    const matchedLocales =
      city === 'ALL'
        ? rawList
        : rawList.filter((loc) =>
            [loc.Name, loc.FullName]
              .filter(Boolean)
              .some((n) => normalizeGeoText(n).includes(normCity))
          );

    const fromLocales = matchedLocales.flatMap((loc) => {
      const subItems = Array.isArray(loc.Wards)
        ? loc.Wards
        : Array.isArray(loc.Districts)
          ? loc.Districts
          : [];
      return subItems.map((d) => d.FullName || d.Name).filter(Boolean);
    });

    return Array.from(new Set([...fromListings, ...fromLocales]));
  }, [listings, city]);

  const cityCounts = useMemo(() => {
    const counts = {};
    for (const item of listings) {
      const itemCity = normalizeGeoText(item.city);
      if (!itemCity) continue;
      for (const fc of featuredCitiesAll) {
        const shortName = normalizeGeoText(fc.name);
        if (itemCity.includes(shortName)) {
          counts[fc.name] = (counts[fc.name] || 0) + 1;
        }
      }
    }
    return counts;
  }, [listings, featuredCitiesAll]);

  const handleCityChange = (e) => {
    const nextVal = typeof e === 'string' ? e : e?.target?.value ?? 'ALL';
    setCity(nextVal);
    setDistrict('ALL');
  };

  const toggleAmenity = (amenity) => {
    setSelectedAmenities((prev) =>
      prev.includes(amenity) ? prev.filter((a) => a !== amenity) : [...prev, amenity]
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
      showToast(err.message || 'Không thể cập nhật danh sách yêu thích');
    } finally {
      setSavingId('');
    }
  };

  const resetAllFilters = () => {
    setKeyword('');
    setCategory('ALL');
    setStaySubType('ALL');
    setCheckInFilter('ALL');
    setCity('ALL');
    setDistrict('ALL');
    setCheckInDate('');
    setCheckOutDate('');
    setGuests('ALL');
    setPriceRange('ALL');
    setSelectedAmenities([]);
    setOnlySaved(false);
    setFlashSaleOnly(false);
    setMinDiscountPercent('ALL');
    setSortBy('featured');
  };

  const filterByFeaturedCity = (selectedCity) => {
    setCity(selectedCity);
    setDistrict('ALL');
    document.getElementById('danh-sach-cho-o')?.scrollIntoView({ behavior: 'smooth' });
    showToast(`Đang lọc chỗ ở tại ${selectedCity}`);
  };

  const filteredListings = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const minGuests = Number(guests || 0);
    const normCity = normalizeGeoText(city);
    const normDistrict = normalizeGeoText(district);
    const minPct = minDiscountPercent === 'ALL' ? 0 : Number(minDiscountPercent);

    const list = listings.filter((item) => {
      if (category !== 'ALL' && item.category !== category) return false;
      if (flashSaleOnly && !item.hasDiscount) return false;
      if (minPct > 0 && (!item.hasDiscount || Number(item.discountPercent || 0) < minPct)) {
        return false;
      }
      if (city !== 'ALL' && !normalizeGeoText(item.city).includes(normCity)) {
        return false;
      }
      if (district !== 'ALL') {
        const hay = [item.ward, item.district, item.address]
          .filter(Boolean)
          .map(normalizeGeoText)
          .join(' | ');
        if (!hay.includes(normDistrict)) return false;
      }
      if (guests !== 'ALL' && minGuests > 0) {
        const cap = Number(item.maxGuestsCapacity || 0);
        if (cap > 0 && cap < minGuests) return false;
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
          item.ward,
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

    if (sortBy === 'price-asc') return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === 'price-desc') return [...list].sort((a, b) => b.price - a.price);
    if (sortBy === 'area-desc') return [...list].sort((a, b) => b.area - a.area);
    return list;
  }, [
    listings,
    category,
    flashSaleOnly,
    minDiscountPercent,
    city,
    district,
    guests,
    priceRange,
    onlySaved,
    savedIds,
    selectedAmenities,
    keyword,
    sortBy,
  ]);

  const rooms = filteredListings.filter((item) => item.category === 'ROOM');

  const allOvernightStays = useMemo(() => {
    const baseStays = filteredListings.filter((item) => item.entityType === 'ACCOMMODATION');
    if (checkInFilter === 'ALL') return baseStays;
    const targetLabel = CHECKIN_LABELS[checkInFilter] || checkInFilter;
    return baseStays.filter(
      (item) =>
        (item.checkInCodes || []).includes(checkInFilter) ||
        (item.checkInTypes || []).some((lbl) => lbl.toLowerCase() === targetLabel.toLowerCase())
    );
  }, [filteredListings, checkInFilter]);

  const hotels = useMemo(
    () => allOvernightStays.filter((item) => item.category === 'HOTEL'),
    [allOvernightStays]
  );
  const homestays = useMemo(
    () => allOvernightStays.filter((item) => item.category === 'HOMESTAY'),
    [allOvernightStays]
  );
  const resorts = useMemo(
    () => allOvernightStays.filter((item) => item.category === 'RESORT'),
    [allOvernightStays]
  );
  const otherStays = useMemo(
    () =>
      allOvernightStays.filter(
        (item) => !['HOTEL', 'HOMESTAY', 'RESORT'].includes(item.category)
      ),
    [allOvernightStays]
  );

  const stays = useMemo(() => {
    if (staySubType === 'HOTEL') return hotels;
    if (staySubType === 'HOMESTAY') return homestays;
    if (staySubType === 'RESORT') return resorts;
    return allOvernightStays;
  }, [staySubType, hotels, homestays, resorts, allOvernightStays]);

  useEffect(() => {
    setShowAllStays(false);
    setShowAllHotels(false);
    setShowAllHomestays(false);
    setShowAllResorts(false);
    setShowAllRooms(false);
  }, [
    stays.length,
    hotels.length,
    homestays.length,
    resorts.length,
    rooms.length,
    category,
    staySubType,
    checkInFilter,
    flashSaleOnly,
    minDiscountPercent,
    city,
    district,
    guests,
    priceRange,
    selectedAmenities,
    onlySaved,
    sortBy,
  ]);

  const cardsInitialLimit =
    viewportTier === 'DESKTOP' ? 12 : viewportTier === 'TABLET' ? 9 : 6;

  const visibleRooms = showAllRooms ? rooms : rooms.slice(0, cardsInitialLimit);
  const hasMoreRooms = rooms.length > cardsInitialLimit;

  const visibleStays = showAllStays ? stays : stays.slice(0, cardsInitialLimit);
  const hasMoreStays = stays.length > cardsInitialLimit;

  const visibleHotels = showAllHotels ? hotels : hotels.slice(0, cardsInitialLimit);
  const visibleHomestays = showAllHomestays ? homestays : homestays.slice(0, cardsInitialLimit);
  const visibleResorts = showAllResorts ? resorts : resorts.slice(0, cardsInitialLimit);

  const handleGoToDetail = (item) => {
    navigate(getDetailRoute(item));
  };

  const handleSearchSubmit = (e, payload) => {
    e?.preventDefault?.();
    if (payload && typeof payload === 'object') {
      if (payload.city !== undefined) setCity(payload.city || 'ALL');
      if (payload.district !== undefined) setDistrict(payload.district || 'ALL');
      if (payload.checkInDate !== undefined) setCheckInDate(payload.checkInDate || '');
      if (payload.checkOutDate !== undefined) setCheckOutDate(payload.checkOutDate || '');
      if (payload.guests !== undefined) setGuests(String(payload.guests || 'ALL'));
      if (Array.isArray(payload.amenities)) setSelectedAmenities(payload.amenities);
    }
    document.getElementById('danh-sach-cho-o')?.scrollIntoView({ behavior: 'smooth' });
  };

  const markMediaBroken = (key) => {
    setBrokenMediaIds((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  };

  const renderCard = (item) => {
    const isSaved = savedIds.includes(item.id);
    const firstMedia = item.images?.[0];
    const mediaKey = `${item.id}-0`;
    const isBroken = Boolean(brokenMediaIds[mediaKey]);
    const isVideo = firstMedia?.type === 'video' || isVideoUrl(firstMedia?.url, firstMedia?.type);
    const resolvedSrc = isBroken
      ? item.fallbackImage
      : isVideo
        ? firstMedia?.posterUrl || item.fallbackImage
        : firstMedia?.url || item.fallbackImage;

    const isAccommodation = item.entityType === 'ACCOMMODATION';
    const primaryCheckIn = item.checkInTypes?.[0];

    return (
      <article
        key={item.id}
        onClick={() => handleGoToDetail(item)}
        className="group flex cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition hover:border-teal-500 hover:shadow-lg"
      >
        <div>
          <div className="relative h-40 overflow-hidden bg-slate-100 sm:h-44 lg:h-48">
            <img
              src={resolvedSrc}
              alt={item.title}
              loading="lazy"
              onError={() => markMediaBroken(mediaKey)}
              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
            />

            <div className="absolute left-2.5 top-2.5 flex flex-col items-start gap-1.5">
              {item.hasDiscount && item.discountBadge && (
                <span className="rounded-md bg-rose-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow-2xs sm:text-[11px]">
                  Ưu đãi {item.discountBadge}
                </span>
              )}
              <span className="rounded-md bg-slate-900/85 px-2.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs sm:text-[11px]">
                {item.categoryLabel}
              </span>
              {isAccommodation && primaryCheckIn && (
                <span className="rounded-md bg-teal-600/95 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-2xs backdrop-blur-xs sm:text-[11px]">
                  {primaryCheckIn}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={(e) => toggleSaved(item, e)}
              disabled={savingId === item.id}
              aria-label="Lưu yêu thích"
              className="absolute right-2.5 top-2.5 rounded-full bg-white/95 p-2 shadow-sm transition hover:bg-white active:scale-95 disabled:opacity-60 sm:right-3 sm:top-3"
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

          <div className="p-3.5 sm:p-4">
            <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500 sm:text-xs">
              <span className="line-clamp-1">
                {[item.district, item.city].filter(Boolean).join(', ')}
              </span>
              <span className="shrink-0">{item.area} m²</span>
            </div>
            <h3 className="line-clamp-2 text-sm font-bold text-slate-900 transition group-hover:text-teal-700 sm:text-base">
              {item.title}
            </h3>

            {isAccommodation && item.checkInTypes?.length > 1 && (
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

            <div className="mt-2.5 flex flex-wrap gap-1.5 sm:mt-3">
              {(item.amenities || []).slice(0, 3).map((am) => (
                <span
                  key={am}
                  className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 sm:text-[11px]"
                >
                  {am}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-3.5 py-2.5 sm:px-4 sm:py-3">
          <div className="min-w-0">
            <div className="truncate text-xs font-extrabold text-red-700 sm:text-sm">
              {item.priceLabel}
            </div>
            {item.hasDiscount && item.originalPriceLabel && (
              <div className="truncate text-[11px] font-medium text-slate-400 line-through">
                {item.originalPriceLabel}
              </div>
            )}
          </div>

          <button
            type="button"
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm transition-all duration-200 hover:bg-teal-700 active:scale-95 sm:gap-1.5 sm:px-4 sm:py-2 sm:text-xs"
          >
            Xem chi tiết <span>→</span>
          </button>
        </div>
      </article>
    );
  };

  const activeStaySubTypeLabel =
    STAY_SUBTYPE_TABS.find((t) => t.key === staySubType)?.label || 'Khách sạn, Homestay & Resort';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 antialiased">
      <div className="pointer-events-none fixed inset-x-4 top-4 z-50 flex flex-col items-end gap-2 sm:inset-x-auto sm:right-4 sm:top-5 sm:w-full sm:max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="w-full rounded-xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-lg sm:w-auto sm:text-sm"
          >
            {t.message}
          </div>
        ))}
      </div>

      <HeroSearch
        totalListings={listings.length}
        keyword={keyword}
        onKeywordChange={setKeyword}
        category={category}
        onCategoryChange={setCategory}
        city={city}
        onCityChange={handleCityChange}
        district={district}
        onDistrictChange={setDistrict}
        availableDistricts={availableDistricts}
        checkInDate={checkInDate}
        onCheckInDateChange={setCheckInDate}
        checkOutDate={checkOutDate}
        onCheckOutDateChange={setCheckOutDate}
        guests={guests}
        onGuestsChange={setGuests}
        priceRange={priceRange}
        onPriceRangeChange={setPriceRange}
        selectedAmenities={selectedAmenities}
        onToggleAmenity={toggleAmenity}
        onResetFilters={resetAllFilters}
        onSearchSubmit={handleSearchSubmit}
      />

      <section
        id="thanh-pho-noi-bat"
        className="border-b border-slate-200 bg-white py-8 sm:py-12 lg:py-16"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-6 flex flex-col justify-between gap-2 sm:mb-8 sm:flex-row sm:items-end sm:gap-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700 sm:text-xs">
                Khám phá theo điểm đến
              </span>
              <h2 className="mt-1 text-xl font-extrabold text-slate-900 sm:text-2xl lg:text-3xl">
                Thành phố nổi bật
              </h2>
            </div>
            <p className="text-xs text-slate-500 sm:text-sm">
              Chọn nhanh tỉnh/thành phố để lọc phòng trọ &amp; khách sạn
            </p>
          </div>

          <div
            ref={cityScrollRef}
            className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-5"
          >
            {visibleFeaturedCities.map((cityItem) => {
              const count = cityCounts[cityItem.name] ?? 0;
              return (
                <div
                  key={`${cityItem.code}-${cityItem.name}`}
                  onClick={() => filterByFeaturedCity(cityItem.queryCity)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') filterByFeaturedCity(cityItem.queryCity);
                  }}
                  className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-2.5 transition hover:border-teal-500 hover:bg-white hover:shadow-lg sm:p-3.5 lg:p-4"
                >
                  <div>
                    <div className="relative h-32 overflow-hidden rounded-xl bg-slate-200 sm:h-36 lg:h-40">
                      <img
                        src={cityItem.image}
                        alt={cityItem.name}
                        loading="lazy"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = FALLBACK_CITY_IMAGE;
                        }}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />
                      <div className="absolute left-2 top-2">
                        <span className="rounded-md bg-white/90 px-1.5 py-0.5 text-[10px] font-bold text-teal-800 sm:rounded-lg sm:px-2 sm:text-[11px]">
                          {cityItem.region}
                        </span>
                      </div>
                      <div className="absolute bottom-2 left-2 right-2 flex flex-col justify-between gap-1 text-white sm:bottom-2.5 sm:left-2.5 sm:right-2.5 sm:flex-row sm:items-center sm:gap-2">
                        <h3 className="truncate text-sm font-extrabold sm:text-base">
                          {cityItem.name}
                        </h3>
                        <span className="w-fit shrink-0 rounded-md bg-emerald-500/90 px-1.5 py-0.5 text-[10px] font-bold sm:px-2 sm:text-[11px]">
                          {loading ? '...' : `${count} chỗ ở`}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-1.5 border-t border-slate-200/80 pt-2 text-xs sm:mt-3 sm:pt-2.5">
                    <span className="truncate text-[10px] text-slate-500 sm:text-[11px]">
                      {cityItem.fullName}
                    </span>
                    <span className="shrink-0 text-[11px] font-bold text-teal-700 transition group-hover:translate-x-1 sm:text-xs">
                      Xem →
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {featuredCitiesAll.length > cityInitialLimit && (
            <div className="mt-6 flex justify-center sm:mt-8">
              <button
                type="button"
                onClick={() => setShowAllFeaturedCities((prev) => !prev)}
                className="w-full cursor-pointer rounded-xl border border-teal-600 bg-white px-5 py-2.5 text-xs font-bold text-teal-700 shadow-xs transition hover:bg-teal-600 hover:text-white sm:w-auto sm:text-sm"
              >
                {showAllFeaturedCities
                  ? 'Thu gọn danh sách thành phố'
                  : `Xem thêm tất cả thành phố (${featuredCitiesAll.length - cityInitialLimit} địa phương khác)`}
              </button>
            </div>
          )}
        </div>
      </section>

      <NearbyMapSection />

      <div
        id="danh-sach-cho-o"
        className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:space-y-14 sm:px-6 sm:py-12 lg:space-y-16 lg:px-8 lg:py-16"
      >
        {errorMsg && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 sm:text-sm">
            {errorMsg}
          </div>
        )}

        {/* 1. ƯU ĐÃI CHỚP NHOÁNG */}
        {!loading && flashSaleListings.length > 0 && (
          <section id="uu-dai-chop-nhoang" className="scroll-mt-20 sm:scroll-mt-24">
            <div className="mb-5 flex flex-col justify-between gap-3 border-b-2 border-rose-500/25 pb-3.5 sm:flex-row sm:items-end">
              <div>
                <span className="inline-block rounded-lg bg-rose-100 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-rose-700">
                  ⚡ Flash Sale • Ưu Đãi Cho Khách Hàng
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {FLASH_SALE_DISCOUNT_OPTIONS.map((opt) => {
                  const active = minDiscountPercent === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setMinDiscountPercent(opt.value)}
                      className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                        active
                          ? 'border-rose-600 bg-rose-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-rose-400 hover:text-rose-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 lg:gap-6">
              {flashSaleListings.map(renderCard)}
            </div>
          </section>
        )}

        {/* 2. GỢI Ý CHO BẠN - LƯU TRÚ THEO ĐÊM */}
        {!loading && recommendedAccommodations.length > 0 && (
          <section id="goi-y-luu-tru" className="scroll-mt-20 sm:scroll-mt-24">
            <div className="mb-5 flex flex-col justify-between gap-2 border-b-2 border-teal-600/25 pb-3.5 sm:flex-row sm:items-end">
              <div>
                <h2 className="mt-1.5 text-xl font-extrabold text-slate-900 sm:text-2xl lg:text-3xl">
                  Gợi ý cho bạn • Lưu trú theo đêm
                </h2>
                <p className="mt-0.5 text-xs font-semibold text-teal-600 sm:text-sm">
                  Khách sạn, Homestay &amp; Resort nổi bật được đề xuất trên trang chủ
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/hotels')}
                className="cursor-pointer text-xs font-bold text-teal-700 hover:underline sm:text-sm"
              >
                Xem tất cả lưu trú →
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 lg:gap-6">
              {recommendedAccommodations.map(renderCard)}
            </div>
          </section>
        )}

        {/* 3. GỢI Ý CHO BẠN - PHÒNG TRỌ & CĂN HỘ */}
        {!loading && recommendedRentalRooms.length > 0 && (
          <section id="goi-y-phong-tro" className="scroll-mt-20 sm:scroll-mt-24">
            <div className="mb-5 flex flex-col justify-between gap-2 border-b-2 border-teal-600/25 pb-3.5 sm:flex-row sm:items-end">
              <div>
                <h2 className="mt-1.5 text-xl font-extrabold text-slate-900 sm:text-2xl lg:text-3xl">
                  Gợi ý cho bạn • Phòng trọ &amp; Căn hộ
                </h2>
                <p className="mt-0.5 text-xs font-semibold text-teal-700 sm:text-sm">
                  Phòng trọ, Studio &amp; Căn hộ cho thuê dài hạn đáng chú ý
                </p>
              </div>
              <a
                href="#danh-sach-rental-rooms"
                className="text-xs font-bold text-teal-700 hover:underline sm:text-sm"
              >
                Xem tất cả phòng trọ →
              </a>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 lg:gap-6">
              {recommendedRentalRooms.map(renderCard)}
            </div>
          </section>
        )}

        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs sm:p-4 md:flex-row md:items-center md:p-5">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700 sm:text-xs">
              Cập nhật quỹ phòng theo thời gian thực
            </span>
            <p className="mt-0.5 text-xs font-bold text-slate-900 sm:text-sm lg:text-base">
              {loading
                ? 'Đang tải dữ liệu từ hệ thống...'
                : `Hiển thị ${rooms.length} phòng trọ & căn hộ (thuê dài hạn) và ${allOvernightStays.length} chỗ lưu trú theo đêm (${hotels.length} khách sạn, ${homestays.length} homestay, ${resorts.length} resort)`}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
            <button
              type="button"
              onClick={() => setFlashSaleOnly((prev) => !prev)}
              className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition sm:px-3.5 sm:text-sm ${
                flashSaleOnly
                  ? 'border-rose-600 bg-rose-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-rose-300 hover:bg-rose-50'
              }`}
            >
              <span>⚡ Flash Sale</span>
            </button>

            <button
              type="button"
              onClick={() => setOnlySaved((prev) => !prev)}
              className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition sm:px-3.5 sm:text-sm ${
                onlySaved
                  ? 'border-rose-300 bg-rose-50 text-rose-600'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-rose-200 hover:bg-rose-50'
              }`}
            >
              <svg className="h-4 w-4 shrink-0 fill-current text-rose-500" viewBox="0 0 24 24">
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
              </svg>
              <span>Đã lưu ({savedIds.length})</span>
            </button>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sắp xếp chỗ ở"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-teal-600 sm:w-auto sm:px-3.5 sm:text-sm"
            >
              <option value="featured">Đề xuất nổi bật</option>
              <option value="price-asc">Giá: Thấp đến cao</option>
              <option value="price-desc">Giá: Cao đến thấp</option>
              <option value="area-desc">Diện tích: Rộng nhất</option>
            </select>
          </div>
        </div>

        <section id="danh-sach-ks-resort" className="scroll-mt-20 space-y-8 sm:scroll-mt-24">
          <div className="flex flex-col justify-between gap-3 border-b-2 border-teal-600/25 pb-3.5 lg:flex-row lg:items-end lg:pb-4">
            <div>
              <span className="inline-block rounded-lg bg-teal-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-teal-700 sm:text-xs">
                - Lưu trú theo đêm.
              </span>
              <h2 className="mt-1.5 text-xl font-extrabold text-slate-900 sm:text-2xl lg:text-3xl">
                {staySubType === 'ALL' ? 'Khách sạn, Homestay & Resort' : activeStaySubTypeLabel}
              </h2>
              <p className="mt-0.5 text-xs font-semibold text-teal-700 sm:mt-1 sm:text-sm">
                {stays.length} cơ sở lưu trú • Khách sạn ({hotels.length}) • Homestay ({homestays.length}) • Resort ({resorts.length})
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {STAY_SUBTYPE_TABS.map((tab) => {
                const active = staySubType === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStaySubType(tab.key)}
                    className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold transition sm:text-sm ${
                      active
                        ? 'border-teal-600 bg-teal-600 text-white shadow-2xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-teal-500 hover:text-teal-700'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}

              <select
                value={checkInFilter}
                onChange={(e) => setCheckInFilter(e.target.value)}
                aria-label="Lọc theo trạng thái check-in"
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-teal-600 sm:text-sm"
              >
                {CHECKIN_FILTER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white px-4 py-12 text-center text-sm text-slate-400">
              Đang tải danh sách khách sạn &amp; resort...
            </div>
          ) : stays.length > 0 ? (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 lg:gap-6">
                {visibleStays.map(renderCard)}
              </div>

              {hasMoreStays && (
                <div className="mt-6 flex justify-center sm:mt-8">
                  <button
                    type="button"
                    onClick={() => setShowAllStays((prev) => !prev)}
                    className="w-full cursor-pointer rounded-xl border border-teal-600 bg-white px-5 py-2.5 text-xs font-bold text-teal-700 shadow-xs transition hover:bg-teal-600 hover:text-white sm:w-auto sm:text-sm"
                  >
                    {showAllStays
                      ? 'Thu gọn danh sách'
                      : `Xem thêm (${stays.length - cardsInitialLimit} cơ sở lưu trú khác)`}
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center sm:py-12">
              <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                Không có {activeStaySubTypeLabel.toLowerCase()} phù hợp
              </h3>
              <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                Thử đổi thành phố, kiểu check-in hoặc đặt lại bộ lọc để xem các cơ sở khác.
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="mt-4 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 sm:text-sm"
              >
                Đặt lại bộ lọc
              </button>
            </div>
          )}

          {!loading && staySubType === 'ALL' && allOvernightStays.length > 0 && (
            <div className="space-y-8 pt-2">
              {hotels.length > 0 && (
                <div id="muc-khach-san" className="scroll-mt-24">
                  <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-2.5">
                    <div>
                      <h3 className="mt-1.5 text-xl font-medium text-slate-900 sm:text-2xl lg:text-3xl">
                        Khách sạn
                      </h3>
                      <p className="text-xs font-semibold text-teal-700">
                        {hotels.length} khách sạn lưu trú theo đêm
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/hotels')}
                      className="cursor-pointer text-xs font-bold text-teal-700 hover:underline sm:text-sm"
                    >
                      Xem tất cả khách sạn →
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 lg:gap-6">
                    {visibleHotels.map(renderCard)}
                  </div>
                  {hotels.length > cardsInitialLimit && (
                    <div className="mt-5 flex justify-center">
                      <button
                        type="button"
                        onClick={() => setShowAllHotels((prev) => !prev)}
                        className="cursor-pointer rounded-xl border border-teal-600 bg-white px-4 py-2 text-xs font-bold text-teal-700 transition hover:bg-teal-600 hover:text-white"
                      >
                        {showAllHotels
                          ? 'Thu gọn khách sạn'
                          : `Xem thêm khách sạn (${hotels.length - cardsInitialLimit})`}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {homestays.length > 0 && (
                <div id="muc-homestay" className="scroll-mt-24">
                  <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-2.5">
                    <div>
                      <h3 className="mt-1.5 text-xl font-medium text-slate-900 sm:text-2xl lg:text-3xl">
                        Homestay
                      </h3>
                      <p className="text-xs font-semibold text-teal-700">
                        {homestays.length} homestay lưu trú theo đêm
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/homestays')}
                      className="cursor-pointer text-xs font-bold text-teal-700 hover:underline sm:text-sm"
                    >
                      Xem tất cả Homestays →
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 lg:gap-6">
                    {visibleHomestays.map(renderCard)}
                  </div>
                  {homestays.length > cardsInitialLimit && (
                    <div className="mt-5 flex justify-center">
                      <button
                        type="button"
                        onClick={() => setShowAllHomestays((prev) => !prev)}
                        className="cursor-pointer rounded-xl border border-teal-600 bg-white px-4 py-2 text-xs font-bold text-teal-700 transition hover:bg-teal-600 hover:text-white"
                      >
                        {showAllHomestays
                          ? 'Thu gọn homestay'
                          : `Xem thêm homestay (${homestays.length - cardsInitialLimit})`}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {resorts.length > 0 && (
                <div id="muc-resort" className="scroll-mt-24">
                  <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-2.5">
                    <div>
                      <h3 className="mt-1.5 text-xl font-medium text-slate-900 sm:text-2xl lg:text-3xl">
                        Resort
                      </h3>
                      <p className="text-xs font-semibold text-teal-700">
                        {resorts.length} resort lưu trú theo đêm
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/resorts')}
                      className="cursor-pointer text-xs font-bold text-teal-700 hover:underline sm:text-sm"
                    >
                      Xem tất cả Resorts →
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 lg:gap-6">
                    {visibleResorts.map(renderCard)}
                  </div>
                  {resorts.length > cardsInitialLimit && (
                    <div className="mt-5 flex justify-center">
                      <button
                        type="button"
                        onClick={() => setShowAllResorts((prev) => !prev)}
                        className="cursor-pointer rounded-xl border border-teal-600 bg-white px-4 py-2 text-xs font-bold text-teal-700 transition hover:bg-teal-600 hover:text-white"
                      >
                        {showAllResorts
                          ? 'Thu gọn resort'
                          : `Xem thêm resort (${resorts.length - cardsInitialLimit})`}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {otherStays.length > 0 && (
                <div id="muc-luu-tru-khac" className="scroll-mt-24">
                  <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-2.5">
                    <div>
                      <h3 className="mt-1.5 text-xl font-medium text-slate-900 sm:text-2xl lg:text-2xl">
                        Lưu trú khác
                      </h3>
                      <p className="text-xs font-semibold text-teal-700">
                        {otherStays.length} cơ sở lưu trú theo đêm khác
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 lg:gap-6">
                    {otherStays.map(renderCard)}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        <section id="danh-sach-rental-rooms" className="scroll-mt-20 sm:scroll-mt-24">
          <div className="mb-5 flex flex-col justify-between gap-2 border-b-2 border-teal-600/20 pb-3.5 sm:mb-6 sm:flex-row sm:items-end sm:gap-3 sm:pb-4">
            <div>
              <span className="inline-block rounded-lg bg-teal-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-teal-700 sm:text-xs">
                - Thuê dài hạn theo tháng.
              </span>
              <h2 className="mt-1.5 text-xl font-extrabold text-slate-900 sm:text-2xl lg:text-3xl">
                Phòng trọ &amp; Căn hộ
              </h2>
              <p className="mt-0.5 text-xs font-semibold text-teal-700 sm:mt-1 sm:text-sm">
                {rooms.length} phòng trọ &amp; căn hộ
              </p>
            </div>
            <p className="text-xs text-slate-500 sm:text-sm">
              Minh bạch giá/tháng, điện nước &amp; đặt lịch xem trực tiếp
            </p>
          </div>

          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white px-4 py-12 text-center text-sm text-slate-400">
              Đang tải danh sách phòng trọ &amp; căn hộ...
            </div>
          ) : rooms.length > 0 ? (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 lg:gap-6">
                {visibleRooms.map(renderCard)}
              </div>

              {hasMoreRooms && (
                <div className="mt-6 flex justify-center sm:mt-8">
                  <button
                    type="button"
                    onClick={() => setShowAllRooms((prev) => !prev)}
                    className="w-full cursor-pointer rounded-xl border border-teal-600 bg-white px-5 py-2.5 text-xs font-bold text-teal-700 shadow-xs transition hover:bg-teal-600 hover:text-white sm:w-auto sm:text-sm"
                  >
                    {showAllRooms
                      ? 'Thu gọn danh sách phòng trọ'
                      : `Xem thêm (${rooms.length - cardsInitialLimit} phòng trọ & căn hộ khác)`}
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center sm:py-12">
              <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                Không có phòng trọ &amp; căn hộ phù hợp
              </h3>
              <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                Thử đổi thành phố, mức giá hoặc đặt lại bộ lọc để xem các phòng trọ &amp; căn hộ khác.
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="mt-4 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 sm:text-sm"
              >
                Đặt lại bộ lọc
              </button>
            </div>
          )}
        </section>
      </div>

      <section
        id="danh-cho-chu-tro"
        className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8 lg:py-16"
      >
        <div className="mb-10 rounded-3xl bg-slate-900 p-5 text-white shadow-xl sm:mb-12 sm:p-8 lg:p-10">
          <div className="grid grid-cols-1 items-center gap-6 sm:gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <span className="mb-3 inline-block rounded-full border border-teal-500/30 bg-teal-500/20 px-3 py-1 text-[11px] font-bold text-teal-300 sm:text-xs">
                DÀNH CHO CHỦ TRỌ &amp; NHÀ ĐẦU TƯ
              </span>
              <h2 className="text-xl font-extrabold leading-snug sm:text-2xl lg:text-3xl">
                Quản lý phòng trống, bộ sưu tập ảnh &amp; lịch hẹn xem phòng tập trung
              </h2>
              <p className="mt-3 text-xs leading-relaxed text-slate-300 sm:text-sm lg:text-base">
                Đăng tin trực tiếp trên giao diện hiện đại, tải nhiều góc ảnh thực tế, bật/tắt trạng thái phòng chỉ với 1 chạm và tiếp nhận lịch hẹn xem phòng rõ ràng.
              </p>
              <div className="mt-5 flex flex-col gap-2.5 sm:mt-6 sm:flex-row sm:flex-wrap sm:gap-3">
                <button
                  type="button"
                  onClick={() => navigate('/register-enterprise')}
                  className="w-full rounded-xl bg-teal-600 px-5 py-2.5 text-center text-xs font-bold text-white shadow-md transition hover:bg-teal-700 sm:w-auto sm:text-sm"
                >
                  Đăng tin cho thuê ngay
                </button>
                <a
                  href="#cam-ket-phap-ly"
                  className="w-full rounded-xl bg-white/10 px-5 py-2.5 text-center text-xs font-semibold text-white transition hover:bg-white/20 sm:w-auto sm:text-sm"
                >
                  Xem quy chế vận hành
                </a>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:col-span-5">
              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur">
                <div className="text-sm font-bold text-teal-300">Chủ trọ Xác thực</div>
                <p className="mt-1 text-xs leading-relaxed text-slate-200">
                  Gắn huy hiệu uy tín khi xác minh thông tin chủ sở hữu hoặc hợp đồng quản lý.
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur">
                <div className="text-sm font-bold text-teal-300">Tự động ẩn sau 21 ngày</div>
                <p className="mt-1 text-xs leading-relaxed text-slate-200">
                  Yêu cầu xác nhận còn phòng định kỳ để đảm bảo dữ liệu luôn chính xác.
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur">
                <div className="text-sm font-bold text-teal-300">Ảnh thực tế đa góc nhìn</div>
                <p className="mt-1 text-xs leading-relaxed text-slate-200">
                  Hiển thị đầy đủ không gian phòng, khu bếp, nhà vệ sinh và ban công trước khi hẹn xem.
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur">
                <div className="text-sm font-bold text-teal-300">Báo cáo tin sai sự thật</div>
                <p className="mt-1 text-xs leading-relaxed text-slate-200">
                  Cơ chế tiếp nhận phản hồi từ người tìm thuê để kiểm duyệt và xử lý kịp thời.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div id="cam-ket-phap-ly" className="pt-2">
          <div className="mx-auto mb-6 max-w-2xl text-center sm:mb-8">
            <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700 sm:text-xs">
              Minh bạch &amp; An toàn
            </span>
            <h2 className="mt-1 text-xl font-extrabold text-slate-900 sm:text-2xl lg:text-3xl">
              Cam kết chống tin ảo &amp; Tuân thủ pháp lý
            </h2>
            <p className="mt-2 text-xs text-slate-600 sm:text-sm">
              ATB LAND xây dựng quy chuẩn vận hành rõ ràng, bảo vệ quyền lợi người thuê, chủ trọ và tuân thủ quy định pháp luật tại Việt Nam.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-3 lg:gap-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
              <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-sm font-bold text-emerald-600 sm:mb-4 sm:h-10 sm:w-10">
                01
              </div>
              <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                Chống tin ảo &amp; Môi giới mạo danh
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
                Kiểm duyệt nội dung trước khi đăng, yêu cầu xác thực thông tin chủ cho thuê, tự động ẩn tin sau 21 ngày nếu không xác nhận còn trống và hỗ trợ nút báo cáo tin sai sự thật.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
              <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-sm font-bold text-indigo-600 sm:mb-4 sm:h-10 sm:w-10">
                02
              </div>
              <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                Bảo vệ dữ liệu &amp; Quyền riêng tư
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
                Thông tin liên hệ, lịch hẹn xem phòng và yêu cầu giữ chỗ được xử lý minh bạch, phục vụ đúng mục đích kết nối chỗ ở và bảo mật theo quy định hiện hành.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 md:col-span-2 lg:col-span-1">
              <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-sm font-bold text-amber-600 sm:mb-4 sm:h-10 sm:w-10">
                03
              </div>
              <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                Tuân thủ lưu trú &amp; Giao dịch minh bạch
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
                Khuyến khích xem phòng thực tế hoặc kiểm tra thông tin lưu trú rõ ràng trước khi ký hợp đồng hay thanh toán trực tiếp, không thu cọc giữ chỗ qua nền tảng.
              </p>
            </div>
          </div>
        </div>
      </section>

      <CustomerFaqSection />
    </div>
  );
}