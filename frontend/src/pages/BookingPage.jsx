import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar,
  Clock,
  MapPin,
  Building2,
  Home,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RefreshCw,
  ArrowUpRight,
  Search,
  BedDouble,
  Star,
  X,
  FileText,
  Receipt,
  Hash,
  Layers,
  CreditCard,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import { api, getAuthToken } from '../api';
import { ratingApi } from '../api/ratingApi';
import { formatVND } from '../lib/utils';

const STATUS_META = {
  PENDING: {
    label: 'Chờ xác nhận',
    badgeClass: 'border-amber-200/80 bg-amber-50 text-amber-800',
    dotClass: 'bg-amber-500',
    icon: AlertCircle,
  },
  CONFIRMED: {
    label: 'Đã xác nhận',
    badgeClass: 'border-emerald-200/80 bg-emerald-50 text-emerald-800',
    dotClass: 'bg-emerald-500',
    icon: CheckCircle2,
  },
  CHECKED_IN: {
    label: 'Đã nhận phòng',
    badgeClass: 'border-sky-200/80 bg-sky-50 text-sky-800',
    dotClass: 'bg-sky-500',
    icon: CheckCircle2,
  },
  COMPLETED: {
    label: 'Hoàn thành',
    badgeClass: 'border-slate-200 bg-slate-100 text-slate-700',
    dotClass: 'bg-slate-500',
    icon: CheckCircle2,
  },
  CANCELLED: {
    label: 'Đã hủy',
    badgeClass: 'border-rose-200/80 bg-rose-50 text-rose-700',
    dotClass: 'bg-rose-500',
    icon: XCircle,
  },
  REJECTED: {
    label: 'Đã từ chối',
    badgeClass: 'border-rose-200/80 bg-rose-50 text-rose-700',
    dotClass: 'bg-rose-500',
    icon: XCircle,
  },
  NO_SHOW: {
    label: 'Khách không đến',
    badgeClass: 'border-slate-300 bg-slate-200/80 text-slate-700',
    dotClass: 'bg-slate-600',
    icon: AlertCircle,
  },
  EXPIRED: {
    label: 'Hết hạn',
    badgeClass: 'border-slate-200 bg-slate-100 text-slate-600',
    dotClass: 'bg-slate-400',
    icon: AlertCircle,
  },
};

const STAY_MODE_LABELS = {
  HOURLY: 'Theo giờ',
  OVERNIGHT: 'Qua đêm',
  DAILY: 'Theo ngày',
};

const PAYMENT_FLOW_LABELS = {
  ONLINE: 'Thanh toán online',
  PAY_AT_PROPERTY: 'Thanh toán tại chỗ ở',
  VIEWING: 'Hẹn xem phòng (không thu cọc)',
};

function extractEntityId(val) {
  if (!val) return '';
  if (typeof val === 'object') return String(val._id || val.id || '');
  return String(val);
}

