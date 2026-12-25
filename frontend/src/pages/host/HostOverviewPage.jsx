import { Link } from 'react-router-dom';
import {
  Building2,
  House,
  DoorOpen,
  Wallet,
  Percent,
  CalendarCheck,
  BadgePercent,
  TicketPercent,
  ArrowRight,
} from 'lucide-react';
import StatCard from '../../components/ui/StatCard';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../api';
import { formatVND } from '../../lib/utils';

export default function HostOverviewPage() {
  const { user } = useAuth();

  const { data, loading, error } = useAsyncData(async () => {
    const currentUserId = String(user?.id || user?._id || '');
    const isAdmin = String(user?.role || '').toUpperCase() === 'ADMIN';

    const [accRes, rentalRes, bookingsRes, ratingsRes, promoRes, voucherRes] = await Promise.all([
      api.accommodations.getMine(),
      api.rentalRooms.getMine(),
      api.bookings.getAll().catch(() => ({ data: [] })),
      api.ratings.getAll().catch(() => ({ data: [], summary: {} })),
      api.promotions.getAll().catch(() => ({ data: [] })),
      api.vouchers.getAll().catch(() => ({ data: [] })),
    ]);

    const myAccs = (accRes.data || []).filter((a) => {
      if (isAdmin || !currentUserId) return true;
      const ownerId = typeof a.hostId === 'object' ? a.hostId?._id : a.hostId;
      return String(ownerId) === currentUserId;
    });

    const myRentals = (rentalRes.data || []).filter((r) => {
      if (isAdmin || !currentUserId) return true;
      const ownerId = typeof r.hostId === 'object' ? r.hostId?._id : r.hostId;
      return String(ownerId) === currentUserId;
    });

    const accIds = new Set(myAccs.map((a) => String(a._id)));
    const rentalIds = new Set(myRentals.map((r) => String(r._id)));

    const myBookings = (bookingsRes.data || []).filter((b) => {
      const aId = typeof b.accommodationId === 'object' ? b.accommodationId?._id : b.accommodationId;
      const rId = typeof b.rentalRoomId === 'object' ? b.rentalRoomId?._id : b.rentalRoomId;
      return accIds.has(String(aId)) || rentalIds.has(String(rId));
    });

    let grossCustomer = 0;
    let hostNet = 0;
    let platformFee = 0;
    let hostDiscountCost = 0;
    let platformDiscountSupport = 0;
    let stayCount = 0;
    let viewingCount = 0;

    for (const b of myBookings) {
      if (b.bookingType === 'VIEWING') {
        viewingCount += 1;
        continue;
      }
      stayCount += 1;
      if (b.status === 'CANCELLED' || b.status === 'REJECTED') continue;

      const total = Number(
        b.profitSummary?.customerTotal ??
          (b.stayBookingMode === 'HOURLY'
            ? b.hourlyBooking?.estimatedTotal
            : b.overnightOrDailyBooking?.estimatedTotal) ??
          0
      );
      const rate = Number(b.profitSummary?.profitPercent ?? b.selectedSelection?.profitPercent ?? 0);
      const subtotal =
        b.profitSummary?.hostSubtotal !== undefined
          ? Number(b.profitSummary.hostSubtotal)
          : rate > 0
            ? Math.round(total / (1 + rate / 100))
            : total;
      const fee =
        b.profitSummary?.platformProfit !== undefined
          ? Number(b.profitSummary.platformProfit)
          : Math.max(0, total - subtotal);

      grossCustomer += total;
      hostNet += subtotal;
      platformFee += fee;
      hostDiscountCost += Number(b.profitSummary?.hostDiscountTotal || 0);
      platformDiscountSupport += Number(b.profitSummary?.platformDiscountTotal || 0);
    }

    const stayRooms = myAccs.reduce((s, a) => s + Number(a.specs?.totalRoomsCount || 0), 0);
    const rentalUnits = myRentals.reduce((s, r) => s + Number(r.specs?.availableRooms || 0), 0);
    const defaultRate = user?.hostProfile?.defaultProfitPercent ?? 10;

    const myPromotionsCount = (promoRes.data || []).filter(
      (p) =>
        p.ownerType === 'HOST' &&
        (!currentUserId ||
          String(typeof p.hostId === 'object' ? p.hostId?._id : p.hostId) === currentUserId)
    ).length;

    const assignedVouchersCount = (voucherRes.data || []).filter(
      (v) =>
        v.assignedHostId &&
        String(typeof v.assignedHostId === 'object' ? v.assignedHostId?._id : v.assignedHostId) ===
          currentUserId
    ).length;

    return {
      accCount: myAccs.length,
      rentalCount: myRentals.length,
      totalRooms: stayRooms + rentalUnits,
      stayRooms,
      rentalUnits,
      grossCustomer,
      hostNet,
      platformFee,
      hostDiscountCost,
      platformDiscountSupport,
      stayCount,
      viewingCount,
      defaultRate,
      avgRating: ratingsRes.summary?.averageRating ?? 0,
      myPromotionsCount,
      assignedVouchersCount,
    };
  }, [user?.id, user?._id, user?.role]);

  if (error) {
    return <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-gradient-to-r from-slate-900 via-teal-950 to-slate-900 p-5 text-white shadow-sm lg:flex-row lg:items-center">
        <div className="space-y-1">
          <h1 className="text-lg font-extrabold sm:text-xl">
            Xin chào, {user?.fullName || 'Chủ cơ sở'}
          </h1>
          <p className="text-xs text-slate-300">
            Ưu đãi do Sàn tung ra không làm đổi tiền Host nhận. Ưu đãi do Host tung ra sẽ khấu trừ vào phần Host.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/host/promotions"
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-500"
          >
            <BadgePercent size={15} />
            Ưu đãi của tôi ({data?.myPromotionsCount ?? 0})
          </Link>
          <Link
            to="/host/vouchers"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-white ring-1 ring-white/20 hover:bg-white/20"
          >
            <TicketPercent size={15} />
            Voucher cấp ({data?.assignedVouchersCount ?? 0})
          </Link>
          <Link
            to="/host/bookings"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-slate-900 hover:bg-slate-100"
          >
            <span>Đơn đặt</span>
            <ArrowRight size={14} />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Doanh thu Host thực nhận"
          value={loading ? '...' : formatVND(data?.hostNet)}
          subtitle={`Tổng khách trả: ${formatVND(data?.grossCustomer ?? 0)}`}
          icon={<Wallet size={20} />}
        />
        <StatCard
          title="Hoa hồng nền tảng ATB"
          value={loading ? '...' : formatVND(data?.platformFee)}
          subtitle={`Mức áp dụng hiện tại: +${data?.defaultRate ?? 10}%`}
          icon={<Percent size={20} />}
        />
        <StatCard
          title="Ưu đãi Host tự chịu"
          value={loading ? '...' : formatVND(data?.hostDiscountCost)}
          subtitle={`Sàn hỗ trợ: ${formatVND(data?.platformDiscountSupport ?? 0)}`}
          icon={<BadgePercent size={20} />}
        />
        <StatCard
          title="Đơn đặt & Lịch hẹn"
          value={loading ? '...' : `${data?.stayCount ?? 0} đơn`}
          subtitle={`${data?.viewingCount ?? 0} lịch hẹn xem • ${data?.avgRating ?? 0}★`}
          icon={<CalendarCheck size={20} />}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          title="Tổng quỹ phòng"
          value={loading ? '...' : data?.totalRooms}
          subtitle={`${data?.stayRooms ?? 0} phòng lưu trú + ${data?.rentalUnits ?? 0} phòng trọ`}
          icon={<DoorOpen size={20} />}
        />
        <StatCard
          title="Khách sạn / Resort / Homestay"
          value={loading ? '...' : data?.accCount}
          subtitle="Quản lý hạng phòng, phòng cụ thể & gói giá"
          icon={<Building2 size={20} />}
        />
        <StatCard
          title="Phòng trọ & Căn hộ dài hạn"
          value={loading ? '...' : data?.rentalCount}
          subtitle="Quản lý giá thuê, điện nước & lịch xem"
          icon={<House size={20} />}
        />
      </div>
    </div>
  );
}