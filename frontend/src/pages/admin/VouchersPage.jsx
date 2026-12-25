import { useMemo, useRef, useState } from 'react';
import {
  TicketPercent,
  Plus,
  Pencil,
  Trash2,
  X,
  CheckCircle2,
  Search,
  Eye,
  EyeOff,
  Copy,
} from 'lucide-react';
import Button from '../../components/ui/Button';
import DataTable from '../../components/ui/DataTable';
import { useAsyncData } from '../../hooks/useAsyncData';
import { api } from '../../api';
import { formatDateVN, formatVND } from '../../lib/utils';

const SOURCE_META = {
  ADMIN_GLOBAL: { label: 'Toàn hệ thống (Sàn chịu)', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  ADMIN_ASSIGNED_TO_HOST: { label: 'Cấp cho Host (Sàn chịu)', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  HOST_CREATED: { label: 'Host tự tạo (Host chịu)', badge: 'bg-amber-50 text-amber-800 border-amber-200' },
};

function toInputDate(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

const INITIAL_FORM = {
  code: '',
  title: '',
  description: '',
  sourceType: 'ADMIN_GLOBAL',
  assignedHostId: '',
  discountType: 'FIXED',
  discountValue: 50000,
  maxDiscountAmount: '',
  minOrderValue: 300000,
  totalQuantity: 100,
  usageLimitPerUser: 1,
  scope: 'ALL_PLATFORM',
  accommodationIds: [],
  startDate: new Date().toISOString().slice(0, 10),
  endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  isActive: true,
};

export default function VouchersPage() {
  const formRef = useRef(null);
  const [searchText, setSearchText] = useState('');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const { data, loading, reload } = useAsyncData(async () => {
    const [voucherRes, hostRes, accRes] = await Promise.all([
      api.vouchers.getAll(),
      api.users.getAll({ role: 'HOST' }).catch(() => ({ data: [] })),
      api.accommodations.getAll({ includeInactive: true }),
    ]);
    return {
      vouchers: voucherRes.data || [],
      hosts: hostRes.data || [],
      accommodations: accRes.data || [],
    };
  }, []);

  function notify(text, isError = false) {
    setFeedback({ type: isError ? 'error' : 'success', text });
    setTimeout(() => setFeedback({ type: '', text: '' }), 3500);
  }

  function openCreateForm() {
    setEditingId(null);
    setForm(INITIAL_FORM);
    setShowForm(true);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  function openEditForm(row) {
    setEditingId(row._id);
    setForm({
      code: row.code || '',
      title: row.title || '',
      description: row.description || '',
      sourceType: row.sourceType || 'ADMIN_GLOBAL',
      assignedHostId:
        typeof row.assignedHostId === 'object'
          ? row.assignedHostId?._id || ''
          : row.assignedHostId || '',
      discountType: row.discountType || 'FIXED',
      discountValue: Number(row.discountValue || 0),
      maxDiscountAmount: row.maxDiscountAmount ?? '',
      minOrderValue: Number(row.minOrderValue || 0),
      totalQuantity: Number(row.totalQuantity || 1),
      usageLimitPerUser: Number(row.usageLimitPerUser || 1),
      scope: row.scope || 'ALL_PLATFORM',
      accommodationIds: (row.accommodationIds || []).map((x) => (typeof x === 'object' ? x._id : x)),
      startDate: toInputDate(row.startDate),
      endDate: toInputDate(row.endDate),
      isActive: row.isActive !== false,
    });
    setShowForm(true);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        code: form.code.trim().toUpperCase(),
        title: form.title.trim() || form.code.trim().toUpperCase(),
        description: form.description.trim(),
        sourceType: form.sourceType,
        assignedHostId:
          form.sourceType === 'ADMIN_ASSIGNED_TO_HOST' ? form.assignedHostId || null : null,
        discountType: form.discountType,
        discountValue: Number(form.discountValue || 0),
        maxDiscountAmount:
          form.discountType === 'PERCENT' && form.maxDiscountAmount !== ''
            ? Number(form.maxDiscountAmount)
            : null,
        minOrderValue: Number(form.minOrderValue || 0),
        totalQuantity: Math.max(1, Number(form.totalQuantity || 1)),
        usageLimitPerUser: Math.max(1, Number(form.usageLimitPerUser || 1)),
        scope: form.scope,
        accommodationIds: form.scope === 'SPECIFIC_ACCOMMODATIONS' ? form.accommodationIds : [],
        startDate: form.startDate,
        endDate: form.endDate,
        isActive: Boolean(form.isActive),
      };

      if (editingId) {
        await api.vouchers.update(editingId, payload);
        notify(`Đã cập nhật voucher ${payload.code}`);
      } else {
        await api.vouchers.create(payload);
        notify(`Đã phát hành voucher ${payload.code}`);
      }

      setShowForm(false);
      setEditingId(null);
      setForm(INITIAL_FORM);
      await reload();
    } catch (err) {
      notify(err.message || 'Lỗi khi lưu voucher', true);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleActive(row) {
    try {
      await api.vouchers.update(row._id, { isActive: !row.isActive });
      notify(row.isActive ? `Đã tắt mã ${row.code}` : `Đã kích hoạt mã ${row.code}`);
      await reload();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleDelete(row) {
    if (!window.confirm(`Xác nhận xóa voucher "${row.code}"?`)) return;
    try {
      await api.vouchers.remove(row._id);
      notify(`Đã xóa voucher ${row.code}`);
      await reload();
    } catch (err) {
      notify(err.message, true);
    }
  }

  function handleCopyCode(code) {
    navigator.clipboard?.writeText(code);
    notify(`Đã sao chép mã ${code}`);
  }

  const filteredData = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return (data?.vouchers || []).filter((item) => {
      if (sourceFilter !== 'ALL' && item.sourceType !== sourceFilter) return false;
      if (!q) return true;
      return (
        item.code?.toLowerCase().includes(q) ||
        item.title?.toLowerCase().includes(q)
      );
    });
  }, [data?.vouchers, searchText, sourceFilter]);

  const columns = [
    {
      header: 'Mã Voucher',
      render: (row) => (
        <div>
          <div className="flex items-center gap-1.5">
            <span className="rounded-lg bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold tracking-wider text-white">
              {row.code}
            </span>
            <button
              type="button"
              onClick={() => handleCopyCode(row.code)}
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              title="Sao chép mã"
            >
              <Copy size={12} />
            </button>
          </div>
          <div className="mt-0.5 text-xs font-medium text-slate-600">{row.title}</div>
        </div>
      ),
    },
    {
      header: 'Nguồn / Cấp cho Host',
      render: (row) => {
        const meta = SOURCE_META[row.sourceType] || SOURCE_META.ADMIN_GLOBAL;
        return (
          <div className="space-y-1">
            <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.badge}`}>
              {meta.label}
            </span>
            {row.assignedHostId?.fullName && (
              <div className="text-[11px] text-slate-500">Host: {row.assignedHostId.fullName}</div>
            )}
          </div>
        );
      },
    },
    {
      header: 'Giá trị giảm',
      render: (row) => (
        <div>
          <div className="font-extrabold text-emerald-700">
            {row.discountType === 'PERCENT'
              ? `-${row.discountValue}%`
              : `-${formatVND(row.discountValue)}`}
          </div>
          <div className="text-[11px] text-slate-500">
            Đơn từ {formatVND(row.minOrderValue || 0)}
          </div>
        </div>
      ),
    },
    {
      header: 'Số lượng đã dùng',
      render: (row) => {
        const used = Number(row.usedCount || 0);
        const total = Math.max(1, Number(row.totalQuantity || 1));
        const pct = Math.min(100, Math.round((used / total) * 100));
        return (
          <div className="min-w-[120px]">
            <div className="flex justify-between text-[11px] font-bold text-slate-700">
              <span>
                {used}/{total}
              </span>
              <span>{pct}%</span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full rounded-full ${pct >= 90 ? 'bg-rose-500' : 'bg-teal-600'}`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="mt-0.5 text-[10px] text-slate-500">
              {row.usageLimitPerUser || 1} lượt/khách
            </div>
          </div>
        );
      },
    },
    {
      header: 'Hiệu lực',
      render: (row) => (
        <div className="text-xs text-slate-700">
          {formatDateVN(row.startDate)} → {formatDateVN(row.endDate)}
        </div>
      ),
    },
    {
      header: 'Trạng thái',
      render: (row) => {
        const isExpired = new Date(row.endDate).getTime() < Date.now();
        const isSoldOut = Number(row.usedCount || 0) >= Number(row.totalQuantity || 0);
        let label = row.isActive ? 'Hoạt động' : 'Đã tắt';
        let cls = row.isActive
          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
          : 'border-slate-300 bg-slate-100 text-slate-600';
        if (isSoldOut) {
          label = 'Hết lượt';
          cls = 'border-amber-200 bg-amber-50 text-amber-800';
        } else if (isExpired) {
          label = 'Hết hạn';
          cls = 'border-rose-200 bg-rose-50 text-rose-700';
        }
        return (
          <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}>
            {label}
          </span>
        );
      },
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
      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Tìm mã hoặc tên voucher..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-teal-600 sm:w-64"
            />
          </div>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-teal-600 sm:text-sm"
          >
            <option value="ALL">Tất cả loại voucher</option>
            <option value="ADMIN_GLOBAL">Admin toàn hệ thống</option>
            <option value="ADMIN_ASSIGNED_TO_HOST">Admin cấp cho Host</option>
            <option value="HOST_CREATED">Host tự tạo</option>
          </select>
        </div>

        <Button onClick={openCreateForm} className="w-full justify-center sm:w-auto">
          <Plus size={16} /> Tạo voucher mới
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
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                <TicketPercent size={18} />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {editingId ? 'Chỉnh sửa Voucher' : 'Phát hành Voucher mới'}
                </h2>
                <p className="text-xs text-slate-500">
                  Voucher Admin tạo hoặc cấp cho Host đều do sàn chịu — tiền Host nhận không thay đổi.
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
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Mã voucher *</label>
              <input
                required
                disabled={Boolean(editingId)}
                placeholder="VD: ATBHE2026"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-sm font-bold uppercase disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Tên chương trình *</label>
              <input
                required
                placeholder="VD: Giảm 50K cho đơn đầu tiên"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Loại phát hành</label>
              <select
                value={form.sourceType}
                onChange={(e) => setForm({ ...form, sourceType: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-semibold"
              >
                <option value="ADMIN_GLOBAL">Toàn hệ thống (Sàn chịu)</option>
                <option value="ADMIN_ASSIGNED_TO_HOST">Cấp riêng cho Host (Sàn chịu)</option>
              </select>
            </div>

            {form.sourceType === 'ADMIN_ASSIGNED_TO_HOST' && (
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Chọn Host được cấp *
                </label>
                <select
                  required
                  value={form.assignedHostId}
                  onChange={(e) => setForm({ ...form, assignedHostId: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                >
                  <option value="">-- Chọn Host --</option>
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
                <option value="FIXED">Giảm tiền cố định (VNĐ)</option>
                <option value="PERCENT">Giảm theo %</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Mức giảm ({form.discountType === 'PERCENT' ? '%' : 'VNĐ'}) *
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
              <label className="mb-1 block text-xs font-bold text-slate-700">Đơn tối thiểu (VNĐ)</label>
              <input
                type="number"
                min="0"
                value={form.minOrderValue}
                onChange={(e) => setForm({ ...form, minOrderValue: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Tổng số lượng *</label>
              <input
                type="number"
                min="1"
                required
                value={form.totalQuantity}
                onChange={(e) => setForm({ ...form, totalQuantity: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Lượt dùng / khách *</label>
              <input
                type="number"
                min="1"
                required
                value={form.usageLimitPerUser}
                onChange={(e) => setForm({ ...form, usageLimitPerUser: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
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
              <label className="mb-1 block text-xs font-bold text-slate-700">Ngày hết hạn *</label>
              <input
                type="date"
                required
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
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
              <span>Kích hoạt voucher ngay</span>
            </label>

            <div className="flex gap-2">
              <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
                Hủy
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Đang lưu...' : editingId ? 'Cập nhật voucher' : 'Phát hành voucher'}
              </Button>
            </div>
          </div>
        </form>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-400">
          Đang tải danh sách voucher...
        </div>
      ) : (
        <DataTable columns={columns} data={filteredData} />
      )}
    </div>
  );
}