function formatViDate(dateInput) {
  if (!dateInput) return '';
  const raw = String(dateInput).split('T')[0];
  const parts = raw.split('-');
  if (parts.length !== 3) return raw;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function normalizeBooking(raw) {
  const bookingType = String(
    raw.bookingType || (raw.rentalRoomId ? 'VIEWING' : 'STAY')
  ).toUpperCase();
  const status = String(raw.status || 'CONFIRMED').toUpperCase();

  const acc = typeof raw.accommodationId === 'object' ? raw.accommodationId : null;
  const rental = typeof raw.rentalRoomId === 'object' ? raw.rentalRoomId : null;
  const room = typeof raw.roomId === 'object' ? raw.roomId : null;
  const pkg = typeof raw.ratePackageId === 'object' ? raw.ratePackageId : null;

  const accommodationId = extractEntityId(raw.accommodationId);
  const rentalRoomId = extractEntityId(raw.rentalRoomId);
  const roomId = extractEntityId(raw.roomId);
  const roomUnitId = extractEntityId(raw.roomUnitId);

  const targetType = rentalRoomId ? 'RENTAL_ROOM' : 'ACCOMMODATION';
  const isViewing = bookingType === 'VIEWING';
  const targetObj = isViewing ? rental || acc : acc || rental;

  const title =
    targetObj?.title ||
    raw.listingTitle ||
    (isViewing ? 'Lịch hẹn xem phòng trọ' : 'Đặt phòng lưu trú');

  const loc = targetObj?.location || {};
  const address = [loc.addressDetail, loc.ward, loc.district, loc.city]
    .filter(Boolean)
    .join(', ');

  const coverImage =
    Array.isArray(targetObj?.media) && targetObj.media[0]?.url
      ? targetObj.media[0].url
      : '';

  const stayMode = String(
    raw.stayBookingMode ||
      raw.selectedSelection?.bookingMode ||
      raw.overnightOrDailyBooking?.stayMode ||
      (raw.hourlyBooking ? 'HOURLY' : 'OVERNIGHT')
  ).toUpperCase();

  const od = raw.overnightOrDailyBooking || {};
  const hourly = raw.hourlyBooking || {};
  const viewing = raw.viewingSchedule || {};

  let bookingDate = '';
  let checkInDate = '';
  let checkOutDate = '';
  let checkInTime = '';
  let checkOutTime = '';
  let durationHours = '';
  let timeSlot = '';

  if (isViewing) {
    bookingDate = formatViDate(viewing.appointmentTime || raw.viewingDate);
    timeSlot = viewing.timeSlot || '';
  } else if (stayMode === 'HOURLY') {
    bookingDate = formatViDate(hourly.bookingDate || raw.checkInDate);
    checkInTime = hourly.checkInTime || '';
    checkOutTime = hourly.checkOutTime || '';
    durationHours = hourly.durationHours ? `${hourly.durationHours} giờ` : '';
  } else {
    checkInDate = formatViDate(od.checkInDate || raw.checkInDate);
    checkOutDate = formatViDate(od.checkOutDate || raw.checkOutDate);
    checkInTime = od.checkInTime || raw.checkInTime || '';
    checkOutTime = od.checkOutTime || raw.checkOutTime || '';
  }

  let scheduleText = '';
  if (isViewing) {
    scheduleText = [bookingDate, timeSlot].filter(Boolean).join(' • ') || 'Theo lịch hẹn';
  } else if (stayMode === 'HOURLY') {
    const timeRange = [checkInTime, checkOutTime].filter(Boolean).join(' - ');
    scheduleText =
      [bookingDate, timeRange, durationHours ? `(${durationHours})` : '']
        .filter(Boolean)
        .join(' • ') || 'Theo giờ';
  } else {
    scheduleText =
      checkInDate && checkOutDate ? `${checkInDate} → ${checkOutDate}` : checkInDate || 'Linh hoạt';
  }

  const totalAmount = Number(
    raw.profitSummary?.customerTotal ??
      hourly.estimatedTotal ??
      od.estimatedTotal ??
      raw.pricing?.totalCustomerPrice ??
      raw.totalAmount ??
      raw.totalPrice ??
      raw.selectedSelection?.customerUnitPrice ??
      pkg?.customerPrice ??
      pkg?.price ??
      rental?.pricing?.monthlyRent ??
      0
  );

  const detailUrl = isViewing
    ? `/rental-rooms/${rental?.slug || rentalRoomId || ''}`
    : `/accommodation/${acc?.slug || accommodationId || ''}`;

  const roomNumber = raw.selectedSelection?.roomNumber
    ? `Phòng ${raw.selectedSelection.roomNumber}`
    : '';
  const roomTypeName = room?.name || raw.roomName || '';
  const roomDisplay = [roomNumber, roomTypeName].filter(Boolean).join(' • ');
  const packageDisplay =
    raw.selectedSelection?.packageName || pkg?.name || raw.packageName || '';

  const paymentFlow = String(raw.paymentFlow || raw.paymentMethod || '').toUpperCase();
  const paymentFlowLabel = isViewing
    ? PAYMENT_FLOW_LABELS.VIEWING
    : PAYMENT_FLOW_LABELS[paymentFlow] || 'Thanh toán tại chỗ ở';

  return {
    id: String(raw._id || raw.id),
    bookingCode: raw.bookingCode || String(raw._id || '').slice(-8).toUpperCase(),
    bookingType,
    targetType,
    accommodationId,
    rentalRoomId,
    roomId,
    roomUnitId,
    isViewing,
    stayMode,
    stayModeLabel: isViewing ? 'Hẹn xem phòng' : STAY_MODE_LABELS[stayMode] || stayMode,
    paymentFlowLabel,
    status,
    title,
    address,
    coverImage,
    roomNumber,
    roomTypeName,
    roomName: roomDisplay,
    packageName: packageDisplay,
    bookingDate,
    checkInDate,
    checkOutDate,
    checkInTime,
    checkOutTime,
    durationHours,
    timeSlot,
    scheduleText,
    totalAmount,
    detailUrl,
    note: raw.note || viewing.note || raw.customerNote || '',
    cancelReason: raw.cancelReason || '',
    createdAt: raw.createdAt ? formatViDate(raw.createdAt) : '',
  };
}

function DetailField({ label, value, icon: Icon, valueClass = 'text-slate-900' }) {
  if (!value) return null;
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
        {Icon && <Icon size={12} className="text-teal-700" />}
        <span>{label}</span>
      </div>
      <div className={`mt-1 break-words text-sm font-bold ${valueClass}`}>{value}</div>
    </div>
  );
}

