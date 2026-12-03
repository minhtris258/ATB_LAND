import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronDown, ChevronLeft, ChevronRight, Calendar as CalendarIcon, Clock } from 'lucide-react';
import { api, API_BASE_URL, getAuthToken } from '../api';
import { formatVND } from '../lib/utils';
import AmenityIcon from '../components/ui/AmenityIcon';

const CATEGORY_LABELS = {
  ROOM: 'Phòng trọ & Căn hộ',
  BOARDING_ROOM: 'Phòng trọ',
  STUDIO: 'Căn hộ Studio',
  MINI_APARTMENT: 'Căn hộ mini',
  WHOLE_HOUSE: 'Nhà nguyên căn',
  SLEEPBOX: 'Sleepbox',
  HOMESTAY: 'Homestay',
  HOTEL: 'Khách sạn',
  RESORT: 'Resort',
};

const BOOKING_MODE_LABELS = {
  HOURLY: 'Theo giờ',
  OVERNIGHT: 'Qua đêm',
  DAILY: 'Theo ngày',
  NIGHTLY: 'Theo đêm',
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
        return {
          id: am,
          name: am,
          icon: resolveAmenityIconName(am),
        };
      }
      return null;
    })
    .filter((item) => item && item.name);
}

function toDateStr(dateObj) {
  const yyyy = dateObj.getFullYear();
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const dd = String(dateObj.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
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
  const day = Number(parts[2]);
  const month = Number(parts[1]);
  return `${day} thg ${month}`;
}

function buildMonthGrid(year, monthIndex) {
  const firstDay = new Date(year, monthIndex, 1);
  // T2 = 0 ... CN = 6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells = [];

  for (let i = 0; i < startOffset; i++) {
    cells.push(null);
  }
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

function getDetailRoute(item) {
  const identifier = item.slug || item.id;
  return item.entityType === 'RENTAL_ROOM'
    ? `/rental-rooms/${identifier}`
    : `/accommodation/${identifier}`;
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
          cancellationPolicy: pkg.cancellationPolicy || '',
          isDefault: Boolean(pkg.isDefault),
        });
      }
    }
  }
  return list;
}

function normalizeAccommodation(raw) {
  const accAmenities = normalizeAmenities(raw.amenityIds);
  const roomAmenities = (raw.rooms || []).flatMap((rt) => normalizeAmenities(rt.amenityIds));
  const mergedAmenities = Array.from(
    new Map([...accAmenities, ...roomAmenities].map((a) => [a.name, a])).values()
  );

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

  return {
    id: String(raw._id),
    slug: raw.slug || raw._id,
    entityType: 'ACCOMMODATION',
    category: String(raw.category || 'HOTEL').toUpperCase(),
    categoryLabel: CATEGORY_LABELS[String(raw.category || 'HOTEL').toUpperCase()] || raw.category,
    title: raw.title || 'Cơ sở lưu trú',
    hostName: hostDisplayName,
    city: raw.location?.city || '',
    district: raw.location?.ward || raw.location?.district || '',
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
    checkInTime: accPricing.checkInTime || '14:00',
    checkOutTime: accPricing.checkOutTime || '12:00',
    overnightCheckInTime: accPricing.overnightCheckInTime || '19:00',
    overnightCheckOutTime: accPricing.overnightCheckOutTime || '12:00',
    area: Number(firstRoom?.area || raw.specs?.area || 30),
    maxGuests: Number((firstRoom?.maxAdults || 2) + (firstRoom?.maxChildren || 0)),
    starRating: Number(raw.specs?.starRating || 4),
    totalRoomsCount: Number(raw.specs?.totalRoomsCount ?? packages.length),
    description:
      raw.description || 'Cơ sở lưu trú được cập nhật trực tiếp trên hệ thống ATB LAND.',
    amenities: mergedAmenities,
    gallery,
    fallbackImage:
      'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=900&q=80',
  };
}

