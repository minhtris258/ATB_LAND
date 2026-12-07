import { useEffect, useMemo, useState, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Circle,
  useMap,
  useMapEvents,
} from 'react-leaflet';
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
  MapPin,
  ArrowUpRight,
  Sparkles,
  CircleDot,
} from 'lucide-react';
import { api, API_BASE_URL, getAuthToken } from '../../api';
import { formatVND } from '../../lib/utils';
import VIETNAM_LOCALES from '../../data/vietnam-locales.json';

const DEFAULT_MAP_CENTER = { lat: 16.4637, lng: 107.5905 };

const CATEGORY_META = {
  HOMESTAY: {
    label: 'Homestay',
    color: '#0d9488',
    badgeBg: 'bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-600/20',
  },
  RESORT: {
    label: 'Resort',
    color: '#4f46e5',
    badgeBg: 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-600/20',
  },
  HOTEL: {
    label: 'Khách sạn',
    color: '#0284c7',
    badgeBg: 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/20',
  },
  RENTAL_ROOM: {
    label: 'Phòng trọ',
    color: '#d97706',
    badgeBg: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20',
  },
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

function createPricePinIcon(item, isSelected = false) {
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
    html: `
      <div style="
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: ${isSelected ? '#0f172a' : '#ffffff'};
        color: ${isSelected ? '#ffffff' : '#0f172a'};
        padding: 5px 10px;
        border-radius: 9999px;
        font-size: 11.5px;
        font-weight: 800;
        white-space: nowrap;
        box-shadow: ${
          isSelected
            ? '0 10px 24px -4px rgba(15, 23, 42, 0.45), 0 0 0 3px rgba(13, 148, 136, 0.35)'
            : '0 4px 12px rgba(15, 23, 42, 0.16), 0 0 0 1px rgba(15, 23, 42, 0.08)'
        };
        transform: ${isSelected ? 'scale(1.14) translateY(-2px)' : 'scale(1)'};
        transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      ">
        <span style="
          width: 7px;
          height: 7px;
          border-radius: 9999px;
          background: ${meta.color};
          margin-right: 5px;
          flex-shrink: 0;
        "></span>
        ${shortPrice}
      </div>
    `,
    iconSize: [64, 30],
    iconAnchor: [32, 15],
  });
}

function haversineKm(lat1, lng1, lat2, lng2) {
  if (
    typeof lat1 !== 'number' ||
    typeof lng1 !== 'number' ||
    typeof lat2 !== 'number' ||
    typeof lng2 !== 'number'
  ) {
    return Infinity;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function resolveLocaleCoords(selectedCity, items) {
  if (!selectedCity || selectedCity === 'ALL') return null;

  const matchedItems = items.filter(
    (it) =>
      typeof it.lat === 'number' &&
      typeof it.lng === 'number' &&
      it.city?.toLowerCase().includes(selectedCity.toLowerCase())
  );

  if (matchedItems.length > 0) {
    const avgLat = matchedItems.reduce((sum, x) => sum + x.lat, 0) / matchedItems.length;
    const avgLng = matchedItems.reduce((sum, x) => sum + x.lng, 0) / matchedItems.length;
    return { lat: avgLat, lng: avgLng, zoom: 12 };
  }

  const localeObj = VIETNAM_LOCALES.find(
    (c) =>
      c.Name?.toLowerCase() === selectedCity.toLowerCase() ||
      c.FullName?.toLowerCase() === selectedCity.toLowerCase()
  );

  const rawLat = localeObj?.lat ?? localeObj?.latitude ?? localeObj?.Latitude;
  const rawLng = localeObj?.lng ?? localeObj?.longitude ?? localeObj?.Longitude;
  if (
    rawLat != null &&
    rawLng != null &&
    !Number.isNaN(Number(rawLat)) &&
    !Number.isNaN(Number(rawLng))
  ) {
    return { lat: Number(rawLat), lng: Number(rawLng), zoom: 12 };
  }

  return null;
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
    const targetZoom = flyTarget.zoom || map.getZoom();
    const offsetPx = flyTarget.offsetY ?? 110;
    const projected = map.project([flyTarget.lat, flyTarget.lng], targetZoom).subtract([0, offsetPx]);
    const shifted = map.unproject(projected, targetZoom);

    map.flyTo(shifted, targetZoom, {
      animate: true,
      duration: 0.6,
    });
    onFlyDone?.();
  }, [flyTarget, map, onFlyDone]);
  return null;
}

