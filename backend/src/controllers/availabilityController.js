import Booking from '../models/Booking.js';
import Accommodation from '../models/Accommodation.js';
import Room from '../models/Room.js';
import { applyProfitMarkup, resolveProfitPercent } from '../utils/pricingHelper.js';

export function toLocalDateStr(dateInput) {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getPrevDateStr(dateStr) {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() - 1);
  return toLocalDateStr(d);
}

export function parseTimeToMinutes(timeStr, fallbackMinutes = 0) {
  if (!timeStr) return fallbackMinutes;
  const [h = 0, m = 0] = String(timeStr).split(':').map(Number);
  return h * 60 + m;
}

export function buildDateTime(dateStr, minutesFromMidnight) {
  const base = new Date(`${dateStr}T00:00:00`);
  return new Date(base.getTime() + minutesFromMidnight * 60 * 1000);
}

export function isOverlapping(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && aEnd > bStart;
}

/**
 * Quy đổi 1 Booking (HOURLY / OVERNIGHT / DAILY) về các khoảng thời gian chiếm dụng [start, end) trên ngày targetDateStr
 * - DAILY: khóa toàn bộ ngày (00:00 -> 24:00)
 * - OVERNIGHT: mặc định 19:00 ngày đặt -> 12:00 trưa hôm sau
 * - HOURLY: khóa đúng khoảng [checkInTime, checkInTime + durationHours)
 */
export function getBookingIntervalsForDate(booking, targetDateStr, accPricing = {}) {
  const status = String(booking.status || '').toUpperCase();
  if (['CANCELLED', 'REJECTED', 'EXPIRED'].includes(status)) return [];
  if (String(booking.bookingType || '').toUpperCase() === 'VIEWING') return [];

  const mode = String(
    booking.stayBookingMode ||
      booking.overnightOrDailyBooking?.stayMode ||
      booking.selectedSelection?.bookingMode ||
      ''
  ).toUpperCase();

  // 1. Combo theo giờ (HOURLY)
  if (mode === 'HOURLY' && booking.hourlyBooking?.bookingDate) {
    const bDateStr = toLocalDateStr(booking.hourlyBooking.bookingDate);
    if (bDateStr !== targetDateStr) return [];

    const startMin = parseTimeToMinutes(booking.hourlyBooking.checkInTime, 0);
    const durationHrs = Math.max(1, Number(booking.hourlyBooking.durationHours || 2));
    const start = buildDateTime(targetDateStr, startMin);
    const end = new Date(start.getTime() + durationHrs * 60 * 60 * 1000);
    return [{ start, end, reason: 'HOURLY' }];
  }

  // 2. Combo qua đêm (OVERNIGHT): mặc định 19:00 ngày D -> 12:00 trưa ngày D+1
  if (mode === 'OVERNIGHT' && booking.overnightOrDailyBooking?.checkInDate) {
    const checkInStr = toLocalDateStr(booking.overnightOrDailyBooking.checkInDate);
    const checkOutStr = booking.overnightOrDailyBooking.checkOutDate
      ? toLocalDateStr(booking.overnightOrDailyBooking.checkOutDate)
      : '';
    const prevDateStr = getPrevDateStr(targetDateStr);

    const startMin = parseTimeToMinutes(accPricing.overnightCheckInTime || '19:00', 19 * 60);
    const endMin = parseTimeToMinutes(accPricing.overnightCheckOutTime || '12:00', 12 * 60);

    const intervals = [];

    // Đêm bắt đầu từ 19:00 của targetDateStr
    if (
      checkInStr === targetDateStr ||
      (checkOutStr && targetDateStr >= checkInStr && targetDateStr < checkOutStr)
    ) {
      intervals.push({
        start: buildDateTime(targetDateStr, startMin),
        end: buildDateTime(targetDateStr, 24 * 60),
        reason: 'OVERNIGHT',
      });
    }

    // Buổi sáng hôm sau 00:00 -> 12:00 của targetDateStr nếu khách đặt qua đêm từ hôm trước
    if (
      checkInStr === prevDateStr ||
      (checkOutStr && prevDateStr >= checkInStr && prevDateStr < checkOutStr)
    ) {
      intervals.push({
        start: buildDateTime(targetDateStr, 0),
        end: buildDateTime(targetDateStr, endMin),
        reason: 'OVERNIGHT',
      });
    }

    return intervals;
  }

  // 3. Combo theo ngày (DAILY): khóa toàn bộ ngày nằm trong [checkInDate, checkOutDate)
  if (booking.overnightOrDailyBooking?.checkInDate) {
    const checkInStr = toLocalDateStr(booking.overnightOrDailyBooking.checkInDate);
    const checkOutStr = booking.overnightOrDailyBooking.checkOutDate
      ? toLocalDateStr(booking.overnightOrDailyBooking.checkOutDate)
      : '';

    const isSameDay = checkOutStr
      ? targetDateStr >= checkInStr && targetDateStr < checkOutStr
      : targetDateStr === checkInStr;

    if (isSameDay) {
      return [
        {
          start: buildDateTime(targetDateStr, 0),
          end: buildDateTime(targetDateStr, 24 * 60),
          reason: 'DAILY',
        },
      ];
    }
  }

  return [];
}

