import { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileText,
  Info,
  MapPin,
  Phone,
  ShieldCheck,
  TicketPercent,
  User,
} from 'lucide-react';
import { api, getAuthToken } from '../api';
import { formatVND } from '../lib/utils';

function readStoredUser() {
  try {
    const raw = localStorage.getItem('user');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.user || parsed?.data || parsed || null;
  } catch {
    return null;
  }
}

function formatViDate(dateStr) {
  if (!dateStr) return '';
  const clean = String(dateStr).split('T')[0];
  const parts = clean.split('-');
  if (parts.length !== 3) return clean;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function parseVndNumber(val) {
  if (typeof val === 'number') return Number.isFinite(val) ? Math.max(0, val) : 0;
  const digits = String(val || '').replace(/[^\d]/g, '');
  return digits ? Number(digits) : 0;
}

const STAY_FAQ_ITEMS = [
  {
    q: 'Bước tiếp theo sau khi đặt phòng thành công là gì?',
    a: 'Hệ thống ATB LAND gửi thông tin xác nhận đến tài khoản của bạn và thông báo ngay cho chủ cơ sở / lễ tân để giữ phòng đúng khung giờ đã chọn.',
  },
  {
    q: 'Tôi có cần thanh toán tiền cọc trực tuyến không?',
    a: 'Không. ATB LAND áp dụng chính sách không thu tiền cọc online; bạn thanh toán trực tiếp tại quầy lễ tân hoặc chủ cơ sở khi nhận phòng.',
  },
  {
    q: 'Tôi có thể kiểm tra lại đơn đã đặt ở đâu?',
    a: 'Bạn có thể truy cập mục Đơn đặt phòng của tôi để xem chi tiết mã đặt chỗ, khung giờ và trạng thái nhận phòng.',
  },
  {
    q: 'Khi đến nơi tôi cần xuất trình thông tin gì?',
    a: 'Bạn chỉ cần cung cấp Mã đặt chỗ (Booking ID) cùng họ tên và số điện thoại đã đăng ký trên phiếu đặt phòng.',
  },
];

const VIEWING_FAQ_ITEMS = [
  {
    q: 'Bước tiếp theo sau khi đặt lịch hẹn xem phòng thành công là gì?',
    a: 'Chủ trọ / quản lý tòa nhà nhận được thông báo lịch hẹn và sẽ chủ động liên hệ trước khung giờ bạn đến xem trực tiếp.',
  },
  {
    q: 'Đặt lịch hẹn xem trọ có mất phí hay tiền cọc không?',
    a: 'Hoàn toàn miễn phí. Bạn không phải chuyển khoản đặt cọc trước khi đến kiểm tra thực tế phòng và hợp đồng.',
  },
  {
    q: 'Tôi muốn xem lại lịch hẹn đã đặt ở đâu?',
    a: 'Bạn có thể mở mục Đơn đặt phòng của tôi hoặc Lịch hẹn của tôi để kiểm tra thông tin phòng, địa chỉ và giờ hẹn.',
  },
];

export default function BookingConfirmPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const draft = location.state?.bookingDraft || null;

  const storedUser = readStoredUser();
  const isViewing = draft?.bookingType === 'VIEWING';

  const initialVoucherCode = !isViewing
    ? String(draft?.payload?.voucherCode || draft?.voucherApplied?.code || '')
        .trim()
        .toUpperCase()
    : '';

  const [guestName, setGuestName] = useState(
    String(draft?.guestInfo?.fullName || storedUser?.fullName || storedUser?.name || '').trim()
  );
  const [guestPhone, setGuestPhone] = useState(
    String(draft?.guestInfo?.phone || storedUser?.phone || storedUser?.phoneNumber || '').trim()
  );
  const [guestEmail, setGuestEmail] = useState(
    String(draft?.guestInfo?.email || storedUser?.email || '').trim()
  );
  const [note, setNote] = useState(String(draft?.note || '').trim());
  const [agreedTerms, setAgreedTerms] = useState(true);

  const [voucherCode, setVoucherCode] = useState(initialVoucherCode);
  const [voucherLoading, setVoucherLoading] = useState(false);
  const [voucherError, setVoucherError] = useState('');
  const [voucherApplied, setVoucherApplied] = useState(
    !isViewing && draft?.voucherApplied ? draft.voucherApplied : null
  );

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmedBooking, setConfirmedBooking] = useState(null);
  const [scheduleExpanded, setScheduleExpanded] = useState(true);
  const [showAllFaq, setShowAllFaq] = useState(false);

  const rawPayload = draft?.payload || {};

  const parsedOriginalAmount = useMemo(
    () => parseVndNumber(draft?.originalTotalText),
    [draft?.originalTotalText]
  );

  const parsedDraftTotal = useMemo(() => {
    if (!draft) return 0;
    if (typeof draft.totalAmount === 'number' && draft.totalAmount > 0) {
      return draft.totalAmount;
    }
    return parseVndNumber(draft.totalText);
  }, [draft]);

  const prevVoucherDiscount = !isViewing
    ? Number(draft?.voucherApplied?.discountAmount || 0)
    : 0;

  const promoDiscountAmount = useMemo(() => {
    if (!draft || isViewing) return 0;
    const explicit = Number(draft?.promotionDiscountAmount || 0);
    if (explicit > 0) return explicit;
    if (parsedOriginalAmount > parsedDraftTotal + prevVoucherDiscount) {
      return parsedOriginalAmount - (parsedDraftTotal + prevVoucherDiscount);
    }
    return 0;
  }, [draft, isViewing, parsedOriginalAmount, parsedDraftTotal, prevVoucherDiscount]);

  const promoLabel = String(draft?.promotionLabel || 'Ưu đãi gói phòng').trim();

  const baseOrderAmount = useMemo(() => {
    if (!draft || isViewing) return 0;
    if (typeof draft.baseTotalAmount === 'number' && draft.baseTotalAmount > 0) {
      return draft.baseTotalAmount;
    }
    if (parsedOriginalAmount > 0) return parsedOriginalAmount;
    return parsedDraftTotal + prevVoucherDiscount + promoDiscountAmount;
  }, [draft, isViewing, parsedOriginalAmount, parsedDraftTotal, prevVoucherDiscount, promoDiscountAmount]);

  if (!draft && !confirmedBooking) {
    return (
      <div className="min-h-screen bg-slate-100/80 px-4 py-16 text-slate-800">
        <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
          <h1 className="text-lg font-extrabold text-slate-900">
            Chưa có thông tin đặt phòng cần xác nhận
          </h1>
          <p className="mt-2 text-xs text-slate-500 sm:text-sm">
            Vui lòng chọn phòng, ngày giờ nhận trả phòng từ trang chi tiết cơ sở lưu trú hoặc phòng trọ trước khi xác nhận.
          </p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="mt-5 rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-teal-800 sm:text-sm"
          >
            Quay về trang chủ
          </button>
        </div>
      </div>
    );
  }

  const faqList = isViewing ? VIEWING_FAQ_ITEMS : STAY_FAQ_ITEMS;
  const visibleFaqs = showAllFaq ? faqList : faqList.slice(0, 3);

  const scheduleDisplay = draft?.scheduleText || formatViDate(draft?.checkInDate) || 'Theo thỏa thuận';

  const voucherDiscountAmount = !isViewing ? Number(voucherApplied?.discountAmount || 0) : 0;
  const appliedVoucherCode = !isViewing
    ? String(voucherApplied?.code || '').trim().toUpperCase()
    : '';

  const fallbackTotalDisplay =
    draft?.totalText || (draft?.totalAmount > 0 ? formatVND(draft.totalAmount) : 'Miễn phí');

  const baseAfterPromo =
    !isViewing && baseOrderAmount > 0
      ? Math.max(0, baseOrderAmount - promoDiscountAmount)
      : parsedDraftTotal;

  const computedFinalAmount =
    !isViewing && (baseOrderAmount > 0 || promoDiscountAmount > 0 || voucherDiscountAmount > 0)
      ? Math.max(0, baseAfterPromo - voucherDiscountAmount)
      : parsedDraftTotal;

  const totalDisplay = isViewing
    ? fallbackTotalDisplay
    : baseOrderAmount > 0 || promoDiscountAmount > 0 || voucherDiscountAmount > 0
      ? formatVND(computedFinalAmount)
      : fallbackTotalDisplay;

  const originalTotalDisplay =
    !isViewing && baseOrderAmount > computedFinalAmount
      ? formatVND(baseOrderAmount)
      : draft?.originalTotalText && draft.originalTotalText !== totalDisplay
        ? draft.originalTotalText
        : '';

  const checkInSummary = isViewing
    ? draft?.scheduleText || formatViDate(rawPayload?.viewingSchedule?.viewingDate) || '--'
    : rawPayload?.hourlyBooking
      ? `${formatViDate(rawPayload.hourlyBooking.bookingDate)} (${rawPayload.hourlyBooking.checkInTime})`
      : rawPayload?.overnightOrDailyBooking?.checkInDate
        ? formatViDate(rawPayload.overnightOrDailyBooking.checkInDate)
        : scheduleDisplay;

  const checkOutSummary = isViewing
    ? draft?.modeLabel || 'Xem trực tiếp'
    : rawPayload?.hourlyBooking
      ? `${formatViDate(rawPayload.hourlyBooking.bookingDate)} (${rawPayload.hourlyBooking.checkOutTime})`
      : rawPayload?.overnightOrDailyBooking?.checkOutDate
        ? formatViDate(rawPayload.overnightOrDailyBooking.checkOutDate)
        : '--';

  const roomCountOrType = isViewing
    ? '1 phòng'
    : String(
        rawPayload?.hourlyBooking?.roomQuantity ||
          rawPayload?.overnightOrDailyBooking?.roomQuantity ||
          1
      );

  async function handleApplyVoucher() {
    if (isViewing) return;
    const code = voucherCode.trim().toUpperCase();
    if (!code) {
      setVoucherError('Vui lòng nhập mã voucher.');
      return;
    }

    setVoucherLoading(true);
    setVoucherError('');
    try {
      const orderValue =
        baseAfterPromo > 0
          ? baseAfterPromo
          : baseOrderAmount > 0
            ? baseOrderAmount
            : parseVndNumber(fallbackTotalDisplay);
      const res = await api.vouchers.preview({
        code,
        orderValue,
        accommodationId: rawPayload?.accommodationId || null,
        roomId: rawPayload?.roomId || null,
        rentalRoomId: rawPayload?.rentalRoomId || null,
        hostId: rawPayload?.hostId || null,
        bookingMode: rawPayload?.stayBookingMode || null,
      });
      setVoucherApplied(res?.data || null);
      setVoucherCode(code);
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

  async function handleConfirmSubmit(e) {
    if (e) e.preventDefault();
    setErrorMsg('');

    const token = getAuthToken();
    if (!token) {
      navigate('/login');
      return;
    }

    const cleanName = guestName.trim();
    const cleanPhone = guestPhone.trim();
    if (!cleanName || !cleanPhone) {
      setErrorMsg('Vui lòng nhập đầy đủ họ tên và số điện thoại người nhận phòng.');
      return;
    }

    if (!agreedTerms) {
      setErrorMsg('Vui lòng xác nhận đồng ý thông tin đặt chỗ trước khi hoàn tất.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...draft.payload,
        guestInfo: {
          fullName: cleanName,
          phone: cleanPhone,
          ...(guestEmail.trim() ? { email: guestEmail.trim() } : {}),
        },
      };

      if (!isViewing) {
        if (appliedVoucherCode) {
          payload.voucherCode = appliedVoucherCode;
        } else {
          delete payload.voucherCode;
        }
      }

      if (payload.viewingSchedule && note.trim()) {
        payload.viewingSchedule = {
          ...payload.viewingSchedule,
          note: note.trim(),
        };
      } else if (note.trim()) {
        payload.note = note.trim();
      }

      const res = await api.bookings.create(payload);
      const created = res?.data || {};
      const finalAmount =
        created?.profitSummary?.customerTotal ??
        created?.totalAmount ??
        totalDisplay;

      setConfirmedBooking({
        bookingCode:
          created.bookingCode || String(created._id || 'ATB-OK').slice(-8).toUpperCase(),
        status: created.status || 'CONFIRMED',
        guestName: cleanName,
        guestPhone: cleanPhone,
        guestEmail: guestEmail.trim(),
        note: note.trim(),
        voucherCode: !isViewing ? created?.appliedVoucher?.code || appliedVoucherCode || '' : '',
        voucherDiscount: !isViewing
          ? Number(created?.appliedVoucher?.discountAmount ?? voucherDiscountAmount ?? 0)
          : 0,
        totalLabel: typeof finalAmount === 'number' ? formatVND(finalAmount) : String(finalAmount),
      });
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể hoàn tất đặt phòng. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-100/80 text-slate-800 antialiased">
      {confirmedBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg overflow-hidden rounded-lg bg-white shadow-2xl">
            <div className="px-6 pb-7 pt-9 text-center sm:px-9">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500 text-white shadow-md">
                <Check size={32} strokeWidth={3} />
              </div>

              <h2 className="mt-5 text-lg font-extrabold text-slate-900 sm:text-xl">
                {isViewing
                  ? 'Tuyệt vời, lịch hẹn của bạn đã được đặt!'
                  : 'Tuyệt vời, bạn đã đặt phòng thành công!'}
              </h2>
              <p className="mt-1 text-sm font-bold text-slate-800">
                Dưới đây là thông tin chi tiết dành cho bạn
              </p>
              <div className="mt-2 inline-block rounded-full bg-emerald-50 px-3 py-0.5 font-mono text-xs font-bold text-emerald-700">
                Mã đặt chỗ: #{confirmedBooking.bookingCode}
              </div>

              <div className="my-6 border-t border-dashed border-slate-200" />

              <div className="flex flex-col items-start gap-4 text-left sm:flex-row">
                {draft?.coverImage ? (
                  <img
                    src={draft.coverImage}
                    alt={draft.title}
                    className="h-28 w-full shrink-0 rounded-md border border-slate-200 object-cover sm:w-36"
                  />
                ) : (
                  <div className="flex h-28 w-full shrink-0 items-center justify-center rounded-md bg-teal-800 text-white sm:w-36">
                    <Building2 size={28} />
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <h3 className="line-clamp-1 text-base font-bold text-slate-900">
                    {draft?.title}
                  </h3>
                  <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                    {draft?.address || draft?.roomName || 'ATB LAND'}
                  </p>

                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {isViewing ? 'NGÀY HẸN' : 'NHẬN PHÒNG'}
                      </div>
                      <div className="mt-0.5 text-xs font-bold text-slate-800">
                        {checkInSummary}
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {isViewing ? 'HÌNH THỨC' : 'TRẢ PHÒNG'}
                      </div>
                      <div className="mt-0.5 text-xs font-bold text-slate-800">
                        {checkOutSummary}
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {isViewing ? 'SỐ LƯỢNG' : 'PHÒNG'}
                      </div>
                      <div className="mt-0.5 text-xs font-bold text-slate-800">
                        {roomCountOrType}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        ĐIỆN THOẠI
                      </div>
                      <div className="mt-0.5 truncate text-xs font-bold text-slate-800">
                        {confirmedBooking.guestPhone}
                      </div>
                    </div>

                    <div className="col-span-2">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {confirmedBooking.guestEmail ? 'EMAIL' : 'TỔNG THANH TOÁN'}
                      </div>
                      <div className="mt-0.5 truncate text-xs font-bold text-slate-800">
                        {confirmedBooking.guestEmail
                          ? confirmedBooking.guestEmail.toUpperCase()
                          : confirmedBooking.totalLabel}
                      </div>
                    </div>
                  </div>

                  {confirmedBooking.voucherCode && (
                    <div className="mt-2.5 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800">
                      Đã áp dụng voucher{' '}
                      <span className="font-mono font-bold">{confirmedBooking.voucherCode}</span>
                      {confirmedBooking.voucherDiscount > 0
                        ? ` (-${formatVND(confirmedBooking.voucherDiscount)})`
                        : ''}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4 sm:flex-row sm:px-9">
              <button
                type="button"
                onClick={() => navigate('/my-bookings')}
                className="w-full rounded-full bg-slate-500 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-teal-600 sm:w-auto"
              >
                Xem đơn đặt phòng
              </button>

              <button
                type="button"
                onClick={() => navigate('/')}
                className="w-full rounded-full bg-teal-600 px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-xs transition hover:bg-teal-700 sm:w-auto"
              >
                Về trang chủ
              </button>
            </div>
          </div>
        </div>
      )}

      <section className="mx-auto max-w-6xl px-4 pb-16 pt-7 sm:px-6 lg:px-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 hover:underline sm:text-sm"
          >
            <ArrowLeft size={15} />
            <span>Quay lại chọn phòng / giờ</span>
          </button>

          <span className="rounded-full border border-teal-200 bg-white px-3 py-1 text-xs font-bold text-teal-800 shadow-2xs">
            Bước 2 / 2 • Kiểm tra &amp; Đặt phòng
          </span>
        </div>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <div className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-teal-600 text-white shadow-sm">
                <Check size={26} strokeWidth={3} />
              </div>

              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-extrabold uppercase tracking-wide text-teal-600 sm:text-xl">
                  {isViewing ? 'XÁC NHẬN ĐẶT LỊCH HẸN XEM PHÒNG' : 'XÁC NHẬN ĐẶT PHÒNG'}
                </h2>
                <p className="mt-1 text-xs text-slate-600 sm:text-sm">
                  Đơn đặt phòng của bạn gần hoàn tất! Vui lòng kiểm tra thông tin liên hệ và bấm xác nhận để đặt phòng.
                </p>
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
                {errorMsg}
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6">
              <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
                {isViewing ? 'Chi tiết lịch hẹn' : 'Chi tiết đặt phòng'}
              </h2>

              <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    TRẠNG THÁI
                  </div>
                  <div className="mt-1 font-mono text-xs font-bold text-slate-900 sm:text-sm">
                    {isViewing ? 'ĐẶT LỊCH' : 'ĐẶT PHÒNG'}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    LOẠI HÌNH
                  </div>
                  <div className="mt-1 text-xs font-semibold text-slate-800 sm:text-sm">
                    {draft?.categoryLabel || (isViewing ? 'Phòng trọ' : 'Lưu trú')}
                  </div>
                </div>

                <div className="col-span-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    HẠNG PHÒNG / GÓI DỊCH VỤ
                  </div>
                  <div className="mt-1 text-xs font-semibold text-teal-800 sm:text-sm">
                    {[draft?.roomName, draft?.modeLabel].filter(Boolean).join(' • ') ||
                      (isViewing ? 'Xem trực tiếp tại chỗ' : 'Tiêu chuẩn')}
                  </div>
                </div>

                <div className="col-span-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    CƠ SỞ LƯU TRÚ / ĐỊA CHỈ
                  </div>
                  <div className="mt-1 text-xs font-semibold text-slate-900 sm:text-sm">
                    {draft?.title}
                  </div>
                  {draft?.address && (
                    <div className="mt-0.5 text-xs text-slate-500">{draft.address}</div>
                  )}
                </div>

                <div className="col-span-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {isViewing ? 'THỜI GIAN HẸN XEM' : 'THỜI GIAN NHẬN / TRẢ PHÒNG'}
                  </div>
                  <div className="mt-1 text-xs font-bold text-slate-900 sm:text-sm">
                    {scheduleDisplay}
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6">
              <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
                {isViewing ? 'Thông tin người đặt lịch xem' : 'Thông tin khách nhận phòng'}
              </h2>

              <form id="booking-confirm-form" onSubmit={handleConfirmSubmit} className="mt-4 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <User size={12} className="text-teal-700" />
                      <span>Họ và tên *</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="Nhập họ và tên..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-teal-600 sm:text-sm"
                    />
                  </div>

                  <div>
                    <label className="mb-1 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <Phone size={12} className="text-teal-700" />
                      <span>Số điện thoại *</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      placeholder="Nhập số điện thoại..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-teal-600 sm:text-sm"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Email nhận xác nhận
                    </label>
                    <input
                      type="email"
                      value={guestEmail}
                      onChange={(e) => setGuestEmail(e.target.value)}
                      placeholder="email@example.com"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-teal-600 sm:text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <FileText size={12} className="text-teal-700" />
                    <span>Ghi chú cho chủ cơ sở / lễ tân</span>
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Ví dụ: Nhận phòng đúng giờ, cần hỗ trợ chỗ đậu xe..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-teal-600 sm:text-sm"
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={agreedTerms}
                    onChange={(e) => setAgreedTerms(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  <span>
                    Tôi xác nhận các thông tin đặt chỗ trên là chính xác và đồng ý thanh toán trực tiếp tại chỗ ở khi nhận phòng.
                  </span>
                </label>

                <div className="pt-1 sm:hidden">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-xl bg-emerald-500 px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-600 disabled:opacity-60"
                  >
                    {submitting
                      ? 'Đang đặt...'
                      : isViewing
                        ? 'Đặt lịch hẹn ngay'
                        : 'Đặt phòng ngay'}
                  </button>
                </div>
              </form>
            </div>

            <div className="flex items-start gap-3.5 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-2xs">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                <Bell size={18} />
              </div>
              <p className="text-xs leading-relaxed text-slate-600">
                Nếu cần hỗ trợ sau khi đặt phòng hoặc hỗ trợ nhận phòng gấp, vui lòng liên hệ tổng đài hỗ trợ{' '}
                <strong className="text-slate-800">ATB LAND</strong> hoặc kiểm tra trực tiếp trong mục{' '}
                <button
                  type="button"
                  onClick={() => navigate('/my-bookings')}
                  className="font-bold text-teal-700 hover:underline"
                >
                  Đơn đặt phòng của tôi
                </button>
                .
              </p>
            </div>

            <div className="flex items-start gap-3.5 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-2xs">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <ShieldCheck size={18} />
              </div>
              <div className="text-xs leading-relaxed text-slate-600">
                <div className="font-extrabold text-slate-900">
                  Cam kết xác thực chính chủ • Không thu cọc online!
                </div>
                <p className="mt-0.5">
                  Đơn đặt chỗ của bạn được bảo vệ theo quy chế minh bạch ATB LAND: giữ phòng tự động và thanh toán trực tiếp khi đến nơi.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/quy-che-phap-ly')}
                  className="mt-1 inline-block font-bold text-teal-700 hover:underline"
                >
                  Xem quy chế &amp; chính sách bảo vệ khách hàng
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6">
              <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
                Câu hỏi thường gặp
              </h2>

              <div className="mt-4 space-y-4">
                {visibleFaqs.map((item, idx) => (
                  <div key={idx} className="space-y-1">
                    <h3 className="text-xs font-bold text-slate-900 sm:text-sm">{item.q}</h3>
                    <p className="text-xs leading-relaxed text-slate-500">{item.a}</p>
                  </div>
                ))}
              </div>

              {faqList.length > 3 && (
                <div className="mt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowAllFaq((prev) => !prev)}
                    className="text-xs font-bold text-teal-700 hover:underline"
                  >
                    {showAllFaq ? 'Thu gọn câu hỏi' : 'Xem thêm câu hỏi'}
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="sticky top-20 lg:col-span-4">
            <div className="space-y-3">
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
                <div className="border-b border-slate-100 p-4 sm:p-5">
                  <h2 className="line-clamp-2 text-base font-extrabold text-slate-900">
                    {draft?.title}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {[draft?.categoryLabel, draft?.roomName].filter(Boolean).join(' • ') ||
                      (isViewing ? 'Lịch hẹn xem trọ' : 'Đặt phòng lưu trú')}
                  </p>
                </div>

                <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-5">
                  {draft?.coverImage ? (
                    <img
                      src={draft.coverImage}
                      alt={draft.title}
                      className="h-11 w-11 shrink-0 rounded-lg border border-slate-200 object-cover"
                    />
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-teal-800 text-white">
                      <Building2 size={18} />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-bold text-slate-900">
                      {draft?.roomName || draft?.title}
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      {draft?.address || 'Xác thực chính chủ ATB LAND'}
                    </div>
                  </div>
                </div>

                <div className="border-b border-slate-100 px-4 py-3 sm:px-5">
                  <button
                    type="button"
                    onClick={() => setScheduleExpanded((prev) => !prev)}
                    className="flex w-full items-center justify-between py-1 text-left"
                  >
                    <div>
                      <div className="text-xs font-extrabold text-slate-900">
                        {scheduleDisplay}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {draft?.modeLabel || (isViewing ? 'Xem phòng trực tiếp' : 'Đặt phòng tiêu chuẩn')}
                      </div>
                    </div>
                    <ChevronDown
                      size={16}
                      className={`shrink-0 text-slate-400 transition-transform ${
                        scheduleExpanded ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {scheduleExpanded && draft?.address && (
                    <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-slate-50 px-2.5 py-2 text-[11px] text-slate-600">
                      <MapPin size={13} className="mt-0.5 shrink-0 text-teal-700" />
                      <span>{draft.address}</span>
                    </div>
                  )}
                </div>

                <div className="space-y-2.5 p-4 sm:p-5">
                  {!isViewing && (
                    <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                      <label className="flex items-center gap-1.5 font-bold text-slate-700">
                        <TicketPercent size={14} className="text-teal-700" />
                        <span>Mã ưu đãi / Voucher</span>
                      </label>
                      <div className="flex gap-2">
                        <input
                          value={voucherCode}
                          onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                          placeholder="Nhập mã voucher..."
                          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-bold uppercase outline-none focus:border-teal-600"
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
                      {voucherError && (
                        <p className="text-[11px] font-semibold text-rose-600">{voucherError}</p>
                      )}
                      {appliedVoucherCode && (
                        <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-700">
                          <span>Mã {appliedVoucherCode}</span>
                          <span>
                            {voucherDiscountAmount > 0
                              ? `-${formatVND(voucherDiscountAmount)}`
                              : 'Đã áp dụng'}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>{draft?.estimateLabel || 'Giá phòng / gói chọn'}</span>
                    <div className="text-right">
                      <div className="font-semibold text-slate-900">
                        {originalTotalDisplay || totalDisplay}
                      </div>
                      {originalTotalDisplay && (
                        <div className="text-[11px] text-slate-400 line-through">
                          {originalTotalDisplay}
                        </div>
                      )}
                    </div>
                  </div>

                  {!isViewing && promoDiscountAmount > 0 && (
                    <div className="flex items-center justify-between text-xs font-semibold text-rose-600">
                      <span>{promoLabel}</span>
                      <span>-{formatVND(promoDiscountAmount)}</span>
                    </div>
                  )}

                  {appliedVoucherCode && (
                    <div className="flex items-center justify-between text-xs font-semibold text-emerald-700">
                      <span>Voucher ({appliedVoucherCode})</span>
                      <span>
                        {voucherDiscountAmount > 0
                          ? `-${formatVND(voucherDiscountAmount)}`
                          : 'Đã áp dụng'}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>Tiền cọc online</span>
                    <span className="font-semibold text-emerald-700">0 ₫</span>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>Phí dịch vụ ATB LAND</span>
                    <span className="font-semibold text-slate-900">Miễn phí</span>
                  </div>

                  <div className="flex items-baseline justify-between border-t border-slate-100 pt-3">
                    <span className="text-sm font-extrabold text-slate-900">Tổng cộng</span>
                    <div className="text-right">
                      <span className="text-lg font-extrabold text-slate-900">{totalDisplay}</span>
                      {originalTotalDisplay && (
                        <div className="text-[11px] font-medium text-slate-400 line-through">
                          {originalTotalDisplay}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      form="booking-confirm-form"
                      disabled={submitting}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-600 disabled:opacity-60"
                    >
                      <CheckCircle2 size={18} />
                      <span>
                        {submitting
                          ? 'Đang đặt...'
                          : isViewing
                            ? 'Đặt lịch hẹn'
                            : 'Đặt phòng'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => navigate('/quy-che-phap-ly')}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-2xs transition hover:border-teal-300"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                    <Info size={18} />
                  </div>
                  <div className="text-xs">
                    <div className="font-bold text-slate-900">
                      Xem quy định nhận phòng &amp; chính sách lưu trú
                    </div>
                    <div className="text-[11px] font-semibold text-teal-700">ATB LAND</div>
                  </div>
                </div>
                <ChevronRight size={16} className="shrink-0 text-slate-400" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}