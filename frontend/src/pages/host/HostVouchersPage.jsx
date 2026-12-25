import { useMemo, useState } from 'react';
import { TicketPercent, Search, Copy, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import DataTable from '../../components/ui/DataTable';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../api';
import { formatDateVN, formatVND } from '../../lib/utils';

export default function HostVouchersPage() {
  const { user } = useAuth();
  const currentUserId = String(user?.id || user?._id || '');
  const [searchText, setSearchText] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const { data, loading, reload } = useAsyncData(async () => {
    const [voucherRes, summaryRes] = await Promise.all([
      api.vouchers.getAll(),
      api.users.getHostPromotionSummary(currentUserId).catch(() => null),
    ]);
    return {
      vouchers: voucherRes.data || [],
      summary: summaryRes?.data || null,
    };
  }, [currentUserId]);

  function notify(text, isError = false) {
    setFeedback({ type: isError ? 'error' : 'success', text });
    setTimeout(() => setFeedback({ type: '', text: '' }), 3000);
  }

  async function handleToggleActive(row) {
    try {
      await api.vouchers.update(row._id, { isActive: !row.isActive });
      notify(row.isActive ? `Đã tắt voucher ${row.code}` : `Đã bật voucher ${row.code}`);
      await reload();
    } catch (err) {
      notify(err.message || 'Bạn không có quyền đổi trạng thái voucher này.', true);
    }
  }

  const filteredList = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return (data?.vouchers || []).filter((v) => {
      if (!q) return true;
      return v.code?.toLowerCase().includes(q) || v.title?.toLowerCase().includes(q);
    });
  }, [data?.vouchers, searchText]);

  const columns = [
    {
      header: 'Mã Voucher',
      render: (row) => (
        <div className="flex items-center gap-1.5">
          <span className="rounded-lg bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-white">
            {row.code}
          </span>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(row.code);
              notify(`Đã sao chép ${row.code}`);
            }}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <Copy size={12} />
          </button>
        </div>
      ),
    },
    {
      header: 'Chương trình',
      render: (row) => (
        <div>
          <div className="font-bold text-slate-900">{row.title}</div>
          <div className="text-[11px] text-blue-700">
            {row.sourceType === 'ADMIN_ASSIGNED_TO_HOST'
              ? 'Admin cấp cho Host • Tiền Host giữ nguyên'
              : 'Voucher sàn • Tiền Host giữ nguyên'}
          </div>
        </div>
      ),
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
          <div className="text-[11px] text-slate-500">Đơn từ {formatVND(row.minOrderValue || 0)}</div>
        </div>
      ),
    },
    {
      header: 'Đã dùng / Giới hạn',
      render: (row) => {
        const used = Number(row.usedCount || 0);
        const total = Math.max(1, Number(row.totalQuantity || 1));
        const pct = Math.min(100, Math.round((used / total) * 100));
        return (
          <div className="min-w-[120px]">
            <div className="text-xs font-bold text-slate-700">
              {used}/{total} ({pct}%)
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div className="h-full rounded-full bg-teal-600" style={{ width: `${pct}%` }} />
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
      header: 'Thao tác',
      render: (row) => {
        const assignedToMe =
          row.assignedHostId &&
          String(typeof row.assignedHostId === 'object' ? row.assignedHostId?._id : row.assignedHostId) ===
            currentUserId;
        if (!assignedToMe) {
          return <span className="text-xs text-slate-400">Chỉ xem</span>;
        }
        return (
          <button
            type="button"
            onClick={() => handleToggleActive(row)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {row.isActive ? <EyeOff size={13} /> : <Eye size={13} />}
            <span>{row.isActive ? 'Tắt' : 'Bật'}</span>
          </button>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
          <TicketPercent size={18} className="text-blue-600" />
          <span>
            Voucher được cấp: <b>{data?.summary?.assignedVouchersCount ?? filteredList.length}</b> •
            Ưu đãi Host đang tạo: <b>{data?.summary?.hostPromotionsCount ?? 0}</b>
          </span>
        </div>
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Tìm mã voucher..."
            className="rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-teal-600"
          />
        </div>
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
          Đang tải danh sách voucher...
        </div>
      ) : (
        <DataTable columns={columns} data={filteredList} />
      )}
    </div>
  );
}