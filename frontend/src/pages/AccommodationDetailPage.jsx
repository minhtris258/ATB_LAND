import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Clock,
  Users,
  Maximize2,
  BedDouble,
  Eye,
  CheckCircle2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { api, API_BASE_URL, getAuthToken } from '../api';
import { formatVND } from '../lib/utils';
import AmenityIcon from '../components/ui/AmenityIcon';
import LocationMapCard from '../components/map/LocationMapCard';

const CATEGORY_LABELS = {
  HOMESTAY: 'Homestay',
  HOTEL: 'Khách sạn',
  RESORT: 'Resort',
};

const BOOKING_MODE_LABELS = {
  HOURLY: 'Theo giờ',
  OVERNIGHT: 'Qua đêm',
  DAILY: 'Theo ngày',
};

const ROOM_TYPE_CODE_LABELS = {
  STANDARD: 'Tiêu chuẩn (Standard)',
  SUPERIOR: 'Cao cấp (Superior)',
  DELUXE: 'Sang trọng (Deluxe)',
  EXECUTIVE: 'Hạng Executive',
  SUITE: 'Phòng Suite',
  FAMILY: 'Phòng Gia đình',
  STUDIO: 'Căn hộ Studio',
  BUNGALOW: 'Bungalow',
  VILLA: 'Biệt thự / Villa',
};

