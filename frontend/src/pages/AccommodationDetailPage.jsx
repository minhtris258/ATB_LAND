import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronDown, ChevronLeft, ChevronRight, Calendar as CalendarIcon, Clock } from 'lucide-react';
import { api, API_BASE_URL, getAuthToken } from '../api';
import { formatVND } from '../lib/utils';
import AmenityIcon from '../components/ui/AmenityIcon';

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

const ALL_HOURS = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`);
const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const MONTH_NAMES = [
  'tháng 01', 'tháng 02', 'tháng 03', 'tháng 04',
  'tháng 05', 'tháng 06', 'tháng 07', 'tháng 08',
  'tháng 09', 'tháng 10', 'tháng 11', 'tháng 12',
];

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

function extractPackages(rooms = [], accPricing = {}) {
  const list = [];
  for (const rt of rooms || []) {
    for (const unit of rt.roomUnits || []) {
      for (const pkg of unit.ratePackages || []) {
        if (pkg.isActive === false) continue;
        const mode = String(pkg.bookingMode || 'OVERNIGHT').toUpperCase();
        const basePrice = Number(pkg.customerPrice ?? pkg.price ?? 0);
        const baseHours = Number(pkg.baseHours || pkg.minHours || 2);
        const extraHourPrice = Number(pkg.customerExtraHourPrice ?? pkg.extraHourPrice ?? 0);

        list.push({
          id: String(pkg._id || pkg.id || `${rt._id}-${unit._id}-${pkg.name}`),
          roomTypeId: String(rt._id || rt.id || ''),
          roomTypeName: rt.name || 'Hạng phòng',
          roomTypeCode: rt.roomType || 'STANDARD',
          area: Number(rt.area || 30),
          maxAdults: Number(rt.maxAdults || 2),
          maxChildren: Number(rt.maxChildren || 0),
          bedType: rt.bedType || '',
          viewType: unit.viewType || rt.viewType || '',
          roomNumber: unit.roomNumber || '',
          floor: unit.floor ?? '',
          roomUnitId: String(unit._id || ''),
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
          includedServices: Array.isArray(pkg.includedServices) ? pkg.includedServices : [],
          isDefault: Boolean(pkg.isDefault),
        });
      }
    }
  }
  return list;
}

function normalizeAccommodation(raw) {
  const accPricing = raw.pricing || {};
  const packages = extractPackages(raw.rooms || [], accPricing);
  const hourlyPackages = packages
    .filter((p) => p.bookingMode === 'HOURLY')
    .sort((a, b) => a.baseHours - b.baseHours);
  const overnightPackages = packages.filter((p) => p.bookingMode === 'OVERNIGHT');
  const dailyPackages = packages.filter((p) => p.bookingMode === 'DAILY');

  const minNightly =
    Number(accPricing.minNightlyPrice || 0) ||
    (overnightPackages.length > 0
      ? Math.min(...overnightPackages.map((p) => p.basePrice).filter((n) => n > 0))
      : dailyPackages.length > 0
        ? Math.min(...dailyPackages.map((p) => p.basePrice).filter((n) => n > 0))
        : 0);

  const firstRoom = (raw.rooms || [])[0];
  const gallery =
    Array.isArray(raw.media) && raw.media.length > 0
      ? raw.media.map((m, idx) => ({
          label: m.caption || `${raw.title} (${idx + 1})`,
          url: m.url,
        }))
      : [
          {
            label: raw.title || 'Không gian lưu trú',
            url: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=900&q=80',
          },
        ];

  const hostObj = typeof raw.hostId === 'object' ? raw.hostId : null;
  const hostDisplayName = hostObj
    ? [hostObj.fullName, hostObj.phone].filter(Boolean).join(' • ')
    : 'Đối tác Host ATB LAND (Xác thực chính chủ)';

  const cat = String(raw.category || 'HOTEL').toUpperCase();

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
    price: minNightly,
    hasHourlyPackage: hourlyPackages.length > 0,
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
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [rentalMode, setRentalMode] = useState('HOURLY');

  const [pickerOpen, setPickerOpen] = useState(false);
  const initialDate = getDateOffset(0);
  const [checkInDate, setCheckInDate] = useState(initialDate);
  const [checkOutDate, setCheckOutDate] = useState(initialDate);
  const [checkInTime, setCheckInTime] = useState('14:00');
  const [checkOutTime, setCheckOutTime] = useState('16:00');
  const [hours, setHours] = useState(2);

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
  const [availableSlots, setAvailableSlots] = useState([
    '12:00', '13:00', '14:00', '15:00', '16:00', '17:00',
    '18:00', '19:00', '20:00', '21:00', '22:00', '23:00',
  ]);
  const [blockedByDaily, setBlockedByDaily] = useState(false);
  const [serverHourlyCombos, setServerHourlyCombos] = useState([]);

  const [savedIds, setSavedIds] = useState([]);
  const [savingFavorite, setSavingFavorite] = useState(false);
  const [toasts, setToasts] = useState([]);

  // Luôn đưa khung nhìn về đầu trang khi mở hoặc chuyển sang cơ sở khác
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
        setPickerOpen(false);
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });

        if (normalized) {
          const pkgs = normalized.packages || [];
          const defaultPkg =
            pkgs.find((p) => p.bookingMode === 'HOURLY') ||
            pkgs.find((p) => p.isDefault) ||
            pkgs[0] ||
            null;
          setSelectedPackageId(defaultPkg?.id || '');
          setRentalMode(defaultPkg?.bookingMode || 'OVERNIGHT');
          const hrs = Number(defaultPkg?.baseHours || 2);
          setHours(hrs);
          setCheckInTime('14:00');
          setCheckOutTime(`${String(Math.min(23, 14 + hrs)).padStart(2, '0')}:00`);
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

  const selectedPackage = useMemo(() => {
    if (!activeItem?.packages?.length) return null;
    return activeItem.packages.find((p) => p.id === selectedPackageId) || activeItem.packages[0];
  }, [activeItem, selectedPackageId]);

  const isMultiDay = useMemo(
    () => Boolean(checkInDate && checkOutDate && checkOutDate > checkInDate),
    [checkInDate, checkOutDate]
  );

  useEffect(() => {
    if (!activeItem) return;
    if (isMultiDay) {
      setRentalMode('DAILY');
      const dailyPkg = (activeItem.dailyPackages || [])[0];
      if (dailyPkg) setSelectedPackageId(dailyPkg.id);
    } else if (rentalMode === 'DAILY') {
      const nextPkg =
        (activeItem.hourlyPackages || [])[0] ||
        (activeItem.overnightPackages || [])[0] ||
        (activeItem.packages || [])[0];
      if (nextPkg) {
        setSelectedPackageId(nextPkg.id);
        setRentalMode(nextPkg.bookingMode || 'OVERNIGHT');
      }
    }
  }, [isMultiDay, activeItem, rentalMode]);

  useEffect(() => {
    if (!activeItem) return;
    let cancelled = false;

    async function fetchAvailability() {
      try {
        const params = new URLSearchParams({
          accommodationId: activeItem.id,
          ...(selectedPackage?.roomUnitId ? { roomUnitId: selectedPackage.roomUnitId } : {}),
          date: checkInDate,
          ...(isMultiDay ? { checkOutDate } : {}),
          hours: String(hours || 2),
        });
        const res = await fetch(`${API_BASE_URL}/bookings/hourly-availability?${params.toString()}`);
        const json = await res.json().catch(() => null);
        if (cancelled || !json?.success || !json?.data) return;

        const isDaily = Boolean(json.data.blockedByDaily);
        const slots = Array.isArray(json.data.availableSlots) ? json.data.availableSlots : [];
        const hCombos = Array.isArray(json.data.hourlyCombos) ? json.data.hourlyCombos : [];

        setBlockedByDaily(isDaily);
        setAvailableSlots(slots);
        setServerHourlyCombos(hCombos);

        if (!isDaily && !isMultiDay && slots.length > 0 && !slots.includes(checkInTime)) {
          const nextIn = slots.includes('14:00') ? '14:00' : slots[0];
          setCheckInTime(nextIn);
          const endH = Math.min(23, Number(nextIn.split(':')[0]) + Number(hours || 2));
          setCheckOutTime(`${String(endH).padStart(2, '0')}:00`);
        }
      } catch {
        // Giữ trạng thái hiện tại
      }
    }

    fetchAvailability();
    return () => {
      cancelled = true;
    };
  }, [activeItem?.id, selectedPackage?.roomUnitId, checkInDate, checkOutDate, isMultiDay, hours]);

  const hourlyComboOptions = useMemo(() => {
    if (!activeItem) return [];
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
            basePrice: Number(p.basePrice || 0),
            extraHourPrice: Number(p.extraHourPrice || 0),
          }));
    return list.sort((a, b) => a.baseHours - b.baseHours);
  }, [activeItem, serverHourlyCombos]);

  const matchedHourlyCombo = useMemo(() => {
    if (!hourlyComboOptions.length) return null;
    return (
      hourlyComboOptions.find((c) => c.id === selectedPackage?.id) ||
      hourlyComboOptions.find((c) => c.baseHours === Number(hours)) ||
      hourlyComboOptions[0]
    );
  }, [hourlyComboOptions, selectedPackage?.id, hours]);

  function handleSelectCheckInHour(slot) {
    if (blockedByDaily || isMultiDay || !availableSlots.includes(slot)) return;
    setCheckInTime(slot);
    const startH = Number(slot.split(':')[0]);
    const comboHrs = Number(matchedHourlyCombo?.baseHours || hours || 2);
    const endH = Math.min(23, startH + comboHrs);
    setCheckOutTime(`${String(endH).padStart(2, '0')}:00`);
    setHours(Math.max(comboHrs, endH - startH));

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
    if (outH <= inH) return;
    setCheckOutTime(slot);
    setHours(outH - inH);
    setRentalMode('HOURLY');
  }

  function handleSelectComboQuick(combo) {
    setSelectedPackageId(combo.id);
    setRentalMode('HOURLY');
    setHours(combo.baseHours);
    const inH = Number((checkInTime || '14:00').split(':')[0]);
    const outH = Math.min(23, inH + combo.baseHours);
    setCheckOutTime(`${String(outH).padStart(2, '0')}:00`);
  }

  function handleSelectOvernightQuick() {
    const nightPkg = (activeItem?.overnightPackages || [])[0];
    if (nightPkg) setSelectedPackageId(nightPkg.id);
    setRentalMode('OVERNIGHT');
    setCheckInTime(nightPkg?.overnightStartTime || activeItem?.overnightCheckInTime || '19:00');
    setCheckOutTime(nightPkg?.overnightEndTime || activeItem?.overnightCheckOutTime || '12:00');
  }

  function handleSelectCalendarDate(dateStr) {
    if (!dateStr) return;
    if (!checkInDate || (checkOutDate && checkOutDate > checkInDate)) {
      setCheckInDate(dateStr);
      setCheckOutDate(dateStr);
      return;
    }
    if (dateStr < checkInDate) {
      setCheckInDate(dateStr);
      setCheckOutDate(dateStr);
    } else {
      setCheckOutDate(dateStr);
    }
  }

  function shiftMonths(delta) {
    const total = leftYear * 12 + leftMonth + delta;
    setLeftYear(Math.floor(total / 12));
    setLeftMonth(((total % 12) + 12) % 12);
  }

  const estimateInfo = useMemo(() => {
    if (!activeItem) return { label: '', totalText: '', modeLabel: '' };

    if (isMultiDay || rentalMode === 'DAILY') {
      const days = Math.max(
        1,
        Math.round((parseLocalDate(checkOutDate) - parseLocalDate(checkInDate)) / (1000 * 60 * 60 * 24))
      );
      const dailyPkg =
        (selectedPackage?.bookingMode === 'DAILY' ? selectedPackage : null) ||
        (activeItem.dailyPackages || [])[0] ||
        selectedPackage;
      const dayRate = Number(dailyPkg?.basePrice || activeItem.price || 0);
      return {
        modeLabel: `${dailyPkg?.name || 'Combo ngày'} (${days} ngày)`,
        label: `${dailyPkg?.name || 'Combo ngày'} (${formatVND(dayRate)} × ${days} ngày):`,
        totalText: formatVND(dayRate * days),
      };
    }

    if (rentalMode === 'OVERNIGHT') {
      const nightPkg =
        (selectedPackage?.bookingMode === 'OVERNIGHT' ? selectedPackage : null) ||
        (activeItem.overnightPackages || [])[0] ||
        selectedPackage;
      const nightRate = Number(nightPkg?.basePrice || activeItem.price || 0);
      const sT = nightPkg?.overnightStartTime || activeItem.overnightCheckInTime || '19:00';
      const eT = nightPkg?.overnightEndTime || activeItem.overnightCheckOutTime || '12:00';
      return {
        modeLabel: `${nightPkg?.name || 'Combo qua đêm'} (${sT} → ${eT})`,
        label: `Combo qua đêm (${sT} → ${eT} hôm sau):`,
        totalText: formatVND(nightRate),
      };
    }

    const combo = matchedHourlyCombo || {
      name: `Combo ${hours} giờ`,
      baseHours: 2,
      basePrice: Number(selectedPackage?.basePrice || activeItem.price || 0),
      extraHourPrice: Number(selectedPackage?.extraHourPrice || 0),
    };
    const safeHrs = Math.max(1, Number(hours || combo.baseHours || 2));
    const extraHrs = Math.max(0, safeHrs - combo.baseHours);
    const total = combo.basePrice + extraHrs * combo.extraHourPrice;

    return {
      modeLabel: `${combo.name} (${safeHrs}h)`,
      label:
        extraHrs > 0
          ? `${combo.name} (${formatVND(combo.basePrice)}) + ${extraHrs}h thêm:`
          : `${combo.name} (${safeHrs} giờ):`,
      totalText: formatVND(total),
    };
  }, [
    activeItem,
    isMultiDay,
    rentalMode,
    checkInDate,
    checkOutDate,
    selectedPackage,
    matchedHourlyCombo,
    hours,
  ]);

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

  async function handleBookingSubmit(e) {
    e.preventDefault();
    if (!activeItem) return;
    const token = getAuthToken();
    if (!token) {
      showToast('Vui lòng đăng nhập tài khoản để đặt phòng', true);
      navigate('/login');
      return;
    }

    setSubmittingBooking(true);
    try {
      let payload;
      if (isMultiDay || rentalMode === 'DAILY') {
        const dailyPkg =
          (selectedPackage?.bookingMode === 'DAILY' ? selectedPackage : null) ||
          (activeItem.dailyPackages || [])[0] ||
          selectedPackage;
        payload = {
          bookingType: 'STAY',
          stayBookingMode: 'DAILY',
          accommodationId: activeItem.id,
          roomId: dailyPkg?.roomTypeId || selectedPackage?.roomTypeId,
          roomUnitId: dailyPkg?.roomUnitId || selectedPackage?.roomUnitId,
          ratePackageId: dailyPkg?.id,
          overnightOrDailyBooking: {
            stayMode: 'DAILY',
            checkInDate,
            checkOutDate,
            roomQuantity: 1,
          },
        };
      } else if (rentalMode === 'OVERNIGHT') {
        const nightPkg =
          (selectedPackage?.bookingMode === 'OVERNIGHT' ? selectedPackage : null) ||
          (activeItem.overnightPackages || [])[0] ||
          selectedPackage;
        const nextDay = parseLocalDate(checkInDate);
        nextDay.setDate(nextDay.getDate() + 1);
        payload = {
          bookingType: 'STAY',
          stayBookingMode: 'OVERNIGHT',
          accommodationId: activeItem.id,
          roomId: nightPkg?.roomTypeId || selectedPackage?.roomTypeId,
          roomUnitId: nightPkg?.roomUnitId || selectedPackage?.roomUnitId,
          ratePackageId: nightPkg?.id,
          overnightOrDailyBooking: {
            stayMode: 'OVERNIGHT',
            checkInDate,
            checkOutDate: toDateStr(nextDay),
            roomQuantity: 1,
          },
        };
      } else {
        if (blockedByDaily || availableSlots.length === 0) {
          showToast('Ngày này không thể đặt theo giờ.', true);
          setSubmittingBooking(false);
          return;
        }
        payload = {
          bookingType: 'STAY',
          stayBookingMode: 'HOURLY',
          accommodationId: activeItem.id,
          roomId: selectedPackage?.roomTypeId,
          roomUnitId: selectedPackage?.roomUnitId,
          ratePackageId: matchedHourlyCombo?.id || selectedPackage?.id,
          hourlyBooking: {
            bookingDate: checkInDate,
            checkInTime,
            checkOutTime,
            durationHours: Number(hours),
            roomQuantity: 1,
          },
        };
      }

      const res = await api.bookings.create(payload);
      const code = res?.data?.bookingCode || res?.data?._id || 'ATB-OK';
      setPickerOpen(false);
      showToast(`Đã xác nhận ${code} (${estimateInfo.modeLabel}) • Không thu cọc trước!`);
    } catch (err) {
      showToast(err.message || 'Không thể gửi yêu cầu đặt phòng.', true);
    } finally {
      setSubmittingBooking(false);
    }
  }

  const gallery = activeItem?.gallery || [];
  const safePhotoIndex = Math.max(0, Math.min(photoIndex, Math.max(0, gallery.length - 1)));
  const currentPhoto = gallery[safePhotoIndex] || gallery[0];
  const leftCells = useMemo(() => buildMonthGrid(leftYear, leftMonth), [leftYear, leftMonth]);
  const rightCells = useMemo(
    () => buildMonthGrid(rightMonthInfo.year, rightMonthInfo.month),
    [rightMonthInfo.year, rightMonthInfo.month]
  );

  const visibleOtherStays = useMemo(
    () => otherStays.filter((x) => x.id !== activeItem?.id).slice(0, 6),
    [otherStays, activeItem?.id]
  );

  const summaryHeaderText = isMultiDay
    ? `${formatShortViDate(checkInDate)} → ${formatShortViDate(checkOutDate)}`
    : `${formatShortViDate(checkInDate)} ${checkInTime} - ${checkOutTime}`;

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
            const isStart = cell.dateStr === checkInDate;
            const isEnd = cell.dateStr === checkOutDate;
            const inRange =
              checkInDate && checkOutDate && cell.dateStr > checkInDate && cell.dateStr < checkOutDate;
            return (
              <button
                key={cell.dateStr}
                type="button"
                onClick={() => handleSelectCalendarDate(cell.dateStr)}
                className={`mx-auto flex h-9 w-9 items-center justify-center rounded-full text-sm transition ${
                  isStart || isEnd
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

      <section className="mx-auto max-w-7xl px-4 pb-12 pt-8 sm:px-6 sm:pt-10 lg:px-8">
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-lg">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4 sm:px-7 lg:flex-row lg:items-center">
            <div>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="text-xs font-bold text-teal-700 hover:underline"
              >
                ← Quay lại trang chủ
              </button>
              <h1 className="mt-0.5 text-xl font-extrabold text-slate-900 sm:text-2xl">
                {loading ? 'Đang tải chi tiết cơ sở...' : activeItem?.title || 'Không tìm thấy cơ sở'}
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
                {/* Gallery */}
                <div className="space-y-3">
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

                {/* Badge */}
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-4">
                  <span className="rounded-full bg-teal-100 px-3 py-1 text-xs font-bold text-teal-800">
                    {activeItem.categoryLabel} • {activeItem.starRating}★
                  </span>
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                    ✓ Xác thực chính chủ
                  </span>
                  {activeItem.hasHourlyPackage && (
                    <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                      ⏱ Có combo theo giờ
                    </span>
                  )}
                </div>

                {/* Mô tả */}
                <div>
                  <h2 className="mb-1 text-base font-extrabold text-slate-900">
                    Mô tả không gian &amp; vị trí
                  </h2>
                  <p className="mb-2 text-xs font-semibold text-teal-700 sm:text-sm">
                    Địa chỉ: {activeItem.address}
                  </p>
                  <p className="text-sm leading-relaxed text-slate-600">{activeItem.description}</p>
                </div>

                {/* Danh sách combo */}
                {activeItem.packages?.length > 0 && (
                  <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-extrabold text-slate-900">
                        Combo giờ, qua đêm &amp; theo ngày ({activeItem.packages.length} gói)
                      </div>
                      <span className="text-xs text-slate-500">
                        Qua đêm {activeItem.overnightCheckInTime} → {activeItem.overnightCheckOutTime}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {activeItem.packages.map((pkg) => {
                        const isSelected = selectedPackage?.id === pkg.id;
                        return (
                          <button
                            key={pkg.id}
                            type="button"
                            onClick={() => {
                              setSelectedPackageId(pkg.id);
                              setRentalMode(pkg.bookingMode);
                              if (pkg.bookingMode === 'HOURLY') setHours(pkg.baseHours);
                            }}
                            className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition ${
                              isSelected
                                ? 'border-teal-700 bg-white ring-2 ring-teal-600/30'
                                : 'border-slate-200 bg-white/90 hover:border-teal-500'
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-extrabold text-teal-700">
                                  {pkg.roomTypeName}
                                  {pkg.roomNumber ? ` • P.${pkg.roomNumber}` : ''}
                                </span>
                                <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                                  {BOOKING_MODE_LABELS[pkg.bookingMode] || pkg.bookingMode}
                                </span>
                              </div>
                              <div className="mt-1 text-sm font-bold text-slate-900">{pkg.name}</div>
                              {pkg.includedServices?.length > 0 && (
                                <div className="mt-1 text-[11px] text-slate-500">
                                  {pkg.includedServices.join(' • ')}
                                </div>
                              )}
                            </div>
                            <div className="mt-2 flex items-baseline justify-between border-t border-slate-100 pt-2">
                              <span className="text-sm font-extrabold text-teal-700">
                                {formatVND(pkg.basePrice)}
                                {pkg.bookingMode === 'HOURLY'
                                  ? ` / ${pkg.baseHours}h`
                                  : pkg.bookingMode === 'DAILY'
                                    ? ' / ngày'
                                    : ' / đêm'}
                              </span>
                              {pkg.bookingMode === 'HOURLY' && pkg.extraHourPrice > 0 && (
                                <span className="text-[11px] font-semibold text-amber-700">
                                  +{formatVND(pkg.extraHourPrice)}/h thêm
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Tiện ích Lucide */}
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
              </div>

              {/* Cột phải: Box đặt phòng */}
              <div className="lg:col-span-4">
                <div className="relative space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="flex items-baseline justify-between gap-2 border-b border-slate-200 pb-3">
                    <div>
                      <div className="text-2xl font-extrabold text-teal-700">
                        {estimateInfo.totalText}
                      </div>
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
                                disabled={blockedByDaily || isMultiDay}
                                onClick={() => handleSelectComboQuick(combo)}
                                className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition disabled:opacity-40 ${
                                  !isMultiDay &&
                                  rentalMode === 'HOURLY' &&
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
                              disabled={isMultiDay}
                              onClick={handleSelectOvernightQuick}
                              className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition disabled:opacity-40 ${
                                !isMultiDay && rentalMode === 'OVERNIGHT'
                                  ? 'border-slate-900 bg-slate-900 text-white'
                                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              Qua đêm ({activeItem.overnightCheckInTime}→{activeItem.overnightCheckOutTime})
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
                          {renderMonthCalendar(
                            rightMonthInfo.year,
                            rightMonthInfo.month,
                            rightCells
                          )}
                        </div>

                        {isMultiDay ? (
                          <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-xs font-semibold text-teal-900">
                            Đã chọn 2 ngày khác nhau ({formatShortViDate(checkInDate)} →{' '}
                            {formatShortViDate(checkOutDate)}) → Tự động ghép <b>Combo theo ngày (DAILY)</b>.
                          </div>
                        ) : (
                          <>
                            <div className="space-y-2 border-t border-slate-100 pt-3">
                              <span className="block text-xs font-bold text-slate-900">Giờ đến</span>
                              <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
                                {ALL_HOURS.map((slot) => {
                                  const ok = !blockedByDaily && availableSlots.includes(slot);
                                  const active = slot === checkInTime && ok;
                                  return (
                                    <button
                                      key={`in-${slot}`}
                                      type="button"
                                      disabled={!ok}
                                      onClick={() => handleSelectCheckInHour(slot)}
                                      className={`rounded-lg border py-1.5 text-xs font-medium transition ${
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

                            <div className="space-y-2">
                              <span className="block text-xs font-bold text-slate-900">Giờ đi</span>
                              <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
                                {ALL_HOURS.map((slot) => {
                                  const inH = Number(checkInTime.split(':')[0]);
                                  const slotH = Number(slot.split(':')[0]);
                                  const ok =
                                    !blockedByDaily &&
                                    (rentalMode === 'OVERNIGHT' || slotH > inH);
                                  const active = slot === checkOutTime && ok;
                                  return (
                                    <button
                                      key={`out-${slot}`}
                                      type="button"
                                      disabled={!ok}
                                      onClick={() => handleSelectCheckOutHour(slot)}
                                      className={`rounded-lg border py-1.5 text-xs font-medium transition ${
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
                          </>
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
                          <Clock size={12} /> Khung giờ
                        </div>
                        <div className="mt-0.5 font-bold text-slate-800">
                          {isMultiDay
                            ? formatShortViDate(checkOutDate)
                            : `${checkInTime} - ${checkOutTime}`}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-600">{estimateInfo.label}</span>
                        <strong className="text-base text-teal-700">{estimateInfo.totalText}</strong>
                      </div>
                      <div className="mt-0.5 text-[11px] font-semibold text-emerald-700">
                        Không thu cọc trước • Thanh toán trực tiếp tại chỗ
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submittingBooking}
                      className="w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-extrabold text-white shadow-md transition hover:bg-teal-800 disabled:opacity-60"
                    >
                      {submittingBooking ? 'Đang gửi xác nhận...' : 'Xác nhận đặt ngay'}
                    </button>
                  </form>

                  <div className="border-t border-slate-200 pt-2 text-xs text-slate-500">
                    Đơn vị quản lý: <strong className="text-emerald-700">{activeItem?.hostName}</strong>
                  </div>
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
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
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
                  <div className="text-sm font-extrabold text-teal-700">
                    {stay.price > 0 ? `Từ ${formatVND(stay.price)}/đêm` : 'Xem các gói phòng'}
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