function MapMoveWatcher({ enabled, onCenterMoveEnd }) {
  useMapEvents({
    moveend(e) {
      if (!enabled) return;
      const c = e.target.getCenter();
      onCenterMoveEnd?.({ lat: c.lat, lng: c.lng });
    },
  });
  return null;
}

export default function QuickSearchMapModal({ isOpen, onClose, onNavigateDetail }) {
  const navigate = useNavigate();
  const fetchedForOpenRef = useRef(false);
  const pointerOnMapRef = useRef(false);
  const markerRefs = useRef({});
  const mapInstanceRef = useRef(null);

  const [allItems, setAllItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [savedIds, setSavedIds] = useState([]);
  const [selectedItemKey, setSelectedItemKey] = useState(null);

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

  const [radiusKm, setRadiusKm] = useState(5);
  const [radiusCircle, setRadiusCircle] = useState(null);

  const [mobileViewMode, setMobileViewMode] = useState('LIST');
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

  const applyRadiusAtPoint = useCallback(
    (lat, lng, km = radiusKm) => {
      setRadiusCircle({ lat, lng, radiusKm: km });
      setFlyTarget({
        lat,
        lng,
        zoom: km <= 3 ? 14 : km <= 10 ? 13 : 12,
        offsetY: 0,
      });
    },
    [radiusKm]
  );

  const handleRadiusSelectChange = useCallback(
    (nextKm) => {
      setRadiusKm(nextKm);
      if (radiusCircle) {
        setRadiusCircle({ ...radiusCircle, radiusKm: nextKm });
      } else {
        const c = mapInstanceRef.current?.getCenter() || DEFAULT_MAP_CENTER;
        setRadiusCircle({ lat: c.lat, lng: c.lng, radiusKm: nextKm });
      }
    },
    [radiusCircle]
  );

  const handleLocateMe = useCallback(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setRadiusCircle({ lat, lng, radiusKm });
        setFlyTarget({ lat, lng, zoom: 14, offsetY: 0 });
        setMapFilter({ lat, lng, radiusKm });
      },
      () => {},
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, [radiusKm]);

  const handleCenterMoveEnd = useCallback(
    async ({ lat, lng }) => {
      if (!searchOnMove || !pointerOnMapRef.current) return;
      setRadiusCircle({ lat, lng, radiusKm });
      try {
        const res = await fetch(
          `${API_BASE_URL}/map/nearby?lat=${lat}&lng=${lng}&radiusKm=${radiusKm}&type=${category}`
        );
        const json = await res.json().catch(() => null);
        if (json?.success && Array.isArray(json.data)) {
          const nearbyIds = new Set(json.data.map((d) => String(d._id || d.id)));
          setMapFilter({ lat, lng, radiusKm, nearbyIds });
        } else {
          setMapFilter({ lat, lng, radiusKm, nearbyIds: null });
        }
      } catch {
        setMapFilter({ lat, lng, radiusKm, nearbyIds: null });
      }
    },
    [searchOnMove, radiusKm, category]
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
    return Array.from(set).slice(0, 5);
  }, [allItems]);

  const filteredItems = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const list = allItems.filter((item) => {
      if (radiusCircle) {
        const dist = haversineKm(radiusCircle.lat, radiusCircle.lng, item.lat, item.lng);
        if (dist > radiusCircle.radiusKm) return false;
      }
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
    radiusCircle,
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

  function handlePreviewOnMap(item, e) {
    e.stopPropagation();
    if (typeof item.lat !== 'number' || typeof item.lng !== 'number') {
      handleOpenDetail(item);
      return;
    }
    const key = `${item.kind}-${item.id}`;
    setSelectedItemKey(key);
    setMobileViewMode('MAP');
    setFlyTarget({ lat: item.lat, lng: item.lng, zoom: 15, offsetY: 115 });
    setTimeout(() => {
      markerRefs.current[key]?.openPopup();
    }, 120);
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
    setSelectedItemKey(null);
    setRadiusCircle(null);
    setMapFilter(null);
    setFlyTarget({ ...DEFAULT_MAP_CENTER, zoom: 13, offsetY: 0 });
  }

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tìm kiếm nhanh phòng trọ, khách sạn, homestay trên bản đồ"
      className="fixed inset-0 z-50 flex h-dvh flex-col bg-slate-50 text-slate-800"
    >
      <style>{`
        .atb-modal-map .leaflet-tile-pane {
          filter: saturate(0.78) contrast(0.96) brightness(1.03);
        }
        .atb-modern-popup .leaflet-popup-content-wrapper {
          padding: 0;
          border-radius: 16px;
          overflow: hidden;
          box-shadow: 0 20px 25px -5px rgba(15, 23, 42, 0.2), 0 8px 10px -6px rgba(15, 23, 42, 0.1);
          border: 1px solid rgba(226, 232, 240, 0.9);
        }
        .atb-modern-popup .leaflet-popup-content {
          margin: 0;
          width: 256px !important;
        }
        .atb-modern-popup .leaflet-popup-tip {
          background: #ffffff;
        }
        .atb-modern-popup a.leaflet-popup-close-button {
          top: 8px;
          right: 8px;
          width: 24px;
          height: 24px;
          border-radius: 9999px;
          background: rgba(15, 23, 42, 0.65);
          color: #ffffff;
          font-size: 15px;
          line-height: 22px;
          text-align: center;
          backdrop-filter: blur(4px);
        }
      `}</style>

      {/* THANH TÌM KIẾM & BỘ LỌC HIỆN ĐẠI */}
      <div className="shrink-0 border-b border-slate-200/90 bg-white px-3 py-2.5 shadow-2xs sm:px-6">
        <div className="flex items-center gap-2">
          

          <div className="relative min-w-0 flex-1 sm:max-w-sm">
            <Search
              size={15}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              autoFocus
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm đường, phường, quận, khách sạn, phòng trọ..."
              className="w-full rounded-full border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-8 text-xs font-medium text-slate-900 outline-none transition focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-600/15 sm:text-sm"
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
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-bold transition lg:hidden ${
              mobileFiltersExpanded
                ? 'border-teal-700 bg-teal-50 text-teal-800'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            <Filter size={13} />
            <span>Lọc</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng tìm kiếm"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3.5 py-1.5 text-xs font-bold text-slate-800 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 lg:ml-auto"
          >
            <X size={15} />
            <span className="hidden sm:inline">Đóng</span>
          </button>
        </div>

        {/* Dải khu vực & loại hình dạng Pill */}
        <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:flex-wrap lg:overflow-visible">
          <select
            value={city}
            onChange={(e) => {
              const nextCity = e.target.value;
              setCity(nextCity);
              setDistrict('ALL');
              setMapFilter(null);

              if (nextCity === 'ALL') {
                setFlyTarget({ ...DEFAULT_MAP_CENTER, zoom: 13, offsetY: 0 });
                if (radiusCircle) {
                  setRadiusCircle({ ...DEFAULT_MAP_CENTER, radiusKm });
                }
                return;
              }

              const target = resolveLocaleCoords(nextCity, allItems);
              if (target) {
                setFlyTarget({ ...target, offsetY: 0 });
                if (radiusCircle) {
                  setRadiusCircle({ lat: target.lat, lng: target.lng, radiusKm });
                }
              }
            }}
            className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-bold text-slate-700 outline-none focus:border-teal-600 focus:bg-white"
          >
            <option value="ALL">Mọi khu vực</option>
            {VIETNAM_LOCALES.map((c) => (
              <option key={c.Code} value={c.Name}>
                {c.FullName}
              </option>
            ))}
          </select>

          {MODAL_CATEGORY_TABS.map((tab) => {
            const active = category === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setCategory(tab.key);
                  if (tab.key === 'RENTAL_ROOM') setCheckInType('ALL');
                  setMapFilter(null);
                }}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'bg-teal-700 text-white shadow-sm shadow-teal-700/20'
                    : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}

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
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                }`}
              >
                {am}
              </button>
            );
          })}
        </div>

        {/* Hàng lọc phụ */}
        <div
          className={`mt-2 flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 ${
            mobileFiltersExpanded ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={priceRange}
              onChange={(e) => setPriceRange(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 outline-none focus:border-teal-600 focus:bg-white"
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
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 outline-none focus:border-teal-600 focus:bg-white"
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
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 outline-none focus:border-teal-600 focus:bg-white"
            >
              <option value="newest">Mới nhất</option>
              <option value="price-asc">Giá: Thấp → Cao</option>
              <option value="price-desc">Giá: Cao → Thấp</option>
            </select>

            <button
              type="button"
              onClick={() => setOnlyVideo((v) => !v)}
              className={`rounded-xl border px-3 py-1 text-xs font-semibold transition ${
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
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600 transition hover:border-teal-500 hover:text-teal-700"
            >
              <SlidersHorizontal size={12} />
              <span>Đặt lại</span>
            </button>

            <button
              type="button"
              onClick={() => setOnlySaved((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1 text-xs font-semibold transition ${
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
          className={`min-h-0 flex-col overflow-y-auto bg-slate-50/80 p-3 pb-24 sm:p-5 lg:col-span-7 lg:flex lg:pb-5 ${
            mobileViewMode === 'MAP' ? 'hidden' : 'flex'
          }`}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center text-xs font-medium text-slate-600 sm:text-sm">
              <span>
                Tìm thấy <strong className="font-extrabold text-slate-900">{filteredItems.length}</strong>{' '}
                chỗ ở &amp; phòng trống
              </span>

              {radiusCircle && (
                <span className="ml-2 inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-800">
                  <CircleDot size={12} />
                  Bán kính {radiusCircle.radiusKm} km
                  <button
                    type="button"
                    onClick={() => {
                      setRadiusCircle(null);
                      setMapFilter(null);
                    }}
                    className="ml-0.5 text-teal-700 underline hover:text-rose-600"
                  >
                    Tắt
                  </button>
                </span>
              )}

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
            <div className="mb-3.5 flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setDistrict('ALL')}
                className={`shrink-0 rounded-full border px-3 py-1 text-xs font-bold transition ${
                  district === 'ALL'
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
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
                    onClick={() => {
                      const nextDistrict = active ? 'ALL' : d.name;
                      setDistrict(nextDistrict);

                      if (nextDistrict === 'ALL') return;
                      const districtItems = allItems.filter(
                        (it) =>
                          typeof it.lat === 'number' &&
                          typeof it.lng === 'number' &&
                          (it.district?.toLowerCase().includes(nextDistrict.toLowerCase()) ||
                            it.address?.toLowerCase().includes(nextDistrict.toLowerCase()))
                      );
                      if (districtItems.length > 0) {
                        const avgLat =
                          districtItems.reduce((sum, x) => sum + x.lat, 0) / districtItems.length;
                        const avgLng =
                          districtItems.reduce((sum, x) => sum + x.lng, 0) / districtItems.length;
                        setFlyTarget({ lat: avgLat, lng: avgLng, zoom: 14, offsetY: 0 });
                        if (radiusCircle) {
                          setRadiusCircle({ lat: avgLat, lng: avgLng, radiusKm });
                        }
                      }
                    }}
                    className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      active
                        ? 'border-teal-600 bg-teal-50 text-teal-800'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {d.name} <span className="font-extrabold text-teal-700">{d.count}</span>
                  </button>
                );
              })}
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="animate-pulse overflow-hidden rounded-2xl border border-slate-200/80 bg-white"
                >
                  <div className="h-36 bg-slate-200" />
                  <div className="space-y-2 p-3">
                    <div className="h-3 w-1/3 rounded bg-slate-200" />
                    <div className="h-4 w-4/5 rounded bg-slate-200" />
                    <div className="h-3 w-2/3 rounded bg-slate-200" />
                  </div>
                </div>
              ))}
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
                const key = `${item.kind}-${item.id}`;
                const isSelected = selectedItemKey === key;
                const isSaved = savedIds.includes(item.id);
                const primaryCheckIn = item.checkInTypes?.[0];
                const catStyle =
                  CATEGORY_META[item.category]?.badgeBg || 'bg-slate-100 text-slate-700';

                return (
                  <article
                    key={key}
                    onClick={() => handleOpenDetail(item)}
                    className={`group flex cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border bg-white transition-all ${
                      isSelected
                        ? 'border-teal-600 shadow-md ring-2 ring-teal-600/15'
                        : 'border-slate-200/80 shadow-2xs hover:-translate-y-0.5 hover:border-teal-400 hover:shadow-md'
                    }`}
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
                          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-teal-700 to-slate-900 text-white">
                            {item.kind === 'RENTAL_ROOM' ? <Home size={22} /> : <Building2 size={22} />}
                            <span className="mt-1 text-[10px] font-bold">ATB LAND</span>
                          </div>
                        )}

                        <div className="absolute left-2 top-2 flex flex-col items-start gap-1">
                          {primaryCheckIn && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-teal-700/95 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-2xs backdrop-blur-xs">
                              <Zap size={10} className="fill-current" />
                              {primaryCheckIn}
                            </span>
                          )}
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold backdrop-blur-md ${catStyle}`}
                          >
                            {item.categoryLabel}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => handleToggleSave(item, e)}
                          aria-label="Lưu yêu thích"
                          className="absolute right-2 top-2 rounded-full bg-white/95 p-1.5 shadow-2xs transition hover:scale-105 hover:bg-white"
                        >
                          <Heart
                            size={14}
                            className={isSaved ? 'fill-rose-500 text-rose-500' : 'text-slate-500'}
                          />
                        </button>
                      </div>

                      <div className="p-3">
                        <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          <span>
                            {item.categoryLabel} {item.area > 0 ? `• ${item.area} m²` : ''}
                          </span>
                          {typeof item.lat === 'number' && typeof item.lng === 'number' && (
                            <button
                              type="button"
                              onClick={(e) => handlePreviewOnMap(item, e)}
                              className="rounded-md px-1.5 py-0.5 text-[10px] font-bold normal-case text-teal-700 hover:bg-teal-50"
                            >
                              Xem bản đồ
                            </button>
                          )}
                        </div>

                        <h3 className="mt-1 line-clamp-2 text-xs font-extrabold leading-snug text-slate-900 group-hover:text-teal-700 sm:text-sm">
                          {item.title}
                        </h3>
                        <p className="mt-1 flex items-center gap-1 truncate text-[11px] text-slate-500">
                          <MapPin size={11} className="shrink-0 text-slate-400" />
                          <span className="truncate">{item.address || item.city}</span>
                        </p>

                        {item.amenities.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {item.amenities.slice(0, 3).map((am) => (
                              <span
                                key={am}
                                className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                              >
                                {am}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-3 py-2.5">
                      <div>
                        <span className="text-xs font-extrabold text-teal-700 sm:text-sm">
                          {item.price > 0 ? formatVND(item.price) : 'Liên hệ'}
                        </span>
                        <span className="text-[10px] text-slate-400">{item.unitLabel}</span>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenDetail(item);
                        }}
                        className="inline-flex items-center gap-0.5 rounded-xl bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-teal-700"
                      >
                        <span>{item.kind === 'RENTAL_ROOM' ? 'Đặt lịch' : 'Đặt phòng'}</span>
                        <ArrowUpRight size={12} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* BẢN ĐỒ LEAFLET */}
        <div
          onMouseEnter={() => {
            pointerOnMapRef.current = true;
          }}
          onMouseLeave={() => {
            pointerOnMapRef.current = false;
          }}
          className={`atb-modal-map relative min-h-[320px] border-slate-200 bg-slate-200 lg:col-span-5 lg:block lg:border-l ${
            mobileViewMode === 'MAP' ? 'block flex-1 pb-16 lg:pb-0' : 'hidden'
          }`}
        >
          <MapContainer
            ref={mapInstanceRef}
            center={[DEFAULT_MAP_CENTER.lat, DEFAULT_MAP_CENTER.lng]}
            zoom={13}
            className="z-10 h-full w-full"
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <MapFlyController flyTarget={flyTarget} onFlyDone={() => setFlyTarget(null)} />
            <MapMoveWatcher enabled={searchOnMove} onCenterMoveEnd={handleCenterMoveEnd} />

            {radiusCircle && (
              <Circle
                center={[radiusCircle.lat, radiusCircle.lng]}
                radius={radiusCircle.radiusKm * 1000}
                pathOptions={{
                  color: '#0d9488',
                  weight: 2,
                  dashArray: '6 6',
                  fillColor: '#0d9488',
                  fillOpacity: 0.08,
                }}
              />
            )}

            {pinnedItems.map((place) => {
              const key = `${place.kind}-${place.id}`;
              const isSelected = selectedItemKey === key;

              return (
                <Marker
                  key={`pin-${key}`}
                  position={[place.lat, place.lng]}
                  icon={createPricePinIcon(place, isSelected)}
                  zIndexOffset={isSelected ? 1000 : 0}
                  ref={(el) => {
                    if (el) {
                      markerRefs.current[key] = el;
                    } else {
                      delete markerRefs.current[key];
                    }
                  }}
                  eventHandlers={{
                    click: () => setSelectedItemKey(key),
                  }}
                >
                  <Popup
                    className="atb-modern-popup"
                    autoPanPaddingTopLeft={[30, 125]}
                    autoPanPaddingBottomRight={[30, 30]}
                  >
                    <div className="bg-white">
                      <div className="relative h-28 w-full bg-slate-100">
                        {place.coverImage ? (
                          <img
                            src={place.coverImage}
                            alt={place.title}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-teal-700 to-slate-900 text-xs font-extrabold text-white">
                            ATB LAND
                          </div>
                        )}

                        <span className="absolute left-2 top-2 rounded-full bg-slate-900/80 px-2.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                          {place.categoryLabel}
                          {place.area > 0 ? ` • ${place.area} m²` : ''}
                        </span>

                        <button
                          type="button"
                          onClick={(e) => handleToggleSave(place, e)}
                          aria-label="Lưu yêu thích"
                          className="absolute right-8 top-2 rounded-full bg-white/95 p-1.5 shadow-2xs transition hover:bg-white"
                        >
                          <Heart
                            size={12}
                            className={
                              savedIds.includes(place.id)
                                ? 'fill-rose-500 text-rose-500'
                                : 'text-slate-500'
                            }
                          />
                        </button>
                      </div>

                      <div className="p-3">
                        {place.checkInTypes?.[0] && (
                          <span className="mb-1.5 inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-700">
                            <Zap size={9} className="fill-current" />
                            {place.checkInTypes[0]}
                          </span>
                        )}

                        <div className="line-clamp-2 text-xs font-extrabold leading-snug text-slate-900">
                          {place.title}
                        </div>
                        <div className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
                          {place.address || place.city}
                        </div>

                        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                          <div>
                            <span className="text-xs font-extrabold text-teal-700">
                              {place.price > 0 ? formatVND(place.price) : 'Liên hệ'}
                            </span>
                            <span className="text-[10px] text-slate-400">{place.unitLabel}</span>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleOpenDetail(place)}
                            className="inline-flex items-center gap-0.5 rounded-xl bg-teal-700 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-teal-800"
                          >
                            <span>{place.kind === 'RENTAL_ROOM' ? 'Đặt lịch' : 'Xem & đặt'}</span>
                            <ArrowUpRight size={12} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </Popup>
                </Marker>
              );
            })}
          </MapContainer>

          <div className="absolute left-3 right-3 top-3 z-20 flex flex-wrap items-center justify-between gap-2 lg:left-auto">
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={radiusKm}
                onChange={(e) => handleRadiusSelectChange(Number(e.target.value))}
                aria-label="Chọn bán kính tìm kiếm"
                className="rounded-full border border-slate-200/90 bg-white/95 px-3 py-1.5 text-xs font-bold text-slate-800 shadow-md outline-none backdrop-blur-xs focus:border-teal-600"
              >
                <option value={2}>Bán kính 2 km</option>
                <option value={5}>Bán kính 5 km</option>
                <option value={10}>Bán kính 10 km</option>
                <option value={20}>Bán kính 20 km</option>
              </select>

              <button
                type="button"
                onClick={() => {
                  pointerOnMapRef.current = true;
                  const c = mapInstanceRef.current?.getCenter() || DEFAULT_MAP_CENTER;
                  applyRadiusAtPoint(c.lat, c.lng, radiusKm);
                }}
                className="inline-flex items-center gap-1 rounded-full border border-teal-600/30 bg-teal-700 px-3 py-1.5 text-xs font-bold text-white shadow-md transition hover:bg-teal-800"
              >
                <CircleDot size={13} />
                <span>Vòng tròn tâm</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <label className="flex cursor-pointer items-center gap-2 rounded-full border border-slate-200/90 bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-md backdrop-blur-xs">
                <input
                  type="checkbox"
                  checked={searchOnMove}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setSearchOnMove(checked);
                    if (checked) {
                      const c = mapInstanceRef.current?.getCenter() || DEFAULT_MAP_CENTER;
                      setRadiusCircle({ lat: c.lat, lng: c.lng, radiusKm });
                    } else {
                      setMapFilter(null);
                    }
                  }}
                  className="h-3.5 w-3.5 accent-teal-700"
                />
                <span>Tìm khi kéo</span>
              </label>

              <button
                type="button"
                onClick={() => {
                  pointerOnMapRef.current = true;
                  handleLocateMe();
                }}
                title="Vị trí của tôi"
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/95 px-3 py-1.5 text-xs font-bold text-slate-800 shadow-md backdrop-blur-xs transition hover:bg-teal-50 hover:text-teal-700"
              >
                <LocateFixed size={14} className="text-teal-700" />
                <span>GPS</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* NÚT BẢN ĐỒ / DANH SÁCH NỔI TRÊN MOBILE */}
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