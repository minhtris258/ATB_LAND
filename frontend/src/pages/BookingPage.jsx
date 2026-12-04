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
} from 'lucide-react';
import { api, API_BASE_URL, getAuthToken } from '../api';
import { formatVND } from '../lib/utils';

const STATUS_META = {
  PENDING: {
    label: 'Chờ xác nhận',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
    icon: AlertCircle,
  },
  CONFIRMED: {
    label: 'Đã xác nhận',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    icon: CheckCircle2,
  },
  CHECKED_IN: {
    label: 'Đang lưu trú',
    badgeClass: 'border-sky-200 bg-sky-50 text-sky-800',
    icon: CheckCircle2,
  },
  COMPLETED: {
    label: 'Hoàn thành',
    badgeClass: 'border-slate-200 bg-slate-100 text-slate-700',
    icon: CheckCircle2,
  },
  CANCELLED: {
    label: 'Đã hủy',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-700',
    icon: XCircle,
  },
};

const STAY_MODE_LABELS = {
  HOURLY: 'Theo giờ',
  OVERNIGHT: 'Qua đêm',
  DAILY: 'Theo ngày',
};

function formatViDate(dateInput) {
  if (!dateInput) return '';
  const raw = String(dateInput).split('T')[0];
  const parts = raw.split('-');
  if (parts.length !== 3) return raw;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function normalizeBooking(raw) {
  const bookingType = String(raw.bookingType || (raw.rentalRoomId ? 'VIEWING' : 'STAY')).toUpperCase();
  const status = String(raw.status || 'PENDING').toUpperCase();

  const acc = typeof raw.accommodationId === 'object' ? raw.accommodationId : null;
  const rental = typeof raw.rentalRoomId === 'object' ? raw.rentalRoomId : null;
  const room = typeof raw.roomId === 'object' ? raw.roomId : null;
  const pkg = typeof raw.ratePackageId === 'object' ? raw.ratePackageId : null;

  const isViewing = bookingType === 'VIEWING';
  const targetObj = isViewing ? rental : acc;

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
      raw.overnightOrDailyBooking?.stayMode ||
      (raw.hourlyBooking ? 'HOURLY' : 'OVERNIGHT')
  ).toUpperCase();

  let scheduleText = '';
  if (isViewing) {
    const apptDate = formatViDate(raw.viewingSchedule?.appointmentTime || raw.viewingDate);
    const slot = raw.viewingSchedule?.timeSlot || '';
    scheduleText = [apptDate, slot].filter(Boolean).join(' • ') || 'Theo lịch hẹn';
  } else if (stayMode === 'HOURLY' && raw.hourlyBooking) {
    const d = formatViDate(raw.hourlyBooking.bookingDate);
    const inT = raw.hourlyBooking.checkInTime || '';
    const outT = raw.hourlyBooking.checkOutTime || '';
    const hrs = raw.hourlyBooking.durationHours ? ` (${raw.hourlyBooking.durationHours} giờ)` : '';
    scheduleText = `${d} • ${inT} - ${outT}${hrs}`;
  } else {
    const od = raw.overnightOrDailyBooking || {};
    const inD = formatViDate(od.checkInDate || raw.checkInDate);
    const outD = formatViDate(od.checkOutDate || raw.checkOutDate);
    scheduleText = inD && outD ? `${inD} → ${outD}` : inD || 'Linh hoạt';
  }

  const totalAmount = Number(
    raw.pricing?.totalCustomerPrice ??
      raw.totalAmount ??
      raw.totalPrice ??
      pkg?.customerPrice ??
      pkg?.price ??
      rental?.pricing?.monthlyRent ??
      0
  );

  const detailUrl = isViewing
    ? `/rental-rooms/${rental?.slug || rental?._id || raw.rentalRoomId || ''}`
    : `/accommodation/${acc?.slug || acc?._id || raw.accommodationId || ''}`;

  return {
    id: String(raw._id || raw.id),
    bookingCode: raw.bookingCode || String(raw._id || '').slice(-8).toUpperCase(),
    bookingType,
    isViewing,
    stayMode,
    stayModeLabel: isViewing ? 'Hẹn xem phòng' : STAY_MODE_LABELS[stayMode] || stayMode,
    status,
    title,
    address,
    coverImage,
    roomName: room?.name || raw.roomName || '',
    packageName: pkg?.name || raw.packageName || '',
    scheduleText,
    totalAmount,
    detailUrl,
    note: raw.note || raw.customerNote || '',
    createdAt: raw.createdAt ? formatViDate(raw.createdAt) : '',
  };
}

