import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Hotel,
  Palmtree,
  Home,
  DoorOpen,
  Wallet,
  TrendingUp,
  Percent,
  CalendarCheck,
  Star,
  Users,
  BadgePercent,
  TicketPercent,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import StatCard from '../../components/ui/StatCard';
import { useAsyncData } from '../../hooks/useAsyncData';
import { api } from '../../api';
import { formatVND } from '../../lib/utils';

export default function DashboardPage() {
  const [isImageBg, setIsImageBg] = useState(() => {
    try {
      const raw = localStorage.getItem('atb_land_site_bg_v1');
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      return parsed?.kind === 'image' && Boolean(parsed?.url);
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const syncBgMode = (event) => {
      if (event?.detail) {
        setIsImageBg(event.detail.kind === 'image' && Boolean(event.detail.url));
        return;
      }
      try {
        const raw = localStorage.getItem('atb_land_site_bg_v1');
        const parsed = raw ? JSON.parse(raw) : null;
        setIsImageBg(parsed?.kind === 'image' && Boolean(parsed?.url));
      } catch {
        setIsImageBg(false);
      }
    };

    window.addEventListener('atb-bg-change', syncBgMode);
    return () => window.removeEventListener('atb-bg-change', syncBgMode);
  }, []);

  const { data, loading, error } = useAsyncData(async () => {
    const [accRes, rentalRes, amenitiesRes, bookingsRes, ratingsRes, promoRes, voucherRes] =
      await Promise.all([
        api.accommodations.getAll({ includeInactive: true }),
        api.rentalRooms.getAll({ includeInactive: true }),
        api.amenities.getAll(),
        api.bookings.getAll(),
        api.ratings.getAll(),
        api.promotions.getAll().catch(() => ({ data: [] })),
        api.vouchers.getAll().catch(() => ({ data: [] })),
      ]);

    const accommodations = accRes.data || [];
    const rentalRooms = rentalRes.data || [];
    const bookings = bookingsRes.data || [];
    const promotions = promoRes.data || [];
    const vouchers = voucherRes.data || [];

    let hotelCount = 0;
    let resortCount = 0;
    let homestayCount = 0;
    let villaCount = 0;
    let stayRoomsTotal = 0;
    let sumDefaultProfitRate = 0;

    const hostMap = new Map();

    const ensureHostEntry = (hostObj, fallbackId) => {
      const id =
        (typeof hostObj === 'object' && hostObj?._id) ||
        (typeof hostObj === 'string' && hostObj) ||
        fallbackId ||
        'UNKNOWN_HOST';

      if (!hostMap.has(id)) {
        hostMap.set(id, {
          hostId: id,
          fullName: typeof hostObj === 'object' ? hostObj?.fullName || 'Chủ cơ sở' : 'Chủ cơ sở',
          phone: typeof hostObj === 'object' ? hostObj?.phone || '' : '',
          businessType:
            typeof hostObj === 'object'
              ? hostObj?.hostProfile?.businessType || 'INDIVIDUAL'
              : 'INDIVIDUAL',
          accommodationsCount: 0,
          rentalRoomsCount: 0,
          totalRooms: 0,
          profitRates: [],
          bookingsCount: 0,
          grossRevenue: 0,
          hostEarnings: 0,
          platformProfit: 0,
          platformDiscount: 0,
          hostDiscount: 0,
        });
      }
      return hostMap.get(id);
    };

    for (const acc of accommodations) {
      const cat = String(acc.category || '').toUpperCase();
      if (cat === 'HOTEL') hotelCount += 1;
      else if (cat === 'RESORT') resortCount += 1;
      else if (cat === 'HOMESTAY') homestayCount += 1;
      else if (cat === 'VILLA') villaCount += 1;

      const roomsInAcc = Number(acc.specs?.totalRoomsCount || 0);
      const defaultRate = Number(acc.pricing?.defaultProfitPercent ?? 10);
      stayRoomsTotal += roomsInAcc;
      sumDefaultProfitRate += defaultRate;

      const hostEntry = ensureHostEntry(acc.hostId, acc._id);
      hostEntry.accommodationsCount += 1;
      hostEntry.totalRooms += roomsInAcc;
      hostEntry.profitRates.push(defaultRate);
    }

    let rentalUnitsTotal = 0;
    for (const rental of rentalRooms) {
      const available = Number(rental.specs?.availableRooms ?? 1);
      rentalUnitsTotal += available;

      const hostEntry = ensureHostEntry(rental.hostId, rental._id);
      hostEntry.rentalRoomsCount += 1;
      hostEntry.totalRooms += available;
    }

    let stayBookingsCount = 0;
    let viewingBookingsCount = 0;
    let totalCustomerRevenue = 0;
    let totalHostSubtotal = 0;
    let totalPlatformProfit = 0;
    let totalPlatformDiscount = 0;
    let totalHostDiscount = 0;

    for (const b of bookings) {
      if (b.bookingType === 'VIEWING') {
        viewingBookingsCount += 1;
        continue;
      }

      stayBookingsCount += 1;
      if (b.status === 'CANCELLED' || b.status === 'REJECTED') continue;

      const fallbackCustomerTotal =
        b.stayBookingMode === 'HOURLY'
          ? Number(b.hourlyBooking?.estimatedTotal || 0)
          : Number(b.overnightOrDailyBooking?.estimatedTotal || 0);

      const customerTotal = Number(b.profitSummary?.customerTotal ?? fallbackCustomerTotal);
      const profitPercent = Number(
        b.profitSummary?.profitPercent ?? b.selectedSelection?.profitPercent ?? 0
      );

      const hostSubtotal =
        b.profitSummary?.hostSubtotal !== undefined
          ? Number(b.profitSummary.hostSubtotal)
          : profitPercent > 0
            ? Math.round(customerTotal / (1 + profitPercent / 100))
            : customerTotal;

      const platformProfit =
        b.profitSummary?.platformProfit !== undefined
          ? Number(b.profitSummary.platformProfit)
          : Math.max(0, customerTotal - hostSubtotal);

      const platformDiscount = Number(b.profitSummary?.platformDiscountTotal || 0);
      const hostDiscount = Number(b.profitSummary?.hostDiscountTotal || 0);

      totalCustomerRevenue += customerTotal;
      totalHostSubtotal += hostSubtotal;
      totalPlatformProfit += platformProfit;
      totalPlatformDiscount += platformDiscount;
      totalHostDiscount += hostDiscount;

      const accRef = b.accommodationId;
      const hostObj = typeof accRef === 'object' ? accRef?.hostId : null;
      const hostIdKey =
        (typeof hostObj === 'object' && hostObj?._id) ||
        (typeof hostObj === 'string' && hostObj) ||
        null;

      if (hostIdKey) {
        const hostEntry = ensureHostEntry(hostObj, hostIdKey);
        hostEntry.bookingsCount += 1;
        hostEntry.grossRevenue += customerTotal;
        hostEntry.hostEarnings += hostSubtotal;
        hostEntry.platformProfit += platformProfit;
        hostEntry.platformDiscount += platformDiscount;
        hostEntry.hostDiscount += hostDiscount;
      }
    }

    const effectiveProfitMarginPercent =
      totalHostSubtotal > 0
        ? Number(((totalPlatformProfit / totalHostSubtotal) * 100).toFixed(1))
        : accommodations.length > 0
          ? Number((sumDefaultProfitRate / accommodations.length).toFixed(1))
          : 0;

    const hostPerformance = Array.from(hostMap.values())
      .map((h) => {
        const avgConfiguredRate =
          h.profitRates.length > 0
            ? Number(
                (h.profitRates.reduce((sum, r) => sum + r, 0) / h.profitRates.length).toFixed(1)
              )
            : 0;

        const actualProfitPercent =
          h.hostEarnings > 0
            ? Number(((h.platformProfit / h.hostEarnings) * 100).toFixed(1))
            : avgConfiguredRate;

        return {
          ...h,
          avgConfiguredRate,
          actualProfitPercent,
        };
      })
      .sort((a, b) => b.platformProfit - a.platformProfit || b.totalRooms - a.totalRooms);

    const activePromotionsCount = promotions.filter((p) => p.isActive).length;
    const activeVouchersCount = vouchers.filter((v) => v.isActive).length;
    const voucherUsedTotal = vouchers.reduce((s, v) => s + Number(v.usedCount || 0), 0);

    return {
      totalCustomerRevenue,
      totalHostSubtotal,
      totalPlatformProfit,
      totalPlatformDiscount,
      totalHostDiscount,
      effectiveProfitMarginPercent,
      totalRoomsSystem: stayRoomsTotal + rentalUnitsTotal,
      stayRoomsTotal,
      rentalUnitsTotal,
      accommodationsCount: accommodations.length,
      hotelCount,
      resortCount,
      homestayCount,
      villaCount,
      rentalRoomsCount: rentalRooms.length,
      stayBookingsCount,
      viewingBookingsCount,
      amenitiesCount: amenitiesRes.total ?? amenitiesRes.data?.length ?? 0,
      avgRating: ratingsRes.summary?.averageRating ?? 0,
      totalReviews: ratingsRes.summary?.totalReviews ?? 0,
      activePromotionsCount,
      activeVouchersCount,
      voucherUsedTotal,
      hostPerformance,
    };
  }, []);

  if (error) {
    return <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</div>;
  }

  const totalProps = Math.max(1, (data?.accommodationsCount || 0) + (data?.rentalRoomsCount || 0));
  const distribution = [
    { label: 'Khách sạn', value: data?.hotelCount || 0, color: 'bg-teal-600' },
    { label: 'Resort', value: data?.resortCount || 0, color: 'bg-sky-500' },
    { label: 'Homestay', value: data?.homestayCount || 0, color: 'bg-emerald-500' },
    { label: 'Villa', value: data?.villaCount || 0, color: 'bg-indigo-500' },
    { label: 'Phòng trọ & Căn hộ', value: data?.rentalRoomsCount || 0, color: 'bg-amber-500' },
  ];

  return (
    <div className="space-y-6">
      {/* Banner điều hành nhanh */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-gradient-to-r from-slate-900 via-teal-950 to-slate-900 p-5 text-white shadow-sm lg:flex-row lg:items-center">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-teal-200">
            <ShieldCheck size={13} />
            Trung tâm điều hành ATB LAND
          </div>
          <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
            Tổng quan doanh thu, ưu đãi &amp; đối soát đối tác
          </h1>
          <p className="text-xs text-slate-300">
            Theo dõi lợi nhuận thực nhận của nền tảng, tách bạch chi phí ưu đãi/voucher giữa Admin (Sàn chịu) và Host.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to="/admin/promotions"
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-teal-500"
          >
            <BadgePercent size={15} />
            Ưu đãi ({data?.activePromotionsCount ?? 0})
          </Link>
          <Link
            to="/admin/vouchers"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-white ring-1 ring-white/20 transition hover:bg-white/20"
          >
            <TicketPercent size={15} />
            Voucher ({data?.activeVouchersCount ?? 0})
          </Link>
          <Link
            to="/admin/bookings"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-slate-900 transition hover:bg-slate-100"
          >
            <span>Đặt phòng</span>
            <ArrowRight size={14} />
          </Link>
        </div>
      </div>

      {/* Hàng 1: Báo cáo Doanh thu & Lợi nhuận nền tảng */}
      <div>
        <h2
          className={`mb-3 text-xs font-bold uppercase tracking-wider ${
            isImageBg ? 'text-white drop-shadow-xs' : 'text-slate-500'
          }`}
        >
          Báo cáo Doanh thu &amp; Lợi nhuận nền tảng
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="Tổng doanh thu khách trả"
            value={loading ? '...' : formatVND(data?.totalCustomerRevenue)}
            subtitle={`${data?.stayBookingsCount ?? 0} đơn lưu trú • ${data?.viewingBookingsCount ?? 0} lịch xem trọ`}
            icon={<Wallet size={20} />}
          />
          <StatCard
            title="Lợi nhuận nền tảng ATB"
            value={loading ? '...' : formatVND(data?.totalPlatformProfit)}
            subtitle={`Tỷ suất TB: +${data?.effectiveProfitMarginPercent ?? 0}% (sau trừ ưu đãi sàn)`}
            icon={<TrendingUp size={20} />}
          />
          <StatCard
            title="Doanh thu trả về Hosts"
            value={loading ? '...' : formatVND(data?.totalHostSubtotal)}
            subtitle={`Từ ${data?.hostPerformance?.length ?? 0} đối tác Host`}
            icon={<Percent size={20} />}
          />
          <StatCard
            title="Đánh giá & Hài lòng"
            value={loading ? '...' : `${data?.avgRating} ★`}
            subtitle={`${data?.totalReviews ?? 0} đánh giá • ${data?.amenitiesCount ?? 0} tiện ích`}
            icon={<Star size={20} />}
          />
        </div>
      </div>

      {/* Hàng 2: Ưu đãi / Voucher & Phân bổ quỹ phòng */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-2">
          <StatCard
            title="Chi phí ưu đãi & Voucher sàn chịu"
            value={loading ? '...' : formatVND(data?.totalPlatformDiscount)}
            subtitle="Không làm thay đổi tiền Host nhận"
            icon={<BadgePercent size={20} />}
          />
          <StatCard
            title="Chi phí ưu đãi Host tự chịu"
            value={loading ? '...' : formatVND(data?.totalHostDiscount)}
            subtitle={`${data?.voucherUsedTotal ?? 0} lượt voucher đã sử dụng`}
            icon={<TicketPercent size={20} />}
          />
          <StatCard
            title="Tổng số phòng toàn web"
            value={loading ? '...' : data?.totalRoomsSystem}
            subtitle={`${data?.stayRoomsTotal ?? 0} phòng lưu trú + ${data?.rentalUnitsTotal ?? 0} phòng trọ`}
            icon={<DoorOpen size={20} />}
          />
          <StatCard
            title="Cơ sở đang vận hành"
            value={loading ? '...' : (data?.accommodationsCount || 0) + (data?.rentalRoomsCount || 0)}
            subtitle={`${data?.hotelCount ?? 0} KS • ${data?.resortCount ?? 0} Resort • ${data?.homestayCount ?? 0} Homestay`}
            icon={<Building2 size={20} />}
          />
        </div>

        {/* Biểu đồ thanh tỷ trọng loại hình */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900">Tỷ trọng loại hình trên hệ thống</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Phân bổ theo tổng số cơ sở lưu trú &amp; căn hộ cho thuê
          </p>
          <div className="mt-4 space-y-3">
            {distribution.map((item) => {
              const pct = Math.round((item.value / totalProps) * 100);
              return (
                <div key={item.label}>
                  <div className="mb-1 flex justify-between text-xs font-semibold text-slate-700">
                    <span>{item.label}</span>
                    <span>
                      {item.value} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${item.color}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Hàng 3: Bảng chi tiết Doanh thu & Đối soát ưu đãi theo từng Host */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <Users size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Đối soát Doanh thu, Ưu đãi &amp; % Lợi nhuận theo Host
              </h2>
              <p className="text-xs text-slate-500">
                Tách bạch rõ khoản giảm giá do Sàn tài trợ và khoản Host tự chịu
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">
            <CalendarCheck size={14} />
            {data?.hostPerformance?.length ?? 0} đối tác Host
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Chủ cơ sở (Host)</th>
                <th className="px-4 py-3">Loại hình</th>
                <th className="px-4 py-3 text-center">Cơ sở / Trọ</th>
                <th className="px-4 py-3 text-center">Số đơn</th>
                <th className="px-4 py-3 text-right">Khách trả</th>
                <th className="px-4 py-3 text-right">Sàn tài trợ</th>
                <th className="px-4 py-3 text-right">Host chịu</th>
                <th className="px-4 py-3 text-right">Trả về Host</th>
                <th className="px-4 py-3 text-center">% Lợi nhuận</th>
                <th className="px-4 py-3 text-right">Lợi nhuận ATB</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-400">
                    Đang tổng hợp số liệu báo cáo...
                  </td>
                </tr>
              ) : (data?.hostPerformance || []).length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-400">
                    Chưa có dữ liệu Host hoặc đơn đặt phòng.
                  </td>
                </tr>
              ) : (
                data.hostPerformance.map((host) => (
                  <tr key={host.hostId} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{host.fullName}</div>
                      {host.phone && <div className="text-xs text-slate-500">{host.phone}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          host.businessType === 'ENTERPRISE'
                            ? 'bg-indigo-50 text-indigo-700'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {host.businessType === 'ENTERPRISE' ? 'Doanh nghiệp' : 'Cá nhân'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center text-slate-700">
                      {host.accommodationsCount} CS • {host.rentalRoomsCount} trọ
                    </td>
                    <td className="px-4 py-3 text-center text-slate-700">{host.bookingsCount}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {formatVND(host.grossRevenue)}
                    </td>
                    <td className="px-4 py-3 text-right text-blue-700">
                      {formatVND(host.platformDiscount)}
                    </td>
                    <td className="px-4 py-3 text-right text-amber-700">
                      {formatVND(host.hostDiscount)}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-slate-700">
                      {formatVND(host.hostEarnings)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                        +{host.actualProfitPercent}%
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-teal-700">
                      {formatVND(host.platformProfit)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}