function normalizeRentalRoom(raw) {
  const amenities = normalizeAmenities(raw.amenityIds);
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

  return {
    id: String(raw._id),
    slug: raw.slug || raw._id,
    entityType: 'RENTAL_ROOM',
    category: 'ROOM',
    rentalCategory: raw.category || 'BOARDING_ROOM',
    categoryLabel: CATEGORY_LABELS[raw.category] || 'Phòng trọ & Căn hộ',
    title: raw.title || 'Phòng trọ & Căn hộ',
    hostName: hostDisplayName,
    city: raw.location?.city || '',
    district: raw.location?.ward || raw.location?.district || '',
    address: [
      raw.location?.addressDetail,
      raw.location?.ward,
      raw.location?.district,
      raw.location?.city,
    ]
      .filter(Boolean)
      .join(', '),
    price: Number(raw.pricing?.monthlyRent || 0),
    electricityPrice: raw.pricing?.electricityPrice
      ? `${formatVND(raw.pricing.electricityPrice)}/kWh`
      : 'Theo thỏa thuận',
    waterPrice: raw.pricing?.waterPrice
      ? `${formatVND(raw.pricing.waterPrice)}/m³`
      : 'Theo thỏa thuận',
    depositPolicy: 'Không thu cọc online • Làm việc trực tiếp với chủ trọ',
    area: Number(raw.specs?.area || 25),
    availableRooms: Number(raw.specs?.availableRooms ?? 1),
    maxGuests: 2,
    hasHourlyPackage: false,
    hourlyPackages: [],
    overnightPackages: [],
    dailyPackages: [],
    packages: [],
    description:
      raw.description || 'Phòng trọ & căn hộ cho thuê dài hạn trên hệ thống ATB LAND.',
    amenities,
    gallery,
    fallbackImage:
      'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=900&q=80',
  };
}

