import {
  Building2,
  House,
  DoorOpen,
  Wallet,
  Percent,
  CalendarCheck,
  Star,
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

    const [accRes, rentalRes, bookingsRes, ratingsRes] = await Promise.all([
      api.accommodations.getMine(),
      api.rentalRooms.getMine(),
      api.bookings.getAll().catch(() => ({ data: [] })),
      api.ratings.getAll().catch(() => ({ data: [], summary: {} })),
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
    let stayCount = 0;
    let viewingCount = 0;

    for (const b of myBookings) {
      if (b.bookingType === 'VIEWING') {
        viewingCount += 1;
        continue;
      }
      stayCount += 1;
      if (b.status === 'CANCELLED') continue;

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
    }

    const stayRooms = myAccs.reduce((s, a) => s + Number(a.specs?.totalRoomsCount || 0), 0);
    const rentalUnits = myRentals.reduce((s, r) => s + Number(r.specs?.availableRooms || 0), 0);
    const defaultRate = user?.hostProfile?.defaultProfitPercent ?? 10;

    return {
      accCount: myAccs.length,
      rentalCount: myRentals.length,
      totalRooms: stayRooms + rentalUnits,
      stayRooms,
      rentalUnits,
      grossCustomer,
      hostNet,
      platformFee,
      stayCount,
      viewingCount,
      defaultRate,
      avgRating: ratingsRes.summary?.averageRating ?? 0,
    };
  }, [user?.id, user?._id, user?.role]);

  if (error) {
    return <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Tổng quan Kênh Chủ cơ sở</h1>
        <p className="text-sm text-slate-500">
          Doanh thu thực nhận, hoa hồng nền tảng áp dụng và quỹ phòng của {user?.fullName || 'bạn'}
        </p>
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
          title="Tổng quỹ phòng"
          value={loading ? '...' : data?.totalRooms}
          subtitle={`${data?.stayRooms ?? 0} phòng lưu trú + ${data?.rentalUnits ?? 0} phòng trọ`}
          icon={<DoorOpen size={20} />}
        />
        <StatCard
          title="Đơn đặt & Lịch hẹn"
          value={loading ? '...' : `${data?.stayCount ?? 0} đơn`}
          subtitle={`${data?.viewingCount ?? 0} lịch hẹn xem phòng • ${data?.avgRating ?? 0}★`}
          icon={<CalendarCheck size={20} />}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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