function computeSlotsForDuration(dateStr, durationHours, blockedIntervals, blockedByDaily) {
  const slots = [];
  for (let hour = 6; hour <= 22; hour++) {
    const hh = String(hour).padStart(2, '0');
    const slotLabel = `${hh}:00`;

    const slotStart = buildDateTime(dateStr, hour * 60);
    const slotEnd = new Date(slotStart.getTime() + durationHours * 60 * 60 * 1000);
    const endOfDay = buildDateTime(dateStr, 24 * 60);
    const hitsDayEnd = slotEnd > endOfDay;

    const conflict = blockedIntervals.find((iv) =>
      isOverlapping(slotStart, slotEnd, iv.start, iv.end)
    );

    const available = !blockedByDaily && !hitsDayEnd && !conflict;
    slots.push({
      time: slotLabel,
      available,
      reason: blockedByDaily
        ? 'DAILY_BOOKED'
        : conflict
          ? conflict.reason
          : hitsDayEnd
            ? 'OUT_OF_DAY'
            : null,
    });
  }
  return slots;
}

/**
 * GET /api/bookings/hourly-availability?accommodationId=...&roomUnitId=...&date=YYYY-MM-DD&checkOutDate=YYYY-MM-DD&hours=2
 * - Nếu chỉ chọn 1 ngày (date) hoặc checkOutDate === date: trả về các combo theo giờ (2h, 4h...) + combo qua đêm (19:00 -> 12:00)
 * - Nếu chọn 2 ngày khác nhau (checkOutDate > date): tự động ghép sang combo ngày (DAILY)
 */
