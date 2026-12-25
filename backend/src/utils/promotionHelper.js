import mongoose from 'mongoose';
import Promotion from '../models/Promotion.js';
import Voucher from '../models/Voucher.js';
import Booking from '../models/Booking.js';
import Accommodation from '../models/Accommodation.js';
import Room from '../models/Room.js';
import { applyProfitMarkup, resolveProfitPercent } from './pricingHelper.js';

function isWithinDateRange(doc, now = new Date()) {
  if (!doc || doc.isActive === false) return false;
  const start = doc.startDate ? new Date(doc.startDate).getTime() : 0;
  const end = doc.endDate ? new Date(doc.endDate).getTime() : Infinity;
  const t = now.getTime();
  return t >= start && t <= end;
}

function matchesScope(doc, { accommodationId, roomId, rentalRoomId, hostId, bookingMode }) {
  if (doc.ownerType === 'HOST' && hostId && doc.hostId) {
    if (String(doc.hostId) !== String(hostId)) return false;
  }

  if (Array.isArray(doc.bookingModes) && doc.bookingModes.length > 0 && bookingMode) {
    if (!doc.bookingModes.includes(String(bookingMode).toUpperCase())) return false;
  }

  const scope = doc.scope || 'ALL_PLATFORM';
  if (scope === 'ALL_PLATFORM') return true;
  if (scope === 'SPECIFIC_ACCOMMODATIONS') {
    return (
      accommodationId &&
      (doc.accommodationIds || []).some((id) => String(id) === String(accommodationId))
    );
  }
  if (scope === 'SPECIFIC_ROOMS') {
    return roomId && (doc.roomIds || []).some((id) => String(id) === String(roomId));
  }
  if (scope === 'SPECIFIC_RENTAL_ROOMS') {
    return (
      rentalRoomId &&
      (doc.rentalRoomIds || []).some((id) => String(id) === String(rentalRoomId))
    );
  }
  return false;
}

export function calcDiscountAmount(doc, baseAmount) {
  const amount = Math.max(0, Number(baseAmount || 0));
  if (amount <= 0) return 0;

  let discount = 0;
  if (doc.discountType === 'PERCENT') {
    discount = (amount * Number(doc.discountValue || 0)) / 100;
    if (doc.maxDiscountAmount !== null && doc.maxDiscountAmount !== undefined) {
      discount = Math.min(discount, Number(doc.maxDiscountAmount));
    }
  } else {
    discount = Number(doc.discountValue || 0);
  }
  return Math.max(0, Math.min(amount, Math.round(discount)));
}

export async function findApplicablePromotions({
  accommodationId = null,
  roomId = null,
  rentalRoomId = null,
  hostId = null,
  bookingMode = null,
  now = new Date(),
}) {
  const orConds = [{ scope: 'ALL_PLATFORM' }];
  if (accommodationId && mongoose.Types.ObjectId.isValid(accommodationId)) {
    orConds.push({ scope: 'SPECIFIC_ACCOMMODATIONS', accommodationIds: accommodationId });
  }
  if (roomId && mongoose.Types.ObjectId.isValid(roomId)) {
    orConds.push({ scope: 'SPECIFIC_ROOMS', roomIds: roomId });
  }
  if (rentalRoomId && mongoose.Types.ObjectId.isValid(rentalRoomId)) {
    orConds.push({ scope: 'SPECIFIC_RENTAL_ROOMS', rentalRoomIds: rentalRoomId });
  }

  const candidates = await Promotion.find({
    isActive: true,
    startDate: { $lte: now },
    endDate: { $gte: now },
    $or: orConds,
  })
    .sort({ priority: -1, createdAt: -1 })
    .lean();

  return candidates.filter((p) =>
    matchesScope(p, { accommodationId, roomId, rentalRoomId, hostId, bookingMode })
  );
}

export async function validateAndComputeVoucher({
  code,
  userId = null,
  orderValue = 0,
  accommodationId = null,
  roomId = null,
  rentalRoomId = null,
  hostId = null,
  bookingMode = null,
  now = new Date(),
}) {
  const normalizedCode = String(code || '').trim().toUpperCase();
  if (!normalizedCode) {
    return { valid: false, message: 'Mã voucher không hợp lệ.' };
  }

  const voucher = await Voucher.findOne({ code: normalizedCode }).lean();
  if (!voucher) {
    return { valid: false, message: 'Không tìm thấy mã voucher.' };
  }
  if (!isWithinDateRange(voucher, now)) {
    return { valid: false, message: 'Voucher đã hết hạn hoặc chưa đến thời gian áp dụng.' };
  }
  if (Number(voucher.usedCount || 0) >= Number(voucher.totalQuantity || 0)) {
    return { valid: false, message: 'Voucher đã hết số lượng.' };
  }
  if (Number(orderValue || 0) < Number(voucher.minOrderValue || 0)) {
    return {
      valid: false,
      message: `Đơn hàng tối thiểu ${Number(voucher.minOrderValue || 0).toLocaleString('vi-VN')}đ để dùng voucher.`,
    };
  }
  if (voucher.ownerType === 'HOST' && voucher.assignedHostId && hostId) {
    if (String(voucher.assignedHostId) !== String(hostId)) {
      return { valid: false, message: 'Voucher không áp dụng cho cơ sở lưu trú này.' };
    }
  }
  if (!matchesScope(voucher, { accommodationId, roomId, rentalRoomId, hostId, bookingMode })) {
    return { valid: false, message: 'Voucher không áp dụng cho phòng/cơ sở đã chọn.' };
  }

  if (userId && voucher.usageLimitPerUser > 0) {
    const usedByUser = await Booking.countDocuments({
      guestId: userId,
      'appliedVoucher.voucherId': voucher._id,
      status: { $nin: ['CANCELLED', 'REJECTED', 'EXPIRED'] },
    });
    if (usedByUser >= voucher.usageLimitPerUser) {
      return { valid: false, message: 'Bạn đã đạt giới hạn lượt sử dụng voucher này.' };
    }
  }

  const discountAmount = calcDiscountAmount(voucher, orderValue);
  return { valid: true, voucher, discountAmount };
}