export default function ListingDetailPage() {
  const navigate = useNavigate();
  const { slug } = useParams();

  const [allListings, setAllListings] = useState([]);
  const [activeItem, setActiveItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [photoIndex, setPhotoIndex] = useState(0);
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [rentalMode, setRentalMode] = useState('HOURLY');

  // Picker Ngày giờ nhận / trả phòng
  const [pickerOpen, setPickerOpen] = useState(false);
  const initialDate = getDateOffset(0);
  const [viewDate, setViewDate] = useState(getDateOffset(1));
  const [viewSlot, setViewSlot] = useState('09:00 - 10:30');

  const [checkInDate, setCheckInDate] = useState(initialDate);
  const [checkOutDate, setCheckOutDate] = useState(initialDate);
  const [checkInTime, setCheckInTime] = useState('14:00');
  const [checkOutTime, setCheckOutTime] = useState('16:00');
  const [hours, setHours] = useState(2);

  // Tháng hiển thị trên lịch đôi
  const baseMonth = useMemo(() => {
    const d = new Date(`${checkInDate || initialDate}T00:00:00`);
    return { year: d.getFullYear(), month: d.getMonth() };
  }, []);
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
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [onlySaved, setOnlySaved] = useState(false);
  const [toasts, setToasts] = useState([]);

  function showToast(message, isError = false) {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, isError }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }

  useEffect(() => {
    let cancelled = false;

    async function loadDetailAndListings() {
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

        const rawAccs = accRes.data || [];
        const rawRentals = rentalRes.data || [];

        const matchedAcc = rawAccs.find(
          (x) => String(x.slug) === String(slug) || String(x._id) === String(slug)
        );
        const matchedRental = rawRentals.find(
          (x) => String(x.slug) === String(slug) || String(x._id) === String(slug)
        );

        let currentDetail = null;

        if (matchedRental) {
          currentDetail = normalizeRentalRoom(matchedRental);
        } else if (matchedAcc) {
          const detailRes = await api.accommodations
            .getById(matchedAcc._id)
            .catch(() => ({ data: matchedAcc }));
          if (cancelled) return;
          currentDetail = normalizeAccommodation(detailRes.data || matchedAcc);
        } else if (rawRentals.length > 0) {
          currentDetail = normalizeRentalRoom(rawRentals[0]);
        } else if (rawAccs.length > 0) {
          const detailRes = await api.accommodations
            .getById(rawAccs[0]._id)
            .catch(() => ({ data: rawAccs[0] }));
          if (cancelled) return;
          currentDetail = normalizeAccommodation(detailRes.data || rawAccs[0]);
        }

        const combinedList = [
          ...rawRentals.map(normalizeRentalRoom),
          ...rawAccs.map((a) => normalizeAccommodation(a)),
        ];

        setAllListings(combinedList);
        setActiveItem(currentDetail);
        setPhotoIndex(0);

        if (currentDetail) {
          const pkgs = currentDetail.packages || [];
          const defaultHourly = pkgs.find((p) => p.bookingMode === 'HOURLY');
          const defaultPkg = defaultHourly || pkgs.find((p) => p.isDefault) || pkgs[0] || null;
          setSelectedPackageId(defaultPkg?.id || '');
          setRentalMode(defaultPkg?.bookingMode || 'OVERNIGHT');

          const hrs = Number(defaultPkg?.baseHours || 2);
          setHours(hrs);
          const startH = 14;
          const endH = Math.min(23, startH + hrs);
          setCheckInTime(`${String(startH).padStart(2, '0')}:00`);
          setCheckOutTime(`${String(endH).padStart(2, '0')}:00`);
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
        if (!cancelled) {
          setErrorMsg(err.message || 'Không thể tải dữ liệu chi tiết chỗ ở.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadDetailAndListings();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const selectedPackage = useMemo(() => {
    if (!activeItem?.packages?.length) return null;
    return (
      activeItem.packages.find((p) => p.id === selectedPackageId) || activeItem.packages[0]
    );
  }, [activeItem, selectedPackageId]);

  const isMultiDay = useMemo(() => {
    return Boolean(checkInDate && checkOutDate && checkOutDate > checkInDate);
  }, [checkInDate, checkOutDate]);

  // Tự động ghép combo ngày khi chọn 2 ngày khác nhau
  useEffect(() => {
    if (!activeItem || activeItem.category === 'ROOM') return;
    if (isMultiDay) {
      setRentalMode('DAILY');
      const dailyPkg = (activeItem.dailyPackages || [])[0];
      if (dailyPkg) setSelectedPackageId(dailyPkg.id);
    } else if (rentalMode === 'DAILY') {
      const hPkg = (activeItem.hourlyPackages || [])[0];
      const nPkg = (activeItem.overnightPackages || [])[0];
      const nextPkg = hPkg || nPkg || (activeItem.packages || [])[0];
      if (nextPkg) {
        setSelectedPackageId(nextPkg.id);
        setRentalMode(nextPkg.bookingMode || 'OVERNIGHT');
      }
    }
  }, [isMultiDay, activeItem]);

  // Đồng bộ lịch trống & các combo giờ từ backend theo ngày chọn
  useEffect(() => {
    if (!activeItem || activeItem.category === 'ROOM') return;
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
          const startHourNum = Number(nextIn.split(':')[0]);
          const endHourNum = Math.min(23, startHourNum + Number(hours || 2));
          setCheckOutTime(`${String(endHourNum).padStart(2, '0')}:00`);
        }
      } catch {
        // Giữ trạng thái hiện tại
      }
    }

    fetchAvailability();
    return () => {
      cancelled = true;
    };
  }, [activeItem?.id, activeItem?.category, selectedPackage?.roomUnitId, checkInDate, checkOutDate, isMultiDay, hours]);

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
    const byId = hourlyComboOptions.find((c) => c.id === selectedPackage?.id);
    if (byId) return byId;
    return hourlyComboOptions.find((c) => c.baseHours === Number(hours)) || hourlyComboOptions[0];
  }, [hourlyComboOptions, selectedPackage?.id, hours]);

  function handleSelectCheckInHour(slot) {
    if (blockedByDaily || isMultiDay || !availableSlots.includes(slot)) return;
    setCheckInTime(slot);

    const startH = Number(slot.split(':')[0]);
    const comboHrs = Number(matchedHourlyCombo?.baseHours || hours || 2);
    const nextOutH = Math.min(23, startH + comboHrs);
    const nextOutStr = `${String(nextOutH).padStart(2, '0')}:00`;
    setCheckOutTime(nextOutStr);
    setHours(Math.max(comboHrs, nextOutH - startH));

    // Nếu chọn đúng mốc qua đêm 19:00 thì có thể chuyển OVERNIGHT nếu người dùng muốn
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
    // Nếu chưa chọn khoảng hoặc đã chọn đủ 2 ngày khác nhau -> bắt đầu ngày mới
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
    if (!activeItem) return { label: '', totalText: '', modeLabel: 'Hẹn xem phòng' };

    if (activeItem.category === 'ROOM') {
      return {
        modeLabel: 'Hẹn xem phòng',
        label: 'Hẹn xem phòng miễn phí • Không thu cọc online',
        totalText: `${formatVND(activeItem.price)}/tháng`,
      };
    }

    if (isMultiDay || rentalMode === 'DAILY') {
      const diff = Math.round(
        (new Date(checkOutDate) - new Date(checkInDate)) / (1000 * 60 * 60 * 24)
      );
      const days = diff > 0 ? diff : 1;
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

    // Combo theo giờ (HOURLY): áp dụng combo giờ Host đã setup + phụ thu nếu vượt giờ combo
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

  async function handleToggleSaved(targetItem = activeItem) {
    if (!targetItem) return;
    const id = String(targetItem.id);
    const token = getAuthToken();

    if (!token) {
      showToast('Vui lòng đăng nhập để lưu chỗ ở yêu thích', true);
      navigate('/login');
      return;
    }

    if (savingFavorite) return;
    const existed = savedIds.includes(id);
    setSavedIds((prev) => (existed ? prev.filter((x) => x !== id) : [...prev, id]));
    setSavingFavorite(true);

    try {
      if (api.auth?.toggleSavedListing) {
        const res = await api.auth.toggleSavedListing(id, {
          targetType: targetItem.entityType,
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
      showToast('Vui lòng đăng nhập tài khoản để đặt phòng / hẹn xem', true);
      navigate('/login');
      return;
    }

    setSubmittingBooking(true);
    try {
      let payload;

      if (activeItem.category === 'ROOM') {
        payload = {
          bookingType: 'VIEWING',
          rentalRoomId: activeItem.id,
          viewingSchedule: {
            appointmentTime: `${viewDate}T09:00:00`,
            timeSlot: viewSlot,
          },
        };
      } else if (isMultiDay || rentalMode === 'DAILY') {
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
        const nextDay = new Date(`${checkInDate}T00:00:00`);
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
        const comboPkgId = matchedHourlyCombo?.id || selectedPackage?.id;
        payload = {
          bookingType: 'STAY',
          stayBookingMode: 'HOURLY',
          accommodationId: activeItem.id,
          roomId: selectedPackage?.roomTypeId,
          roomUnitId: selectedPackage?.roomUnitId,
          ratePackageId: comboPkgId,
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
      showToast(err.message || 'Không thể gửi yêu cầu đặt chỗ.', true);
    } finally {
      setSubmittingBooking(false);
    }
  }

  const filteredOtherListings = useMemo(() => {
    return allListings.filter((item) => {
      if (onlySaved && !savedIds.includes(item.id)) return false;
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      return true;
    });
  }, [allListings, onlySaved, savedIds, categoryFilter]);

  const roomsList = filteredOtherListings.filter((x) => x.category === 'ROOM');
  const staysList = filteredOtherListings.filter((x) => x.category !== 'ROOM');

  const gallery = activeItem?.gallery || [];
  const safePhotoIndex = Math.max(0, Math.min(photoIndex, Math.max(0, gallery.length - 1)));
  const currentPhoto = gallery[safePhotoIndex] || gallery[0];
  const isCurrentSaved = activeItem ? savedIds.includes(activeItem.id) : false;

  const leftCells = useMemo(() => buildMonthGrid(leftYear, leftMonth), [leftYear, leftMonth]);
  const rightCells = useMemo(
    () => buildMonthGrid(rightMonthInfo.year, rightMonthInfo.month),
    [rightMonthInfo.year, rightMonthInfo.month]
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
              checkInDate &&
              checkOutDate &&
              cell.dateStr > checkInDate &&
              cell.dateStr < checkOutDate;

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

  function renderOtherCard(item) {
    const isRoom = item.category === 'ROOM';
    const hourlyTag = item.hasHourlyPackage ? (
      <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
        Có combo giờ
      </span>
    ) : null;

    const priceText = isRoom
      ? `${formatVND(item.price)}/tháng`
      : item.price > 0
        ? `Từ ${formatVND(item.price)}/đêm`
        : 'Xem các combo phòng';

    return (
      <article
        key={item.id}
        className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition hover:shadow-lg"
      >
        <div>
          <div
            onClick={() => navigate(getDetailRoute(item))}
            className="group relative aspect-[16/10] cursor-pointer overflow-hidden bg-slate-100"
          >
            <img
              src={item.gallery?.[0]?.url || item.fallbackImage}
              alt={item.title}
              loading="lazy"
              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
            />
            <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
              <span className="rounded-lg bg-slate-900/80 px-2.5 py-1 text-[11px] font-bold text-white">
                {item.categoryLabel}
              </span>
              {hourlyTag}
            </div>
          </div>

          <div className="p-4">
            <div className="text-sm font-extrabold text-teal-700 sm:text-base">{priceText}</div>
            <h3
              onClick={() => navigate(getDetailRoute(item))}
              className="mt-1 line-clamp-2 cursor-pointer text-base font-bold text-slate-900 hover:text-teal-700"
            >
              {item.title}
            </h3>
            <p className="mt-1 line-clamp-2 text-xs text-slate-500">{item.address}</p>
          </div>
        </div>

        <div className="px-4 pb-4">
          <button
            type="button"
            onClick={() => navigate(getDetailRoute(item))}
            className="w-full rounded-xl bg-teal-700 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-teal-800 sm:text-sm"
          >
            Xem chi tiết &amp; đặt lịch
          </button>
        </div>
      </article>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 antialiased">
      {/* Toast */}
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

      {/* KHU VỰC CHI TIẾT CHÍNH */}
      <section
        id="chi-tiet-cho-o"
        className="mx-auto max-w-7xl scroll-mt-20 px-4 pb-12 pt-8 sm:px-6 sm:pt-10 lg:px-8"
      >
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
                {loading
                  ? 'Đang tải chi tiết chỗ ở...'
                  : activeItem?.title || 'Không tìm thấy chỗ ở'}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setOnlySaved((prev) => !prev)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                  onlySaved
                    ? 'border-rose-300 bg-rose-50 text-rose-600'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-rose-50'
                }`}
              >
                ♥ Đã lưu ({savedIds.length})
              </button>
            </div>
          </div>

          {errorMsg ? (
            <div className="p-8 text-center text-sm font-medium text-rose-600">{errorMsg}</div>
          ) : loading || !activeItem ? (
            <div className="p-12 text-center text-sm text-slate-400">
              Đang tải thông tin chi tiết từ máy chủ...
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-7 p-5 sm:p-7 lg:grid-cols-12">
              {/* Cột trái */}
              <div className="space-y-6 lg:col-span-8">
                {/* Gallery ảnh */}
                <div className="space-y-3">
                  <div className="relative aspect-[16/9] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                    <img
                      src={currentPhoto?.url || activeItem.fallbackImage}
                      alt={currentPhoto?.label || activeItem.title}
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = activeItem.fallbackImage;
                      }}
                      className="h-full w-full object-cover"
                    />
                    {gallery.length > 1 && (
                      <>
                        <button
                          type="button"
                          aria-label="Ảnh trước"
                          onClick={() =>
                            setPhotoIndex((i) => (i - 1 + gallery.length) % gallery.length)
                          }
                          className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2.5 text-slate-800 shadow-md transition hover:bg-white"
                        >
                          <ChevronLeft size={20} />
                        </button>
                        <button
                          type="button"
                          aria-label="Ảnh tiếp theo"
                          onClick={() => setPhotoIndex((i) => (i + 1) % gallery.length)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2.5 text-slate-800 shadow-md transition hover:bg-white"
                        >
                          <ChevronRight size={20} />
                        </button>
                      </>
                    )}
                    <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-center justify-between">
                      <span className="rounded-full bg-slate-950/75 px-3 py-1 text-xs font-semibold text-white">
                        {currentPhoto?.label || activeItem.title}
                      </span>
                      <span className="rounded-full bg-slate-950/75 px-3 py-1 text-xs font-bold text-white">
                        {safePhotoIndex + 1} / {gallery.length}
                      </span>
                    </div>
                  </div>

                  {gallery.length > 1 && (
                    <div className="grid grid-cols-4 gap-2.5">
                      {gallery.slice(0, 4).map((g, idx) => (
                        <button
                          key={`${g.url}-${idx}`}
                          type="button"
                          onClick={() => setPhotoIndex(idx)}
                          className={`relative aspect-[16/10] overflow-hidden rounded-xl border transition ${
                            idx === safePhotoIndex
                              ? 'border-teal-700 ring-2 ring-teal-700'
                              : 'border-slate-200 opacity-75 hover:opacity-100'
                          }`}
                        >
                          <img
                            src={g.url}
                            alt={g.label}
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = activeItem.fallbackImage;
                            }}
                            className="h-full w-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Huy hiệu & nút lưu yêu thích */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-teal-100 px-3 py-1 text-xs font-bold text-teal-800">
                      {activeItem.categoryLabel}
                      {activeItem.city ? ` • ${activeItem.city}` : ''}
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

                  <button
                    type="button"
                    disabled={savingFavorite}
                    onClick={() => handleToggleSaved(activeItem)}
                    className="rounded-xl border border-slate-200 px-3.5 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-60"
                  >
                    {isCurrentSaved ? '♥ Đã lưu yêu thích' : '♡ Lưu yêu thích'}
                  </button>
                </div>

                {/* Mô tả */}
                <div>
                  <h2 className="mb-1.5 text-base font-extrabold text-slate-900">
                    Mô tả không gian &amp; vị trí
                  </h2>
                  <p className="mb-2 text-xs font-semibold text-teal-700 sm:text-sm">
                    Địa chỉ: {activeItem.address}
                  </p>
                  <p className="text-sm leading-relaxed text-slate-600">
                    {activeItem.description}
                  </p>
                </div>

                {/* Danh sách combo của cơ sở */}
                {activeItem.category !== 'ROOM' && activeItem.packages?.length > 0 && (
                  <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-extrabold text-slate-900">
                        Danh sách combo giờ, qua đêm &amp; theo ngày ({activeItem.packages.length} gói)
                      </div>
                      <span className="text-xs text-slate-500">
                        Qua đêm mặc định {activeItem.overnightCheckInTime} →{' '}
                        {activeItem.overnightCheckOutTime} hôm sau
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
                              if (pkg.bookingMode === 'HOURLY') {
                                setHours(pkg.baseHours);
                              } else if (pkg.bookingMode === 'OVERNIGHT') {
                                setCheckInTime(pkg.overnightStartTime || '19:00');
                                setCheckOutTime(pkg.overnightEndTime || '12:00');
                              } else if (pkg.bookingMode === 'DAILY' && checkOutDate <= checkInDate) {
                                setCheckOutDate(getDateOffset(2));
                              }
                            }}
                            className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition ${
                              isSelected
                                ? 'border-teal-700 bg-white ring-2 ring-teal-600/30 shadow-xs'
                                : 'border-slate-200 bg-white/90 hover:border-teal-500'
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-extrabold text-teal-700">
                                  {pkg.roomTypeName} ({pkg.roomTypeCode})
                                  {pkg.roomNumber ? ` • Phòng ${pkg.roomNumber}` : ''}
                                </span>
                                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                                  {BOOKING_MODE_LABELS[pkg.bookingMode] || pkg.bookingMode}
                                </span>
                              </div>
                              <div className="mt-1 text-sm font-bold text-slate-900">
                                {pkg.name}
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500">
                                {pkg.bookingMode === 'HOURLY'
                                  ? `Combo ${pkg.baseHours} giờ đầu`
                                  : pkg.bookingMode === 'OVERNIGHT'
                                    ? `Khung ${pkg.overnightStartTime} → ${pkg.overnightEndTime} hôm sau`
                                    : 'Combo theo ngày (áp dụng khi chọn >= 2 ngày)'}
                              </div>
                              {pkg.includedServices?.length > 0 && (
                                <div className="mt-1.5 text-[11px] text-slate-600">
                                  {pkg.includedServices.join(' • ')}
                                </div>
                              )}
                            </div>

                            <div className="mt-2.5 flex items-baseline justify-between border-t border-slate-100 pt-2">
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

                {/* Chi phí & quy định cho phòng trọ */}
                {activeItem.category === 'ROOM' && (
                  <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
                    <div className="text-sm font-extrabold text-slate-900">
                      Chi phí &amp; quy định thuê phòng trọ
                    </div>
                    <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                      <div className="rounded-xl border border-slate-200 bg-white p-3">
                        <div className="text-slate-500">Giá thuê tháng</div>
                        <div className="mt-0.5 text-sm font-extrabold text-teal-700">
                          {formatVND(activeItem.price)}/tháng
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
                )}

                {/* Tiện ích kèm icon Lucide */}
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

              {/* Cột phải: Box đặt lịch / đặt phòng với Picker Ngày - Giờ đến - Giờ đi */}
              <div className="lg:col-span-4">
                <div className="relative rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                  <div className="flex items-baseline justify-between gap-2 border-b border-slate-200 pb-3">
                    <div>
                      <div className="text-2xl font-extrabold text-teal-700">
                        {estimateInfo.totalText}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {estimateInfo.modeLabel}
                      </div>
                    </div>
                    <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                      Không cọc online
                    </span>
                  </div>

                  <form onSubmit={handleBookingSubmit} className="space-y-3">
                    {activeItem.category === 'ROOM' ? (
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label
                            htmlFor="inline-view-date"
                            className="mb-1 block text-xs font-bold text-slate-700"
                          >
                            Ngày xem *
                          </label>
                          <input
                            id="inline-view-date"
                            type="date"
                            required
                            value={viewDate}
                            onChange={(e) => setViewDate(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-teal-600 sm:text-sm"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="inline-view-slot"
                            className="mb-1 block text-xs font-bold text-slate-700"
                          >
                            Khung giờ *
                          </label>
                          <select
                            id="inline-view-slot"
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
                    ) : (
                      <>
                        {/* Ô kích hoạt Popup Lịch đôi + Lưới Giờ đến / Giờ đi */}
                        <button
                          type="button"
                          onClick={() => setPickerOpen((o) => !o)}
                          className="flex w-full items-center justify-between rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-left transition hover:border-teal-600"
                        >
                          <div>
                            <div className="text-[11px] font-medium text-slate-500">
                              Ngày giờ nhận / trả phòng
                            </div>
                            <div className="text-sm font-bold text-slate-900">
                              {summaryHeaderText}
                            </div>
                          </div>
                          <ChevronDown
                            size={18}
                            className={`text-slate-600 transition ${pickerOpen ? 'rotate-180' : ''}`}
                          />
                        </button>

                        {/* Popup Lịch đôi + Giờ đến + Giờ đi */}
                        {pickerOpen && (
                          <div className="z-30 w-full rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl space-y-4 lg:w-[660px] lg:right-0 lg:left-auto lg:absolute">
                            <div className="flex items-center justify-between">
                              <button
                                type="button"
                                aria-label="Tháng trước"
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
                                aria-label="Tháng sau"
                                onClick={() => shiftMonths(1)}
                                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
                              >
                                <ChevronRight size={18} />
                              </button>
                            </div>

                            {/* 2 tháng cạnh nhau */}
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
                                {/* Lưới Giờ đến */}
                                <div className="space-y-2 border-t border-slate-100 pt-3">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-slate-900">Giờ đến</span>
                                    {blockedByDaily && (
                                      <span className="text-[11px] font-semibold text-rose-600">
                                        Ngày này đã thuê theo ngày
                                      </span>
                                    )}
                                  </div>
                                  <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
                                    {ALL_HOURS.map((slot) => {
                                      const slotAvailable =
                                        !blockedByDaily && availableSlots.includes(slot);
                                      const active = slot === checkInTime && slotAvailable;
                                      return (
                                        <button
                                          key={`in-${slot}`}
                                          type="button"
                                          disabled={!slotAvailable}
                                          onClick={() => handleSelectCheckInHour(slot)}
                                          className={`rounded-lg border py-1.5 text-xs font-medium transition ${
                                            active
                                              ? 'border-slate-900 bg-slate-900 font-bold text-white'
                                              : slotAvailable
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

                                {/* Lưới Giờ đi */}
                                <div className="space-y-2">
                                  <span className="block text-xs font-bold text-slate-900">
                                    Giờ đi
                                  </span>
                                  <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
                                    {ALL_HOURS.map((slot) => {
                                      const inH = Number(checkInTime.split(':')[0]);
                                      const slotH = Number(slot.split(':')[0]);
                                      const isValidOut =
                                        !blockedByDaily &&
                                        (rentalMode === 'OVERNIGHT' || slotH > inH);
                                      const active = slot === checkOutTime && isValidOut;

                                      return (
                                        <button
                                          key={`out-${slot}`}
                                          type="button"
                                          disabled={!isValidOut}
                                          onClick={() => handleSelectCheckOutHour(slot)}
                                          className={`rounded-lg border py-1.5 text-xs font-medium transition ${
                                            active
                                              ? 'border-slate-900 bg-slate-900 font-bold text-white'
                                              : isValidOut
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
                                className="rounded-xl bg-slate-600 px-6 py-2 text-sm font-bold text-white transition hover:bg-slate-700"
                              >
                                Đóng
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Tóm tắt gọn dưới ô picker */}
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
                              {isMultiDay ? formatShortViDate(checkOutDate) : `${checkInTime} - ${checkOutTime}`}
                            </div>
                          </div>
                        </div>
                      </>
                    )}

                    <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-600">{estimateInfo.label}</span>
                        <strong className="text-base text-teal-700">
                          {estimateInfo.totalText}
                        </strong>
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
                    Đơn vị quản lý:{' '}
                    <strong className="text-emerald-700">{activeItem.hostName}</strong>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* DANH SÁCH CÁC CƠ SỞ KHÁC TỪ BACKEND */}
      <div
        id="danh-sach-cho-o"
        className="mx-auto max-w-7xl space-y-12 px-4 pb-16 sm:px-6 lg:px-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {[
              { key: 'ALL', label: 'Tất cả' },
              { key: 'ROOM', label: 'Phòng trọ' },
              { key: 'HOMESTAY', label: 'Homestay' },
              { key: 'HOTEL', label: 'Khách sạn' },
              { key: 'RESORT', label: 'Resort' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setCategoryFilter(tab.key)}
                className={`rounded-xl border px-3.5 py-1.5 text-xs font-bold transition ${
                  categoryFilter === tab.key
                    ? 'border-teal-700 bg-teal-700 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-teal-500'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <section id="danh-sach-rental-rooms" className="scroll-mt-24">
          <div className="mb-5 flex items-end justify-between border-b border-slate-200 pb-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
                Thuê theo tháng • Hẹn lịch xem phòng
              </span>
              <h2 className="mt-0.5 text-xl font-extrabold text-slate-900 sm:text-2xl">
                Phòng trọ &amp; Căn hộ
              </h2>
            </div>
            <span className="text-xs font-bold text-teal-700 sm:text-sm">
              {roomsList.length} phòng trọ
            </span>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {roomsList.length > 0 ? (
              roomsList.map(renderOtherCard)
            ) : (
              <p className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
                Không có phòng trọ phù hợp.
              </p>
            )}
          </div>
        </section>

        <section id="danh-sach-ks-resort" className="scroll-mt-24">
          <div className="mb-5 flex items-end justify-between border-b border-slate-200 pb-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
                Homestay &amp; Khách sạn hỗ trợ combo giờ, qua đêm &amp; theo ngày
              </span>
              <h2 className="mt-0.5 text-xl font-extrabold text-slate-900 sm:text-2xl">
                Homestay, Khách sạn &amp; Resort
              </h2>
            </div>
            <span className="text-xs font-bold text-teal-700 sm:text-sm">
              {staysList.length} cơ sở
            </span>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {staysList.length > 0 ? (
              staysList.map(renderOtherCard)
            ) : (
              <p className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
                Không có Homestay / Khách sạn / Resort phù hợp.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
