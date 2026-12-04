import { useMemo, useState } from 'react';
import { Ban, CheckCircle2, Edit3, Search, X } from 'lucide-react';
import Button from '../../components/ui/Button';
import DataTable from '../../components/ui/DataTable';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useAuth } from '../../hooks/useAuth';
import { api, API_BASE_URL, getAuthToken } from '../../api';
import { formatDateVN, formatVND } from '../../lib/utils';

const STATUS_OPTIONS = [
  { value: 'PENDING', label: 'Chờ xác nhận', badge: 'bg-amber-100 text-amber-800 border-amber-200' },
  { value: 'CONFIRMED', label: 'Đã xác nhận', badge: 'bg-teal-100 text-teal-800 border-teal-200' },
  { value: 'CHECKED_IN', label: 'Khách đã nhận phòng', badge: 'bg-sky-100 text-sky-800 border-sky-200' },
  { value: 'COMPLETED', label: 'Hoàn thành', badge: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  { value: 'CANCELLED', label: 'Đã hủy', badge: 'bg-rose-100 text-rose-800 border-rose-200' },
  { value: 'NO_SHOW', label: 'Khách không đến', badge: 'bg-slate-200 text-slate-700 border-slate-300' },
];

function getStatusMeta(status) {
  const key = String(status || 'CONFIRMED').toUpperCase();
  return (
    STATUS_OPTIONS.find((s) => s.value === key) || {
      value: key,
      label: key,
      badge: 'bg-slate-100 text-slate-700 border-slate-200',
    }
  );
}

function toInputDate(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val).slice(0, 10);
  return d.toISOString().slice(0, 10);
}

function getBookingTimeLabel(row) {
  if (row.bookingType === 'VIEWING') {
    return `${formatDateVN(row.viewingSchedule?.appointmentTime)} ${
      row.viewingSchedule?.timeSlot ? `(${row.viewingSchedule.timeSlot})` : ''
    }`;
  }
  if (row.stayBookingMode === 'HOURLY' && row.hourlyBooking) {
    return `${formatDateVN(row.hourlyBooking.bookingDate)} • ${
      row.hourlyBooking.checkInTime || ''
    } (${row.hourlyBooking.durationHours}h)`;
  }
  return `${formatDateVN(row.overnightOrDailyBooking?.checkInDate)} → ${formatDateVN(
    row.overnightOrDailyBooking?.checkOutDate
  )}`;
}

function getCustomerTotal(row) {
  if (row.bookingType !== 'STAY') return 0;
  if (row.profitSummary?.customerTotal !== undefined) return row.profitSummary.customerTotal;
  if (row.stayBookingMode === 'HOURLY') return row.hourlyBooking?.estimatedTotal || 0;
  return row.overnightOrDailyBooking?.estimatedTotal || 0;
}

async function patchBookingRequest(path, body) {
  if (path.endsWith('/status') && api.bookings?.updateStatus) {
    const id = path.replace('/bookings/', '').replace('/status', '');
    return api.bookings.updateStatus(id, body);
  }
  if (!path.endsWith('/status') && api.bookings?.update) {
    const id = path.replace('/bookings/', '');
    return api.bookings.update(id, body);
  }
  const token = getAuthToken();
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    throw new Error(json.message || 'Cập nhật đơn đặt phòng thất bại.');
  }
  return json;
}