const ALL_HOURS = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`);
const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const MONTH_NAMES = [
  'tháng 01', 'tháng 02', 'tháng 03', 'tháng 04',
  'tháng 05', 'tháng 06', 'tháng 07', 'tháng 08',
  'tháng 09', 'tháng 10', 'tháng 11', 'tháng 12',
];

function decodeUserFromToken(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => `%${`00${c.charCodeAt(0).toString(16)}`.slice(-2)}`)
        .join('')
    );
    const decoded = JSON.parse(jsonPayload);
    return decoded?.user || decoded?.data || decoded || null;
  } catch {
    return null;
  }
}

function readStoredUserFromLocal() {
  try {
    const rawUser = localStorage.getItem('user');
    if (!rawUser) return null;
    const parsed = JSON.parse(rawUser);
    return parsed?.user || parsed?.data || parsed || null;
  } catch {
    return null;
  }
}

function resolveCurrentGuestInfo(meRes = null, token = '') {
  const storedUser = readStoredUserFromLocal();
  const apiUser = meRes?.data?.user || meRes?.data || meRes?.user || null;
  const tokenUser = decodeUserFromToken(token || getAuthToken());

  const fullName = String(
    storedUser?.fullName ||
      storedUser?.name ||
      apiUser?.fullName ||
      apiUser?.name ||
      tokenUser?.fullName ||
      tokenUser?.name ||
      ''
  ).trim();

  const phone = String(
    storedUser?.phone ||
      storedUser?.phoneNumber ||
      apiUser?.phone ||
      apiUser?.phoneNumber ||
      tokenUser?.phone ||
      tokenUser?.phoneNumber ||
      ''
  ).trim();

  const email = String(storedUser?.email || apiUser?.email || tokenUser?.email || '').trim();

  return { fullName, phone, email };
}

function resolveAmenityIconName(name = '', explicitIcon = '') {
  if (explicitIcon) return explicitIcon;
  const q = String(name).toLowerCase();
  if (q.includes('wifi') || q.includes('internet') || q.includes('mạng')) return 'Wifi';
  if (q.includes('điều hòa') || q.includes('máy lạnh') || q.includes('quạt')) return 'Wind';
  if (q.includes('bể bơi') || q.includes('hồ bơi')) return 'Waves';
  if (q.includes('đỗ xe') || q.includes('gửi xe') || q.includes('bãi xe') || q.includes('ô tô'))
    return 'Car';
  if (q.includes('xe đạp') || q.includes('xe máy')) return 'Bike';
  if (q.includes('ăn sáng') || q.includes('buffet') || q.includes('nhà hàng')) return 'Utensils';
  if (q.includes('ban công') || q.includes('sân thượng') || q.includes('view')) return 'Sun';
  if (q.includes('bàn làm việc') || q.includes('laptop')) return 'Laptop';
  if (q.includes('máy giặt') || q.includes('giặt')) return 'WashingMachine';
  if (q.includes('bếp') || q.includes('nấu ăn')) return 'ChefHat';
  if (q.includes('bảo vệ') || q.includes('an ninh')) return 'ShieldCheck';
  if (q.includes('khóa') || q.includes('vân tay')) return 'Lock';
  if (q.includes('thú cưng')) return 'PawPrint';
  if (q.includes('cà phê') || q.includes('trà')) return 'Coffee';
  if (q.includes('hành lý')) return 'Luggage';
  if (q.includes('giường')) return 'BedDouble';
  if (q.includes('biển')) return 'Umbrella';
  return 'CheckCircle2';
}

function normalizeAmenities(amenityIds = [], rooms = []) {
  const rawList = [
    ...(amenityIds || []),
    ...(rooms || []).flatMap((rt) => rt.amenityIds || []),
  ];

  const mapped = rawList
    .map((am) => {
      if (typeof am === 'object' && am !== null) {
        return {
          id: String(am._id || am.name),
          name: am.name || '',
          icon: resolveAmenityIconName(am.name, am.icon),
        };
      }
      if (typeof am === 'string' && am.trim()) {
        return {
          id: am,
          name: am,
          icon: resolveAmenityIconName(am),
        };
      }
      return null;
    })
    .filter((item) => item && item.name);

  return Array.from(new Map(mapped.map((a) => [a.name, a])).values());
}

function toDateStr(dateObj) {
  const yyyy = dateObj.getFullYear();
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const dd = String(dateObj.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function parseLocalDate(dateStr) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  return new Date(y || 1970, (m || 1) - 1, d || 1);
}

function addDaysToDateStr(dateStr, daysToAdd = 1) {
  const base = parseLocalDate(dateStr);
  base.setDate(base.getDate() + Number(daysToAdd || 1));
  return toDateStr(base);
}

function getDateOffset(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toDateStr(d);
}

function formatShortViDate(dateStr) {
  if (!dateStr) return '';
  const parts = String(dateStr).split('-');
  if (parts.length !== 3) return dateStr;
  return `${Number(parts[2])} thg ${Number(parts[1])}`;
}

function getMinCheckInHourForDate(dateStr, now = new Date()) {
  const todayStr = toDateStr(now);
  if (!dateStr || dateStr < todayStr) return 24;
  if (dateStr > todayStr) return 0;
  return Math.min(23, now.getHours() + 1);
}

function getDefaultCheckInTimeForDate(dateStr, slots = ALL_HOURS, now = new Date()) {
  const minHour = getMinCheckInHourForDate(dateStr, now);
  if (minHour >= 24) return '';

  const validSlots = (slots || []).filter((slot) => {
    const h = Number(String(slot).split(':')[0]);
    return !Number.isNaN(h) && h >= minHour;
  });

  if (validSlots.length === 0) return '';
  return validSlots[0];
}

function buildMonthGrid(year, monthIndex) {
  const firstDay = new Date(year, monthIndex, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells = [];

  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const dt = new Date(year, monthIndex, d);
    cells.push({
      day: d,
      dateStr: toDateStr(dt),
      isWeekend: dt.getDay() === 0 || dt.getDay() === 6,
    });
  }
  return cells;
}

function resolveHourlyComboByHours(combos = [], targetHours = 2, currentCombo = null) {
  if (!Array.isArray(combos) || combos.length === 0) return null;
  const sorted = [...combos].sort((a, b) => Number(a.baseHours) - Number(b.baseHours));
  const hrs = Math.max(1, Number(targetHours || 2));

  const exact = sorted.find((c) => Number(c.baseHours) === hrs);
  if (exact) return exact;

  const higherOrEqual = sorted.find((c) => Number(c.baseHours) >= hrs);
  if (higherOrEqual) return higherOrEqual;

  if (currentCombo && hrs > Number(currentCombo.baseHours)) {
    return sorted[sorted.length - 1];
  }

  return sorted[sorted.length - 1];
}

function buildRoomGroups(rooms = [], accPricing = {}) {
  return (rooms || []).map((rt, rtIdx) => {
    const roomTypeId = String(rt._id || rt.id || `room-type-${rtIdx}`);
    const roomTypeName = rt.name || `Hạng phòng ${rtIdx + 1}`;
    const roomTypeCode = String(rt.roomType || 'STANDARD').toUpperCase();
    const roomAmenities = normalizeAmenities(rt.amenityIds || [], []);
    const packages = [];
    const units = [];

    for (const unit of rt.roomUnits || []) {
      const unitId = String(unit._id || unit.id || `${roomTypeId}-unit-${units.length}`);
      units.push({
        id: unitId,
        roomNumber: unit.roomNumber || '',
        floor: unit.floor ?? '',
        viewType: unit.viewType || rt.viewType || '',
        status: unit.status || 'AVAILABLE',
      });

      for (const pkg of unit.ratePackages || []) {
        if (pkg.isActive === false) continue;
        const mode = String(pkg.bookingMode || 'OVERNIGHT').toUpperCase();
        const basePrice = Number(pkg.customerPrice ?? pkg.price ?? 0);
        const originalPrice = Number(pkg.originalCustomerPrice ?? basePrice);
        const discountedPrice = Number(pkg.discountedCustomerPrice ?? basePrice);
        const hasDiscount = Boolean(pkg.hasPackageDiscount) && discountedPrice < originalPrice;
        const extraHourPrice = Number(pkg.customerExtraHourPrice ?? pkg.extraHourPrice ?? 0);
        const baseHours = Number(pkg.baseHours || pkg.minHours || 2);

        packages.push({
          id: String(pkg._id || pkg.id || `${roomTypeId}-${unitId}-${pkg.name}-${packages.length}`),
          roomTypeId,
          roomTypeName,
          roomTypeCode,
          area: Number(rt.area || 30),
          maxAdults: Number(rt.maxAdults || 2),
          maxChildren: Number(rt.maxChildren || 0),
          bedType: rt.bedType || '',
          viewType: unit.viewType || rt.viewType || '',
          roomNumber: unit.roomNumber || '',
          floor: unit.floor ?? '',
          roomUnitId: unitId,
          name: pkg.name || BOOKING_MODE_LABELS[mode] || 'Gói phòng',
          bookingMode: mode,
          baseHours,
          minHours: baseHours,
          extraHourPrice,
          overnightStartTime:
            pkg.overnightStartTime || accPricing.overnightCheckInTime || '19:00',
          overnightEndTime:
            pkg.overnightEndTime || accPricing.overnightCheckOutTime || '12:00',
          minDays: Number(pkg.minDays || 1),
          basePrice,
          originalPrice,
          discountedPrice,
          hasDiscount,
          includedServices: Array.isArray(pkg.includedServices) ? pkg.includedServices : [],
          isDefault: Boolean(pkg.isDefault),
        });
      }
    }

    const hourlyPackages = packages
      .filter((p) => p.bookingMode === 'HOURLY')
      .sort((a, b) => a.baseHours - b.baseHours);
    const overnightPackages = packages.filter((p) => p.bookingMode === 'OVERNIGHT');
    const dailyPackages = packages.filter((p) => p.bookingMode === 'DAILY');

    const effectivePrices = packages
      .map((p) => (p.hasDiscount ? p.discountedPrice : p.basePrice))
      .filter((n) => n > 0);
    const minPrice = effectivePrices.length > 0 ? Math.min(...effectivePrices) : 0;

    const roomImages = Array.isArray(rt.images)
      ? rt.images.map((img) => (typeof img === 'string' ? img : img?.url)).filter(Boolean)
      : [];

    return {
      id: roomTypeId,
      name: roomTypeName,
      roomTypeCode,
      roomTypeCodeLabel: ROOM_TYPE_CODE_LABELS[roomTypeCode] || roomTypeCode,
      description: rt.description || '',
      area: Number(rt.area || 30),
      maxAdults: Number(rt.maxAdults || 2),
      maxChildren: Number(rt.maxChildren || 0),
      bedType: rt.bedType || '',
      viewType: rt.viewType || units.find((u) => u.viewType)?.viewType || '',
      amenities: roomAmenities,
      images: roomImages,
      units,
      packages,
      hourlyPackages,
      overnightPackages,
      dailyPackages,
      minPrice,
    };
  });
}

function isVideoMedia(itemOrUrl = '') {
  if (typeof itemOrUrl === 'object' && itemOrUrl !== null) {
    if (itemOrUrl.type === 'video') return true;
    return isVideoMedia(itemOrUrl.url || '');
  }
  const url = String(itemOrUrl || '');
  return /\.(mp4|mov|webm|mkv|avi)(\?|$)/i.test(url) || url.includes('/video/upload/');
}

function normalizeAccommodation(raw) {
  const accPricing = raw.pricing || {};
  const roomGroups = buildRoomGroups(raw.rooms || [], accPricing);
  const packages = roomGroups.flatMap((rg) => rg.packages);

  const hourlyPackages = packages
    .filter((p) => p.bookingMode === 'HOURLY')
    .sort((a, b) => a.baseHours - b.baseHours);
  const overnightPackages = packages.filter((p) => p.bookingMode === 'OVERNIGHT');
  const dailyPackages = packages.filter((p) => p.bookingMode === 'DAILY');

  const minNightly =
    Number(accPricing.minNightlyPrice || raw.minPackagePrice || 0) ||
    (overnightPackages.length > 0
      ? Math.min(
          ...overnightPackages
            .map((p) => (p.hasDiscount ? p.discountedPrice : p.basePrice))
            .filter((n) => n > 0)
        )
      : dailyPackages.length > 0
        ? Math.min(
            ...dailyPackages
              .map((p) => (p.hasDiscount ? p.discountedPrice : p.basePrice))
              .filter((n) => n > 0)
          )
        : 0);

  const firstRoom = (raw.rooms || [])[0];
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
            label: raw.title || 'Không gian lưu trú',
            url: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=900&q=80',
            type: 'image',
          },
        ];

  const hostObj = typeof raw.hostId === 'object' ? raw.hostId : null;
  const hostDisplayName = hostObj
    ? [hostObj.fullName, hostObj.phone].filter(Boolean).join(' • ')
    : 'Đối tác Host ATB LAND (Xác thực chính chủ)';

  const cat = String(raw.category || 'HOTEL').toUpperCase();

  const coords = Array.isArray(raw.location?.coordinates)
    ? raw.location.coordinates
    : Array.isArray(raw.location?.geo?.coordinates)
      ? raw.location.geo.coordinates
      : null;
  const longitude = coords
    ? Number(coords[0])
    : (raw.location?.lng ?? raw.location?.longitude ?? null);
  const latitude = coords
    ? Number(coords[1])
    : (raw.location?.lat ?? raw.location?.latitude ?? null);

  return {
    id: String(raw._id),
    slug: raw.slug || raw._id,
    category: cat,
    categoryLabel: CATEGORY_LABELS[cat] || cat,
    title: raw.title || 'Cơ sở lưu trú',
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
    price: minNightly,
    activePromotions: Array.isArray(raw.activePromotions) ? raw.activePromotions : [],
    hasHourlyPackage: hourlyPackages.length > 0,
    roomGroups,
    hourlyPackages,
    overnightPackages,
    dailyPackages,
    packages,
    overnightCheckInTime: accPricing.overnightCheckInTime || '19:00',
    overnightCheckOutTime: accPricing.overnightCheckOutTime || '12:00',
    area: Number(firstRoom?.area || raw.specs?.area || 30),
    maxGuests: Number((firstRoom?.maxAdults || 2) + (firstRoom?.maxChildren || 0)),
    starRating: Number(raw.specs?.starRating || 4),
    description:
      raw.description || 'Cơ sở lưu trú được cập nhật trực tiếp trên hệ thống ATB LAND.',
    amenities: normalizeAmenities(raw.amenityIds, raw.rooms),
    gallery,
    fallbackImage:
      'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=900&q=80',
  };
}

export default function AccommodationDetailPage() {
  const navigate = useNavigate();
  const { slug } = useParams();

  const [otherStays, setOtherStays] = useState([]);
  const [activeItem, setActiveItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [photoIndex, setPhotoIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxZoomed, setLightboxZoomed] = useState(false);

  const [selectedRoomTypeId, setSelectedRoomTypeId] = useState('');
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [rentalMode, setRentalMode] = useState('HOURLY');

  const [pickerOpen, setPickerOpen] = useState(false);
  const initialDate = getDateOffset(0);
  const initialMinHour = getMinCheckInHourForDate(initialDate);
  const initialCheckIn =
    getDefaultCheckInTimeForDate(initialDate) ||
    (initialMinHour < 24 ? `${String(initialMinHour).padStart(2, '0')}:00` : '');
  const [checkInDate, setCheckInDate] = useState(initialDate);
  const [checkOutDate, setCheckOutDate] = useState(initialDate);
  const [checkInTime, setCheckInTime] = useState(initialCheckIn);
  const [checkOutTime, setCheckOutTime] = useState(() => {
    const startH = Number(initialCheckIn.split(':')[0] || 9);
    return `${String(Math.min(23, startH + 2)).padStart(2, '0')}:00`;
  });
  const [hours, setHours] = useState(2);

  const [guestInfo, setGuestInfo] = useState(() => resolveCurrentGuestInfo());

  const baseMonth = useMemo(() => {
    const d = parseLocalDate(initialDate);
    return { year: d.getFullYear(), month: d.getMonth() };
  }, [initialDate]);
  const [leftYear, setLeftYear] = useState(baseMonth.year);
  const [leftMonth, setLeftMonth] = useState(baseMonth.month);

  const rightMonthInfo = useMemo(() => {
    if (leftMonth === 11) return { year: leftYear + 1, month: 0 };
    return { year: leftYear, month: leftMonth + 1 };
  }, [leftYear, leftMonth]);

  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [lastBookingCode, setLastBookingCode] = useState('');
  const [availableSlots, setAvailableSlots] = useState(ALL_HOURS);
  const [blockedByDaily, setBlockedByDaily] = useState(false);
  const [serverHourlyCombos, setServerHourlyCombos] = useState([]);

  const [voucherCode, setVoucherCode] = useState('');
  const [voucherLoading, setVoucherLoading] = useState(false);
  const [voucherError, setVoucherError] = useState('');
  const [voucherApplied, setVoucherApplied] = useState(null);

  const [savedIds, setSavedIds] = useState([]);
  const [savingFavorite, setSavingFavorite] = useState(false);
  const [toasts, setToasts] = useState([]);

  const todayStr = getDateOffset(0);
  const minCheckInHour = useMemo(() => getMinCheckInHourForDate(checkInDate), [checkInDate]);

  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [slug]);

  useEffect(() => {
    setVoucherApplied(null);
    setVoucherError('');
  }, [selectedRoomTypeId, selectedPackageId, rentalMode, checkInDate, checkOutDate, hours]);

  function showToast(message, isError = false) {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, isError }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3500);
  }

  useEffect(() => {
    let cancelled = false;

    async function loadStayDetail() {
      setLoading(true);
      setErrorMsg('');
      try {
        const token = getAuthToken();
        const [accRes, meRes] = await Promise.all([
          api.accommodations.getAll(),
          token && api.auth?.me ? api.auth.me().catch(() => null) : Promise.resolve(null),
        ]);
        if (cancelled) return;

        const rawAccs = accRes.data || [];
        const matched =
          rawAccs.find(
            (x) => String(x.slug) === String(slug) || String(x._id) === String(slug)
          ) || rawAccs[0];

        let detailRaw = matched;
        if (matched?._id) {
          const detailRes = await api.accommodations
            .getById(matched._id)
            .catch(() => ({ data: matched }));
          if (cancelled) return;
          detailRaw = detailRes.data || matched;
        }

        const normalized = detailRaw ? normalizeAccommodation(detailRaw) : null;
        setActiveItem(normalized);
        setOtherStays(rawAccs.map(normalizeAccommodation));
        setPhotoIndex(0);
        setLightboxOpen(false);
        setLightboxZoomed(false);
        setPickerOpen(false);
        setLastBookingCode('');
        setVoucherCode('');
        setVoucherApplied(null);
        setVoucherError('');
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });

        if (normalized) {
          const firstGroup = normalized.roomGroups?.[0] || null;
          const pkgs = firstGroup?.packages?.length ? firstGroup.packages : normalized.packages || [];
          const defaultPkg =
            pkgs.find((p) => p.bookingMode === 'HOURLY') ||
            pkgs.find((p) => p.isDefault) ||
            pkgs[0] ||
            null;
          setSelectedRoomTypeId(firstGroup?.id || defaultPkg?.roomTypeId || '');
          setSelectedPackageId(defaultPkg?.id || '');
          setRentalMode(defaultPkg?.bookingMode || 'OVERNIGHT');
          const hrs = Number(defaultPkg?.baseHours || 2);
          setHours(hrs);

          const startDate = getDateOffset(0);
          const startMinHour = getMinCheckInHourForDate(startDate);
          setCheckInDate(startDate);
          setCheckOutDate(startDate);
          const nextIn =
            getDefaultCheckInTimeForDate(startDate) ||
            (startMinHour < 24 ? `${String(startMinHour).padStart(2, '0')}:00` : '');
          setCheckInTime(nextIn);
          const startH = Number((nextIn || '09:00').split(':')[0]);
          setCheckOutTime(`${String(Math.min(23, startH + hrs)).padStart(2, '0')}:00`);
        }

        const serverSaved =
          meRes?.data?.savedListings || meRes?.user?.savedListings || meRes?.savedListings || [];
        if (Array.isArray(serverSaved)) {
          setSavedIds(
            serverSaved.map((entry) =>
              String(typeof entry === 'object' ? entry._id || entry.listingId : entry)
            )
          );
        }

        const resolvedGuest = resolveCurrentGuestInfo(meRes, token);
        setGuestInfo((prev) => ({
          fullName: resolvedGuest.fullName || prev.fullName,
          phone: resolvedGuest.phone || prev.phone,
          email: resolvedGuest.email || prev.email,
        }));
      } catch (err) {
        if (!cancelled) setErrorMsg(err.message || 'Không thể tải chi tiết cơ sở lưu trú.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadStayDetail();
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

  const activeRoomGroup = useMemo(() => {
    if (!activeItem?.roomGroups?.length) return null;
    return (
      activeItem.roomGroups.find((rg) => rg.id === selectedRoomTypeId) ||
      activeItem.roomGroups[0]
    );
  }, [activeItem, selectedRoomTypeId]);

  const selectedPackage = useMemo(() => {
    const scopePackages = activeRoomGroup?.packages?.length
      ? activeRoomGroup.packages
      : activeItem?.packages || [];
    if (!scopePackages.length) return null;
    return scopePackages.find((p) => p.id === selectedPackageId) || scopePackages[0];
  }, [activeRoomGroup, activeItem, selectedPackageId]);

  const isMultiDay = useMemo(
    () =>
      rentalMode === 'DAILY' ||
      Boolean(checkInDate && checkOutDate && checkOutDate > checkInDate),
    [rentalMode, checkInDate, checkOutDate]
  );

  function handleSelectRoomGroup(roomGroup) {
    if (!roomGroup) return;
    setSelectedRoomTypeId(roomGroup.id);

    const groupPkgs = roomGroup.packages || [];
    const sameModePkg = groupPkgs.find((p) => p.bookingMode === rentalMode);
    const nextPkg =
      sameModePkg ||
      groupPkgs.find((p) => p.bookingMode === 'HOURLY') ||
      groupPkgs.find((p) => p.isDefault) ||
      groupPkgs[0] ||
      null;

    if (nextPkg) {
      setSelectedPackageId(nextPkg.id);
      setRentalMode(nextPkg.bookingMode);
      if (nextPkg.bookingMode === 'DAILY') {
        const minD = Math.max(1, Number(nextPkg.minDays || 1));
        const safeIn = checkInDate || getDateOffset(0);
        if (!checkOutDate || checkOutDate <= safeIn) {
          setCheckOutDate(addDaysToDateStr(safeIn, minD));
        }
      } else if (nextPkg.bookingMode === 'HOURLY') {
        const hrs = Number(nextPkg.baseHours || 2);
        setHours(hrs);
        const minH = getMinCheckInHourForDate(checkInDate);
        const curH = Number((checkInTime || '09:00').split(':')[0]);
        const validInH = Math.max(minH, curH);
        const nextIn = `${String(Math.min(23, validInH)).padStart(2, '0')}:00`;
        setCheckInTime(nextIn);
        setCheckOutTime(`${String(Math.min(23, validInH + hrs)).padStart(2, '0')}:00`);
      } else if (nextPkg.bookingMode === 'OVERNIGHT') {
        setCheckInTime(nextPkg.overnightStartTime || activeItem?.overnightCheckInTime || '19:00');
        setCheckOutTime(nextPkg.overnightEndTime || activeItem?.overnightCheckOutTime || '12:00');
      }
    }
  }

  function handleSelectPackageFromGroup(roomGroup, pkg) {
    setSelectedRoomTypeId(roomGroup.id);
    setSelectedPackageId(pkg.id);
    setRentalMode(pkg.bookingMode);

    if (pkg.bookingMode === 'DAILY') {
      const minD = Math.max(1, Number(pkg.minDays || 1));
      const safeIn = checkInDate || getDateOffset(0);
      setCheckInDate(safeIn);
      setCheckOutDate(addDaysToDateStr(safeIn, minD));
    } else if (pkg.bookingMode === 'HOURLY') {
      if (checkOutDate && checkInDate && checkOutDate > checkInDate) {
        setCheckOutDate(checkInDate);
      }
      const hrs = Number(pkg.baseHours || 2);
      setHours(hrs);
      const minH = getMinCheckInHourForDate(checkInDate);
      const curH = Number((checkInTime || '09:00').split(':')[0]);
      const validInH = Math.max(minH, curH);
      const nextIn = `${String(Math.min(23, validInH)).padStart(2, '0')}:00`;
      setCheckInTime(nextIn);
      setCheckOutTime(`${String(Math.min(23, validInH + hrs)).padStart(2, '0')}:00`);
    } else if (pkg.bookingMode === 'OVERNIGHT') {
      if (checkOutDate && checkInDate && checkOutDate > checkInDate) {
        setCheckOutDate(checkInDate);
      }
      setCheckInTime(pkg.overnightStartTime || activeItem?.overnightCheckInTime || '19:00');
      setCheckOutTime(pkg.overnightEndTime || activeItem?.overnightCheckOutTime || '12:00');
    }
  }

  useEffect(() => {
    if (!activeItem) return;
    let cancelled = false;

    async function fetchAvailability() {
      try {
        const effectiveOut =
          rentalMode === 'DAILY' && (!checkOutDate || checkOutDate <= checkInDate)
            ? addDaysToDateStr(checkInDate, 1)
            : checkOutDate;

        const params = new URLSearchParams({
          accommodationId: activeItem.id,
          ...(selectedPackage?.roomUnitId ? { roomUnitId: selectedPackage.roomUnitId } : {}),
          date: checkInDate,
          ...(effectiveOut && effectiveOut > checkInDate ? { checkOutDate: effectiveOut } : {}),
          hours: String(hours || 2),
        });
        const res = await fetch(`${API_BASE_URL}/bookings/hourly-availability?${params.toString()}`);
        const json = await res.json().catch(() => null);
        if (cancelled || !json?.success || !json?.data) return;

        const isDaily = Boolean(json.data.blockedByDaily);
        const rawSlots = Array.isArray(json.data.availableSlots)
          ? json.data.availableSlots
          : ALL_HOURS;
        const minH = getMinCheckInHourForDate(checkInDate);
        const filteredSlots = rawSlots.filter((slot) => {
          const h = Number(String(slot).split(':')[0]);
          return !Number.isNaN(h) && h >= minH;
        });
        const hCombos = Array.isArray(json.data.hourlyCombos) ? json.data.hourlyCombos : [];

        setBlockedByDaily(isDaily);
        setAvailableSlots(filteredSlots);
        setServerHourlyCombos(hCombos);

        if (!isDaily && !isMultiDay && filteredSlots.length > 0 && !filteredSlots.includes(checkInTime)) {
          const nextIn = getDefaultCheckInTimeForDate(checkInDate, filteredSlots) || filteredSlots[0];
          setCheckInTime(nextIn);
          const endH = Math.min(23, Number(nextIn.split(':')[0]) + Number(hours || 2));
          setCheckOutTime(`${String(endH).padStart(2, '0')}:00`);
        }
      } catch {
        const minH = getMinCheckInHourForDate(checkInDate);
        const fallbackSlots = ALL_HOURS.filter((slot) => Number(slot.split(':')[0]) >= minH);
        setAvailableSlots(fallbackSlots);
        if (!isMultiDay && fallbackSlots.length > 0 && !fallbackSlots.includes(checkInTime)) {
          const nextIn = fallbackSlots[0];
          setCheckInTime(nextIn);
          const endH = Math.min(23, Number(nextIn.split(':')[0]) + Number(hours || 2));
          setCheckOutTime(`${String(endH).padStart(2, '0')}:00`);
        }
      }
    }

    fetchAvailability();
    return () => {
      cancelled = true;
    };
  }, [activeItem?.id, selectedPackage?.roomUnitId, checkInDate, checkOutDate, isMultiDay, rentalMode, hours]);

  const hourlyComboOptions = useMemo(() => {
    if (!activeItem) return [];
    const roomHourly = activeRoomGroup?.hourlyPackages || [];
    if (roomHourly.length > 0) {
      return roomHourly.map((p) => ({
        id: p.id,
        name: p.name,
        baseHours: Number(p.baseHours || 2),
        basePrice: Number(p.hasDiscount ? p.discountedPrice : p.basePrice || 0),
        extraHourPrice: Number(p.extraHourPrice || 0),
      }));
    }

    const list =
      serverHourlyCombos.length > 0
        ? serverHourlyCombos.map((c) => ({
            id: c.packageId,
            name: c.name,
            baseHours: Number(c.baseHours || 2),
            basePrice: Number(c.customerPrice || 0),
            extraHourPrice: Number(c.extraHourPrice || 0),
          }))
        : (activeItem.hourlyPackages || []).map((p) => ({
            id: p.id,
            name: p.name,
            baseHours: Number(p.baseHours || 2),
            basePrice: Number(p.hasDiscount ? p.discountedPrice : p.basePrice || 0),
            extraHourPrice: Number(p.extraHourPrice || 0),
          }));
    return list.sort((a, b) => a.baseHours - b.baseHours);
  }, [activeItem, activeRoomGroup, serverHourlyCombos]);

  const matchedHourlyCombo = useMemo(() => {
    if (!hourlyComboOptions.length) return null;
    const currentPkg = hourlyComboOptions.find((c) => c.id === selectedPackage?.id) || null;
    return resolveHourlyComboByHours(hourlyComboOptions, hours, currentPkg);
  }, [hourlyComboOptions, selectedPackage?.id, hours]);

  function handleSelectCheckInHour(slot) {
    const slotH = Number(slot.split(':')[0]);
    if (blockedByDaily || isMultiDay || slotH < minCheckInHour || !availableSlots.includes(slot)) {
      return;
    }
    setCheckInTime(slot);
    const comboHrs = Number(matchedHourlyCombo?.baseHours || hours || 2);
    const endH = Math.min(23, slotH + comboHrs);
    const actualHrs = Math.max(1, endH - slotH);

    setCheckOutTime(`${String(endH).padStart(2, '0')}:00`);
    setHours(actualHrs);

    const nextCombo = resolveHourlyComboByHours(hourlyComboOptions, actualHrs, matchedHourlyCombo);
    if (nextCombo) setSelectedPackageId(nextCombo.id);

    if (slot === (activeItem?.overnightCheckInTime || '19:00')) {
      setRentalMode('OVERNIGHT');
    } else if (hourlyComboOptions.length > 0) {
      setRentalMode('HOURLY');
    }
  }

  function handleSelectCheckOutHour(slot) {
    if (blockedByDaily || isMultiDay) return;
    const inH = Number(checkInTime.split(':')[0]);
    const outH = Number(slot.split(':')[0]);
    if (outH <= inH || outH <= minCheckInHour) return;

    const nextHours = outH - inH;
    setCheckOutTime(slot);
    setHours(nextHours);
    setRentalMode('HOURLY');

    const nextCombo = resolveHourlyComboByHours(hourlyComboOptions, nextHours, matchedHourlyCombo);
    if (nextCombo) setSelectedPackageId(nextCombo.id);
  }

  function handleSelectComboQuick(combo) {
    setSelectedPackageId(combo.id);
    setRentalMode('HOURLY');
    setCheckOutDate(checkInDate);
    setHours(combo.baseHours);
    const minH = getMinCheckInHourForDate(checkInDate);
    const inH = Math.max(minH, Number((checkInTime || '09:00').split(':')[0]));
    const safeInH = Math.min(23, inH);
    const nextIn = `${String(safeInH).padStart(2, '0')}:00`;
    setCheckInTime(nextIn);
    const outH = Math.min(23, safeInH + combo.baseHours);
    setCheckOutTime(`${String(outH).padStart(2, '0')}:00`);
  }

  function handleSelectOvernightQuick() {
    const scopeOvernight = activeRoomGroup?.overnightPackages?.length
      ? activeRoomGroup.overnightPackages
      : activeItem?.overnightPackages || [];
    const nightPkg = scopeOvernight[0];
    if (nightPkg) setSelectedPackageId(nightPkg.id);
    setRentalMode('OVERNIGHT');
    setCheckOutDate(checkInDate);
    setCheckInTime(nightPkg?.overnightStartTime || activeItem?.overnightCheckInTime || '19:00');
    setCheckOutTime(nightPkg?.overnightEndTime || activeItem?.overnightCheckOutTime || '12:00');
  }

  function handleSelectDailyQuick() {
    const scopeDaily = activeRoomGroup?.dailyPackages?.length
      ? activeRoomGroup.dailyPackages
      : activeItem?.dailyPackages || [];
    const dailyPkg = scopeDaily[0];
    if (dailyPkg) setSelectedPackageId(dailyPkg.id);
    setRentalMode('DAILY');
    const minD = Math.max(1, Number(dailyPkg?.minDays || 1));
    const safeIn = checkInDate || getDateOffset(0);
    setCheckInDate(safeIn);
    if (!checkOutDate || checkOutDate <= safeIn) {
      setCheckOutDate(addDaysToDateStr(safeIn, minD));
    }
  }

  function handleSelectCalendarDate(dateStr) {
    if (!dateStr || dateStr < todayStr) return;
    const startAnchor = checkInDate || getDateOffset(0);

    const applyValidCheckInForDate = (targetDate) => {
      const nextMinH = getMinCheckInHourForDate(targetDate);
      const curH = Number((checkInTime || '09:00').split(':')[0]);
      const validInH = Math.min(23, Math.max(nextMinH, curH));
      const nextIn = `${String(validInH).padStart(2, '0')}:00`;
      setCheckInTime(nextIn);
      setCheckOutTime(`${String(Math.min(23, validInH + Number(hours || 2))).padStart(2, '0')}:00`);
    };

    if (!checkInDate) {
      setCheckInDate(dateStr);
      setCheckOutDate(dateStr);
      applyValidCheckInForDate(dateStr);
      return;
    }

    if (checkOutDate && checkOutDate > checkInDate) {
      if (dateStr > checkInDate) {
        setCheckOutDate(dateStr);
        setRentalMode('DAILY');
      } else {
        setCheckInDate(dateStr);
        setCheckOutDate(dateStr);
        setRentalMode('HOURLY');
        applyValidCheckInForDate(dateStr);
      }
      return;
    }

    if (dateStr < startAnchor) {
      setCheckInDate(dateStr);
      setCheckOutDate(dateStr);
      setRentalMode('HOURLY');
      applyValidCheckInForDate(dateStr);
    } else if (dateStr > startAnchor) {
      setCheckOutDate(dateStr);
      setRentalMode('DAILY');
      const scopeDaily = activeRoomGroup?.dailyPackages?.length
        ? activeRoomGroup.dailyPackages
        : activeItem?.dailyPackages || [];
      if (scopeDaily[0] && selectedPackage?.bookingMode !== 'DAILY') {
        setSelectedPackageId(scopeDaily[0].id);
      }
    } else {
      setCheckOutDate(dateStr);
      applyValidCheckInForDate(dateStr);
    }
  }

  function shiftMonths(delta) {
    const total = leftYear * 12 + leftMonth + delta;
    setLeftYear(Math.floor(total / 12));
    setLeftMonth(((total % 12) + 12) % 12);
  }

  const estimateInfo = useMemo(() => {
    if (!activeItem) {
      return { rawTotal: 0, label: '', totalText: '', originalTotalText: '', modeLabel: '', roomLabel: '' };
    }
    const roomName = activeRoomGroup?.name || selectedPackage?.roomTypeName || '';

    if (rentalMode === 'DAILY' || (checkInDate && checkOutDate && checkOutDate > checkInDate)) {
      const effectiveOut =
        checkOutDate && checkOutDate > checkInDate
          ? checkOutDate
          : addDaysToDateStr(checkInDate, 1);
      const days = Math.max(
        1,
        Math.round((parseLocalDate(effectiveOut) - parseLocalDate(checkInDate)) / (1000 * 60 * 60 * 24))
      );
      const scopeDaily = activeRoomGroup?.dailyPackages?.length
        ? activeRoomGroup.dailyPackages
        : activeItem.dailyPackages || [];
      const dailyPkg =
        (selectedPackage?.bookingMode === 'DAILY' ? selectedPackage : null) ||
        scopeDaily[0] ||
        selectedPackage;
      const dayRate = Number(
        (dailyPkg?.hasDiscount ? dailyPkg.discountedPrice : dailyPkg?.basePrice) ||
          activeRoomGroup?.minPrice ||
          activeItem.price ||
          0
      );
      const rawTotal = dayRate * days;
      const origTotal = Number(dailyPkg?.originalPrice || dayRate) * days;

      return {
        rawTotal,
        roomLabel: roomName,
        modeLabel: `${dailyPkg?.name || 'Theo ngày'} (${days} ngày)`,
        label: `${dailyPkg?.name || 'Theo ngày'} (${formatVND(dayRate)} × ${days} ngày):`,
        totalText: formatVND(rawTotal),
        originalTotalText: origTotal > rawTotal ? formatVND(origTotal) : '',
      };
    }

    if (rentalMode === 'OVERNIGHT') {
      const scopeOvernight = activeRoomGroup?.overnightPackages?.length
        ? activeRoomGroup.overnightPackages
        : activeItem.overnightPackages || [];
      const nightPkg =
        (selectedPackage?.bookingMode === 'OVERNIGHT' ? selectedPackage : null) ||
        scopeOvernight[0] ||
        selectedPackage;
      const nightRate = Number(
        (nightPkg?.hasDiscount ? nightPkg.discountedPrice : nightPkg?.basePrice) ||
          activeRoomGroup?.minPrice ||
          activeItem.price ||
          0
      );
      const origRate = Number(nightPkg?.originalPrice || nightRate);
      const sT = nightPkg?.overnightStartTime || activeItem.overnightCheckInTime || '19:00';
      const eT = nightPkg?.overnightEndTime || activeItem.overnightCheckOutTime || '12:00';
      return {
        rawTotal: nightRate,
        roomLabel: roomName,
        modeLabel: `${nightPkg?.name || 'Qua đêm'} (${sT} → ${eT})`,
        label: `Qua đêm (${sT} → ${eT} hôm sau):`,
        totalText: formatVND(nightRate),
        originalTotalText: origRate > nightRate ? formatVND(origRate) : '',
      };
    }

    const combo = matchedHourlyCombo || {
      name: `Gói ${hours} giờ`,
      baseHours: 2,
      basePrice: Number(
        (selectedPackage?.hasDiscount ? selectedPackage.discountedPrice : selectedPackage?.basePrice) ||
          activeRoomGroup?.minPrice ||
          activeItem.price ||
          0
      ),
      extraHourPrice: Number(selectedPackage?.extraHourPrice || 0),
    };
    const safeHrs = Math.max(1, Number(hours || combo.baseHours || 2));
    const extraHrs = Math.max(0, safeHrs - combo.baseHours);
    const rawTotal = combo.basePrice + extraHrs * combo.extraHourPrice;
    const origPkgPrice = Number(selectedPackage?.originalPrice || combo.basePrice);
    const origTotal = origPkgPrice + extraHrs * combo.extraHourPrice;

    return {
      rawTotal,
      roomLabel: roomName,
      modeLabel: `${combo.name} (${safeHrs}h)`,
      label:
        extraHrs > 0
          ? `${combo.name} (${formatVND(combo.basePrice)}) + ${extraHrs}h thêm:`
          : `${combo.name} (${safeHrs} giờ):`,
      totalText: formatVND(rawTotal),
      originalTotalText: origTotal > rawTotal ? formatVND(origTotal) : '',
    };
  }, [
    activeItem,
    activeRoomGroup,
    rentalMode,
    checkInDate,
    checkOutDate,
    selectedPackage,
    matchedHourlyCombo,
    hours,
  ]);

  const voucherDiscountAmount = Number(voucherApplied?.discountAmount || 0);
  const finalEstimateTotal = Math.max(0, Number(estimateInfo.rawTotal || 0) - voucherDiscountAmount);

  async function handleApplyVoucher() {
    const code = voucherCode.trim().toUpperCase();
    if (!code || !activeItem) {
      setVoucherError('Vui lòng nhập mã voucher.');
      return;
    }

    setVoucherLoading(true);
    setVoucherError('');
    try {
      const targetRoomId = activeRoomGroup?.id || selectedPackage?.roomTypeId || null;
      const res = await api.vouchers.preview({
        code,
        orderValue: Number(estimateInfo.rawTotal || 0),
        accommodationId: activeItem.id,
        roomId: targetRoomId,
        bookingMode: rentalMode,
      });
      setVoucherApplied(res.data || null);
    } catch (err) {
      setVoucherApplied(null);
      setVoucherError(err?.message || 'Mã voucher không hợp lệ.');
    } finally {
      setVoucherLoading(false);
    }
  }

  function handleRemoveVoucher() {
    setVoucherCode('');
    setVoucherApplied(null);
    setVoucherError('');
  }

  async function handleToggleSaved() {
    if (!activeItem) return;
    const token = getAuthToken();
    if (!token) {
      showToast('Vui lòng đăng nhập để lưu cơ sở yêu thích', true);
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
        await api.auth.toggleSavedListing(id, { targetType: 'ACCOMMODATION' });
      }
      showToast(existed ? 'Đã bỏ lưu yêu thích' : 'Đã lưu vào danh sách yêu thích');
    } catch (err) {
      setSavedIds((prev) => (existed ? [...prev, id] : prev.filter((x) => x !== id)));
      showToast(err.message || 'Không thể cập nhật yêu thích', true);
    } finally {
      setSavingFavorite(false);
    }
  }

  const displayCheckOutDate =
    rentalMode === 'DAILY' && (!checkOutDate || checkOutDate <= checkInDate)
      ? addDaysToDateStr(checkInDate, 1)
      : checkOutDate;

  const summaryHeaderText =
    rentalMode === 'DAILY' || (checkInDate && displayCheckOutDate && displayCheckOutDate > checkInDate)
      ? `${formatShortViDate(checkInDate)} → ${formatShortViDate(displayCheckOutDate)}`
      : `${formatShortViDate(checkInDate)} ${checkInTime} - ${checkOutTime}`;

  async function handleBookingSubmit(e) {
    e.preventDefault();
    if (!activeItem) return;
    const token = getAuthToken();
    if (!token) {
      showToast('Vui lòng đăng nhập tài khoản để đặt phòng', true);
      navigate('/login');
      return;
    }

    const latestGuest = resolveCurrentGuestInfo(null, token);
    const cleanName = String(guestInfo.fullName || latestGuest.fullName || '').trim();
    const cleanPhone = String(guestInfo.phone || latestGuest.phone || '').trim();
    const cleanEmail = String(guestInfo.email || latestGuest.email || '').trim();

    if (!cleanName || !cleanPhone) {
      showToast('Tài khoản đăng nhập chưa có họ tên hoặc số điện thoại.', true);
      return;
    }

    const guestPayload = {
      fullName: cleanName,
      phone: cleanPhone,
      ...(cleanEmail ? { email: cleanEmail } : {}),
    };

    setSubmittingBooking(true);
    try {
      const targetRoomId = activeRoomGroup?.id || selectedPackage?.roomTypeId;
      let payload;

      if (rentalMode === 'DAILY' || (checkOutDate && checkOutDate > checkInDate)) {
        const scopeDaily = activeRoomGroup?.dailyPackages?.length
          ? activeRoomGroup.dailyPackages
          : activeItem.dailyPackages || [];
        const dailyPkg =
          (selectedPackage?.bookingMode === 'DAILY' ? selectedPackage : null) ||
          scopeDaily[0] ||
          selectedPackage;
        const effectiveOut =
          checkOutDate && checkOutDate > checkInDate
            ? checkOutDate
            : addDaysToDateStr(checkInDate, Math.max(1, Number(dailyPkg?.minDays || 1)));

        payload = {
          bookingType: 'STAY',
          stayBookingMode: 'DAILY',
          accommodationId: activeItem.id,
          roomId: dailyPkg?.roomTypeId || targetRoomId,
          roomUnitId: dailyPkg?.roomUnitId || selectedPackage?.roomUnitId,
          ratePackageId: dailyPkg?.id,
          guestInfo: guestPayload,
          overnightOrDailyBooking: {
            stayMode: 'DAILY',
            checkInDate,
            checkOutDate: effectiveOut,
            roomQuantity: 1,
          },
        };
      } else if (rentalMode === 'OVERNIGHT') {
        const scopeOvernight = activeRoomGroup?.overnightPackages?.length
          ? activeRoomGroup.overnightPackages
          : activeItem.overnightPackages || [];
        const nightPkg =
          (selectedPackage?.bookingMode === 'OVERNIGHT' ? selectedPackage : null) ||
          scopeOvernight[0] ||
          selectedPackage;
        payload = {
          bookingType: 'STAY',
          stayBookingMode: 'OVERNIGHT',
          accommodationId: activeItem.id,
          roomId: nightPkg?.roomTypeId || targetRoomId,
          roomUnitId: nightPkg?.roomUnitId || selectedPackage?.roomUnitId,
          ratePackageId: nightPkg?.id,
          guestInfo: guestPayload,
          overnightOrDailyBooking: {
            stayMode: 'OVERNIGHT',
            checkInDate,
            checkOutDate: addDaysToDateStr(checkInDate, 1),
            roomQuantity: 1,
          },
        };
      } else {
        const chosenHour = Number((checkInTime || '').split(':')[0]);
        if (
          blockedByDaily ||
          availableSlots.length === 0 ||
          Number.isNaN(chosenHour) ||
          chosenHour < minCheckInHour
        ) {
          showToast(
            'Khung giờ nhận phòng đã qua hoặc không khả dụng. Vui lòng chọn giờ sau hiện tại ít nhất 1 tiếng.',
            true
          );
          setSubmittingBooking(false);
          return;
        }
        payload = {
          bookingType: 'STAY',
          stayBookingMode: 'HOURLY',
          accommodationId: activeItem.id,
          roomId: selectedPackage?.roomTypeId || targetRoomId,
          roomUnitId: selectedPackage?.roomUnitId,
          ratePackageId: matchedHourlyCombo?.id || selectedPackage?.id,
          guestInfo: guestPayload,
          hourlyBooking: {
            bookingDate: checkInDate,
            checkInTime,
            checkOutTime,
            durationHours: Number(hours),
            roomQuantity: 1,
          },
        };
      }

      if (voucherApplied?.code) {
        payload.voucherCode = voucherApplied.code;
      }

      navigate('/booking/confirm', {
        state: {
          bookingDraft: {
            bookingType: 'STAY',
            title: activeItem.title,
            categoryLabel: activeItem.categoryLabel,
            address: activeItem.address,
            coverImage: activeItem.gallery?.[0]?.url || '',
            roomName: estimateInfo.roomLabel,
            modeLabel: estimateInfo.modeLabel,
            scheduleText: summaryHeaderText,
            estimateLabel: estimateInfo.label,
            originalTotalText: estimateInfo.originalTotalText || estimateInfo.totalText,
            totalText: formatVND(finalEstimateTotal),
            voucherApplied,
            guestInfo: guestPayload,
            payload,
          },
        },
      });
    } catch (err) {
      showToast(err.message || 'Không thể gửi yêu cầu đặt phòng.', true);
    } finally {
      setSubmittingBooking(false);
    }
  }

  const leftCells = useMemo(() => buildMonthGrid(leftYear, leftMonth), [leftYear, leftMonth]);
  const rightCells = useMemo(
    () => buildMonthGrid(rightMonthInfo.year, rightMonthInfo.month),
    [rightMonthInfo.year, rightMonthInfo.month]
  );

  const visibleOtherStays = useMemo(
    () => otherStays.filter((x) => x.id !== activeItem?.id).slice(0, 8),
    [otherStays, activeItem?.id]
  );

  function renderMonthCalendar(year, month, cells) {
    return (
      <div className="space-y-2.5">
        <div className="text-center text-sm font-bold text-slate-900">
          {MONTH_NAMES[month]} {year}
        </div>
        <div className="grid grid-cols-7 text-center text-xs font-semibold">
          {WEEKDAYS.map((wd) => (
            <div
              key={wd}
              className={`py-1.5 ${wd === 'T7' || wd === 'CN' ? 'text-rose-500' : 'text-slate-600'}`}
            >
              {wd}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-y-1 text-center text-sm">
          {cells.map((cell, idx) => {
            if (!cell) return <div key={`empty-${idx}`} className="h-9" />;
            const isPastDate = cell.dateStr < todayStr;
            const isStart = cell.dateStr === checkInDate;
            const isEnd = cell.dateStr === displayCheckOutDate;
            const inRange =
              checkInDate &&
              displayCheckOutDate &&
              cell.dateStr > checkInDate &&
              cell.dateStr < displayCheckOutDate;
            return (
              <button
                key={cell.dateStr}
                type="button"
                disabled={isPastDate}
                onClick={() => handleSelectCalendarDate(cell.dateStr)}
                className={`mx-auto flex h-9 w-9 items-center justify-center rounded-full text-sm transition ${
                  isPastDate
                    ? 'cursor-not-allowed text-slate-300'
                    : isStart || isEnd
                      ? 'bg-slate-900 font-bold text-white'
                      : inRange
                        ? 'bg-teal-100 font-semibold text-teal-900'
                        : cell.isWeekend
                          ? 'text-slate-400 hover:bg-slate-100'
                          : 'text-slate-800 hover:bg-slate-100'
                }`}
              >
                {cell.day}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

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
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/20"
              >
                {lightboxZoomed ? <ZoomOut size={15} /> : <ZoomIn size={15} />}
                <span className="hidden sm:inline">{lightboxZoomed ? 'Thu nhỏ' : 'Phóng to'}</span>
              </button>

              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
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
                  <img
                    src={g.url || activeItem?.fallbackImage}
                    alt={g.label || `Ảnh ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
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
                {loading ? 'Đang tải chi tiết cơ sở...' : activeItem?.title || 'Không tìm thấy cơ sở'}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={savingFavorite || !activeItem}
                onClick={handleToggleSaved}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-rose-50 hover:text-rose-600"
              >
                {activeItem && savedIds.includes(activeItem.id) ? '♥ Đã lưu yêu thích' : '♡ Lưu yêu thích'}
              </button>
            </div>
          </div>

          {errorMsg ? (
            <div className="p-8 text-center text-sm font-medium text-rose-600">{errorMsg}</div>
          ) : loading || !activeItem ? (
            <div className="p-12 text-center text-sm text-slate-400">Đang tải dữ liệu...</div>
          ) : (
            <div className="grid grid-cols-1 gap-7 p-5 sm:p-7 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-8">
                <div className="space-y-3">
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
                </div>

                <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-4">
                  <span className="rounded-full bg-teal-100 px-3 py-1 text-xs font-bold text-teal-800">
                    {activeItem.categoryLabel} • {activeItem.starRating}★
                  </span>
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                    ✓ Xác thực chính chủ
                  </span>
                  {activeItem.hasHourlyPackage && (
                    <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                      ⏱ Có gói theo giờ
                    </span>
                  )}
                </div>

                {activeItem.roomGroups?.length > 0 && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-base font-extrabold text-slate-900">
                          Danh sách hạng phòng ({activeItem.roomGroups.length} hạng phòng)
                        </h2>
                        <p className="text-xs text-slate-500">
                          Chọn hạng phòng và hình thức lưu trú (theo giờ, qua đêm, theo ngày) của từng hạng
                        </p>
                      </div>
                      <span className="text-xs font-medium text-slate-500">
                        Qua đêm: {activeItem.overnightCheckInTime} → {activeItem.overnightCheckOutTime}
                      </span>
                    </div>

                    <div className="space-y-4">
                      {activeItem.roomGroups.map((roomGroup) => {
                        const isRoomSelected = activeRoomGroup?.id === roomGroup.id;
                        const roomCover = roomGroup.images?.[0] || activeItem.fallbackImage;

                        return (
                          <div
                            key={roomGroup.id}
                            onClick={() => handleSelectRoomGroup(roomGroup)}
                            className={`cursor-pointer overflow-hidden rounded-2xl border transition ${
                              isRoomSelected
                                ? 'border-teal-700 bg-white shadow-sm ring-2 ring-teal-600/25'
                                : 'border-slate-200 bg-white hover:border-teal-400'
                            }`}
                          >
                            <div className="flex flex-col gap-4 border-b border-slate-100 bg-slate-50/70 p-4 sm:flex-row sm:items-start">
                              <img
                                src={roomCover}
                                alt={roomGroup.name}
                                className="h-28 w-full shrink-0 rounded-xl border border-slate-200 object-cover sm:w-40"
                              />
                              <div className="min-w-0 flex-1 space-y-2">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      <h3 className="text-base font-extrabold text-slate-900">
                                        {roomGroup.name}
                                      </h3>
                                      <span className="rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-bold text-teal-800">
                                        {roomGroup.roomTypeCodeLabel}
                                      </span>
                                    </div>
                                    {roomGroup.description && (
                                      <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                                        {roomGroup.description}
                                      </p>
                                    )}
                                  </div>
                                  <span
                                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                                      isRoomSelected
                                        ? 'bg-teal-700 text-white'
                                        : 'border border-slate-200 bg-white text-slate-700'
                                    }`}
                                  >
                                    {isRoomSelected && <CheckCircle2 size={13} />}
                                    {isRoomSelected ? 'Đang chọn hạng này' : 'Chọn hạng phòng'}
                                  </span>
                                </div>

                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-semibold text-slate-600">
                                  <span className="inline-flex items-center gap-1">
                                    <Maximize2 size={13} className="text-teal-700" />
                                    {roomGroup.area} m²
                                  </span>
                                  <span className="inline-flex items-center gap-1">
                                    <Users size={13} className="text-teal-700" />
                                    Tối đa {roomGroup.maxAdults} người lớn
                                    {roomGroup.maxChildren > 0 ? `, ${roomGroup.maxChildren} trẻ em` : ''}
                                  </span>
                                  {roomGroup.bedType && (
                                    <span className="inline-flex items-center gap-1">
                                      <BedDouble size={13} className="text-teal-700" />
                                      {roomGroup.bedType}
                                    </span>
                                  )}
                                  {roomGroup.viewType && (
                                    <span className="inline-flex items-center gap-1">
                                      <Eye size={13} className="text-teal-700" />
                                      {roomGroup.viewType}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="p-4">
                              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                                {roomGroup.packages.map((pkg) => {
                                  const isPkgSelected =
                                    isRoomSelected && selectedPackage?.id === pkg.id;
                                  const shownPrice = pkg.hasDiscount ? pkg.discountedPrice : pkg.basePrice;
                                  return (
                                    <button
                                      key={pkg.id}
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleSelectPackageFromGroup(roomGroup, pkg);
                                      }}
                                      className={`flex flex-col justify-between rounded-xl border p-3 text-left transition ${
                                        isPkgSelected
                                          ? 'border-teal-700 bg-teal-50/50 ring-1 ring-teal-700'
                                          : 'border-slate-200 bg-white hover:border-teal-500'
                                      }`}
                                    >
                                      <div>
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                                            {BOOKING_MODE_LABELS[pkg.bookingMode] || pkg.bookingMode}
                                          </span>
                                          {pkg.roomNumber && (
                                            <span className="text-[11px] font-semibold text-slate-500">
                                              P.{pkg.roomNumber}
                                            </span>
                                          )}
                                        </div>
                                        <div className="mt-1.5 text-xs font-bold text-slate-900 sm:text-sm">
                                          {pkg.name}
                                        </div>
                                      </div>

                                      <div className="mt-2.5 flex items-baseline justify-between border-t border-slate-100 pt-2">
                                        <div>
                                          <div className="text-sm font-extrabold text-red-700">
                                            {formatVND(shownPrice)}
                                            {pkg.bookingMode === 'HOURLY'
                                              ? ` / ${pkg.baseHours}h`
                                              : pkg.bookingMode === 'DAILY'
                                                ? ' / ngày'
                                                : ' / đêm'}
                                          </div>
                                          {pkg.hasDiscount && (
                                            <div className="text-[11px] text-slate-400 line-through">
                                              {formatVND(pkg.originalPrice)}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {activeItem.amenities?.length > 0 && (
                  <div>
                    <h2 className="mb-2.5 text-base font-extrabold text-slate-900">
                      Tiện ích nổi bật
                    </h2>
                    <div className="flex flex-wrap gap-3">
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

                {/* Mô tả không gian & vị trí */}
                <div>
                  <h2 className="mb-1 text-base font-extrabold text-slate-900">
                    Mô tả không gian &amp; vị trí
                  </h2>
                  <p className="mb-2 text-xs font-semibold text-teal-700 sm:text-sm">
                    Địa chỉ: {activeItem.address}
                  </p>

                  <details className="group mb-4">
                    <summary className="relative cursor-pointer list-none text-sm leading-relaxed text-slate-600 [&::-webkit-details-marker]:hidden">
                      <div className="relative">
                        <div className="line-clamp-3 whitespace-pre-line group-open:line-clamp-none">
                          {String(activeItem.description || '')
                            .replace(/\r\n/g, '\n')
                            .split('\n')
                            .map((line) => line.trim())
                            .filter(Boolean)
                            .join('\n')}
                        </div>

                        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex h-14 items-end justify-center bg-gradient-to-t from-white via-white/85 to-transparent pb-0.5 group-open:hidden">
                          <span className="pointer-events-auto rounded-full border border-dashed border-teal-700 bg-white/95 px-3 py-1 text-xs font-bold text-teal-700 shadow-xs hover:underline">
                            Xem thêm
                          </span>
                        </div>
                      </div>

                      <span className="mt-2 hidden text-xs font-bold text-teal-700 hover:underline group-open:inline-block">
                        Thu gọn
                      </span>
                    </summary>
                  </details>
                </div>
              </div>

              <div className="lg:col-span-4 lg:sticky lg:top-24 lg:self-start">
                <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-5 shadow-xs">
                  {estimateInfo.roomLabel && (
                    <div className="rounded-xl border border-teal-100 bg-teal-50/70 px-3 py-2 text-xs">
                      <span className="text-slate-500">Hạng phòng đang chọn: </span>
                      <strong className="text-teal-800">{estimateInfo.roomLabel}</strong>
                    </div>
                  )}

                  <div className="flex items-baseline justify-between gap-2 border-b border-slate-200 pb-3">
                    <div>
                      <div className="text-2xl font-extrabold text-red-700">
                        {formatVND(finalEstimateTotal)}
                      </div>
                      {(estimateInfo.originalTotalText || voucherDiscountAmount > 0) && (
                        <div className="text-xs font-medium text-slate-400 line-through">
                          {estimateInfo.originalTotalText || estimateInfo.totalText}
                        </div>
                      )}
                      <div className="mt-0.5 text-xs text-slate-500">{estimateInfo.modeLabel}</div>
                    </div>
                    <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                      Không cọc online
                    </span>
                  </div>

                  <form onSubmit={handleBookingSubmit} className="space-y-3">
                    <button
                      type="button"
                      onClick={() => setPickerOpen((o) => !o)}
                      className="flex w-full items-center justify-between rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-left transition hover:border-teal-600"
                    >
                      <div>
                        <div className="text-[11px] font-medium text-slate-500">
                          Ngày giờ nhận / trả phòng
                        </div>
                        <div className="text-sm font-bold text-slate-900">{summaryHeaderText}</div>
                      </div>
                      <ChevronDown
                        size={18}
                        className={`text-slate-600 transition ${pickerOpen ? 'rotate-180' : ''}`}
                      />
                    </button>

                    {pickerOpen && (
                      <div className="z-30 w-full space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl lg:absolute lg:left-auto lg:right-0 lg:w-[660px]">
                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => shiftMonths(-1)}
                            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            <ChevronLeft size={18} />
                          </button>
                          <div className="flex flex-wrap gap-1.5">
                            {hourlyComboOptions.map((combo) => (
                              <button
                                key={combo.id}
                                type="button"
                                disabled={blockedByDaily}
                                onClick={() => handleSelectComboQuick(combo)}
                                className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition disabled:opacity-40 ${
                                  rentalMode === 'HOURLY' &&
                                  !isMultiDay &&
                                  matchedHourlyCombo?.id === combo.id
                                    ? 'border-slate-900 bg-slate-900 text-white'
                                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                {combo.name} ({formatVND(combo.basePrice)})
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={handleSelectOvernightQuick}
                              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
                            >
                              Qua đêm ({activeItem.overnightCheckInTime}→{activeItem.overnightCheckOutTime})
                            </button>
                            <button
                              type="button"
                              onClick={handleSelectDailyQuick}
                              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
                            >
                              Theo ngày
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => shiftMonths(1)}
                            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            <ChevronRight size={18} />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                          {renderMonthCalendar(leftYear, leftMonth, leftCells)}
                          {renderMonthCalendar(rightMonthInfo.year, rightMonthInfo.month, rightCells)}
                        </div>

                        {!isMultiDay && rentalMode !== 'DAILY' && (
                          <div className="space-y-2 border-t border-slate-100 pt-3">
                            <span className="block text-xs font-bold text-slate-900">Giờ đến</span>
                            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
                              {ALL_HOURS.map((slot) => {
                                const slotH = Number(slot.split(':')[0]);
                                const ok =
                                  !blockedByDaily &&
                                  slotH >= minCheckInHour &&
                                  availableSlots.includes(slot);
                                const active = slot === checkInTime && ok;
                                return (
                                  <button
                                    key={`in-${slot}`}
                                    type="button"
                                    disabled={!ok}
                                    onClick={() => handleSelectCheckInHour(slot)}
                                    className={`rounded-lg border py-1.5 text-xs font-medium ${
                                      active
                                        ? 'border-slate-900 bg-slate-900 font-bold text-white'
                                        : ok
                                          ? 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                                          : 'cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300'
                                    }`}
                                  >
                                    {slot}
                                  </button>
                                );
                              })}
                            </div>

                            <span className="block pt-2 text-xs font-bold text-slate-900">Giờ đi</span>
                            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
                              {ALL_HOURS.map((slot) => {
                                const inH = Number(checkInTime.split(':')[0]);
                                const slotH = Number(slot.split(':')[0]);
                                const ok =
                                  !blockedByDaily &&
                                  (rentalMode === 'OVERNIGHT' || (slotH > inH && slotH > minCheckInHour));
                                const active = slot === checkOutTime && ok;
                                return (
                                  <button
                                    key={`out-${slot}`}
                                    type="button"
                                    disabled={!ok}
                                    onClick={() => handleSelectCheckOutHour(slot)}
                                    className={`rounded-lg border py-1.5 text-xs font-medium ${
                                      active
                                        ? 'border-slate-900 bg-slate-900 font-bold text-white'
                                        : ok
                                          ? 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                                          : 'cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300'
                                    }`}
                                  >
                                    {slot}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <div className="flex justify-end border-t border-slate-100 pt-3">
                          <button
                            type="button"
                            onClick={() => setPickerOpen(false)}
                            className="rounded-xl bg-slate-600 px-6 py-2 text-sm font-bold text-white hover:bg-slate-700"
                          >
                            Đóng
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                        <div className="flex items-center gap-1 text-slate-500">
                          <CalendarIcon size={12} /> Ngày nhận
                        </div>
                        <div className="mt-0.5 font-bold text-slate-800">
                          {formatShortViDate(checkInDate)}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                        <div className="flex items-center gap-1 text-slate-500">
                          <Clock size={12} /> Khung giờ / Ngày trả
                        </div>
                        <div className="mt-0.5 font-bold text-slate-800">
                          {rentalMode === 'DAILY' ||
                          (displayCheckOutDate && displayCheckOutDate > checkInDate)
                            ? formatShortViDate(displayCheckOutDate)
                            : `${checkInTime} - ${checkOutTime}`}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-3 text-xs">
                      <div className="flex gap-2">
                        <input
                          value={voucherCode}
                          onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                          placeholder="Nhập mã voucher..."
                          className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs font-bold uppercase outline-none focus:border-teal-600"
                        />
                        {voucherApplied ? (
                          <button
                            type="button"
                            onClick={handleRemoveVoucher}
                            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 font-bold text-rose-700 hover:bg-rose-100"
                          >
                            Gỡ
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={voucherLoading}
                            onClick={handleApplyVoucher}
                            className="rounded-lg bg-slate-900 px-3 py-2 font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                          >
                            {voucherLoading ? '...' : 'Áp dụng'}
                          </button>
                        )}
                      </div>
                      {voucherError && <p className="font-semibold text-rose-600">{voucherError}</p>}
                      {voucherApplied && (
                        <div className="flex items-center justify-between font-semibold text-emerald-700">
                          <span>Mã {voucherApplied.code}</span>
                          <span>-{formatVND(voucherDiscountAmount)}</span>
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-600">{estimateInfo.label}</span>
                        <strong className="text-base text-teal-700">
                          {formatVND(finalEstimateTotal)}
                        </strong>
                      </div>
                      {voucherDiscountAmount > 0 && (
                        <div className="mt-0.5 flex items-center justify-between text-[11px] font-semibold text-emerald-700">
                          <span>Voucher {voucherApplied.code}</span>
                          <span>-{formatVND(voucherDiscountAmount)}</span>
                        </div>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={submittingBooking}
                      className="w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-extrabold text-white shadow-md transition hover:bg-teal-800 disabled:opacity-60"
                    >
                      {submittingBooking ? 'Đang gửi xác nhận...' : 'Xác nhận đặt ngay'}
                    </button>

                    {lastBookingCode && (
                      <button
                        type="button"
                        onClick={() => navigate('/bookings')}
                        className="w-full rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-extrabold text-emerald-800 transition hover:bg-emerald-100"
                      >
                        Xem đơn #{lastBookingCode} tại trang Booking →
                      </button>
                    )}
                  </form>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {visibleOtherStays.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
          <h2 className="mb-4 text-lg font-extrabold text-slate-900">
            Cơ sở lưu trú khác trên hệ thống
          </h2>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
            {visibleOtherStays.map((stay) => (
              <article
                key={stay.id}
                onClick={() => navigate(`/accommodation/${stay.slug || stay.id}`)}
                className="cursor-pointer overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs transition hover:shadow-md"
              >
                <img
                  src={stay.gallery?.[0]?.url || stay.fallbackImage}
                  alt={stay.title}
                  className="aspect-[16/10] w-full object-cover"
                />
                <div className="p-4">
                  <div className="text-sm font-extrabold text-red-700">
                    {stay.price > 0 ? `Từ ${formatVND(stay.price)}/đêm` : 'Xem các hạng phòng'}
                  </div>
                  <h3 className="mt-1 line-clamp-2 text-base font-bold text-slate-900">
                    {stay.title}
                  </h3>
                  <p className="mt-1 line-clamp-1 text-xs text-slate-500">{stay.address}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}