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
  Building2,
  Layers,
  Home,
  Globe,
} from 'lucide-react';
import Button from '../../components/ui/Button';
import DataTable from '../../components/ui/DataTable';
import { useAsyncData } from '../../hooks/useAsyncData';
import { api } from '../../api';
import { formatDateVN, formatVND } from '../../lib/utils';

const SCOPE_META = {
  ALL_PLATFORM: { label: 'Toàn hệ thống', icon: Globe, badge: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  SPECIFIC_ACCOMMODATIONS: { label: 'Theo cơ sở lưu trú', icon: Building2, badge: 'bg-teal-50 text-teal-700 border-teal-200' },
  SPECIFIC_ROOMS: { label: 'Theo hạng phòng', icon: Layers, badge: 'bg-sky-50 text-sky-700 border-sky-200' },
  SPECIFIC_RENTAL_ROOMS: { label: 'Theo căn hộ / trọ', icon: Home, badge: 'bg-amber-50 text-amber-800 border-amber-200' },
};

const BOOKING_MODE_OPTIONS = [
  { value: 'HOURLY', label: 'Theo giờ' },
  { value: 'OVERNIGHT', label: 'Qua đêm' },
  { value: 'DAILY', label: 'Theo ngày' },
];

function toInputDateTime(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

const INITIAL_FORM = {
  name: '',
  description: '',
  ownerType: 'ADMIN',
  hostId: '',
  discountType: 'PERCENT',
  discountValue: 10,
  maxDiscountAmount: '',
  scope: 'ALL_PLATFORM',
  accommodationIds: [],
  roomIds: [],
  rentalRoomIds: [],
  bookingModes: ['HOURLY', 'OVERNIGHT', 'DAILY'],
  startDate: new Date().toISOString().slice(0, 10),
  endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  priority: 0,
  isActive: true,
};

export default function PromotionsPage() {
  const formRef = useRef(null);
  const [searchText, setSearchText] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  // Danh sách hạng phòng load theo cơ sở đang chọn khi scope = SPECIFIC_ROOMS
  const [selectedAccForRooms, setSelectedAccForRooms] = useState('');
  const [roomsOptions, setRoomsOptions] = useState([]);

  const { data, loading, reload } = useAsyncData(async () => {
    const [promoRes, accRes, rentalRes, userRes] = await Promise.all([
      api.promotions.getAll(),
      api.accommodations.getAll({ includeInactive: true }),
      api.rentalRooms.getAll({ includeInactive: true }),
      api.users.getAll({ role: 'HOST' }).catch(() => ({ data: [] })),
    ]);
    return {
      promotions: promoRes.data || [],
      accommodations: accRes.data || [],
      rentalRooms: rentalRes.data || [],
      hosts: userRes.data || [],
    };
  }, []);

  function notify(text, isError = false) {
    setFeedback({ type: isError ? 'error' : 'success', text });
    setTimeout(() => setFeedback({ type: '', text: '' }), 3500);
  }

  async function loadRoomsOfAcc(accId) {
    setSelectedAccForRooms(accId);
    if (!accId) {
      setRoomsOptions([]);
      return;
    }
    try {
      const res = await api.roomTypes.getByAccommodation(accId);
      setRoomsOptions(res.data || []);
    } catch {
      setRoomsOptions([]);
    }
  }

  function openCreateForm() {
    setEditingId(null);
    setForm(INITIAL_FORM);
    setSelectedAccForRooms('');
    setRoomsOptions([]);
    setShowForm(true);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  function openEditForm(row) {
    setEditingId(row._id);
    setForm({
      name: row.name || '',
      description: row.description || '',
      ownerType: row.ownerType || 'ADMIN',
      hostId: typeof row.hostId === 'object' ? row.hostId?._id || '' : row.hostId || '',
      discountType: row.discountType || 'PERCENT',
      discountValue: Number(row.discountValue || 0),
      maxDiscountAmount: row.maxDiscountAmount ?? '',
      scope: row.scope || 'ALL_PLATFORM',
      accommodationIds: (row.accommodationIds || []).map((x) => (typeof x === 'object' ? x._id : x)),
      roomIds: (row.roomIds || []).map((x) => (typeof x === 'object' ? x._id : x)),
      rentalRoomIds: (row.rentalRoomIds || []).map((x) => (typeof x === 'object' ? x._id : x)),
      bookingModes:
        Array.isArray(row.bookingModes) && row.bookingModes.length > 0
          ? row.bookingModes
          : ['HOURLY', 'OVERNIGHT', 'DAILY'],
      startDate: toInputDateTime(row.startDate),
      endDate: toInputDateTime(row.endDate),
      priority: Number(row.priority || 0),
      isActive: row.isActive !== false,
    });
    setShowForm(true);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  function toggleIdInArray(field, id) {
    setForm((prev) => {
      const exists = prev[field].includes(id);
      return {
        ...prev,
        [field]: exists ? prev[field].filter((x) => x !== id) : [...prev[field], id],
      };
    });
  }

  function toggleBookingMode(mode) {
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
        ownerType: form.ownerType,
        hostId: form.ownerType === 'HOST' ? form.hostId || null : null,
        discountType: form.discountType,
        discountValue: Number(form.discountValue || 0),
        maxDiscountAmount:
          form.discountType === 'PERCENT' && form.maxDiscountAmount !== ''
            ? Number(form.maxDiscountAmount)
            : null,
        scope: form.scope,
        accommodationIds: form.scope === 'SPECIFIC_ACCOMMODATIONS' ? form.accommodationIds : [],
        roomIds: form.scope === 'SPECIFIC_ROOMS' ? form.roomIds : [],
        rentalRoomIds: form.scope === 'SPECIFIC_RENTAL_ROOMS' ? form.rentalRoomIds : [],
        bookingModes: form.bookingModes,
        startDate: form.startDate,
        endDate: form.endDate,
        priority: Number(form.priority || 0),
        isActive: Boolean(form.isActive),
      };

      if (editingId) {
        await api.promotions.update(editingId, payload);
        notify('Đã cập nhật ưu đãi thành công!');
      } else {
        await api.promotions.create(payload);
        notify('Đã tạo chương trình ưu đãi mới!');
      }

      setShowForm(false);
      setEditingId(null);
      setForm(INITIAL_FORM);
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
      notify(row.isActive ? `Đã tạm tắt "${row.name}"` : `Đã bật "${row.name}"`);
      await reload();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleDelete(row) {
    if (!window.confirm(`Xác nhận xóa ưu đãi "${row.name}"?`)) return;
    try {
      await api.promotions.remove(row._id);
      notify(`Đã xóa ưu đãi "${row.name}"`);
      await reload();
    } catch (err) {
      notify(err.message, true);
    }
  }

  const filteredData = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return (data?.promotions || []).filter((item) => {
      if (ownerFilter !== 'ALL' && item.ownerType !== ownerFilter) return false;
      if (statusFilter === 'ACTIVE' && !item.isActive) return false;
      if (statusFilter === 'INACTIVE' && item.isActive) return false;
      if (!q) return true;
      return (
        item.name?.toLowerCase().includes(q) ||
        item.description?.toLowerCase().includes(q)
      );
    });
  }, [data?.promotions, searchText, ownerFilter, statusFilter]);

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
      header: 'Nguồn / Chịu chi phí',
      render: (row) => {
        const isPlatform = row.costBearer === 'PLATFORM' || row.ownerType === 'ADMIN';
        return (
          <div className="space-y-1">
            <span
              className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                isPlatform
                  ? 'border-blue-200 bg-blue-50 text-blue-700'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}
            >
              {isPlatform ? 'ADMIN • Sàn chịu' : 'HOST • Host chịu'}
            </span>
            {!isPlatform && row.hostId?.fullName && (
              <div className="text-[11px] text-slate-500">{row.hostId.fullName}</div>
            )}
          </div>
        );
      },
    },
    {
      header: 'Mức giảm',
      render: (row) => (
        <div>
          <div className="font-extrabold text-emerald-700">
            {row.discountType === 'PERCENT'
              ? `-${row.discountValue}%`
              : `-${formatVND(row.discountValue)}`}
          </div>
          {row.discountType === 'PERCENT' && row.maxDiscountAmount && (
            <div className="text-[11px] text-slate-500">
              Tối đa {formatVND(row.maxDiscountAmount)}
            </div>
          )}
        </div>
      ),
    },
    {
      header: 'Phạm vi áp dụng',
      render: (row) => {
        const meta = SCOPE_META[row.scope] || SCOPE_META.ALL_PLATFORM;
        const Icon = meta.icon;
        const count =
          row.scope === 'SPECIFIC_ACCOMMODATIONS'
            ? row.accommodationIds?.length || 0
            : row.scope === 'SPECIFIC_ROOMS'
              ? row.roomIds?.length || 0
              : row.scope === 'SPECIFIC_RENTAL_ROOMS'
                ? row.rentalRoomIds?.length || 0
                : null;
        return (
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badge}`}
          >
            <Icon size={12} />
            {meta.label}
            {count !== null ? ` (${count})` : ''}
          </span>
        );
      },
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
      render: (row) => (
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
            title={row.isActive ? 'Tạm tắt ưu đãi' : 'Bật lại ưu đãi'}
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
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Thanh tìm kiếm & lọc */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Tìm tên ưu đãi..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-teal-600 sm:w-64"
            />
          </div>

          <select
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-teal-600 sm:text-sm"
          >
            <option value="ALL">Tất cả nguồn</option>
            <option value="ADMIN">Admin (Sàn chịu)</option>
            <option value="HOST">Host (Host chịu)</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-teal-600 sm:text-sm"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="ACTIVE">Đang chạy</option>
            <option value="INACTIVE">Đã tắt</option>
          </select>
        </div>

        <Button onClick={openCreateForm} className="w-full justify-center sm:w-auto">
          <Plus size={16} /> Thêm ưu đãi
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

      {/* Form tạo / sửa ưu đãi */}
      {showForm && (
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="space-y-4 rounded-3xl border border-teal-200 bg-white p-6 shadow-md"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                <BadgePercent size={18} />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {editingId ? 'Chỉnh sửa chương trình ưu đãi' : 'Tạo ưu đãi giảm giá trực tiếp'}
                </h2>
                <p className="text-xs text-slate-500">
                  Ưu đãi Admin tạo do sàn chịu (tiền Host nhận không đổi). Ưu đãi Host tạo trừ vào phần Host.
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
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Tên ưu đãi *
              </label>
              <input
                required
                placeholder="VD: Giảm 15% đặt sớm mùa du lịch Huế"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Nguồn chịu chi phí *
              </label>
              <select
                value={form.ownerType}
                onChange={(e) => setForm({ ...form, ownerType: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-semibold"
              >
                <option value="ADMIN">ADMIN (Sàn chịu - giữ nguyên tiền Host)</option>
                <option value="HOST">HOST (Host tự chịu)</option>
              </select>
            </div>

            {form.ownerType === 'HOST' && (
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Áp dụng cho Host *
                </label>
                <select
                  required
                  value={form.hostId}
                  onChange={(e) => setForm({ ...form, hostId: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                >
                  <option value="">-- Chọn chủ cơ sở --</option>
                  {(data?.hosts || []).map((h) => (
                    <option key={h._id} value={h._id}>
                      {h.fullName} ({h.phone})
                    </option>
                  ))}
                </select>
              </div>
            )}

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
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Giảm tối đa (VNĐ, tùy chọn)
                </label>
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

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Độ ưu tiên</label>
              <input
                type="number"
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          {/* Phạm vi áp dụng */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Phạm vi áp dụng
                </label>
                <select
                  value={form.scope}
                  onChange={(e) => setForm({ ...form, scope: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold"
                >
                  <option value="ALL_PLATFORM">Toàn hệ thống</option>
                  <option value="SPECIFIC_ACCOMMODATIONS">Chọn khách sạn / resort / homestay</option>
                  <option value="SPECIFIC_ROOMS">Chọn từng hạng phòng</option>
                  <option value="SPECIFIC_RENTAL_ROOMS">Chọn căn hộ / phòng trọ</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Áp dụng cho hình thức đặt
                </label>
                <div className="flex flex-wrap gap-2 pt-1">
                  {BOOKING_MODE_OPTIONS.map((opt) => {
                    const active = form.bookingModes.includes(opt.value);
                    return (
                      <button
                        type="button"
                        key={opt.value}
                        onClick={() => toggleBookingMode(opt.value)}
                        className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                          active
                            ? 'border-teal-600 bg-teal-50 text-teal-700'
                            : 'border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {form.scope === 'SPECIFIC_ACCOMMODATIONS' && (
              <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-white p-3">
                {(data?.accommodations || []).map((acc) => (
                  <label
                    key={acc._id}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={form.accommodationIds.includes(acc._id)}
                      onChange={() => toggleIdInArray('accommodationIds', acc._id)}
                      className="accent-teal-700"
                    />
                    <span className="font-semibold text-slate-800">{acc.title}</span>
                    <span className="text-slate-400">({acc.category})</span>
                  </label>
                ))}
              </div>
            )}

            {form.scope === 'SPECIFIC_ROOMS' && (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
                <select
                  value={selectedAccForRooms}
                  onChange={(e) => loadRoomsOfAcc(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                >
                  <option value="">-- Chọn cơ sở để tải danh sách hạng phòng --</option>
                  {(data?.accommodations || []).map((acc) => (
                    <option key={acc._id} value={acc._id}>
                      {acc.title}
                    </option>
                  ))}
                </select>
                <div className="flex flex-wrap gap-2">
                  {roomsOptions.map((r) => {
                    const checked = form.roomIds.includes(r._id);
                    return (
                      <button
                        type="button"
                        key={r._id}
                        onClick={() => toggleIdInArray('roomIds', r._id)}
                        className={`rounded-full border px-3 py-1 text-xs font-medium ${
                          checked
                            ? 'border-sky-600 bg-sky-50 text-sky-700'
                            : 'border-slate-200 bg-slate-50 text-slate-700'
                        }`}
                      >
                        {r.name} ({r.roomType})
                      </button>
                    );
                  })}
                  {selectedAccForRooms && roomsOptions.length === 0 && (
                    <span className="text-xs text-slate-400">Cơ sở này chưa có hạng phòng.</span>
                  )}
                </div>
              </div>
            )}

            {form.scope === 'SPECIFIC_RENTAL_ROOMS' && (
              <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-white p-3">
                {(data?.rentalRooms || []).map((r) => (
                  <label
                    key={r._id}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={form.rentalRoomIds.includes(r._id)}
                      onChange={() => toggleIdInArray('rentalRoomIds', r._id)}
                      className="accent-teal-700"
                    />
                    <span className="font-semibold text-slate-800">{r.title}</span>
                    <span className="text-slate-400">({r.category})</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Mô tả chi tiết</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Ghi chú điều kiện áp dụng ưu đãi..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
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
                {submitting ? 'Đang lưu...' : editingId ? 'Cập nhật ưu đãi' : 'Tạo ưu đãi'}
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
        <DataTable columns={columns} data={filteredData} />
      )}
    </div>
  );
}