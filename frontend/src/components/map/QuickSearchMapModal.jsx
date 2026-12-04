import { useEffect, useMemo, useState, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Popup, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  X,
  Search,
  Heart,
  SlidersHorizontal,
  LocateFixed,
  Building2,
  Home,
  Zap,
  Map as MapIcon,
  List,
  Filter,
} from 'lucide-react';
import { api, API_BASE_URL, getAuthToken } from '../../api';
import { formatVND } from '../../lib/utils';
import VIETNAM_LOCALES from '../../data/vietnam-locales.json';

const DEFAULT_MAP_CENTER = { lat: 16.4637, lng: 107.5905 };

const CATEGORY_META = {
  HOMESTAY: { label: 'Homestay', color: '#0d9488' },
  RESORT: { label: 'Resort', color: '#4f46e5' },
  HOTEL: { label: 'Khách sạn', color: '#0284c7' },
  RENTAL_ROOM: { label: 'Phòng trọ', color: '#be123c' },
};

const MODAL_CATEGORY_TABS = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'RENTAL_ROOM', label: 'Phòng trọ' },
  { key: 'HOTEL', label: 'Khách sạn' },
  { key: 'HOMESTAY', label: 'Homestay' },
  { key: 'RESORT', label: 'Resort' },
];

const CHECKIN_LABELS = {
  RECEPTION_24_7: 'Sảnh lễ tân 24/7',
  SELF_CHECKIN: 'Tự check-in',
  CONTACT_HOST: 'Liên hệ chủ nhà',
  EXPRESS_CHECKIN: 'Check-in nhanh',
};

const CHECKIN_FILTER_OPTIONS = [
  { value: 'ALL', label: 'Tất cả kiểu check-in' },
  { value: 'RECEPTION_24_7', label: 'Sảnh lễ tân 24/7' },
  { value: 'SELF_CHECKIN', label: 'Tự check-in' },
  { value: 'CONTACT_HOST', label: 'Liên hệ chủ nhà' },
  { value: 'EXPRESS_CHECKIN', label: 'Check-in nhanh' },
];

const MODAL_PRICE_OPTIONS = [
  { value: 'ALL', label: 'Mọi mức giá' },
  { value: 'UNDER_500K', label: 'Dưới 500k' },
  { value: '500K_TO_2M', label: '500k – 2 triệu' },
  { value: '2M_TO_4M', label: '2 – 4 triệu' },
  { value: '4M_TO_6M', label: '4 – 6 triệu' },
  { value: 'OVER_6M', label: 'Trên 6 triệu' },
];

function createPricePinIcon(item) {
  const meta = CATEGORY_META[item.category] || CATEGORY_META.HOMESTAY;
  const num = Number(item.price || 0);
  const shortPrice =
    num <= 0
      ? 'Liên hệ'
      : num >= 1000000
        ? `${(num / 1000000).toFixed(1).replace('.0', '')}tr`
        : `${Math.round(num / 1000)}k`;

  return L.divIcon({
    className: 'custom-price-pin',
    html: `<div style="background:${meta.color};color:#fff;padding:4px 8px;border-radius:9999px;font-size:11px;font-weight:800;white-space:nowrap;box-shadow:0 4px 10px rgba(0,0,0,0.22);border:2px solid #fff;">${shortPrice}</div>`,
    iconSize: [56, 26],
    iconAnchor: [28, 13],
  });
}