export default function BookingPage() {
  const navigate = useNavigate();

  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [keyword, setKeyword] = useState('');
  const [cancellingId, setCancellingId] = useState('');
  const [reviewedBookingIds, setReviewedBookingIds] = useState([]);
  const [toasts, setToasts] = useState([]);

  const [detailTarget, setDetailTarget] = useState(null);

  const [ratingTarget, setRatingTarget] = useState(null);
  const [ratingScore, setRatingScore] = useState(5);
  const [ratingTitle, setRatingTitle] = useState('');
  const [ratingComment, setRatingComment] = useState('');
  const [submittingRating, setSubmittingRating] = useState(false);

  function showToast(message, isError = false) {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, isError }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3500);
  }

  async function loadBookings() {
    const token = getAuthToken();
    if (!token) {
      navigate('/login');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    try {
      const [bookingRes, ratingRes] = await Promise.all([
        api.bookings.getAll(),
        ratingApi.getAll({ limit: 200 }).catch(() => ({ data: [] })),
      ]);

      const rawList = Array.isArray(bookingRes?.data)
        ? bookingRes.data
        : Array.isArray(bookingRes)
          ? bookingRes
          : [];
      setBookings(rawList.map(normalizeBooking));

      const rawRatings = Array.isArray(ratingRes?.data) ? ratingRes.data : [];
      const doneIds = rawRatings
        .map((r) => extractEntityId(r.bookingId))
        .filter(Boolean);
      setReviewedBookingIds(doneIds);
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể tải danh sách đặt chỗ của bạn.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBookings();
  }, []);

  // ESC đóng modal & khóa scroll nền
  useEffect(() => {
    const hasModal = Boolean(detailTarget || ratingTarget);
    if (!hasModal) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (ratingTarget) setRatingTarget(null);
        else if (detailTarget) setDetailTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [detailTarget, ratingTarget]);

  async function handleCancelBooking(item) {
    if (!item || cancellingId) return;
    const confirmed = window.confirm(
      `Bạn chắc chắn muốn hủy mã đặt chỗ ${item.bookingCode} (${item.title})?`
    );
    if (!confirmed) return;

    setCancellingId(item.id);
    try {
      const reason = 'Khách hàng hủy đặt chỗ trên hệ thống';
      await api.bookings.cancel(item.id, { cancelReason: reason });

      setBookings((prev) =>
        prev.map((b) =>
          b.id === item.id ? { ...b, status: 'CANCELLED', cancelReason: reason } : b
        )
      );
      setDetailTarget((prev) =>
        prev && prev.id === item.id
          ? { ...prev, status: 'CANCELLED', cancelReason: reason }
          : prev
      );
      showToast(`Đã hủy thành công mã ${item.bookingCode}.`);
    } catch (err) {
      showToast(err?.message || 'Không thể hủy đơn lúc này.', true);
    } finally {
      setCancellingId('');
    }
  }

  function openDetailModal(item) {
    setDetailTarget(item);
  }

  function openRatingModal(item) {
    setRatingTarget(item);
    setRatingScore(5);
    setRatingTitle('');
    setRatingComment('');
  }

  async function handleSubmitRating(e) {
    e.preventDefault();
    if (!ratingTarget || submittingRating) return;

    const cleanComment = ratingComment.trim();
    if (!cleanComment) {
      showToast('Vui lòng nhập nội dung đánh giá.', true);
      return;
    }

    setSubmittingRating(true);
    try {
      const payload = {
        targetType: ratingTarget.targetType,
        ...(ratingTarget.targetType === 'ACCOMMODATION'
          ? {
              accommodationId: ratingTarget.accommodationId,
              ...(ratingTarget.roomId ? { roomId: ratingTarget.roomId } : {}),
              ...(ratingTarget.roomUnitId ? { roomUnitId: ratingTarget.roomUnitId } : {}),
            }
          : {
              rentalRoomId: ratingTarget.rentalRoomId,
            }),
        bookingId: ratingTarget.id,
        overallScore: Number(ratingScore),
        title: ratingTitle.trim(),
        comment: cleanComment,
      };

      const createFn = api.ratings?.create || ratingApi.create;
      await createFn(payload);

      setReviewedBookingIds((prev) =>
        prev.includes(ratingTarget.id) ? prev : [...prev, ratingTarget.id]
      );
      setRatingTarget(null);
      showToast(`Đã gửi đánh giá ${ratingScore}★ cho đơn #${ratingTarget.bookingCode}!`);
    } catch (err) {
      showToast(err?.message || 'Không thể gửi đánh giá lúc này.', true);
    } finally {
      setSubmittingRating(false);
    }
  }

  const stats = useMemo(() => {
    return {
      total: bookings.length,
      stay: bookings.filter((b) => !b.isViewing).length,
      viewing: bookings.filter((b) => b.isViewing).length,
      active: bookings.filter((b) =>
        ['PENDING', 'CONFIRMED', 'CHECKED_IN'].includes(b.status)
      ).length,
    };
  }, [bookings]);

  const hasActiveFilter =
    typeFilter !== 'ALL' || statusFilter !== 'ALL' || keyword.trim().length > 0;

  const filteredBookings = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return bookings.filter((b) => {
      if (typeFilter === 'STAY' && b.isViewing) return false;
      if (typeFilter === 'VIEWING' && !b.isViewing) return false;
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      if (q) {
        const matched =
          b.bookingCode.toLowerCase().includes(q) ||
          b.title.toLowerCase().includes(q) ||
          b.address.toLowerCase().includes(q) ||
          b.roomName.toLowerCase().includes(q) ||
          b.packageName.toLowerCase().includes(q);
        if (!matched) return false;
      }
      return true;
    });
  }, [bookings, typeFilter, statusFilter, keyword]);

  const detailMeta = detailTarget
    ? STATUS_META[detailTarget.status] || STATUS_META.CONFIRMED
    : null;
  const DetailStatusIcon = detailMeta?.icon || AlertCircle;
  const detailCanCancel =
    detailTarget &&
    (detailTarget.status === 'PENDING' || detailTarget.status === 'CONFIRMED');
  const detailCanReview =
    detailTarget &&
    detailTarget.status === 'COMPLETED' &&
    !reviewedBookingIds.includes(detailTarget.id) &&
    (detailTarget.accommodationId || detailTarget.rentalRoomId);
  const detailAlreadyReviewed =
    detailTarget &&
    detailTarget.status === 'COMPLETED' &&
    reviewedBookingIds.includes(detailTarget.id);

  return (
    <div className="min-h-screen bg-[#f6f8fa] text-slate-800 antialiased">
      {/* Toast */}
      <div className="pointer-events-none fixed inset-x-4 top-4 z-[60] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-5 sm:top-5 sm:w-full sm:max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex w-full items-center gap-2.5 rounded-2xl border bg-slate-900/95 px-4 py-3 text-xs font-medium text-white shadow-2xl backdrop-blur sm:text-sm ${
              t.isError ? 'border-rose-500/60' : 'border-emerald-500/60'
            }`}
          >
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                t.isError ? 'bg-rose-400' : 'bg-emerald-400'
              }`}
            />
            <span>{t.message}</span>
          </div>
        ))}
      </div>

      {/* Modal chi tiết đơn đặt chỗ */}
      {detailTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => setDetailTarget(null)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl bg-[#f8fafc] shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header sticky */}
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-200/80 bg-white px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-slate-900 px-2.5 py-0.5 font-mono text-xs font-bold text-white">
                    #{detailTarget.bookingCode}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${detailMeta.badgeClass}`}
                  >
                    <DetailStatusIcon size={13} />
                    {detailMeta.label}
                  </span>
                  <span className="rounded-lg bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-800">
                    {detailTarget.stayModeLabel}
                  </span>
                </div>
                <h2 className="mt-2 text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
                  Chi tiết {detailTarget.isViewing ? 'lịch hẹn xem phòng' : 'đặt phòng'}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Đóng modal"
                onClick={() => setDetailTarget(null)}
                className="rounded-xl border border-slate-200 bg-white p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
              {/* Card chỗ ở */}
              <div className="flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:flex-row sm:items-center">
                <div className="aspect-[16/10] w-full shrink-0 overflow-hidden rounded-xl bg-slate-100 sm:h-28 sm:w-44">
                  {detailTarget.coverImage ? (
                    <img
                      src={detailTarget.coverImage}
                      alt={detailTarget.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-teal-700 to-slate-900 text-white">
                      {detailTarget.isViewing ? <Home size={24} /> : <Building2 size={24} />}
                      <span className="mt-1 text-[10px] font-bold tracking-wider">ATB LAND</span>
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-teal-700">
                    <Sparkles size={12} />
                    {detailTarget.isViewing ? 'Phòng trọ cho thuê' : 'Chỗ ở lưu trú'}
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900 sm:text-lg">
                    {detailTarget.title}
                  </h3>
                  {detailTarget.address && (
                    <p className="flex items-start gap-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                      <MapPin size={15} className="mt-0.5 shrink-0 text-teal-700" />
                      <span>{detailTarget.address}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* Nhóm 1: Ngày */}
              <section className="space-y-2.5">
                <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  <Calendar size={13} className="text-teal-700" />
                  Thông tin ngày
                </h4>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  <DetailField
                    label={detailTarget.isViewing ? 'Ngày hẹn xem' : 'Ngày đặt'}
                    value={detailTarget.bookingDate}
                    icon={Calendar}
                  />
                  <DetailField
                    label="Ngày nhận phòng"
                    value={detailTarget.checkInDate}
                    icon={Calendar}
                  />
                  <DetailField
                    label="Ngày trả phòng"
                    value={detailTarget.checkOutDate}
                    icon={Calendar}
                  />
                  <DetailField
                    label="Ngày tạo đơn"
                    value={detailTarget.createdAt}
                    icon={Calendar}
                  />
                </div>
              </section>

              {/* Nhóm 2: Giờ */}
              {(detailTarget.timeSlot ||
                detailTarget.checkInTime ||
                detailTarget.checkOutTime ||
                detailTarget.durationHours) && (
                <section className="space-y-2.5">
                  <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    <Clock size={13} className="text-teal-700" />
                    Thông tin giờ
                  </h4>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    <DetailField label="Khung giờ hẹn" value={detailTarget.timeSlot} icon={Clock} />
                    <DetailField label="Giờ nhận" value={detailTarget.checkInTime} icon={Clock} />
                    <DetailField label="Giờ trả" value={detailTarget.checkOutTime} icon={Clock} />
                    <DetailField label="Thời lượng" value={detailTarget.durationHours} icon={Clock} />
                  </div>
                </section>
              )}

              {/* Nhóm 3: Hạng mục & Thanh toán */}
              <section className="space-y-2.5">
                <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  <Layers size={13} className="text-teal-700" />
                  Hạng mục &amp; thanh toán
                </h4>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <DetailField label="Số phòng" value={detailTarget.roomNumber} icon={BedDouble} />
                  <DetailField label="Loại phòng" value={detailTarget.roomTypeName} icon={BedDouble} />
                  <DetailField label="Gói giá" value={detailTarget.packageName} icon={Layers} />
                  <DetailField
                    label="Hình thức thanh toán"
                    value={detailTarget.paymentFlowLabel}
                    icon={CreditCard}
                  />
                  <div className="rounded-xl border border-teal-200/80 bg-teal-50/50 p-3.5 sm:col-span-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-teal-800">
                      <Receipt size={12} />
                      <span>
                        {detailTarget.isViewing ? 'Giá thuê tham khảo' : 'Tổng tiền dự kiến'}
                      </span>
                    </div>
                    <div className="mt-1 text-lg font-extrabold text-teal-800">
                      {detailTarget.totalAmount > 0
                        ? `${formatVND(detailTarget.totalAmount)}${detailTarget.isViewing ? '/tháng' : ''}`
                        : 'Miễn phí hẹn xem'}
                    </div>
                  </div>
                </div>
              </section>

              {/* Ghi chú */}
              {detailTarget.note && (
                <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    <FileText size={13} className="text-teal-700" />
                    Ghi chú
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                    {detailTarget.note}
                  </p>
                </div>
              )}

              {/* Lý do hủy */}
              {detailTarget.status === 'CANCELLED' && detailTarget.cancelReason && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-rose-700">
                    Lý do hủy đơn
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-rose-800">
                    {detailTarget.cancelReason}
                  </p>
                </div>
              )}

              {/* Mã đối chiếu */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-2xl border border-slate-200/70 bg-white px-4 py-3 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1 font-medium">
                  <Hash size={12} className="text-slate-400" />
                  Mã đơn: <strong className="font-mono text-slate-800">{detailTarget.bookingCode}</strong>
                </span>
                <span>
                  Loại: <strong className="text-slate-800">{detailTarget.bookingType}</strong>
                </span>
                <span className="truncate">
                  ID: <strong className="font-mono text-slate-800">{detailTarget.id}</strong>
                </span>
              </div>
            </div>

            {/* Footer sticky */}
            <div className="sticky bottom-0 flex flex-col-reverse gap-2.5 border-t border-slate-200/80 bg-white px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="flex flex-wrap items-center gap-2">
                {detailCanCancel && (
                  <button
                    type="button"
                    disabled={cancellingId === detailTarget.id}
                    onClick={() => handleCancelBooking(detailTarget)}
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50 sm:text-sm"
                  >
                    {cancellingId === detailTarget.id ? 'Đang hủy...' : 'Hủy đơn'}
                  </button>
                )}

                {detailCanReview && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailTarget;
                      setDetailTarget(null);
                      openRatingModal(target);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-amber-600 sm:text-sm"
                  >
                    <Star size={14} className="fill-white" />
                    <span>Đánh giá</span>
                  </button>
                )}

                {detailAlreadyReviewed && (
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-800">
                    <Star size={14} className="fill-amber-400 text-amber-500" />
                    <span>Đã đánh giá</span>
                  </span>
                )}
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDetailTarget(null)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 sm:text-sm"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const url = detailTarget.detailUrl;
                    setDetailTarget(null);
                    navigate(url);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-teal-800 sm:text-sm"
                >
                  <span>Xem trang chỗ ở</span>
                  <ArrowUpRight size={15} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal đánh giá */}
      {ratingTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => setRatingTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 sm:text-lg">
                  Đánh giá trải nghiệm #{ratingTarget.bookingCode}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">{ratingTarget.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setRatingTarget(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitRating} className="mt-4 space-y-4 text-xs sm:text-sm">
              <div>
                <label className="mb-2 block font-bold text-slate-700">Chọn số sao</label>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const active = star <= ratingScore;
                    return (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRatingScore(star)}
                        className={`flex items-center justify-center gap-1 rounded-xl border py-2.5 text-xs font-extrabold transition ${
                          active
                            ? 'border-amber-400 bg-amber-50 text-amber-800 shadow-2xs'
                            : 'border-slate-200 bg-white text-slate-400 hover:border-amber-300'
                        }`}
                      >
                        <Star
                          size={14}
                          className={active ? 'fill-amber-400 text-amber-500' : ''}
                        />
                        <span>{star}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block font-bold text-slate-700">Tiêu đề (tùy chọn)</label>
                <input
                  type="text"
                  value={ratingTitle}
                  onChange={(e) => setRatingTitle(e.target.value)}
                  placeholder="VD: Phòng sạch sẽ, chủ nhà hỗ trợ nhiệt tình..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                />
              </div>

              <div>
                <label className="mb-1.5 block font-bold text-slate-700">Nhận xét chi tiết *</label>
                <textarea
                  rows={3}
                  required
                  value={ratingComment}
                  onChange={(e) => setRatingComment(e.target.value)}
                  placeholder="Chia sẻ trải nghiệm thực tế của bạn sau khi lưu trú hoặc xem phòng..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3.5">
                <button
                  type="button"
                  onClick={() => setRatingTarget(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 sm:text-sm"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submittingRating}
                  className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-amber-600 disabled:opacity-60 sm:text-sm"
                >
                  {submittingRating ? 'Đang gửi...' : 'Gửi đánh giá'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-teal-950 to-teal-800 pb-14 pt-9 text-white sm:pb-16 sm:pt-11">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-teal-400/15 blur-3xl" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-teal-200 backdrop-blur">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                ATB LAND • My Booking
              </div>
              <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl lg:text-4xl">
                Đặt phòng &amp; Lịch hẹn xem phòng
              </h1>
              <p className="mt-1.5 text-xs text-teal-100/90 sm:text-sm">
                Quản lý đơn lưu trú theo giờ, qua đêm, theo ngày và lịch hẹn xem trọ trong một nơi duy nhất.
              </p>
            </div>

            <button
              type="button"
              onClick={loadBookings}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 self-start rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white backdrop-blur transition hover:bg-white/20 disabled:opacity-50 sm:self-auto sm:text-sm"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
              <span>Làm mới</span>
            </button>
          </div>

          {/* KPI Strip */}
          <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            {[
              { label: 'Tổng giao dịch', value: stats.total, accent: 'text-white' },
              { label: 'Đang hiệu lực', value: stats.active, accent: 'text-emerald-300' },
              { label: 'Lưu trú', value: stats.stay, accent: 'text-teal-200' },
              { label: 'Hẹn xem trọ', value: stats.viewing, accent: 'text-amber-200' },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3.5 backdrop-blur-md"
              >
                <div className="text-[11px] font-medium text-teal-100/85 sm:text-xs">
                  {kpi.label}
                </div>
                <div className={`mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl ${kpi.accent}`}>
                  {kpi.value}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Main */}
      <main className="mx-auto  max-w-7xl space-y-5 px-4 pb-12 sm:px-6 lg:px-8">
        {errorMsg && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-xs font-semibold text-rose-700 shadow-sm sm:text-sm">
            {errorMsg}
          </div>
        )}

        {/* Filter bar */}
        <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
          {/* Hàng 1: Tab phân loại + Ô tìm kiếm */}
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            {/* Nhóm tab Tất cả / Lưu trú / Hẹn xem trọ */}
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 md:inline-flex md:w-auto md:shrink-0">
              {[
                { key: 'ALL', label: 'Tất cả', count: stats.total },
                { key: 'STAY', label: 'Lưu trú', count: stats.stay },
                { key: 'VIEWING', label: 'Xem trọ', count: stats.viewing },
              ].map((tab) => {
                const active = typeFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setTypeFilter(tab.key)}
                    className={`inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-bold transition sm:px-3.5 sm:text-sm ${
                      active
                        ? 'bg-white text-teal-800 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                        active
                          ? 'bg-teal-50 text-teal-700'
                          : 'bg-slate-200/80 text-slate-600'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Ô tìm kiếm + nút đặt lại */}
            <div className="flex w-full items-center gap-2 md:w-auto md:flex-1 md:justify-end">
              <div className="relative w-full md:max-w-sm">
                <Search
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="Tìm mã đơn, tên chỗ ở, phòng..."
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-9 text-xs font-medium text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-600/15 sm:text-sm"
                />
                {keyword && (
                  <button
                    type="button"
                    aria-label="Xóa từ khóa"
                    onClick={() => setKeyword('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setTypeFilter('ALL');
                    setStatusFilter('ALL');
                    setKeyword('');
                  }}
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 sm:text-sm"
                >
                  <RotateCcw size={14} />
                  <span className="hidden sm:inline">Đặt lại</span>
                </button>
              )}
            </div>
          </div>

          {/* Trạng thái cuộn ngang trên mobile */}
          <div className="flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 pt-3 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <span className="mr-1 shrink-0 text-xs font-bold text-slate-400">
              Trạng thái:
            </span>
            {[
              { key: 'ALL', label: 'Tất cả' },
              ...Object.entries(STATUS_META).map(([key, meta]) => ({
                key,
                label: meta.label,
              })),
            ].map((st) => {
              const active = statusFilter === st.key;
              const dot = STATUS_META[st.key]?.dotClass || 'bg-teal-600';
              return (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => setStatusFilter(st.key)}
                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-semibold transition ${
                    active
                      ? 'border-teal-700 bg-teal-50 text-teal-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {st.key !== 'ALL' && (
                    <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
                  )}
                  <span>{st.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Danh sách */}
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-36 animate-pulse rounded-2xl border border-slate-200/70 bg-white p-5"
              />
            ))}
          </div>
        ) : filteredBookings.length > 0 ? (
          <div className="space-y-3.5">
            {filteredBookings.map((item) => {
              const stMeta = STATUS_META[item.status] || STATUS_META.CONFIRMED;
              const StatusIcon = stMeta.icon;
              const canCancel = item.status === 'PENDING' || item.status === 'CONFIRMED';
              const canReview =
                item.status === 'COMPLETED' &&
                !reviewedBookingIds.includes(item.id) &&
                (item.accommodationId || item.rentalRoomId);
              const alreadyReviewed =
                item.status === 'COMPLETED' && reviewedBookingIds.includes(item.id);

              return (
                <article
                  key={item.id}
                  className="group overflow-hidden rounded-2xl border border-slate-200/85 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition hover:border-teal-500/50 hover:shadow-md"
                >
                  <div className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
                    {/* Trái: Ảnh + Thông tin */}
                    <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start">
                      <button
                        type="button"
                        onClick={() => openDetailModal(item)}
                        className="aspect-[16/10] w-full shrink-0 overflow-hidden rounded-xl bg-slate-100 sm:h-28 sm:w-44"
                      >
                        {item.coverImage ? (
                          <img
                            src={item.coverImage}
                            alt={item.title}
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-teal-700 to-slate-900 text-white">
                            {item.isViewing ? <Home size={22} /> : <Building2 size={22} />}
                            <span className="mt-1 text-[10px] font-bold tracking-wider">ATB LAND</span>
                          </div>
                        )}
                      </button>

                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                            #{item.bookingCode}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${stMeta.badgeClass}`}
                          >
                            <StatusIcon size={12} />
                            {stMeta.label}
                          </span>
                          <span className="rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-bold text-teal-800">
                            {item.stayModeLabel}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => openDetailModal(item)}
                          className="block text-left text-base font-extrabold tracking-tight text-slate-900 transition hover:text-teal-700 sm:text-lg"
                        >
                          {item.title}
                        </button>

                        {item.address && (
                          <p className="flex items-center gap-1.5 text-xs text-slate-500">
                            <MapPin size={13} className="shrink-0 text-teal-700" />
                            <span className="truncate">{item.address}</span>
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200/70">
                            {item.isViewing ? (
                              <Calendar size={13} className="text-teal-700" />
                            ) : (
                              <Clock size={13} className="text-teal-700" />
                            )}
                            {item.scheduleText}
                          </span>

                          {(item.roomName || item.packageName) && (
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 ring-1 ring-slate-200/70">
                              <BedDouble size={13} className="text-teal-700" />
                              {[item.roomName, item.packageName].filter(Boolean).join(' • ')}
                            </span>
                          )}
                        </div>

                        {item.status === 'CANCELLED' && item.cancelReason && (
                          <p className="text-xs font-medium text-rose-600">
                            Lý do hủy: {item.cancelReason}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Phải: Giá + CTA */}
                    <div className="flex flex-col gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between lg:shrink-0 lg:flex-col lg:items-end lg:border-t-0 lg:pt-0">
                      <div className="lg:text-right">
                        <div className="text-[11px] font-medium text-slate-400">
                          {item.isViewing ? 'Giá thuê tham khảo' : 'Tổng dự kiến'}
                        </div>
                        <div className="text-lg font-extrabold tracking-tight text-teal-700 sm:text-xl">
                          {item.totalAmount > 0
                            ? `${formatVND(item.totalAmount)}${item.isViewing ? '/tháng' : ''}`
                            : 'Miễn phí hẹn xem'}
                        </div>
                        <div className="text-[11px] font-semibold text-emerald-700">
                          Không thu cọc online
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {canReview && (
                          <button
                            type="button"
                            onClick={() => openRatingModal(item)}
                            className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-3 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-amber-600"
                          >
                            <Star size={13} className="fill-white" />
                            <span>Đánh giá</span>
                          </button>
                        )}

                        {alreadyReviewed && (
                          <span className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">
                            <Star size={13} className="fill-amber-400 text-amber-500" />
                            <span>Đã đánh giá</span>
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => openDetailModal(item)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 transition hover:border-teal-600 hover:text-teal-700"
                        >
                          <span>Xem chi tiết</span>
                          <ArrowUpRight size={14} />
                        </button>

                        {canCancel && (
                          <button
                            type="button"
                            disabled={cancellingId === item.id}
                            onClick={() => handleCancelBooking(item)}
                            className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                          >
                            {cancellingId === item.id ? 'Đang hủy...' : 'Hủy đơn'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-14 text-center">
            <h3 className="text-base font-bold text-slate-900">
              Không có đơn đặt phòng hoặc lịch hẹn phù hợp
            </h3>
            <p className="mt-1 text-xs text-slate-500 sm:text-sm">
              Thử đổi bộ lọc trạng thái hoặc khám phá thêm phòng trọ, khách sạn, homestay &amp; resort.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setTypeFilter('ALL');
                    setStatusFilter('ALL');
                    setKeyword('');
                  }}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 sm:text-sm"
                >
                  Xóa bộ lọc
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('/')}
                className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-teal-800 sm:text-sm"
              >
                Khám phá chỗ ở ngay
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}