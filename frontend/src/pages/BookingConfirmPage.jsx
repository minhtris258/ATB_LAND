import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  Home,
  MapPin,
  Phone,
  ShieldCheck,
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

export default function BookingConfirmPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const draft = location.state?.bookingDraft || null;

  const storedUser = readStoredUser();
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

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmedBooking, setConfirmedBooking] = useState(null);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [confirmedBooking]);

  if (!draft && !confirmedBooking) {
    return (
      <div className="min-h-screen bg-slate-50 px-4 py-16 text-slate-800">
        <div className="mx-auto max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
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

  const isViewing = draft?.bookingType === 'VIEWING';

  async function handleConfirmSubmit(e) {
    e.preventDefault();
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

      setConfirmedBooking({
        bookingCode:
          created.bookingCode || String(created._id || 'ATB-OK').slice(-8).toUpperCase(),
        status: created.status || 'CONFIRMED',
        guestName: cleanName,
        guestPhone: cleanPhone,
        note: note.trim(),
      });
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể hoàn tất đặt phòng. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  }

  // BƯỚC 2: MÀN HÌNH BOOKING THÀNH CÔNG (CHỈ HIỆN SAU KHI XÁC NHẬN XONG)
  if (confirmedBooking) {
    return (
      <div className="min-h-screen bg-slate-50 px-4 py-10 text-slate-800 antialiased sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl overflow-hidden rounded-3xl border border-emerald-200 bg-white shadow-lg">
          <div className="bg-gradient-to-br from-teal-800 via-teal-700 to-emerald-700 px-6 py-8 text-center text-white sm:px-8">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white/15 backdrop-blur-xs">
              <CheckCircle2 size={32} className="text-emerald-200" />
            </div>
            <span className="mt-3 inline-block rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-100">
              {isViewing ? 'Đặt lịch hẹn thành công' : 'Booking thành công'}
            </span>
            <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">
              {isViewing
                ? 'Đã xác nhận lịch hẹn xem phòng!'
                : 'Đã xác nhận đặt phòng thành công!'}
            </h1>
            <p className="mt-1.5 text-xs text-teal-100 sm:text-sm">
              Mã đặt chỗ của bạn là{' '}
              <strong className="rounded bg-slate-950/40 px-2 py-0.5 font-mono text-white">
                #{confirmedBooking.bookingCode}
              </strong>
            </p>
          </div>

          <div className="space-y-5 p-6 sm:p-8">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Thông tin phiếu xác nhận
              </div>

              <div className="mt-3 space-y-2.5 text-xs sm:text-sm">
                <div className="flex items-start justify-between gap-4">
                  <span className="text-slate-500">Cơ sở / Chỗ ở:</span>
                  <strong className="text-right text-slate-900">{draft?.title}</strong>
                </div>

                {draft?.address && (
                  <div className="flex items-start justify-between gap-4">
                    <span className="text-slate-500">Địa chỉ:</span>
                    <span className="max-w-xs text-right font-medium text-slate-700">
                      {draft.address}
                    </span>
                  </div>
                )}

                {draft?.roomName && (
                  <div className="flex items-start justify-between gap-4">
                    <span className="text-slate-500">Hạng phòng / Gói:</span>
                    <strong className="text-right text-teal-800">
                      {[draft.roomName, draft.modeLabel].filter(Boolean).join(' • ')}
                    </strong>
                  </div>
                )}

                <div className="flex items-start justify-between gap-4">
                  <span className="text-slate-500">
                    {isViewing ? 'Thời gian hẹn xem:' : 'Thời gian lưu trú:'}
                  </span>
                  <strong className="text-right text-slate-900">{draft?.scheduleText}</strong>
                </div>

                <div className="flex items-start justify-between gap-4 border-t border-slate-200 pt-2.5">
                  <span className="text-slate-500">Người nhận phòng:</span>
                  <strong className="text-right text-slate-900">
                    {confirmedBooking.guestName} • {confirmedBooking.guestPhone}
                  </strong>
                </div>

                {confirmedBooking.note && (
                  <div className="flex items-start justify-between gap-4">
                    <span className="text-slate-500">Ghi chú:</span>
                    <span className="text-right text-slate-700">{confirmedBooking.note}</span>
                  </div>
                )}

                <div className="flex items-baseline justify-between gap-4 border-t border-slate-200 pt-3">
                  <span className="font-semibold text-slate-600">
                    {isViewing ? 'Giá thuê tham khảo:' : 'Tổng thanh toán tại chỗ:'}
                  </span>
                  <strong className="text-lg font-extrabold text-teal-700">
                    {draft?.totalText ||
                      (draft?.totalAmount > 0 ? formatVND(draft.totalAmount) : 'Miễn phí')}
                  </strong>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
              <ShieldCheck size={18} className="shrink-0 text-emerald-700" />
              <span>
                Không thu tiền cọc trước online • Bạn thanh toán trực tiếp tại chỗ ở khi nhận phòng.
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => navigate('/bookings')}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-xs font-extrabold text-white shadow-sm transition hover:bg-teal-800 sm:text-sm"
              >
                <ClipboardList size={16} />
                <span>Xem đơn đặt phòng của tôi</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('/')}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50 sm:text-sm"
              >
                <Home size={16} />
                <span>Về trang chủ</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // BƯỚC 1: MÀN HÌNH KIỂM TRA & XÁC NHẬN BOOKING
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 antialiased">
      <section className="mx-auto max-w-5xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
        <div className="mb-5 flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 hover:underline sm:text-sm"
          >
            <ArrowLeft size={16} />
            <span>Quay lại chỉnh sửa phòng / giờ</span>
          </button>
          <span className="rounded-full bg-teal-100 px-3 py-1 text-xs font-bold text-teal-800">
            Bước 2 / 2 • Xác nhận đặt chỗ
          </span>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Cột trái: Form xác nhận thông tin liên hệ & yêu cầu */}
          <form
            onSubmit={handleConfirmSubmit}
            className="space-y-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7 lg:col-span-7"
          >
            <div>
              <h2 className="text-xl   font-extrabold text-slate-900 sm:text-5xl ">
                {isViewing ? 'Xác nhận lịch hẹn xem phòng' : 'Xác nhận thông tin đặt phòng'}
              </h2>
              <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                Kiểm tra lại thông tin liên hệ và chi tiết đặt chỗ bên cạnh trước khi bấm xác nhận hoàn tất.
              </p>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
                {errorMsg}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <User size={14} className="text-teal-700" />
                  <span>Họ và tên người nhận phòng *</span>
                </label>
                <input
                  type="text"
                  required
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Nhập họ và tên..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-teal-600"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                    <Phone size={14} className="text-teal-700" />
                    <span>Số điện thoại liên hệ *</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    placeholder="Nhập số điện thoại..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    Email nhận xác nhận (không bắt buộc)
                  </label>
                  <input
                    type="email"
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder="email@example.com"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <FileText size={14} className="text-teal-700" />
                  <span>Ghi chú cho chủ cơ sở / lễ tân</span>
                </label>
                <textarea
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ví dụ: Nhận phòng đúng giờ, cần hỗ trợ chỗ đậu xe..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600"
                />
              </div>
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

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-teal-700 px-5 py-3.5 text-sm font-extrabold text-white shadow-md transition hover:bg-teal-800 disabled:opacity-60"
            >
              {submitting
                ? 'Đang xác nhận booking...'
                : isViewing
                  ? 'Xác nhận hoàn tất lịch hẹn'
                  : 'Xác nhận hoàn tất đặt phòng'}
            </button>
          </form>

          {/* Cột phải: Tóm tắt đơn đặt phòng */}
          <div className="lg:col-span-5">
            <div className="sticky top-20 space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-start gap-3.5 border-b border-slate-100 pb-4">
                {draft?.coverImage ? (
                  <img
                    src={draft.coverImage}
                    alt={draft.title}
                    className="h-20 w-24 shrink-0 rounded-xl border border-slate-200 object-cover"
                  />
                ) : (
                  <div className="flex h-20 w-24 shrink-0 items-center justify-center rounded-xl bg-teal-800 text-white">
                    <Building2 size={24} />
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <span className="rounded bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                    {draft?.categoryLabel || (isViewing ? 'Phòng trọ' : 'Lưu trú')}
                  </span>
                  <h2 className="mt-1 line-clamp-2 text-base font-extrabold text-slate-900">
                    {draft?.title}
                  </h2>
                  {draft?.address && (
                    <p className="mt-1 flex items-start gap-1 text-xs text-slate-500">
                      <MapPin size={13} className="mt-0.5 shrink-0 text-teal-700" />
                      <span className="line-clamp-2">{draft.address}</span>
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-2.5 text-xs sm:text-sm">
                {draft?.roomName && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Hạng phòng:</span>
                    <strong className="text-slate-900">{draft.roomName}</strong>
                  </div>
                )}

                {draft?.modeLabel && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Hình thức / Gói:</span>
                    <strong className="text-teal-800">{draft.modeLabel}</strong>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1 text-slate-500">
                    {isViewing ? <Calendar size={14} /> : <Clock size={14} />}
                    <span>{isViewing ? 'Lịch xem:' : 'Thời gian:'}</span>
                  </span>
                  <strong className="text-slate-900">
                    {draft?.scheduleText || formatViDate(draft?.checkInDate)}
                  </strong>
                </div>
              </div>

              <div className="rounded-2xl border border-teal-200 bg-teal-50 p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-600">
                    {draft?.estimateLabel || 'Tổng thanh toán dự kiến:'}
                  </span>
                  <strong className="text-xl font-extrabold text-teal-700">
                    {draft?.totalText ||
                      (draft?.totalAmount > 0 ? formatVND(draft.totalAmount) : 'Miễn phí')}
                  </strong>
                </div>
                <div className="mt-1 text-[11px] font-semibold text-emerald-700">
                  Không thu tiền cọc online • Thanh toán trực tiếp tại chỗ
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}