function extractCoordinates(raw) {
  const coords = Array.isArray(raw.location?.coordinates)
    ? raw.location.coordinates
    : Array.isArray(raw.location?.geo?.coordinates)
      ? raw.location.geo.coordinates
      : null;

  const lng = coords ? Number(coords[0]) : Number(raw.location?.lng ?? raw.location?.longitude);
  const lat = coords ? Number(coords[1]) : Number(raw.location?.lat ?? raw.location?.latitude);

  if (!Number.isNaN(lat) && !Number.isNaN(lng) && lat !== 0 && lng !== 0) {
    return { lat, lng };
  }
  return { lat: null, lng: null };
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

function extractCheckInInfo(raw) {
  const candidates = [];
  if (Array.isArray(raw.checkInTypes)) candidates.push(...raw.checkInTypes);
  if (Array.isArray(raw.checkInMethods)) candidates.push(...raw.checkInMethods);
  if (Array.isArray(raw.bookingModes)) candidates.push(...raw.bookingModes);
  if (raw.checkInType) candidates.push(raw.checkInType);
  if (raw.selfCheckIn === true) candidates.push('SELF_CHECKIN');

  const codes = Array.from(new Set(candidates.map(normalizeCheckInCode).filter(Boolean)));
  const labels = Array.from(new Set(candidates.map(formatCheckInBadge).filter(Boolean)));
  return { codes, labels };
}

function normalizeSearchItem(raw, kind) {
  const isRental = kind === 'RENTAL_ROOM';
  const rawCat = isRental
    ? 'RENTAL_ROOM'
    : String(raw.category || raw.type || 'HOTEL').toUpperCase();

  const price = isRental
    ? Number(raw.pricing?.monthlyRent ?? raw.price ?? 0)
    : Number(raw.pricing?.minNightlyPrice ?? raw.price ?? 0);

  const city = raw.location?.city || '';
  const district = raw.location?.district || raw.location?.ward || '';
  const address = [
    raw.location?.addressDetail,
    raw.location?.ward,
    raw.location?.district,
    raw.location?.city,
  ]
    .filter(Boolean)
    .join(', ');

  const amenities = (raw.amenityIds || [])
    .map((am) => (typeof am === 'object' ? am?.name : am))
    .filter(Boolean);

  const coverImage =
    Array.isArray(raw.media) && raw.media[0]?.url ? raw.media[0].url : '';

  const coords = extractCoordinates(raw);
  const checkInInfo = isRental ? { codes: [], labels: [] } : extractCheckInInfo(raw);

  return {
    id: String(raw._id || raw.id),
    slug: raw.slug || raw._id || raw.id,
    kind,
    category: rawCat,
    categoryLabel: CATEGORY_META[rawCat]?.label || 'Khách sạn',
    title: raw.title || 'Chỗ ở ATB LAND',
    city,
    district,
    address,
    price,
    unitLabel: isRental ? '/tháng' : '/đêm',
    area: Number(raw.specs?.area ?? raw.area ?? 0),
    checkInCodes: checkInInfo.codes,
    checkInTypes: checkInInfo.labels,
    amenities,
    coverImage,
    hasVideo: Array.isArray(raw.media) && raw.media.some((m) => m.type === 'VIDEO'),
    detailUrl: isRental
      ? `/rental-rooms/${raw.slug || raw._id}`
      : `/accommodation/${raw.slug || raw._id}`,
    createdAt: raw.createdAt ? new Date(raw.createdAt).getTime() : 0,
    ...coords,
  };
}

function matchPriceFilter(price, range) {
  const num = Number(price || 0);
  switch (range) {
    case 'UNDER_500K':
      return num > 0 && num < 500000;
    case '500K_TO_2M':
      return num >= 500000 && num <= 2000000;
    case '2M_TO_4M':
      return num > 2000000 && num <= 4000000;
    case '4M_TO_6M':
      return num > 4000000 && num <= 6000000;
    case 'OVER_6M':
      return num > 6000000;
    default:
      return true;
  }
}

function MapFlyController({ flyTarget, onFlyDone }) {
  const map = useMap();
  useEffect(() => {
    if (!flyTarget?.lat || !flyTarget?.lng) return;
    map.setView([flyTarget.lat, flyTarget.lng], flyTarget.zoom || map.getZoom(), {
      animate: true,
    });
    onFlyDone?.();
  }, [flyTarget, map, onFlyDone]);
  return null;
}

function MapMoveWatcher({ enabled, onBoundsChange }) {
  useMapEvents({
    moveend(e) {
      if (!enabled) return;
      const m = e.target;
      const c = m.getCenter();
      const bounds = m.getBounds();
      const radiusKm = Math.max(
        2,
        Math.min(50, Math.round(c.distanceTo(bounds.getNorthEast()) / 1000))
      );
      onBoundsChange?.({ lat: c.lat, lng: c.lng, radiusKm });
    },
  });
  return null;
}

export default function QuickSearchMapModal({ isOpen, onClose, onNavigateDetail }) {
  const navigate = useNavigate();
  const fetchedForOpenRef = useRef(false);
  const pointerOnMapRef = useRef(false);

  const [allItems, setAllItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [savedIds, setSavedIds] = useState([]);

  const [keyword, setKeyword] = useState('');
  const [category, setCategory] = useState('ALL');
  const [checkInType, setCheckInType] = useState('ALL');
  const [city, setCity] = useState('ALL');
  const [district, setDistrict] = useState('ALL');
  const [priceRange, setPriceRange] = useState('ALL');
  const [sortBy, setSortBy] = useState('newest');
  const [onlyVideo, setOnlyVideo] = useState(false);
  const [onlySaved, setOnlySaved] = useState(false);
  const [selectedAmenity, setSelectedAmenity] = useState('ALL');

  const [mobileViewMode, setMobileViewMode] = useState('LIST'); // 'LIST' | 'MAP'
  const [mobileFiltersExpanded, setMobileFiltersExpanded] = useState(false);

  const [flyTarget, setFlyTarget] = useState(null);
  const [searchOnMove, setSearchOnMove] = useState(false);
  const [mapFilter, setMapFilter] = useState(null);

  useEffect(() => {
    if (!isOpen) {
      fetchedForOpenRef.current = false;
      document.body.style.overflow = '';
      return;
    }

    document.body.style.overflow = 'hidden';
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleEsc);

    if (fetchedForOpenRef.current) {
      return () => {
        window.removeEventListener('keydown', handleEsc);
        document.body.style.overflow = '';
      };
    }
    fetchedForOpenRef.current = true;

    let cancelled = false;
    async function fetchListings() {
      setLoading(true);
      try {
        const token = getAuthToken();
        const [accRes, rentalRes, meRes] = await Promise.all([
          api.accommodations?.getAll
            ? api.accommodations.getAll().catch(() => ({ data: [] }))
            : { data: [] },
          api.rentalRooms?.getAll
            ? api.rentalRooms.getAll().catch(() => ({ data: [] }))
            : { data: [] },
          token && api.auth?.me ? api.auth.me().catch(() => null) : Promise.resolve(null),
        ]);
        if (cancelled) return;

        const accList = (Array.isArray(accRes?.data) ? accRes.data : []).map((x) =>
          normalizeSearchItem(x, 'ACCOMMODATION')
        );
        const rentalList = (Array.isArray(rentalRes?.data) ? rentalRes.data : []).map((x) =>
          normalizeSearchItem(x, 'RENTAL_ROOM')
        );

        setAllItems([...rentalList, ...accList]);

        const rawSaved =
          meRes?.user?.savedListings || meRes?.data?.savedListings || meRes?.savedListings || [];
        if (Array.isArray(rawSaved)) {
          setSavedIds(
            rawSaved.map((entry) =>
              String(typeof entry === 'object' ? entry._id || entry.id : entry)
            )
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchListings();

    return () => {
      cancelled = true;
      window.removeEventListener('keydown', handleEsc);
      document.body.style.overflow = '';
    };
  }, [isOpen, onClose]);

  const handleLocateMe = useCallback(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setFlyTarget({ lat, lng, zoom: 14 });
        setMapFilter({ lat, lng, radiusKm: 10 });
      },
      () => {},
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, []);

  const handleMapBoundsChange = useCallback(
    async ({ lat, lng, radiusKm }) => {
      if (!searchOnMove || !pointerOnMapRef.current) return;
      try {
        const res = await fetch(
          `${API_BASE_URL}/map/nearby?lat=${lat}&lng=${lng}&radiusKm=${radiusKm}&type=${category}`
        );
        const json = await res.json().catch(() => null);
        if (json?.success && Array.isArray(json.data)) {
          const nearbyIds = new Set(json.data.map((d) => String(d._id || d.id)));
          setMapFilter({ lat, lng, radiusKm, nearbyIds });
        }
      } catch {
        setMapFilter({ lat, lng, radiusKm, nearbyIds: null });
      }
    },
    [searchOnMove, category]
  );

  const districtCounts = useMemo(() => {
    const map = new Map();
    allItems.forEach((item) => {
      if (city !== 'ALL' && !item.city.toLowerCase().includes(city.toLowerCase())) return;
      if (category !== 'ALL' && item.category !== category) return;
      if (!item.district) return;
      map.set(item.district, (map.get(item.district) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [allItems, city, category]);

  const quickAmenities = useMemo(() => {
    const set = new Set();
    allItems.forEach((item) => item.amenities.forEach((am) => set.add(am)));
    return Array.from(set).slice(0, 6);
  }, [allItems]);

  const filteredItems = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const list = allItems.filter((item) => {
      if (searchOnMove && mapFilter?.nearbyIds && !mapFilter.nearbyIds.has(item.id)) {
        return false;
      }
      if (category !== 'ALL' && item.category !== category) return false;
      if (checkInType !== 'ALL') {
        if (item.kind !== 'ACCOMMODATION') return false;
        const targetLabel = CHECKIN_LABELS[checkInType] || checkInType;
        const matchedCheckIn =
          item.checkInCodes.includes(checkInType) ||
          item.checkInTypes.some((lbl) => lbl.toLowerCase() === targetLabel.toLowerCase());
        if (!matchedCheckIn) return false;
      }
      if (city !== 'ALL' && !item.city.toLowerCase().includes(city.toLowerCase())) return false;
      if (
        district !== 'ALL' &&
        !item.district.toLowerCase().includes(district.toLowerCase()) &&
        !item.address.toLowerCase().includes(district.toLowerCase())
      ) {
        return false;
      }
      if (!matchPriceFilter(item.price, priceRange)) return false;
      if (onlyVideo && !item.hasVideo) return false;
      if (onlySaved && !savedIds.includes(item.id)) return false;
      if (
        selectedAmenity !== 'ALL' &&
        !item.amenities.some((am) => am.toLowerCase().includes(selectedAmenity.toLowerCase()))
      ) {
        return false;
      }
      if (q) {
        const matched =
          item.title.toLowerCase().includes(q) ||
          item.address.toLowerCase().includes(q) ||
          item.city.toLowerCase().includes(q) ||
          item.district.toLowerCase().includes(q) ||
          item.id.toLowerCase().includes(q);
        if (!matched) return false;
      }
      return true;
    });

    if (sortBy === 'price-asc') return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === 'price-desc') return [...list].sort((a, b) => b.price - a.price);
    return [...list].sort((a, b) => b.createdAt - a.createdAt);
  }, [
    allItems,
    searchOnMove,
    mapFilter,
    keyword,
    category,
    checkInType,
    city,
    district,
    priceRange,
    onlyVideo,
    onlySaved,
    savedIds,
    selectedAmenity,
    sortBy,
  ]);

  const pinnedItems = useMemo(
    () => filteredItems.filter((x) => typeof x.lat === 'number' && typeof x.lng === 'number'),
    [filteredItems]
  );

  async function handleToggleSave(item, e) {
    e.stopPropagation();
    if (!getAuthToken()) {
      onClose?.();
      navigate('/login');
      return;
    }
    const existed = savedIds.includes(item.id);
    setSavedIds((prev) => (existed ? prev.filter((x) => x !== item.id) : [...prev, item.id]));
    try {
      await api.auth?.toggleSavedListing?.(item.id);
    } catch {
      setSavedIds((prev) => (existed ? [...prev, item.id] : prev.filter((x) => x !== item.id)));
    }
  }

  function handleOpenDetail(item) {
    onClose?.();
    if (typeof onNavigateDetail === 'function') {
      onNavigateDetail(item.detailUrl);
    } else {
      navigate(item.detailUrl);
    }
  }

  function resetFilters() {
    setKeyword('');
    setCategory('ALL');
    setCheckInType('ALL');
    setCity('ALL');
    setDistrict('ALL');
    setPriceRange('ALL');
    setOnlyVideo(false);
    setOnlySaved(false);
    setSelectedAmenity('ALL');
    setMapFilter(null);
  }

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tìm kiếm nhanh phòng trọ, khách sạn, homestay trên bản đồ"
      className="fixed inset-0 z-50 flex h-dvh flex-col bg-white text-slate-800"
    >
      {/* THANH TÌM KIẾM & BỘ LỌC */}
      <div className="shrink-0 border-b border-slate-200 bg-white px-3 py-2 shadow-2xs sm:px-6 sm:py-2.5">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1 sm:max-w-xs">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              autoFocus
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm đường, phường, quận, KS / trọ..."
              className="w-full rounded-full border border-slate-300 bg-slate-50 py-1.5 pl-9 pr-7 text-xs font-medium text-slate-900 outline-none focus:border-teal-600 focus:bg-white sm:text-sm"
            />
            {keyword && (
              <button
                type="button"
                onClick={() => setKeyword('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileFiltersExpanded((v) => !v)}
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-bold lg:hidden ${
              mobileFiltersExpanded
                ? 'border-teal-700 bg-teal-50 text-teal-800'
                : 'border-slate-300 bg-white text-slate-700'
            }`}
          >
            <Filter size={13} />
            <span>Lọc</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng tìm kiếm"
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-800 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 sm:px-3.5 lg:ml-auto"
          >
            <X size={15} />
            <span className="hidden sm:inline">Đóng</span>
          </button>
        </div>

        {/* Dải chọn thành phố & loại hình (cuộn ngang trên mobile, dàn hàng trên desktop) */}
        <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:flex-wrap lg:overflow-visible">
          <select
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              setDistrict('ALL');
              setMapFilter(null);
            }}
            className="shrink-0 rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 outline-none focus:border-teal-600 sm:py-1.5"
          >
            <option value="ALL">Mọi khu vực</option>
            {VIETNAM_LOCALES.map((c) => (
              <option key={c.Code} value={c.Name}>
                {c.FullName}
              </option>
            ))}
          </select>

          {MODAL_CATEGORY_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setCategory(tab.key);
                if (tab.key === 'RENTAL_ROOM') setCheckInType('ALL');
                setMapFilter(null);
              }}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs font-bold transition sm:py-1.5 ${
                category === tab.key
                  ? 'border-teal-700 bg-teal-700 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-teal-500 hover:text-teal-700'
              }`}
            >
              {tab.label}
            </button>
          ))}

          {quickAmenities.slice(0, 3).map((am) => {
            const active = selectedAmenity === am;
            return (
              <button
                key={am}
                type="button"
                onClick={() => setSelectedAmenity(active ? 'ALL' : am)}
                className={`hidden rounded-full border px-3 py-1.5 text-xs font-semibold transition xl:inline-flex ${
                  active
                    ? 'border-teal-700 bg-teal-50 text-teal-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400'
                }`}
              >
                {am}
              </button>
            );
          })}
        </div>

        {/* Hàng lọc phụ: luôn hiện trên desktop, xổ gọn trên mobile khi bấm nút Lọc */}
        <div
          className={`mt-2 flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 ${
            mobileFiltersExpanded ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={priceRange}
              onChange={(e) => setPriceRange(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 outline-none focus:border-teal-600"
            >
              {MODAL_PRICE_OPTIONS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>

            {category !== 'RENTAL_ROOM' && (
              <select
                value={checkInType}
                onChange={(e) => setCheckInType(e.target.value)}
                aria-label="Lọc theo kiểu check-in"
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 outline-none focus:border-teal-600"
              >
                {CHECKIN_FILTER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 outline-none focus:border-teal-600"
            >
              <option value="newest">Mới nhất</option>
              <option value="price-asc">Giá: Thấp → Cao</option>
              <option value="price-desc">Giá: Cao → Thấp</option>
            </select>

            <button
              type="button"
              onClick={() => setOnlyVideo((v) => !v)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                onlyVideo
                  ? 'border-teal-600 bg-teal-50 text-teal-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              Có video
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:border-teal-500 hover:text-teal-700"
            >
              <SlidersHorizontal size={12} />
              <span>Đặt lại</span>
            </button>

            <button
              type="button"
              onClick={() => setOnlySaved((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                onlySaved
                  ? 'border-rose-300 bg-rose-50 text-rose-600'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-rose-50'
              }`}
            >
              <Heart size={12} className={onlySaved ? 'fill-rose-500 text-rose-500' : ''} />
              <span>Đã lưu ({savedIds.length})</span>
            </button>
          </div>
        </div>
      </div>

      {/* PHẦN THÂN: DANH SÁCH & BẢN ĐỒ */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
        {/* DANH SÁCH KẾT QUẢ */}
        <div
          className={`min-h-0 flex-col overflow-y-auto bg-slate-50/70 p-3 pb-24 sm:p-5 lg:col-span-7 lg:flex lg:pb-5 ${
            mobileViewMode === 'MAP' ? 'hidden' : 'flex'
          }`}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-medium text-slate-600 sm:text-sm">
              Tổng số <strong className="font-extrabold text-slate-900">{filteredItems.length}</strong>{' '}
              chỗ ở &amp; phòng trống phù hợp
              {mapFilter && (
                <button
                  type="button"
                  onClick={() => setMapFilter(null)}
                  className="ml-2 text-xs font-bold text-teal-700 hover:underline"
                >
                  (Đang lọc theo bản đồ • Bỏ lọc)
                </button>
              )}
            </div>
          </div>

          {districtCounts.length > 0 && (
            <div className="mb-3 flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setDistrict('ALL')}
                className={`shrink-0 rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                  district === 'ALL'
                    ? 'border-teal-700 bg-teal-700 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-teal-400'
                }`}
              >
                Tất cả khu vực
              </button>
              {districtCounts.slice(0, 12).map((d) => {
                const active = district === d.name;
                return (
                  <button
                    key={d.name}
                    type="button"
                    onClick={() => setDistrict(active ? 'ALL' : d.name)}
                    className={`shrink-0 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                      active
                        ? 'border-rose-500 bg-rose-50 text-teal-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                    }`}
                  >
                    {d.name} <span className="font-extrabold text-teal-600">{d.count}</span>
                  </button>
                );
              })}
            </div>
          )}

          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white py-16 text-center text-sm text-slate-400">
              Đang tải dữ liệu phòng trọ, khách sạn &amp; homestay...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <p className="text-sm font-bold text-slate-800">
                Không tìm thấy phòng trọ, khách sạn hoặc homestay phù hợp
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-3 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800"
              >
                Xóa bộ lọc để xem tất cả
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
              {filteredItems.map((item) => {
                const isSaved = savedIds.includes(item.id);
                const primaryCheckIn = item.checkInTypes?.[0];

                return (
                  <article
                    key={`${item.kind}-${item.id}`}
                    onClick={() => handleOpenDetail(item)}
                    className="group flex cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs transition hover:border-teal-500 hover:shadow-md"
                  >
                    <div>
                      <div className="relative h-36 overflow-hidden bg-slate-100 sm:h-40">
                        {item.coverImage ? (
                          <img
                            src={item.coverImage}
                            alt={item.title}
                            loading="lazy"
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-teal-700 to-slate-800 text-white">
                            {item.kind === 'RENTAL_ROOM' ? <Home size={22} /> : <Building2 size={22} />}
                            <span className="mt-1 text-[10px] font-bold">ATB LAND</span>
                          </div>
                        )}

                        <div className="absolute left-2 top-2 flex flex-col items-start gap-1">
                          {primaryCheckIn && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-teal-600/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-2xs">
                              <Zap size={10} className="fill-current" />
                              {primaryCheckIn}
                            </span>
                          )}
                          <span className="rounded-md bg-slate-900/80 px-2 py-0.5 text-[10px] font-semibold text-white">
                            {item.categoryLabel}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => handleToggleSave(item, e)}
                          aria-label="Lưu yêu thích"
                          className="absolute right-2 top-2 rounded-full bg-white/90 p-1.5 shadow-2xs transition hover:bg-white"
                        >
                          <Heart
                            size={14}
                            className={isSaved ? 'fill-rose-500 text-rose-500' : 'text-slate-500'}
                          />
                        </button>
                      </div>

                      <div className="p-3">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          {item.categoryLabel} {item.area > 0 ? `• ${item.area} m²` : ''}
                        </div>
                        <h3 className="mt-0.5 line-clamp-2 text-xs font-extrabold text-slate-900 group-hover:text-teal-700 sm:text-sm">
                          {item.title}
                        </h3>
                        <p className="mt-1 line-clamp-1 text-[11px] text-slate-500">
                          {item.address || item.city}
                        </p>

                        {item.checkInTypes?.length > 1 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {item.checkInTypes.slice(1, 3).map((ci) => (
                              <span
                                key={ci}
                                className="rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-bold text-teal-800"
                              >
                                {ci}
                              </span>
                            ))}
                          </div>
                        )}

                        {item.amenities.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {item.amenities.slice(0, 3).map((am) => (
                              <span
                                key={am}
                                className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                              >
                                {am}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-3 py-2">
                      <div>
                        <div className="text-xs font-extrabold text-teal-600 sm:text-sm">
                          {item.price > 0 ? formatVND(item.price) : 'Liên hệ'}
                        </div>
                        <div className="text-[10px] text-slate-400">{item.unitLabel}</div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenDetail(item);
                        }}
                        className="rounded-lg bg-teal-600 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-teal-700"
                      >
                        {item.kind === 'RENTAL_ROOM' ? 'Đặt lịch →' : 'Đặt phòng →'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* BẢN ĐỒ LEAFLET (HIỂN THỊ CỘT PHẢI TRÊN DESKTOP & TOÀN KHUNG TRÊN MOBILE KHI CHỌN MAP) */}
        <div
          onMouseEnter={() => {
            pointerOnMapRef.current = true;
          }}
          onMouseLeave={() => {
            pointerOnMapRef.current = false;
          }}
          className={`relative min-h-[320px] border-slate-200 bg-slate-200 lg:col-span-5 lg:block lg:border-l ${
            mobileViewMode === 'MAP' ? 'block flex-1 pb-16 lg:pb-0' : 'hidden'
          }`}
        >
          <MapContainer
            center={[DEFAULT_MAP_CENTER.lat, DEFAULT_MAP_CENTER.lng]}
            zoom={13}
            className="z-10 h-full w-full"
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <MapFlyController flyTarget={flyTarget} onFlyDone={() => setFlyTarget(null)} />
            <MapMoveWatcher enabled={searchOnMove} onBoundsChange={handleMapBoundsChange} />

            {pinnedItems.map((place) => (
              <Marker
                key={`pin-${place.kind}-${place.id}`}
                position={[place.lat, place.lng]}
                icon={createPricePinIcon(place)}
              >
                <Popup>
                  <div className="w-60 space-y-2 sm:w-64">
                    <div className="relative h-28 w-full overflow-hidden rounded-lg bg-slate-100">
                      {place.coverImage ? (
                        <img
                          src={place.coverImage}
                          alt={place.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-teal-700 to-slate-800 text-xs font-bold text-white">
                          ATB LAND
                        </div>
                      )}

                      <span className="absolute left-1.5 top-1.5 rounded bg-slate-900/80 px-2 py-0.5 text-[10px] font-bold text-white">
                        {place.categoryLabel}
                        {place.area > 0 ? ` • ${place.area} m²` : ''}
                      </span>

                      <button
                        type="button"
                        onClick={(e) => handleToggleSave(place, e)}
                        aria-label="Lưu yêu thích"
                        className="absolute right-1.5 top-1.5 rounded-full bg-white/95 p-1 shadow-2xs transition hover:bg-white"
                      >
                        <Heart
                          size={13}
                          className={
                            savedIds.includes(place.id)
                              ? 'fill-rose-500 text-rose-500'
                              : 'text-slate-500'
                          }
                        />
                      </button>
                    </div>

                    {place.checkInTypes?.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {place.checkInTypes.map((ci) => (
                          <span
                            key={ci}
                            className="inline-flex items-center gap-0.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800"
                          >
                            <Zap size={9} className="fill-current" />
                            {ci}
                          </span>
                        ))}
                      </div>
                    )}

                    <div>
                      <div className="line-clamp-2 text-xs font-extrabold text-slate-900">
                        {place.title}
                      </div>
                      <div className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
                        {place.address || place.city}
                      </div>
                    </div>

                    {place.amenities?.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {place.amenities.slice(0, 3).map((am) => (
                          <span
                            key={am}
                            className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                          >
                            {am}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                      <div>
                        <div className="text-xs font-extrabold text-teal-600">
                          {place.price > 0 ? formatVND(place.price) : 'Liên hệ'}
                        </div>
                        <div className="text-[10px] text-slate-400">{place.unitLabel}</div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleOpenDetail(place)}
                        className="rounded-lg bg-teal-700 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-teal-800"
                      >
                        {place.kind === 'RENTAL_ROOM' ? 'Đặt lịch →' : 'Xem & đặt →'}
                      </button>
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>

          <div className="absolute left-3 right-3 top-3 z-20 flex flex-wrap items-center justify-between gap-2 lg:left-auto">
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-md">
              <input
                type="checkbox"
                checked={searchOnMove}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setSearchOnMove(checked);
                  if (!checked) setMapFilter(null);
                }}
                className="h-3.5 w-3.5 accent-teal-700"
              />
              <span>Tìm kiếm khi di chuyển bản đồ</span>
            </label>

            <button
              type="button"
              onClick={() => {
                pointerOnMapRef.current = true;
                handleLocateMe();
              }}
              title="Vị trí của tôi"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1.5 text-xs font-bold text-teal-800 shadow-md hover:bg-teal-50"
            >
              <LocateFixed size={14} />
              <span>Vị trí của tôi</span>
            </button>
          </div>
        </div>
      </div>

      {/* NÚT BẢN ĐỒ / DANH SÁCH NỔI Ở DƯỚI DÀNH CHO MÀN HÌNH NHỎ (MOBILE) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex justify-center px-4 lg:hidden">
        <div className="pointer-events-auto inline-flex items-center rounded-full border border-slate-200 bg-slate-900/95 p-1 text-white shadow-xl backdrop-blur">
          <button
            type="button"
            onClick={() => setMobileViewMode('LIST')}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${
              mobileViewMode === 'LIST'
                ? 'bg-teal-600 text-white shadow-xs'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <List size={14} />
            <span>Danh sách ({filteredItems.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              pointerOnMapRef.current = true;
              setMobileViewMode('MAP');
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${
              mobileViewMode === 'MAP'
                ? 'bg-teal-600 text-white shadow-xs'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <MapIcon size={14} />
            <span>Bản đồ ({pinnedItems.length})</span>
          </button>
        </div>
      </div>
    </div>
  );
}
