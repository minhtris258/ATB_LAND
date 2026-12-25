import Accommodation from "../models/Accommodation.js";
import Room from "../models/Room.js";
import Booking from "../models/Booking.js";
import RentalRoom from "../models/RentalRoom.js";
import Voucher from "../models/Voucher.js";
import { checkRoomAvailability } from "../services/availabilityService.js";
import {
  applyProfitMarkup,
  resolveProfitPercent,
} from "../utils/pricingHelper.js";
import {
  getBookingIntervalsForDate,
  isOverlapping,
  toLocalDateStr,
  parseTimeToMinutes,
  buildDateTime,
} from "./availabilityController.js";
import {
  findApplicablePromotions,
  validateAndComputeVoucher,
  applyDiscountsToSettlement,
} from "../utils/promotionHelper.js";

export {
  getHourlyAvailability,
  getBookingIntervalsForDate,
  isOverlapping,
} from "./availabilityController.js";

function generateBookingCode() {
  const year = new Date().getFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `ATB-${year}-${rand}`;
}

function enumerateDateStrings(checkIn, checkOut) {
  const result = [];
  const cursor = new Date(`${toLocalDateStr(checkIn)}T00:00:00`);
  const end = new Date(`${toLocalDateStr(checkOut)}T00:00:00`);
  while (cursor < end) {
    result.push(toLocalDateStr(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return result.length > 0 ? result : [toLocalDateStr(checkIn)];
}

async function validateUnitScheduleConflict({
  accommodationId,
  roomUnitId,
  mode,
  hourlyBooking,
  overnightOrDailyBooking,
  accPricing = {},
}) {
  const existingBookings = await Booking.find({
    accommodationId,
    roomUnitId,
    bookingType: "STAY",
    status: { $nin: ["CANCELLED", "REJECTED", "EXPIRED"] },
  }).lean();

  if (existingBookings.length === 0) return null;

  if (mode === "HOURLY") {
    const dateStr = toLocalDateStr(hourlyBooking.bookingDate);
    const startMin = parseTimeToMinutes(hourlyBooking.checkInTime, 0);
    const durationHrs = Math.max(1, Number(hourlyBooking.durationHours || 2));

    const reqStart = buildDateTime(dateStr, startMin);
    const reqEnd = new Date(reqStart.getTime() + durationHrs * 60 * 60 * 1000);

    const intervals = existingBookings.flatMap((b) =>
      getBookingIntervalsForDate(b, dateStr, accPricing),
    );
    if (intervals.some((iv) => iv.reason === "DAILY")) {
      return "Ngày này phòng đã có khách thuê combo ngày, không thể thuê theo giờ.";
    }
    const conflict = intervals.find((iv) =>
      isOverlapping(reqStart, reqEnd, iv.start, iv.end),
    );
    if (conflict) {
      return conflict.reason === "OVERNIGHT"
        ? `Khung giờ bạn chọn trùng với lịch combo qua đêm (${accPricing.overnightCheckInTime || "19:00"} - ${accPricing.overnightCheckOutTime || "12:00"}). Vui lòng chọn giờ trống khác.`
        : "Khung giờ bạn chọn đã có khách đặt trước. Vui lòng chọn khung giờ trống khác.";
    }
    return null;
  }

  if (mode === "OVERNIGHT") {
    const nights = enumerateDateStrings(
      overnightOrDailyBooking.checkInDate,
      overnightOrDailyBooking.checkOutDate,
    );
    const nightStartMin = parseTimeToMinutes(
      accPricing.overnightCheckInTime || "19:00",
      19 * 60,
    );

    for (const dateStr of nights) {
      const intervals = existingBookings.flatMap((b) =>
        getBookingIntervalsForDate(b, dateStr, accPricing),
      );
      if (intervals.some((iv) => iv.reason === "DAILY")) {
        return `Ngày ${dateStr} phòng đã có khách thuê combo ngày.`;
      }
      const nightStart = buildDateTime(dateStr, nightStartMin);
      const nightEnd = buildDateTime(dateStr, 24 * 60);
      if (
        intervals.some((iv) =>
          isOverlapping(nightStart, nightEnd, iv.start, iv.end),
        )
      ) {
        return `Đêm ${dateStr} đã có lịch đặt trùng khung giờ qua đêm.`;
      }
    }
    return null;
  }

  const stayDates = enumerateDateStrings(
    overnightOrDailyBooking.checkInDate,
    overnightOrDailyBooking.checkOutDate,
  );
  for (const dateStr of stayDates) {
    const intervals = existingBookings.flatMap((b) =>
      getBookingIntervalsForDate(b, dateStr, accPricing),
    );
    if (intervals.length > 0) {
      return `Ngày ${dateStr} phòng đã có khách đặt (${intervals[0].reason}), không thể ghép combo ngày.`;
    }
  }
  return null;
}

export async function getAvailability(req, res) {
  try {
    const { accommodationId, roomId, roomUnitId, checkInDate, checkOutDate } =
      req.query;
    if ((!accommodationId && !roomId) || !checkInDate || !checkOutDate) {
      return res.status(400).json({
        success: false,
        message: "Thiếu thông tin cơ sở/hạng phòng hoặc ngày nhận/trả phòng.",
      });
    }
    const result = await checkRoomAvailability({
      accommodationId,
      roomId,
      roomUnitId,
      checkInDate,
      checkOutDate,
    });
    res.json({ success: true, ...result });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
}

export async function createBooking(req, res) {
  try {
    const {
      accommodationId,
      rentalRoomId,
      roomId,
      roomUnitId,
      ratePackageId,
      stayBookingMode,
      voucherCode,
      guestInfo,
      viewingSchedule,
      hourlyBooking,
      overnightOrDailyBooking,
    } = req.body;

    // Nhánh 1: Đặt lịch xem phòng trọ / studio (VIEWING)
    if (rentalRoomId) {
      if (!viewingSchedule?.appointmentTime) {
        return res.status(400).json({
          success: false,
          message: "Vui lòng chọn ngày giờ xem phòng.",
        });
      }

      const rentalRoom = await RentalRoom.findById(rentalRoomId).lean();
      if (!rentalRoom) {
        return res.status(404).json({
          success: false,
          message: "Không tìm thấy phòng trọ / căn hộ.",
        });
      }

      const booking = await Booking.create({
        bookingCode: generateBookingCode(),
        bookingType: "VIEWING",
        rentalRoomId,
        guestId: req.user ? req.user.userId : null,
        guestInfo,
        status: "CONFIRMED",
        viewingSchedule: {
          appointmentTime: new Date(viewingSchedule.appointmentTime),
          timeSlot: viewingSchedule.timeSlot || "",
          note: viewingSchedule.note || "",
        },
      });

      return res.status(201).json({ success: true, data: booking });
    }

    // Nhánh 2: Đặt lưu trú Hotel / Resort / Homestay (STAY)
    const accommodation = await Accommodation.findById(accommodationId);
    if (!accommodation || accommodation.status !== "ACTIVE") {
      return res.status(404).json({
        success: false,
        message: "Cơ sở lưu trú không tồn tại hoặc tạm ngưng.",
      });
    }

    if (!roomId || !roomUnitId) {
      return res.status(400).json({
        success: false,
        message: "Vui lòng chọn hạng phòng và phòng cụ thể.",
      });
    }

    const roomTypeDoc = await Room.findOne({
      _id: roomId,
      accommodationId,
      status: "ACTIVE",
    });
    const roomUnit = roomTypeDoc?.roomUnits.id(roomUnitId);

    if (!roomTypeDoc || !roomUnit || roomUnit.status !== "AVAILABLE") {
      return res
        .status(404)
        .json({ success: false, message: "Phòng không khả dụng." });
    }

    let ratePackage = ratePackageId
      ? roomUnit.ratePackages.id(ratePackageId)
      : null;
    let mode = (
      stayBookingMode ||
      ratePackage?.bookingMode ||
      "OVERNIGHT"
    ).toUpperCase();

    if (
      overnightOrDailyBooking?.checkInDate &&
      overnightOrDailyBooking?.checkOutDate
    ) {
      const ciStr = toLocalDateStr(overnightOrDailyBooking.checkInDate);
      const coStr = toLocalDateStr(overnightOrDailyBooking.checkOutDate);
      const diffDays = Math.round(
        (new Date(`${coStr}T00:00:00`) - new Date(`${ciStr}T00:00:00`)) /
          (1000 * 60 * 60 * 24),
      );

      if (diffDays >= 2 || mode === "DAILY") {
        mode = "DAILY";
        if (!ratePackage || ratePackage.bookingMode !== "DAILY") {
          const dailyPkg = roomUnit.ratePackages.find(
            (p) => p.isActive !== false && p.bookingMode === "DAILY",
          );
          if (dailyPkg) ratePackage = dailyPkg;
        }
      }
    }

    if (!ratePackage) {
      ratePackage =
        roomUnit.ratePackages.find(
          (p) => p.isActive !== false && p.bookingMode === mode,
        ) || roomUnit.ratePackages.find((p) => p.isActive !== false);
    }

    if (!ratePackage || !ratePackage.isActive) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy gói/combo giá phù hợp.",
      });
    }

    const profitPercent = resolveProfitPercent(ratePackage, accommodation);
    const { customerPrice: customerUnitPrice } = applyProfitMarkup(
      ratePackage.price,
      profitPercent,
    );

    const bookingData = {
      bookingCode: generateBookingCode(),
      bookingType: "STAY",
      stayBookingMode: mode,
      accommodationId: accommodation._id,
      roomId: roomTypeDoc._id,
      roomUnitId: roomUnit._id,
      ratePackageId: ratePackage._id,
      selectedSelection: {
        roomNumber: roomUnit.roomNumber,
        packageCode: ratePackage.code || "",
        packageName: ratePackage.name,
        bookingMode: mode,
        baseUnitPrice: ratePackage.price,
        profitPercent,
        customerUnitPrice,
        includedServices: ratePackage.includedServices || [],
        cancellationPolicy: ratePackage.cancellationPolicy || "",
      },
      guestId: req.user ? req.user.userId : null,
      guestInfo,
      status: "CONFIRMED",
    };

    if (mode === "HOURLY") {
      if (!hourlyBooking?.bookingDate || !hourlyBooking?.checkInTime) {
        return res.status(400).json({
          success: false,
          message: "Vui lòng chọn ngày và giờ nhận phòng cho combo theo giờ.",
        });
      }

      const baseHours = Math.max(
        1,
        Number(ratePackage.baseHours || ratePackage.minHours || 2),
      );
      const durationHours = Math.max(
        baseHours,
        Number(hourlyBooking.durationHours || baseHours),
      );

      const conflictMessage = await validateUnitScheduleConflict({
        accommodationId: accommodation._id,
        roomUnitId: roomUnit._id,
        mode: "HOURLY",
        hourlyBooking: {
          bookingDate: hourlyBooking.bookingDate,
          checkInTime: hourlyBooking.checkInTime,
          durationHours,
        },
        accPricing: accommodation.pricing,
      });
      if (conflictMessage) {
        return res
          .status(409)
          .json({ success: false, message: conflictMessage });
      }

      const basePrice = Math.max(0, Number(ratePackage.price || 0));
      const extraHourPrice = Math.max(
        0,
        Number(ratePackage.extraHourPrice || 0),
      );
      const roomQuantity = Math.max(1, Number(hourlyBooking.roomQuantity || 1));
      const extraHours = Math.max(0, durationHours - baseHours);

      const rawHostSubtotal =
        (basePrice + extraHours * extraHourPrice) * roomQuantity;
      const {
        baseAmount: hostSubtotal,
        profitAmount: platformProfit,
        customerPrice: customerTotal,
      } = applyProfitMarkup(rawHostSubtotal, profitPercent);

      bookingData.profitSummary = {
        profitPercent,
        hostSubtotal,
        platformProfit,
        customerTotal,
      };

      bookingData.hourlyBooking = {
        bookingDate: new Date(hourlyBooking.bookingDate),
        checkInTime: hourlyBooking.checkInTime,
        checkOutTime: hourlyBooking.checkOutTime || "",
        baseHours,
        basePrice,
        extraHourPrice,
        durationHours,
        extraHours,
        roomQuantity,
        adults: Number(hourlyBooking.adults || 2),
        children: Number(hourlyBooking.children || 0),
        estimatedTotal: customerTotal,
      };
    } else {
      if (!overnightOrDailyBooking?.checkInDate) {
        return res.status(400).json({
          success: false,
          message: "Vui lòng chọn ngày nhận phòng.",
        });
      }

      const checkIn = new Date(overnightOrDailyBooking.checkInDate);
      const checkOut = overnightOrDailyBooking.checkOutDate
        ? new Date(overnightOrDailyBooking.checkOutDate)
        : new Date(checkIn.getTime() + 24 * 60 * 60 * 1000);

      if (
        Number.isNaN(checkIn.getTime()) ||
        Number.isNaN(checkOut.getTime()) ||
        checkOut <= checkIn
      ) {
        return res.status(400).json({
          success: false,
          message: "Ngày trả phòng phải sau ngày nhận phòng.",
        });
      }

      const normalizedStayMode = mode === "DAILY" ? "DAILY" : "OVERNIGHT";
      const conflictMessage = await validateUnitScheduleConflict({
        accommodationId: accommodation._id,
        roomUnitId: roomUnit._id,
        mode: normalizedStayMode,
        overnightOrDailyBooking: {
          checkInDate: checkIn,
          checkOutDate: checkOut,
        },
        accPricing: accommodation.pricing,
      });
      if (conflictMessage) {
        return res
          .status(409)
          .json({ success: false, message: conflictMessage });
      }

      const roomQuantity = Math.max(
        1,
        Number(overnightOrDailyBooking.roomQuantity || 1),
      );
      const totalUnits = Math.max(
        1,
        Math.round((checkOut - checkIn) / (1000 * 60 * 60 * 24)),
      );
      const rawHostSubtotal =
        totalUnits * roomQuantity * Number(ratePackage.price || 0);
      const {
        baseAmount: hostSubtotal,
        profitAmount: platformProfit,
        customerPrice: customerTotal,
      } = applyProfitMarkup(rawHostSubtotal, profitPercent);

      bookingData.profitSummary = {
        profitPercent,
        hostSubtotal,
        platformProfit,
        customerTotal,
      };

      bookingData.overnightOrDailyBooking = {
        stayMode: normalizedStayMode,
        checkInDate: checkIn,
        checkOutDate: checkOut,
        totalUnits,
        roomQuantity,
        adults: Number(overnightOrDailyBooking.adults || 2),
        children: Number(overnightOrDailyBooking.children || 0),
        estimatedTotal: customerTotal,
      };
    }

    // Áp dụng ưu đãi trực tiếp + voucher cho đơn STAY (tách biệt costBearer PLATFORM vs HOST)
    const promotions = await findApplicablePromotions({
      accommodationId: accommodation._id,
      roomId: roomTypeDoc._id,
      hostId: accommodation.hostId,
      bookingMode: mode,
    });

    let voucherResult = null;
    if (voucherCode) {
      voucherResult = await validateAndComputeVoucher({
        code: voucherCode,
        userId: req.user?.userId || null,
        orderValue: bookingData.profitSummary.customerTotal,
        accommodationId: accommodation._id,
        roomId: roomTypeDoc._id,
        hostId: accommodation.hostId,
        bookingMode: mode,
      });
      if (!voucherResult.valid) {
        return res
          .status(400)
          .json({ success: false, message: voucherResult.message });
      }
    }

    const settlement = applyDiscountsToSettlement({
      hostSubtotal: bookingData.profitSummary.hostSubtotal,
      platformProfit: bookingData.profitSummary.platformProfit,
      customerTotal: bookingData.profitSummary.customerTotal,
      promotions,
      voucherResult,
    });

    bookingData.appliedPromotions = settlement.appliedPromotions;
    bookingData.appliedVoucher = settlement.appliedVoucher;
    bookingData.profitSummary = {
      ...bookingData.profitSummary,
      ...settlement.profitSummaryPatch,
    };

    if (bookingData.hourlyBooking) {
      bookingData.hourlyBooking.estimatedTotal =
        bookingData.profitSummary.customerTotal;
    }
    if (bookingData.overnightOrDailyBooking) {
      bookingData.overnightOrDailyBooking.estimatedTotal =
        bookingData.profitSummary.customerTotal;
    }

    if (settlement.appliedVoucher?.voucherId) {
      const claimed = await Voucher.findOneAndUpdate(
        {
          _id: settlement.appliedVoucher.voucherId,
          isActive: true,
          $expr: { $lt: ["$usedCount", "$totalQuantity"] },
        },
        { $inc: { usedCount: 1 } },
        { new: true },
      );
      if (!claimed) {
        return res
          .status(409)
          .json({ success: false, message: "Voucher vừa hết lượt sử dụng." });
      }
    }

    const booking = await Booking.create(bookingData);
    res.status(201).json({ success: true, data: booking });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

export async function getBookings(req, res) {
  try {
    const filter = {};
    const role = String(req.user?.role || "").toUpperCase();

    if (req.query.phone) {
      filter["guestInfo.phone"] = String(req.query.phone).trim();
    } else if (role === "ADMIN") {
      // Admin lấy toàn bộ
    } else if (role === "HOST") {
      const [myAccs, myRentals] = await Promise.all([
        Accommodation.find({ hostId: req.user.userId }).select("_id").lean(),
        RentalRoom.find({ hostId: req.user.userId }).select("_id").lean(),
      ]);
      const accIds = myAccs.map((a) => a._id);
      const rentalIds = myRentals.map((r) => r._id);
      filter.$or = [
        { accommodationId: { $in: accIds } },
        { rentalRoomId: { $in: rentalIds } },
      ];
    } else if (req.user) {
      filter.guestId = req.user.userId;
    } else {
      return res.json({ success: true, data: [] });
    }

    const bookings = await Booking.find(filter)
      .populate({
        path: "accommodationId",
        select: "title category location pricing specs media hostId",
        populate: {
          path: "hostId",
          select: "fullName phone email hostProfile",
        },
      })
      .populate("roomId", "name roomCode roomType area bedType")
      .sort({ createdAt: -1 });

    res.json({ success: true, data: bookings });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

const ALLOWED_BOOKING_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "CHECKED_IN",
  "COMPLETED",
  "CANCELLED",
  "REJECTED",
  "NO_SHOW",
];

async function canManageBooking(user, booking) {
  if (!user || !booking) return false;
  const role = String(user.role || "").toUpperCase();
  if (role === "ADMIN") return true;
  if (role !== "HOST") return false;

  const userId = String(user.userId || user.id || "");
  if (!userId) return false;

  if (booking.accommodationId) {
    const accId =
      typeof booking.accommodationId === "object"
        ? booking.accommodationId._id
        : booking.accommodationId;
    const acc = await Accommodation.findById(accId).select("hostId").lean();
    if (acc && String(acc.hostId) === userId) return true;
  }

  if (booking.rentalRoomId) {
    const rentalId =
      typeof booking.rentalRoomId === "object"
        ? booking.rentalRoomId._id
        : booking.rentalRoomId;
    const rental = await RentalRoom.findById(rentalId).select("hostId").lean();
    if (rental && String(rental.hostId) === userId) return true;
  }

  return false;
}

async function refundVoucherIfCancelled(booking, prevStatus, nextStatus) {
  const wasCancelled =
    prevStatus === "CANCELLED" || prevStatus === "REJECTED";
  const isNowCancelled =
    nextStatus === "CANCELLED" || nextStatus === "REJECTED";
  if (!wasCancelled && isNowCancelled && booking.appliedVoucher?.voucherId) {
    await Voucher.findByIdAndUpdate(booking.appliedVoucher.voucherId, {
      $inc: { usedCount: -1 },
    });
  }
}

export async function updateBookingStatus(req, res) {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy đơn đặt phòng." });
    }

    const allowed = await canManageBooking(req.user, booking);
    if (!allowed) {
      return res.status(403).json({
        success: false,
        message: "Bạn không có quyền cập nhật đơn đặt phòng này.",
      });
    }

    const nextStatus = String(req.body.status || "")
      .trim()
      .toUpperCase();
    if (!ALLOWED_BOOKING_STATUSES.includes(nextStatus)) {
      return res
        .status(400)
        .json({ success: false, message: "Trạng thái đơn không hợp lệ." });
    }

    const prevStatus = booking.status;
    booking.status = nextStatus;

    if (nextStatus === "CANCELLED" || nextStatus === "REJECTED") {
      const reason = String(
        req.body.cancelReason || req.body.reason || "",
      ).trim();
      booking.cancelledAt = new Date();
      booking.cancelledBy = String(req.user.role || "ADMIN").toUpperCase();
      if (reason) booking.cancelReason = reason;
    }

    if (req.body.note !== undefined) {
      booking.note = String(req.body.note || "").trim();
    }

    await booking.save();
    await refundVoucherIfCancelled(booking, prevStatus, nextStatus);

    const populated = await Booking.findById(booking._id)
      .populate({
        path: "accommodationId",
        select: "title category location pricing specs media hostId",
        populate: {
          path: "hostId",
          select: "fullName phone email hostProfile",
        },
      })
      .populate("roomId", "name roomCode roomType area bedType");

    res.json({ success: true, data: populated || booking });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

export async function updateBooking(req, res) {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy đơn đặt phòng." });
    }

    const allowed = await canManageBooking(req.user, booking);
    if (!allowed) {
      return res.status(403).json({
        success: false,
        message: "Bạn không có quyền chỉnh sửa đơn đặt phòng này.",
      });
    }

    const {
      status,
      cancelReason,
      note,
      guestInfo,
      hourlyBooking,
      overnightOrDailyBooking,
      viewingSchedule,
    } = req.body;

    const prevStatus = booking.status;

    if (status) {
      const nextStatus = String(status).trim().toUpperCase();
      if (!ALLOWED_BOOKING_STATUSES.includes(nextStatus)) {
        return res
          .status(400)
          .json({ success: false, message: "Trạng thái đơn không hợp lệ." });
      }
      booking.status = nextStatus;
      if (nextStatus === "CANCELLED" || nextStatus === "REJECTED") {
        booking.cancelledAt = new Date();
        booking.cancelledBy = String(req.user.role || "ADMIN").toUpperCase();
        if (cancelReason !== undefined) {
          booking.cancelReason = String(cancelReason || "").trim();
        }
      }
    }

    if (note !== undefined) {
      booking.note = String(note || "").trim();
    }

    if (guestInfo && typeof guestInfo === "object") {
      booking.guestInfo = {
        ...(booking.guestInfo?.toObject
          ? booking.guestInfo.toObject()
          : booking.guestInfo || {}),
        ...(guestInfo.fullName !== undefined
          ? { fullName: String(guestInfo.fullName).trim() }
          : {}),
        ...(guestInfo.phone !== undefined
          ? { phone: String(guestInfo.phone).trim() }
          : {}),
        ...(guestInfo.email !== undefined
          ? { email: String(guestInfo.email).trim() }
          : {}),
      };
    }

    if (
      booking.bookingType === "VIEWING" &&
      viewingSchedule &&
      typeof viewingSchedule === "object"
    ) {
      booking.viewingSchedule = {
        ...(booking.viewingSchedule?.toObject
          ? booking.viewingSchedule.toObject()
          : booking.viewingSchedule || {}),
        ...(viewingSchedule.appointmentTime
          ? { appointmentTime: new Date(viewingSchedule.appointmentTime) }
          : {}),
        ...(viewingSchedule.timeSlot !== undefined
          ? { timeSlot: String(viewingSchedule.timeSlot).trim() }
          : {}),
        ...(viewingSchedule.note !== undefined
          ? { note: String(viewingSchedule.note).trim() }
          : {}),
      };
    }

    if (
      booking.bookingType === "STAY" &&
      booking.stayBookingMode === "HOURLY" &&
      hourlyBooking
    ) {
      const curHourly = booking.hourlyBooking?.toObject
        ? booking.hourlyBooking.toObject()
        : booking.hourlyBooking || {};
      const nextDuration =
        hourlyBooking.durationHours !== undefined
          ? Math.max(1, Number(hourlyBooking.durationHours))
          : curHourly.durationHours || 2;
      const baseHours = Math.max(1, Number(curHourly.baseHours || 2));
      const basePrice = Math.max(0, Number(curHourly.basePrice || 0));
      const extraHourPrice = Math.max(0, Number(curHourly.extraHourPrice || 0));
      const roomQuantity = Math.max(
        1,
        Number(
          hourlyBooking.roomQuantity !== undefined
            ? hourlyBooking.roomQuantity
            : curHourly.roomQuantity || 1,
        ),
      );
      const extraHours = Math.max(0, nextDuration - baseHours);
      const profitPercent = Number(booking.profitSummary?.profitPercent || 0);
      const rawHostSubtotal =
        (basePrice + extraHours * extraHourPrice) * roomQuantity;
      const {
        baseAmount: hostSubtotal,
        profitAmount: platformProfit,
        customerPrice: customerTotal,
      } = applyProfitMarkup(rawHostSubtotal, profitPercent);

      const hostDiscount = Number(booking.profitSummary?.hostDiscountTotal || 0);
      const platformDiscount = Number(
        booking.profitSummary?.platformDiscountTotal || 0,
      );
      const finalHostSubtotal = Math.max(0, hostSubtotal - hostDiscount);
      const finalPlatformProfit = Math.max(0, platformProfit - platformDiscount);
      const finalCustomerTotal = Math.max(
        0,
        customerTotal - hostDiscount - platformDiscount,
      );

      booking.hourlyBooking = {
        ...curHourly,
        ...(hourlyBooking.bookingDate
          ? { bookingDate: new Date(hourlyBooking.bookingDate) }
          : {}),
        ...(hourlyBooking.checkInTime !== undefined
          ? { checkInTime: String(hourlyBooking.checkInTime).trim() }
          : {}),
        ...(hourlyBooking.checkOutTime !== undefined
          ? { checkOutTime: String(hourlyBooking.checkOutTime).trim() }
          : {}),
        durationHours: nextDuration,
        extraHours,
        roomQuantity,
        estimatedTotal: finalCustomerTotal,
      };
      booking.profitSummary = {
        ...booking.profitSummary,
        profitPercent,
        originalHostSubtotal: hostSubtotal,
        originalCustomerTotal: customerTotal,
        hostSubtotal: finalHostSubtotal,
        platformProfit: finalPlatformProfit,
        customerTotal: finalCustomerTotal,
      };
    }

    if (
      booking.bookingType === "STAY" &&
      booking.stayBookingMode !== "HOURLY" &&
      overnightOrDailyBooking
    ) {
      const curStay = booking.overnightOrDailyBooking?.toObject
        ? booking.overnightOrDailyBooking.toObject()
        : booking.overnightOrDailyBooking || {};
      const checkIn = overnightOrDailyBooking.checkInDate
        ? new Date(overnightOrDailyBooking.checkInDate)
        : new Date(curStay.checkInDate);
      const checkOut = overnightOrDailyBooking.checkOutDate
        ? new Date(overnightOrDailyBooking.checkOutDate)
        : new Date(curStay.checkOutDate);

      if (
        Number.isNaN(checkIn.getTime()) ||
        Number.isNaN(checkOut.getTime()) ||
        checkOut <= checkIn
      ) {
        return res.status(400).json({
          success: false,
          message: "Ngày trả phòng phải sau ngày nhận phòng.",
        });
      }

      const roomQuantity = Math.max(
        1,
        Number(
          overnightOrDailyBooking.roomQuantity !== undefined
            ? overnightOrDailyBooking.roomQuantity
            : curStay.roomQuantity || 1,
        ),
      );
      const totalUnits = Math.max(
        1,
        Math.round((checkOut - checkIn) / (1000 * 60 * 60 * 24)),
      );
      const baseUnitPrice = Number(
        booking.selectedSelection?.baseUnitPrice || 0,
      );
      const profitPercent = Number(booking.profitSummary?.profitPercent || 0);
      const rawHostSubtotal = totalUnits * roomQuantity * baseUnitPrice;
      const {
        baseAmount: hostSubtotal,
        profitAmount: platformProfit,
        customerPrice: customerTotal,
      } = applyProfitMarkup(rawHostSubtotal, profitPercent);

      const hostDiscount = Number(booking.profitSummary?.hostDiscountTotal || 0);
      const platformDiscount = Number(
        booking.profitSummary?.platformDiscountTotal || 0,
      );
      const finalHostSubtotal = Math.max(0, hostSubtotal - hostDiscount);
      const finalPlatformProfit = Math.max(0, platformProfit - platformDiscount);
      const finalCustomerTotal = Math.max(
        0,
        customerTotal - hostDiscount - platformDiscount,
      );

      booking.overnightOrDailyBooking = {
        ...curStay,
        checkInDate: checkIn,
        checkOutDate: checkOut,
        totalUnits,
        roomQuantity,
        estimatedTotal: finalCustomerTotal,
      };
      booking.profitSummary = {
        ...booking.profitSummary,
        profitPercent,
        originalHostSubtotal: hostSubtotal,
        originalCustomerTotal: customerTotal,
        hostSubtotal: finalHostSubtotal,
        platformProfit: finalPlatformProfit,
        customerTotal: finalCustomerTotal,
      };
    }

    await booking.save();
    await refundVoucherIfCancelled(booking, prevStatus, booking.status);

    const populated = await Booking.findById(booking._id)
      .populate({
        path: "accommodationId",
        select: "title category location pricing specs media hostId",
        populate: {
          path: "hostId",
          select: "fullName phone email hostProfile",
        },
      })
      .populate("roomId", "name roomCode roomType area bedType");

    res.json({ success: true, data: populated || booking });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}