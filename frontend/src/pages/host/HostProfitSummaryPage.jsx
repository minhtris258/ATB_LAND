import { Percent, Calculator, ShieldCheck } from 'lucide-react';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../api';
import { formatVND } from '../../lib/utils';

export default function HostProfitSummaryPage() {
  const { user } = useAuth();

  const { data, loading, error } = useAsyncData(async () => {
    const currentUserId = String(user?.id || user?._id || '');
    const isAdmin = String(user?.role || '').toUpperCase() === 'ADMIN';

    const [accRes, settingRes] = await Promise.all([
      api.accommodations.getMine(),
      api.settings?.getProfit
        ? api.settings.getProfit().catch(() => ({ data: { defaultProfitPercent: 10 } }))
        : Promise.resolve({ data: { defaultProfitPercent: 10 } }),
    ]);

    const mine = (accRes.data || []).filter((item) => {
      if (isAdmin || !currentUserId) return true;
      const ownerId = typeof item.hostId === 'object' ? item.hostId?._id : item.hostId;
      return String(ownerId) === currentUserId;
    });

    return {
      accommodations: mine,
      systemDefaultRate: Number(
        user?.hostProfile?.defaultProfitPercent ?? settingRes?.data?.defaultProfitPercent ?? 10
      ),
    };
  }, [user?.id, user?._id, user?.role]);

  if (error) {
    return <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Đối soát % Lợi nhuận Nền tảng</h1>
        <p className="text-sm text-slate-500">
          Mức tỷ suất % lợi nhuận do Ban quản trị ATB LAND cấu hình — Host xem đối soát, không tự điều chỉnh %
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <Percent size={20} />
            </span>
            <div>
              <div className="text-xs font-bold uppercase text-slate-500">
                Tỷ suất mặc định áp dụng cho tài khoản Host
              </div>
              <div className="text-2xl font-extrabold text-slate-900">
                {loading ? '...' : `+${data?.systemDefaultRate ?? 10}%`}
              </div>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700">
            <ShieldCheck size={14} className="text-blue-600" />
            Chế độ xem đối soát (Chỉ Admin có quyền thay đổi %)
          </span>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
          <Calculator size={15} className="text-slate-500" />
          <span>
            Ví dụ: Giá gốc Host nhập <b>500.000đ</b> với mức <b>+{data?.systemDefaultRate ?? 10}%</b> → Giá khách thấy trên web là{' '}
            <b className="text-blue-700">
              {formatVND(Math.round(500000 * (1 + (data?.systemDefaultRate ?? 10) / 100)))}
            </b>.
          </span>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-2xs">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-bold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Cơ sở của bạn</th>
              <th className="px-4 py-3">Loại hình</th>
              <th className="px-4 py-3 text-center">% Áp dụng</th>
              <th className="px-4 py-3 text-right">Giá gốc tham chiếu</th>
              <th className="px-4 py-3 text-right">Giá khách hiển thị</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                  Đang tải dữ liệu đối soát...
                </td>
              </tr>
            ) : (data?.accommodations || []).length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                  Bạn chưa có cơ sở lưu trú nào.
                </td>
              </tr>
            ) : (
              (data?.accommodations || []).map((acc) => {
                const rate = Number(acc.pricing?.defaultProfitPercent ?? data?.systemDefaultRate ?? 10);
                const basePrice = Number(acc.pricing?.minNightlyPrice || 0);
                const customerPrice = Math.round(basePrice * (1 + rate / 100));
                return (
                  <tr key={acc._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900">{acc.title}</td>
                    <td className="px-4 py-3 text-slate-600">{acc.category}</td>
                    <td className="px-4 py-3 text-center">
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                        +{rate}%
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-slate-700">{formatVND(basePrice)}</td>
                    <td className="px-4 py-3 text-right font-bold text-blue-700">
                      {formatVND(customerPrice)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}