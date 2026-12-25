import { useMemo, useRef, useState } from 'react';
import {
  BadgePercent,
  Plus,
  Pencil,
  Trash2,
  X,
  CheckCircle2,
  Eye,
  EyeOff,
  Search,
  Lock,
} from 'lucide-react';
import Button from '../../components/ui/Button';
import DataTable from '../../components/ui/DataTable';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../api';
import { formatDateVN, formatVND } from '../../lib/utils';

const BOOKING_MODE_OPTIONS = [
  { value: 'HOURLY', label: 'Theo giờ' },
  { value: 'OVERNIGHT', label: 'Qua đêm' },
  { value: 'DAILY', label: 'Theo ngày' },
];

function toInputDate(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

const INITIAL_FORM = {
  name: '',
  description: '',
  discountType: 'PERCENT',
  discountValue: 10,
  maxDiscountAmount: '',
  scope: 'SPECIFIC_ACCOMMODATIONS',
  accommodationIds: [],
  rentalRoomIds: [],
  bookingModes: ['HOURLY', 'OVERNIGHT', 'DAILY'],
  startDate: new Date().toISOString().slice(0, 10),
  endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  isActive: true,
};

export default function HostPromotionsPage() {
  const { user } = useAuth();
  const currentUserId = String(user?.id || user?._id || '');
  const formRef = useRef(null);

  const [tab, setTab] = useState('MINE'); // MINE | PLATFORM
  const [searchText, setSearchText] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const { data, loading, reload } = useAsyncData(async () => {
    const [promoRes, accRes, rentalRes] = await Promise.all([
      api.promotions.getAll(),
      api.accommodations.getMine().catch(() => ({ data: [] })),
      api.rentalRooms.getMine().catch(() => ({ data: [] })),
    ]);

    const myAccs = (accRes.data || []).filter((a) => {
      const ownerId = typeof a.hostId === 'object' ? a.hostId?._id : a.hostId;
      return !currentUserId || String(ownerId) === currentUserId;
    });
    const myRentals = (rentalRes.data || []).filter((r) => {
      const ownerId = typeof r.hostId === 'object' ? r.hostId?._id : r.hostId;
      return !currentUserId || String(ownerId) === currentUserId;
    });

    return {
      promotions: promoRes.data || [],
      myAccs,
      myRentals,
    };
  }, [currentUserId]);

  function notify(text, isError = false) {
    setFeedback({ type: isError ? 'error' : 'success', text });
    setTimeout(() => setFeedback({ type: '', text: '' }), 3500);
  }

  function openCreateForm() {
    setEditingId(null);
    setForm({
      ...INITIAL_FORM,
      accommodationIds: (data?.myAccs || []).map((a) => a._id),
    });
    setShowForm(true);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  function openEditForm(row) {
    setEditingId(row._id);
    setForm({
      name: row.name || '',
      description: row.description || '',
      discountType: row.discountType || 'PERCENT',
      discountValue: Number(row.discountValue || 0),
      maxDiscountAmount: row.maxDiscountAmount ?? '',
      scope: row.scope === 'SPECIFIC_RENTAL_ROOMS' ? 'SPECIFIC_RENTAL_ROOMS' : 'SPECIFIC_ACCOMMODATIONS',
      accommodationIds: (row.accommodationIds || []).map((x) => (typeof x === 'object' ? x._id : x)),
      rentalRoomIds: (row.rentalRoomIds || []).map((x) => (typeof x === 'object' ? x._id : x)),
      bookingModes:
        Array.isArray(row.bookingModes) && row.bookingModes.length > 0
          ? row.bookingModes
          : ['HOURLY', 'OVERNIGHT', 'DAILY'],
      startDate: toInputDate(row.startDate),
      endDate: toInputDate(row.endDate),
      isActive: row.isActive !== false,
    });
    setShowForm(true);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  function toggleId(field, id) {
    setForm((prev) => {
      const exists = prev[field].includes(id);
      return {
        ...prev,
        [field]: exists ? prev[field].filter((x) => x !== id) : [...prev[field], id],
      };
    });
  }

  function toggleMode(mode) {
    setForm((prev) => {
      const exists = prev.bookingModes.includes(mode);
      const next = exists
        ? prev.bookingModes.filter((m) => m !== mode)
        : [...prev.bookingModes, mode];
      return { ...prev, bookingModes: next.length > 0 ? next : [mode] };
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        ownerType: 'HOST',
        hostId: currentUserId || undefined,
        discountType: form.discountType,
        discountValue: Number(form.discountValue || 0),
        maxDiscountAmount:
          form.discountType === 'PERCENT' && form.maxDiscountAmount !== ''
            ? Number(form.maxDiscountAmount)
            : null,
        scope: form.scope,
        accommodationIds: form.scope === 'SPECIFIC_ACCOMMODATIONS' ? form.accommodationIds : [],
        rentalRoomIds: form.scope === 'SPECIFIC_RENTAL_ROOMS' ? form.rentalRoomIds : [],
        bookingModes: form.bookingModes,
        startDate: form.startDate,
        endDate: form.endDate,
        isActive: Boolean(form.isActive),
      };

      if (editingId) {
        await api.promotions.update(editingId, payload);
        notify('Đã cập nhật ưu đãi của bạn!');
      } else {
        await api.promotions.create(payload);
        notify('Đã tạo ưu đãi mới (chi phí do Host chịu).');
      }
      setShowForm(false);
      setEditingId(null);
      await reload();
    } catch (err) {
      notify(err.message || 'Lỗi lưu ưu đãi', true);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleActive(row) {
    try {
      await api.promotions.update(row._id, { isActive: !row.isActive });
      notify(row.isActive ? `Đã tắt "${row.name}"` : `Đã bật "${row.name}"`);
      await reload();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleDelete(row) {
    if (!window.confirm(`Xác nhận xóa ưu đãi "${row.name}"?`)) return;
    try {
      await api.promotions.remove(row._id);
      notify(`Đã xóa "${row.name}"`);
      await reload();
    } catch (err) {
      notify(err.message, true);
    }
  }

  const filteredList = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return (data?.promotions || []).filter((item) => {
      const isMine =
        item.ownerType === 'HOST' &&
        (!currentUserId ||
          String(typeof item.hostId === 'object' ? item.hostId?._id : item.hostId) ===
            currentUserId);
      if (tab === 'MINE' && !isMine) return false;
      if (tab === 'PLATFORM' && item.ownerType !== 'ADMIN') return false;
      if (!q) return true;
      return item.name?.toLowerCase().includes(q) || item.description?.toLowerCase().includes(q);
    });
  }, [data?.promotions, tab, searchText, currentUserId]);

  const columns = [
    {
      header: 'Chương trình ưu đãi',
      render: (row) => (
        <div>
          <div className="font-bold text-slate-900">{row.name}</div>
          {row.description && (
            <div className="max-w-[260px] truncate text-xs text-slate-500">{row.description}</div>
          )}
        </div>
      ),
    },
    {
      header: 'Chi phí',
      render: (row) => {
        const isPlatform = row.ownerType === 'ADMIN' || row.costBearer === 'PLATFORM';
        return (
          <span
            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
              isPlatform
                ? 'border-blue-200 bg-blue-50 text-blue-700'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            {isPlatform ? 'Sàn tài trợ (Giữ tiền Host)' : 'Host tự chịu'}
          </span>
        );
      },
    },
    {
      header: 'Mức giảm',
      render: (row) => (
        <div className="font-extrabold text-emerald-700">
          {row.discountType === 'PERCENT'
            ? `-${row.discountValue}%`
            : `-${formatVND(row.discountValue)}`}
        </div>
      ),
    },
    {
      header: 'Thời gian',
      render: (row) => (
        <div className="text-xs text-slate-700">
          {formatDateVN(row.startDate)} → {formatDateVN(row.endDate)}
        </div>
      ),
    },
    {
      header: 'Trạng thái',
      render: (row) => (
        <span
          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
            row.isActive
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-slate-300 bg-slate-100 text-slate-600'
          }`}
        >
          {row.isActive ? 'Đang chạy' : 'Đã tắt'}
        </span>
      ),
    },
    {
      header: 'Thao tác',
      render: (row) => {
        if (row.ownerType === 'ADMIN') {
          return (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400">
              <Lock size={12} /> Admin quản lý
            </span>
          );
        }
        return (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => openEditForm(row)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-teal-500 hover:text-teal-700"
            >
              <Pencil size={13} /> Sửa
            </button>
            <button
              type="button"
              onClick={() => handleToggleActive(row)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {row.isActive ? <EyeOff size={13} /> : <Eye size={13} />}
            </button>
            <button
              type="button"
              onClick={() => handleDelete(row)}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <Trash2 size={13} />
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('MINE')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              tab === 'MINE'
                ? 'bg-teal-700 text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            Ưu đãi của tôi (Host chịu)
          </button>
          <button
            type="button"
            onClick={() => setTab('PLATFORM')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              tab === 'PLATFORM'
                ? 'bg-blue-600 text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            Ưu đãi từ Sàn (Không trừ tiền Host)
          </button>
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Tìm ưu đãi..."
              className="rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-teal-600"
            />
          </div>
        </div>

        <Button onClick={openCreateForm} className="w-full justify-center sm:w-auto">
          <Plus size={16} /> Tạo ưu đãi Host
        </Button>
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

      {showForm && (
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="space-y-4 rounded-3xl border border-teal-200 bg-white p-6 shadow-md"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <BadgePercent size={18} />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {editingId ? 'Sửa ưu đãi của bạn' : 'Tạo ưu đãi mới (Host tự chịu)'}
                </h2>
                <p className="text-xs text-slate-500">
                  Phần giảm giá của ưu đãi này sẽ được khấu trừ vào phần doanh thu của Host.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
            >
              <X size={18} />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-bold text-slate-700">Tên ưu đãi *</label>
              <input
                required
                placeholder="VD: Giảm 10% đặt phòng giữa tuần"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Loại giảm giá</label>
              <select
                value={form.discountType}
                onChange={(e) => setForm({ ...form, discountType: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              >
                <option value="PERCENT">Theo phần trăm (%)</option>
                <option value="FIXED">Số tiền cố định (VNĐ)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Giá trị giảm ({form.discountType === 'PERCENT' ? '%' : 'VNĐ'}) *
              </label>
              <input
                type="number"
                min="0"
                required
                value={form.discountValue}
                onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-bold text-emerald-700"
              />
            </div>

            {form.discountType === 'PERCENT' && (
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Giảm tối đa (VNĐ)</label>
                <input
                  type="number"
                  min="0"
                  placeholder="Không giới hạn"
                  value={form.maxDiscountAmount}
                  onChange={(e) => setForm({ ...form, maxDiscountAmount: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Phạm vi áp dụng</label>
              <select
                value={form.scope}
                onChange={(e) => setForm({ ...form, scope: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              >
                <option value="SPECIFIC_ACCOMMODATIONS">Cơ sở lưu trú của tôi</option>
                <option value="SPECIFIC_RENTAL_ROOMS">Phòng trọ / căn hộ của tôi</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Ngày bắt đầu *</label>
              <input
                type="date"
                required
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Ngày kết thúc *</label>
              <input
                type="date"
                required
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <span className="block text-xs font-bold text-slate-700">Chọn cơ sở áp dụng</span>
            <div className="flex flex-wrap gap-2">
              {(form.scope === 'SPECIFIC_RENTAL_ROOMS' ? data?.myRentals : data?.myAccs || []).map(
                (item) => {
                  const field =
                    form.scope === 'SPECIFIC_RENTAL_ROOMS' ? 'rentalRoomIds' : 'accommodationIds';
                  const checked = form[field].includes(item._id);
                  return (
                    <button
                      type="button"
                      key={item._id}
                      onClick={() => toggleId(field, item._id)}
                      className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                        checked
                          ? 'border-teal-600 bg-teal-50 text-teal-700'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {item.title}
                    </button>
                  );
                }
              )}
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              {BOOKING_MODE_OPTIONS.map((m) => {
                const active = form.bookingModes.includes(m.value);
                return (
                  <button
                    type="button"
                    key={m.value}
                    onClick={() => toggleMode(m.value)}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                className="h-4 w-4 accent-teal-700"
              />
              <span>Kích hoạt ưu đãi ngay</span>
            </label>

            <div className="flex gap-2">
              <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
                Hủy
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Đang lưu...' : editingId ? 'Lưu thay đổi' : 'Tạo ưu đãi'}
              </Button>
            </div>
          </div>
        </form>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-400">
          Đang tải danh sách ưu đãi...
        </div>
      ) : (
        <DataTable columns={columns} data={filteredList} />
      )}
    </div>
  );
}