export async function getHourlyAvailability(req, res) {
  try {
    const { accommodationId, roomUnitId, date, checkOutDate, hours } = req.query;
    if (!accommodationId || !date) {
      return res.status(400).json({
        success: false,
        message: 'Thiếu accommodationId hoặc date.',
      });
    }

    const acc = await Accommodation.findById(accommodationId).lean();
    if (!acc) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy cơ sở lưu trú.' });
    }

    const isMultiDay = Boolean(checkOutDate && checkOutDate > date);
    const totalDays = isMultiDay
      ? Math.max(1, Math.round((new Date(checkOutDate) - new Date(date)) / (1000 * 60 * 60 * 24)))
      : 1;

    const filter = {
      accommodationId,
      bookingType: 'STAY',
      status: { $nin: ['CANCELLED', 'REJECTED', 'EXPIRED'] },
    };
    if (roomUnitId) filter.roomUnitId = roomUnitId;

    const [bookings, rooms] = await Promise.all([
      Booking.find(filter).lean(),
      Room.find({ accommodationId, status: 'ACTIVE' }).lean(),
    ]);

    const blockedIntervals = bookings.flatMap((b) =>
      getBookingIntervalsForDate(b, date, acc.pricing)
    );
    const blockedByDaily = blockedIntervals.some((iv) => iv.reason === 'DAILY');

    // Gom tất cả combo của phòng đang chọn (hoặc toàn cơ sở)
    const rawPackages = [];
    for (const r of rooms) {
      for (const u of r.roomUnits || []) {
        if (roomUnitId && String(u._id) !== String(roomUnitId)) continue;
        if (u.status !== 'AVAILABLE') continue;
        for (const pkg of u.ratePackages || []) {
          if (pkg.isActive === false) continue;
          const rate = resolveProfitPercent(pkg, acc);
          const { customerPrice } = applyProfitMarkup(pkg.price, rate);
          const { customerPrice: customerExtraHourPrice } = applyProfitMarkup(
            pkg.extraHourPrice || 0,
            rate
          );

          rawPackages.push({
            packageId: String(pkg._id),
            roomId: String(r._id),
            roomName: r.name,
            roomUnitId: String(u._id),
            roomNumber: u.roomNumber,
            name: pkg.name,
            bookingMode: pkg.bookingMode,
            baseHours: Number(pkg.baseHours || pkg.minHours || 2),
            extraHourPrice: customerExtraHourPrice,
            overnightStartTime: pkg.overnightStartTime || acc.pricing?.overnightCheckInTime || '19:00',
            overnightEndTime: pkg.overnightEndTime || acc.pricing?.overnightCheckOutTime || '12:00',
            minDays: Number(pkg.minDays || 1),
            customerPrice,
            includedServices: pkg.includedServices || [],
          });
        }
      }
    }

    // 1. Các combo theo giờ (2h, 4h, 6h...) kèm slot trống riêng cho từng combo
    const hourlyCombos = rawPackages
      .filter((p) => p.bookingMode === 'HOURLY')
      .sort((a, b) => a.baseHours - b.baseHours)
      .map((combo) => {
        const comboSlots = computeSlotsForDuration(
          date,
          combo.baseHours,
          blockedIntervals,
          blockedByDaily
        );
        return {
          ...combo,
          availableSlots: comboSlots.filter((s) => s.available).map((s) => s.time),
        };
      });

    // 2. Combo qua đêm (19:00 -> 12:00 hôm sau)
    const nightStartMin = parseTimeToMinutes(acc.pricing?.overnightCheckInTime || '19:00', 19 * 60);
    const nightStartDt = buildDateTime(date, nightStartMin);
    const nightEndDt = buildDateTime(date, 24 * 60);
    const overnightConflict =
      blockedByDaily ||
      blockedIntervals.some((iv) => isOverlapping(nightStartDt, nightEndDt, iv.start, iv.end));

    const overnightCombos = rawPackages
      .filter((p) => p.bookingMode === 'OVERNIGHT')
      .map((combo) => ({
        ...combo,
        available: !overnightConflict,
      }));

    // 3. Combo theo ngày (tự động ghép khi khách chọn >= 2 ngày khác nhau)
    const dailyCombos = rawPackages
      .filter((p) => p.bookingMode === 'DAILY')
      .map((combo) => ({
        ...combo,
        totalDays,
        totalCustomerPrice: combo.customerPrice * totalDays,
      }));

    const targetHours = Math.max(1, Number(hours || hourlyCombos[0]?.baseHours || 2));
    const slots = computeSlotsForDuration(date, targetHours, blockedIntervals, blockedByDaily);

    return res.json({
      success: true,
      data: {
        date,
        checkOutDate: checkOutDate || date,
        recommendedMode: isMultiDay ? 'DAILY' : 'HOURLY_OR_OVERNIGHT',
        totalDays,
        hours: targetHours,
        blockedByDaily,
        availableSlots: slots.filter((s) => s.available).map((s) => s.time),
        slots,
        hourlyCombos,
        overnightCombos,
        dailyCombos,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
}