export default function BookingPage() {
  const navigate = useNavigate();

  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [typeFilter, setTypeFilter] = useState('ALL'); // 'ALL' | 'STAY' | 'VIEWING'
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [keyword, setKeyword] = useState('');
  const [cancellingId, setCancellingId] = useState('');
  const [toasts, setToasts] = useState([]);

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
      let res = null;
      if (typeof api.bookings?.getMyBookings === 'function') {
        res = await api.bookings.getMyBookings();
      } else if (typeof api.bookings?.getAll === 'function') {
        res = await api.bookings.getAll();
      } else {
        const rawFetch = await fetch(`${API_BASE_URL}/bookings/my-bookings`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        res = await rawFetch.json();
      }

      const rawList = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res)
          ? res
          : [];
      setBookings(rawList.map(normalizeBooking));
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể tải danh sách đặt chỗ của bạn.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBookings();
  }, []);

  async function handleCancelBooking(item) {
    if (!item || cancellingId) return;
    const confirmed = window.confirm(
      `Bạn chắc chắn muốn hủy mã đặt chỗ ${item.bookingCode} (${item.title})?`
    );
    if (!confirmed) return;

    const token = getAuthToken();
    setCancellingId(item.id);
    try {
      if (typeof api.bookings?.cancel === 'function') {
        await api.bookings.cancel(item.id);
      } else if (typeof api.bookings?.updateStatus === 'function') {
        await api.bookings.updateStatus(item.id, { status: 'CANCELLED' });
      } else {
        const res = await fetch(`${API_BASE_URL}/bookings/${item.id}/cancel`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || json?.success === false) {
          throw new Error(json?.message || 'Hủy đơn không thành công.');
        }
      }

      setBookings((prev) =>
        prev.map((b) => (b.id === item.id ? { ...b, status: 'CANCELLED' } : b))
      );
      showToast(`Đã hủy thành công mã ${item.bookingCode}.`);
    } catch (err) {
      showToast(err?.message || 'Không thể hủy đơn lúc này.', true);
    } finally {
      setCancellingId('');
    }
  }

  const stats = useMemo(() => {
    return {
      total: bookings.length,
      stay: bookings.filter((b) => !b.isViewing).length,
      viewing: bookings.filter((b) => b.isViewing).length,
      active: bookings.filter((b) => ['PENDING', 'CONFIRMED', 'CHECKED_IN'].includes(b.status))
        .length,
    };
  }, [bookings]);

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
          b.roomName.toLowerCase().includes(q);
        if (!matched) return false;
      }
      return true;
    });
  }, [bookings, typeFilter, statusFilter, keyword]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 antialiased">
      {/* Toast thông báo */}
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

      {/* Header trang quản lý đặt phòng & lịch hẹn */}
      <section className="bg-gradient-to-br from-slate-900 via-teal-900 to-teal-700 pb-12 pt-10 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-teal-200">
                ATB LAND • Quản lý đặt chỗ
              </span>
              <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">
                Đặt phòng &amp; Lịch hẹn xem phòng
              </h1>
              <p className="mt-1 text-xs text-teal-100 sm:text-sm">
                Theo dõi trạng thái nhận phòng theo giờ, qua đêm, theo ngày và lịch hẹn xem trọ trực tiếp
              </p>
            </div>

            <button
              type="button"
              onClick={loadBookings}
              disabled={loading}
              className="inline-flex items-center gap-2 self-start rounded-xl bg-white/15 px-4 py-2.5 text-xs font-bold text-white backdrop-blur-xs transition hover:bg-white/25 disabled:opacity-50 sm:self-auto sm:text-sm"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
              <span>Làm mới dữ liệu</span>
            </button>
          </div>

          {/* Thẻ thống kê nhanh */}
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-xs">
              <div className="text-xs text-teal-100">Tổng giao dịch</div>
              <div className="mt-1 text-2xl font-extrabold">{stats.total}</div>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-xs">
              <div className="text-xs text-teal-100">Đang hiệu lực</div>
              <div className="mt-1 text-2xl font-extrabold text-emerald-300">{stats.active}</div>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-xs">
              <div className="text-xs text-teal-100">Đặt phòng lưu trú</div>
              <div className="mt-1 text-2xl font-extrabold">{stats.stay}</div>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-xs">
              <div className="text-xs text-teal-100">Lịch hẹn xem trọ</div>
              <div className="mt-1 text-2xl font-extrabold">{stats.viewing}</div>
            </div>
          </div>
        </div>
      </section>

      {/* Bộ lọc & Danh sách đơn */}
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        {errorMsg && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 sm:text-sm">
            {errorMsg}
          </div>
        )}

        {/* Thanh công cụ lọc */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            {/* Tab phân loại */}
            <div className="flex flex-wrap gap-2">
              {[
                { key: 'ALL', label: `Tất cả (${stats.total})` },
                { key: 'STAY', label: `Lưu trú KS / Resort / Homestay (${stats.stay})` },
                { key: 'VIEWING', label: `Lịch hẹn xem phòng trọ (${stats.viewing})` },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setTypeFilter(tab.key)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
                    typeFilter === tab.key
                      ? 'bg-teal-700 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-teal-50 hover:text-teal-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Ô tìm kiếm mã đơn / tên chỗ ở */}
            <div className="relative w-full lg:w-72">
              <Search
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Tìm mã đơn, tên chỗ ở..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs font-medium text-slate-800 outline-none focus:border-teal-600 focus:bg-white sm:text-sm"
              />
            </div>
          </div>

          {/* Lọc theo trạng thái */}
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <span className="text-xs font-bold text-slate-500">Trạng thái:</span>
            {[
              { key: 'ALL', label: 'Tất cả' },
              { key: 'PENDING', label: 'Chờ xác nhận' },
              { key: 'CONFIRMED', label: 'Đã xác nhận' },
              { key: 'CHECKED_IN', label: 'Đang lưu trú' },
              { key: 'COMPLETED', label: 'Hoàn thành' },
              { key: 'CANCELLED', label: 'Đã hủy' },
            ].map((st) => (
              <button
                key={st.key}
                type="button"
                onClick={() => setStatusFilter(st.key)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  statusFilter === st.key
                    ? 'border-teal-700 bg-teal-50 text-teal-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        {/* Danh sách kết quả */}
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-14 text-center text-sm text-slate-400">
            Đang tải danh sách đặt phòng &amp; lịch hẹn...
          </div>
        ) : filteredBookings.length > 0 ? (
          <div className="space-y-4">
            {filteredBookings.map((item) => {
              const stMeta = STATUS_META[item.status] || STATUS_META.PENDING;
              const StatusIcon = stMeta.icon;
              const canCancel = item.status === 'PENDING' || item.status === 'CONFIRMED';

              return (
                <article
                  key={item.id}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs transition hover:border-teal-400 hover:shadow-md"
                >
                  <div className="flex flex-col justify-between gap-4 p-4 sm:p-5 lg:flex-row lg:items-center">
                    {/* Cột trái: Ảnh + Thông tin chỗ ở */}
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                      <div className="h-28 w-full shrink-0 overflow-hidden rounded-xl bg-slate-100 sm:w-40">
                        {item.coverImage ? (
                          <img
                            src={item.coverImage}
                            alt={item.title}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-teal-700 to-slate-800 text-white">
                            {item.isViewing ? <Home size={22} /> : <Building2 size={22} />}
                            <span className="mt-1 text-[10px] font-bold">ATB LAND</span>
                          </div>
                        )}
                      </div>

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

                        <h2
                          onClick={() => navigate(item.detailUrl)}
                          className="cursor-pointer text-base font-extrabold text-slate-900 transition hover:text-teal-700"
                        >
                          {item.title}
                        </h2>

                        {item.address && (
                          <p className="flex items-center gap-1.5 text-xs text-slate-500">
                            <MapPin size={13} className="shrink-0 text-teal-700" />
                            <span className="line-clamp-1">{item.address}</span>
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-xs font-semibold text-slate-700">
                          <span className="inline-flex items-center gap-1.5">
                            {item.isViewing ? (
                              <Calendar size={13} className="text-teal-700" />
                            ) : (
                              <Clock size={13} className="text-teal-700" />
                            )}
                            {item.scheduleText}
                          </span>

                          {(item.roomName || item.packageName) && (
                            <span className="inline-flex items-center gap-1 text-slate-600">
                              <BedDouble size={13} className="text-teal-700" />
                              {[item.roomName, item.packageName].filter(Boolean).join(' • ')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Cột phải: Giá & Thao tác */}
                    <div className="flex flex-row items-center justify-between gap-4 border-t border-slate-100 pt-3 lg:flex-col lg:items-end lg:border-t-0 lg:pt-0">
                      <div className="lg:text-right">
                        <div className="text-[11px] text-slate-500">
                          {item.isViewing ? 'Giá thuê tham khảo' : 'Tổng dự kiến (thanh toán tại chỗ)'}
                        </div>
                        <div className="text-lg font-extrabold text-teal-700">
                          {item.totalAmount > 0
                            ? `${formatVND(item.totalAmount)}${item.isViewing ? '/tháng' : ''}`
                            : 'Miễn phí hẹn xem'}
                        </div>
                        <div className="text-[10px] font-semibold text-emerald-700">
                          Không thu cọc online
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => navigate(item.detailUrl)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 transition hover:border-teal-600 hover:bg-white hover:text-teal-700"
                        >
                          <span>Xem chỗ ở</span>
                          <ArrowUpRight size={13} />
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
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-14 text-center">
            <h3 className="text-base font-bold text-slate-900">
              Bạn chưa có đơn đặt phòng hoặc lịch hẹn nào phù hợp
            </h3>
            <p className="mt-1 text-xs text-slate-500 sm:text-sm">
              Khám phá danh sách phòng trọ, khách sạn, homestay &amp; resort để đặt giữ chỗ miễn phí.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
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