export function applyDiscountsToSettlement({
  hostSubtotal,
  platformProfit,
  customerTotal,
  promotions = [],
  voucherResult = null,
}) {
  let hostDiscountTotal = 0;
  let platformDiscountTotal = 0;
  const appliedPromotions = [];

  let runningCustomerTotal = Math.max(0, Number(customerTotal || 0));

  for (const promo of promotions) {
    const discountAmount = calcDiscountAmount(promo, runningCustomerTotal);
    if (discountAmount <= 0) continue;

    runningCustomerTotal -= discountAmount;
    if (promo.costBearer === 'HOST') {
      hostDiscountTotal += discountAmount;
    } else {
      platformDiscountTotal += discountAmount;
    }

    appliedPromotions.push({
      promotionId: promo._id,
      name: promo.name,
      ownerType: promo.ownerType,
      costBearer: promo.costBearer,
      discountAmount,
    });
  }

  let appliedVoucher = null;
  if (voucherResult?.valid && voucherResult.voucher) {
    const v = voucherResult.voucher;
    const discountAmount = calcDiscountAmount(v, runningCustomerTotal);
    runningCustomerTotal -= discountAmount;

    if (v.costBearer === 'HOST') {
      hostDiscountTotal += discountAmount;
    } else {
      platformDiscountTotal += discountAmount;
    }

    appliedVoucher = {
      voucherId: v._id,
      code: v.code,
      ownerType: v.ownerType,
      costBearer: v.costBearer,
      discountAmount,
    };
  }

  const baseHost = Math.max(0, Number(hostSubtotal || 0));
  const baseProfit = Math.max(0, Number(platformProfit || 0));
  const finalHostSubtotal = Math.max(0, baseHost - hostDiscountTotal);
  const finalPlatformProfit = Math.max(0, baseProfit - platformDiscountTotal);

  return {
    appliedPromotions,
    appliedVoucher,
    profitSummaryPatch: {
      originalHostSubtotal: baseHost,
      originalCustomerTotal: Math.max(0, Number(customerTotal || 0)),
      hostDiscountTotal,
      platformDiscountTotal,
      hostSubtotal: finalHostSubtotal,
      platformProfit: finalPlatformProfit,
      customerTotal: Math.max(0, runningCustomerTotal),
    },
  };
}

export async function syncAccommodationMinPrice(accommodationId) {
  if (!accommodationId || !mongoose.Types.ObjectId.isValid(accommodationId)) return;

  const [acc, rooms] = await Promise.all([
    Accommodation.findById(accommodationId).lean(),
    Room.find({ accommodationId, status: 'ACTIVE' }).lean(),
  ]);
  if (!acc) return;

  let minCustomerPrice = Infinity;
  for (const r of rooms) {
    for (const u of r.roomUnits || []) {
      if (u.status === 'INACTIVE' || u.status === 'MAINTENANCE') continue;
      for (const pkg of u.ratePackages || []) {
        if (pkg.isActive === false) continue;
        const raw = Number(pkg.price ?? 0);
        if (raw <= 0) continue;

        const rate = resolveProfitPercent(pkg, acc);
        const { customerPrice } = applyProfitMarkup(raw, rate);
        if (customerPrice < minCustomerPrice) {
          minCustomerPrice = customerPrice;
        }
      }
    }
  }

  if (minCustomerPrice !== Infinity) {
    await Accommodation.findByIdAndUpdate(accommodationId, {
      $set: { 'pricing.minNightlyPrice': minCustomerPrice },
    });
  }
}

export function enrichPackageWithPromotions(pkg, { accommodationId, roomId, promotions = [] }) {
  const baseObj = typeof pkg?.toObject === 'function' ? pkg.toObject() : { ...pkg };
  const baseCustomerPrice = Number(baseObj.customerPrice ?? baseObj.price ?? 0);
  const mode = String(baseObj.bookingMode || 'OVERNIGHT').toUpperCase();

  const applicable = (promotions || []).filter((p) => {
    if (!p || p.isActive === false) return false;
    if (
      Array.isArray(p.bookingModes) &&
      p.bookingModes.length > 0 &&
      !p.bookingModes.includes(mode)
    ) {
      return false;
    }
    if (p.scope === 'ALL_PLATFORM') return true;
    if (p.scope === 'SPECIFIC_ACCOMMODATIONS') {
      return (p.accommodationIds || []).some((id) => String(id) === String(accommodationId));
    }
    if (p.scope === 'SPECIFIC_ROOMS') {
      return (p.roomIds || []).some((id) => String(id) === String(roomId));
    }
    return false;
  });

  let running = baseCustomerPrice;
  let totalDiscount = 0;

  for (const p of applicable) {
    const d = calcDiscountAmount(p, running);
    running -= d;
    totalDiscount += d;
  }

  return {
    ...baseObj,
    originalCustomerPrice: baseCustomerPrice,
    discountedCustomerPrice: Math.max(0, running),
    packageDiscountAmount: totalDiscount,
    hasPackageDiscount: totalDiscount > 0 && running < baseCustomerPrice,
  };
}