export default function HostBookingsPage() {
  const { user } = useAuth();
  const [phone, setPhone] = useState('');
  const [submittedPhone, setSubmittedPhone] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [reloadTick, setReloadTick] = useState(0);
  const [updatingId, setUpdatingId] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  // Modal chỉnh sửa
  const [editingRow, setEditingRow] = useState(null);
  const [editForm, setEditForm] = useState({
    fullName: '',
    phone: '',
    status: 'CONFIRMED',
    bookingDate: '',
    checkInTime: '',
    checkOutTime: '',
    durationHours: 2,
    checkInDate: '',
    checkOutDate: '',
    appointmentDate: '',
    timeSlot: '',
    note: '',
  });
  const [savingEdit, setSavingEdit] = useState(false);

  // Modal hủy đơn
  const [cancellingRow, setCancellingRow] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [submittingCancel, setSubmittingCancel] = useState(false);

  const { data, loading } = useAsyncData(async () => {
    const currentUserId = String(user?.id || user?._id || '');
    const isAdmin = String(user?.role || '').toUpperCase() === 'ADMIN';

    const [bookingsRes, accRes, rentalRes] = await Promise.all([
      api.bookings.getAll(submittedPhone ? { phone: submittedPhone } : {}),
      api.accommodations.getMine().catch(() => ({ data: [] })),
      api.rentalRooms.getMine().catch(() => ({ data: [] })),
    ]);

    if (isAdmin || !currentUserId) {
      return bookingsRes.data || [];
    }

    const myAccIds = new Set(
      (accRes.data || [])
        .filter((a) => String(typeof a.hostId === 'object' ? a.hostId?._id : a.hostId) === currentUserId)
        .map((a) => String(a._id))
    );
    const myRentalIds = new Set(
      (rentalRes.data || [])
        .filter((r) => String(typeof r.hostId === 'object' ? r.hostId?._id : r.hostId) === currentUserId)
        .map((r) => String(r._id))
    );

    return (bookingsRes.data || []).filter((b) => {
      const aId = typeof b.accommodationId === 'object' ? b.accommodationId?._id : b.accommodationId;
      const rId = typeof b.rentalRoomId === 'object' ? b.rentalRoomId?._id : b.rentalRoomId;
      return myAccIds.has(String(aId)) || myRentalIds.has(String(rId));
    });
  }, [submittedPhone, user?.id, user?._id, user?.role, reloadTick]);

  const filteredData = useMemo(() => {
    const list = data || [];
    if (statusFilter === 'ALL') return list;
    return list.filter((item) => String(item.status || 'CONFIRMED').toUpperCase() === statusFilter);
  }, [data, statusFilter]);

  function notify(text, isError = false) {
    setFeedback({ type: isError ? 'error' : 'success', text });
    setTimeout(() => setFeedback({ type: '', text: '' }), 3500);
  }

  async function handleQuickStatusChange(row, nextStatus) {
    if (nextStatus === 'CANCELLED') {
      setCancellingRow(row);
      setCancelReason(row.cancelReason || '');
      return;
    }
    setUpdatingId(row._id);
    try {
      await patchBookingRequest(`/bookings/${row._id}/status`, { status: nextStatus });
      notify(`Đã cập nhật trạng thái đơn #${row.bookingCode} → ${getStatusMeta(nextStatus).label}`);
      setReloadTick((t) => t + 1);
    } catch (err) {
      notify(err.message, true);
    } finally {
      setUpdatingId('');
    }
  }

  function openEditModal(row) {
    setEditingRow(row);
    setEditForm({
      fullName: row.guestInfo?.fullName || '',
      phone: row.guestInfo?.phone || '',
      status: String(row.status || 'CONFIRMED').toUpperCase(),
      bookingDate: toInputDate(row.hourlyBooking?.bookingDate),
      checkInTime: row.hourlyBooking?.checkInTime || '',
      checkOutTime: row.hourlyBooking?.checkOutTime || '',
      durationHours: Number(row.hourlyBooking?.durationHours || 2),
      checkInDate: toInputDate(row.overnightOrDailyBooking?.checkInDate),
      checkOutDate: toInputDate(row.overnightOrDailyBooking?.checkOutDate),
      appointmentDate: toInputDate(row.viewingSchedule?.appointmentTime),
      timeSlot: row.viewingSchedule?.timeSlot || '',
      note: row.note || row.viewingSchedule?.note || '',
    });
  }

  async function handleSaveEdit(e) {
    e.preventDefault();
    if (!editingRow) return;
    setSavingEdit(true);
    try {
      const payload = {
        status: editForm.status,
        note: editForm.note,
        guestInfo: {
          fullName: editForm.fullName,
          phone: editForm.phone,
        },
      };

      if (editingRow.bookingType === 'VIEWING') {
        payload.viewingSchedule = {
          ...(editForm.appointmentDate ? { appointmentTime: `${editForm.appointmentDate}T09:00:00` } : {}),
          timeSlot: editForm.timeSlot,
          note: editForm.note,
        };
      } else if (editingRow.stayBookingMode === 'HOURLY') {
        payload.hourlyBooking = {
          bookingDate: editForm.bookingDate,
          checkInTime: editForm.checkInTime,
          checkOutTime: editForm.checkOutTime,
          durationHours: Number(editForm.durationHours || 2),
        };
      } else {
        payload.overnightOrDailyBooking = {
          checkInDate: editForm.checkInDate,
          checkOutDate: editForm.checkOutDate,
        };
      }

      await patchBookingRequest(`/bookings/${editingRow._id}`, payload);
      notify(`Đã cập nhật đơn #${editingRow.bookingCode}`);
      setEditingRow(null);
      setReloadTick((t) => t + 1);
    } catch (err) {
      notify(err.message, true);
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmCancel(e) {
    e.preventDefault();
    if (!cancellingRow) return;
    setSubmittingCancel(true);
    try {
      await patchBookingRequest(`/bookings/${cancellingRow._id}/status`, {
        status: 'CANCELLED',
        cancelReason: cancelReason.trim() || 'Chủ cơ sở hủy đơn',
      });
      notify(`Đã hủy đơn #${cancellingRow.bookingCode}`);
      setCancellingRow(null);
      setCancelReason('');
      setReloadTick((t) => t + 1);
    } catch (err) {
      notify(err.message, true);
    } finally {
      setSubmittingCancel(false);
    }
  }

  const columns = [
    {
      header: 'Mã đơn',
      render: (row) => (
        <div>
          <div className="font-mono font-bold text-slate-900">{row.bookingCode}</div>
          <div className="text-[11px] text-slate-500">{row.accommodationId?.title || ''}</div>
        </div>
      ),
    },
    {
      header: 'Khách hàng',
      render: (row) => (
        <div>
          <div className="font-semibold text-slate-900">{row.guestInfo?.fullName || '—'}</div>
          <div className="text-xs text-slate-500">{row.guestInfo?.phone || ''}</div>
        </div>
      ),
    },
    {
      header: 'Phòng & Gói đã chọn',
      render: (row) =>
        row.bookingType === 'STAY' ? (
          <div>
            <div className="font-medium text-slate-800">
              Phòng {row.selectedSelection?.roomNumber || '—'} •{' '}
              {row.selectedSelection?.packageName || '—'}
            </div>
            <div className="text-xs text-slate-500">{row.stayBookingMode}</div>
          </div>
        ) : (
          <span className="text-xs font-semibold text-indigo-700">Lịch hẹn xem phòng trọ</span>
        ),
    },
    {
      header: 'Thời gian',
      render: (row) => <span className="text-xs text-slate-700">{getBookingTimeLabel(row)}</span>,
    },
    {
      header: 'Khách trả / Host nhận',
      render: (row) =>
        row.bookingType === 'STAY' ? (
          <div>
            <div className="font-semibold text-slate-900">
              Host nhận: {formatVND(row.profitSummary?.hostSubtotal ?? getCustomerTotal(row))}
            </div>
            <div className="text-xs text-slate-500">
              Khách trả: {formatVND(getCustomerTotal(row))}
            </div>
          </div>
        ) : (
          <span className="text-xs font-medium text-slate-500">Hẹn xem phòng</span>
        ),
    },
    {
      header: 'Trạng thái',
      render: (row) => {
        const meta = getStatusMeta(row.status);
        return (
          <div className="space-y-1">
            <select
              disabled={updatingId === row._id}
              value={meta.value}
              onChange={(e) => handleQuickStatusChange(row, e.target.value)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-bold outline-none ${meta.badge}`}
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-white text-slate-800">
                  {opt.label}
                </option>
              ))}
            </select>
            {row.cancelReason && meta.value === 'CANCELLED' && (
              <div className="max-w-[160px] truncate text-[11px] text-rose-600" title={row.cancelReason}>
                Lý do: {row.cancelReason}
              </div>
            )}
          </div>
        );
      },
    },
    {
      header: 'Thao tác',
      render: (row) => {
        const isCancelled = String(row.status || '').toUpperCase() === 'CANCELLED';
        return (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => openEditModal(row)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-teal-500 hover:text-teal-700"
            >
              <Edit3 size={13} /> Sửa
            </button>
            {!isCancelled && (
              <button
                type="button"
                onClick={() => {
                  setCancellingRow(row);
                  setCancelReason('');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              >
                <Ban size={13} /> Hủy
              </button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Đơn đặt phòng &amp; Lịch hẹn của tôi</h1>
          <p className="text-sm text-slate-500">
            Tiếp nhận, cập nhật trạng thái, chỉnh sửa &amp; hủy đơn lưu trú hoặc lịch xem phòng trọ
          </p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSubmittedPhone(phone.trim());
          }}
          className="flex gap-2"
        >
          <input
            placeholder="Tra cứu theo SĐT..."
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <Button type="submit">
            <Search size={16} /> Tìm
          </Button>
        </form>
      </div>

      {/* Bộ lọc trạng thái */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
            statusFilter === 'ALL'
              ? 'bg-slate-900 text-white'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          Tất cả ({(data || []).length})
        </button>
        {STATUS_OPTIONS.map((opt) => {
          const count = (data || []).filter(
            (x) => String(x.status || 'CONFIRMED').toUpperCase() === opt.value
          ).length;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setStatusFilter(opt.value)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                statusFilter === opt.value
                  ? 'bg-teal-700 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {opt.label} ({count})
            </button>
          );
        })}
      </div>

      {feedback.text && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-semibold ${
            feedback.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <CheckCircle2 size={16} />
          <span>{feedback.text}</span>
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-400">
          Đang tải...
        </div>
      ) : (
        <DataTable columns={columns} data={filteredData} />
      )}

      {/* MODAL CHỈNH SỬA ĐẶT PHÒNG */}
      {editingRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Chỉnh sửa đơn #{editingRow.bookingCode}
                </h2>
                <p className="text-xs text-slate-500">{editingRow.accommodationId?.title || ''}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-bold text-slate-700">Tên khách hàng</label>
                  <input
                    required
                    value={editForm.fullName}
                    onChange={(e) => setEditForm((f) => ({ ...f, fullName: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">Số điện thoại</label>
                  <input
                    required
                    value={editForm.phone}
                    onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-700">Trạng thái đơn</label>
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm((f) => ({ ...f, status: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {editingRow.bookingType === 'VIEWING' ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">Ngày hẹn xem</label>
                    <input
                      type="date"
                      value={editForm.appointmentDate}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, appointmentDate: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">Khung giờ hẹn</label>
                    <input
                      value={editForm.timeSlot}
                      onChange={(e) => setEditForm((f) => ({ ...f, timeSlot: e.target.value }))}
                      placeholder="VD: 09:00 - 10:00"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              ) : editingRow.stayBookingMode === 'HOURLY' ? (
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">Ngày nhận phòng</label>
                    <input
                      type="date"
                      value={editForm.bookingDate}
                      onChange={(e) => setEditForm((f) => ({ ...f, bookingDate: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">Giờ đến</label>
                    <input
                      value={editForm.checkInTime}
                      onChange={(e) => setEditForm((f) => ({ ...f, checkInTime: e.target.value }))}
                      placeholder="14:00"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">Số giờ thuê</label>
                    <input
                      type="number"
                      min={1}
                      max={24}
                      value={editForm.durationHours}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, durationHours: Number(e.target.value) }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">Ngày nhận phòng</label>
                    <input
                      type="date"
                      value={editForm.checkInDate}
                      onChange={(e) => setEditForm((f) => ({ ...f, checkInDate: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">Ngày trả phòng</label>
                    <input
                      type="date"
                      value={editForm.checkOutDate}
                      onChange={(e) => setEditForm((f) => ({ ...f, checkOutDate: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block font-bold text-slate-700">Ghi chú xử lý</label>
                <textarea
                  rows={2}
                  value={editForm.note}
                  onChange={(e) => setEditForm((f) => ({ ...f, note: e.target.value }))}
                  placeholder="Ghi chú của lễ tân / chủ cơ sở..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingRow(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {savingEdit ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL XÁC NHẬN HỦY ĐẶT PHÒNG */}
      {cancellingRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-base font-extrabold text-rose-700">
              Hủy đặt phòng #{cancellingRow.bookingCode}
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Sau khi hủy, khung giờ/ngày của phòng{' '}
              <strong>{cancellingRow.selectedSelection?.roomNumber || ''}</strong> sẽ được mở lại trên hệ thống.
            </p>

            <form onSubmit={handleConfirmCancel} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-bold text-slate-700">Lý do hủy đơn</label>
                <textarea
                  rows={3}
                  required
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="VD: Khách báo hủy lịch, hết phòng trống..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCancellingRow(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-bold text-slate-700 hover:bg-slate-50"
                >
                  Quay lại
                </button>
                <button
                  type="submit"
                  disabled={submittingCancel}
                  className="rounded-lg bg-rose-600 px-4 py-2 font-bold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  {submittingCancel ? 'Đang hủy...' : 'Xác nhận hủy đơn'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}