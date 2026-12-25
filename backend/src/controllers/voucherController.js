import mongoose from 'mongoose';
import Voucher from '../models/Voucher.js';
import { validateAndComputeVoucher } from '../utils/promotionHelper.js';

function isAdmin(req) {
  return String(req.user?.role || '').toUpperCase() === 'ADMIN';
}

function normalizeVoucherScopeIds(body = {}) {
  const toIds = (arr) =>
    Array.isArray(arr) ? arr.filter((id) => mongoose.Types.ObjectId.isValid(id)) : [];
  return {
    accommodationIds: toIds(body.accommodationIds),
    roomIds: toIds(body.roomIds),
    rentalRoomIds: toIds(body.rentalRoomIds),
  };
}

// GET /api/vouchers
export async function getVouchers(req, res) {
  try {
    const admin = isAdmin(req);
    const filter = {};
    if (!admin) {
      if (req.user?.userId) {
        filter.$or = [{ assignedHostId: req.user.userId }, { ownerType: 'ADMIN', isActive: true }];
      } else {
        filter.isActive = true;
      }
    }
    const list = await Voucher.find(filter)
      .populate('assignedHostId', 'fullName phone')
      .sort({ createdAt: -1 });
    res.json({ success: true, total: list.length, data: list });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

// POST /api/vouchers (Admin tạo voucher toàn hệ thống / cấp cho Host; Host tạo voucher tự chịu)
export async function createVoucher(req, res) {
  try {
    const admin = isAdmin(req);
    const body = req.body || {};

    const startDate = new Date(body.startDate);
    const endDate = new Date(body.endDate);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate < startDate) {
      return res.status(400).json({ success: false, message: 'Thời gian hiệu lực voucher không hợp lệ.' });
    }

    const code = String(body.code || '').trim().toUpperCase();
    if (!code) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập mã voucher.' });
    }

    const existed = await Voucher.findOne({ code }).lean();
    if (existed) {
      return res.status(409).json({ success: false, message: 'Mã voucher đã tồn tại.' });
    }

    let ownerType = 'HOST';
    let sourceType = 'HOST_CREATED';
    let assignedHostId = req.user.userId;
    let costBearer = 'HOST';

    if (admin) {
      const requestedSource = String(body.sourceType || 'ADMIN_GLOBAL').toUpperCase();
      if (requestedSource === 'ADMIN_ASSIGNED_TO_HOST') {
        ownerType = 'ADMIN';
        sourceType = 'ADMIN_ASSIGNED_TO_HOST';
        assignedHostId = body.assignedHostId || null;
        costBearer = 'PLATFORM'; // Admin cấp -> tiền Host nhận không đổi
      } else {
        ownerType = 'ADMIN';
        sourceType = 'ADMIN_GLOBAL';
        assignedHostId = null;
        costBearer = 'PLATFORM';
      }
    }

    const scopeIds = normalizeVoucherScopeIds(body);
    const created = await Voucher.create({
      code,
      title: String(body.title || code).trim(),
      description: String(body.description || '').trim(),
      ownerType,
      sourceType,
      createdBy: req.user.userId,
      assignedHostId,
      costBearer,
      discountType: String(body.discountType || 'PERCENT').toUpperCase(),
      discountValue: Number(body.discountValue || 0),
      maxDiscountAmount:
        body.maxDiscountAmount !== undefined && body.maxDiscountAmount !== null
          ? Number(body.maxDiscountAmount)
          : null,
      minOrderValue: Number(body.minOrderValue || 0),
      totalQuantity: Math.max(1, Number(body.totalQuantity || 1)),
      usedCount: 0,
      usageLimitPerUser: Math.max(1, Number(body.usageLimitPerUser || 1)),
      scope: String(body.scope || 'ALL_PLATFORM').toUpperCase(),
      ...scopeIds,
      startDate,
      endDate,
      isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
    });

    res.status(201).json({ success: true, data: created });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
}

// PATCH /api/vouchers/:id
export async function updateVoucher(req, res) {
  try {
    const voucher = await Voucher.findById(req.params.id);
    if (!voucher) return res.status(404).json({ success: false, message: 'Không tìm thấy voucher.' });

    const admin = isAdmin(req);
    const isAssignedHost =
      voucher.assignedHostId && String(voucher.assignedHostId) === String(req.user.userId);
    if (!admin && !isAssignedHost) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền sửa voucher này.' });
    }

    const body = req.body || {};
    if (body.title !== undefined) voucher.title = String(body.title).trim();
    if (body.description !== undefined) voucher.description = String(body.description).trim();
    if (body.isActive !== undefined) voucher.isActive = Boolean(body.isActive);
    if (body.endDate) voucher.endDate = new Date(body.endDate);

    if (admin) {
      if (body.discountType !== undefined) voucher.discountType = String(body.discountType).toUpperCase();
      if (body.discountValue !== undefined) voucher.discountValue = Number(body.discountValue);
      if (body.maxDiscountAmount !== undefined) {
        voucher.maxDiscountAmount = body.maxDiscountAmount === null ? null : Number(body.maxDiscountAmount);
      }
      if (body.minOrderValue !== undefined) voucher.minOrderValue = Number(body.minOrderValue);
      if (body.totalQuantity !== undefined) {
        voucher.totalQuantity = Math.max(voucher.usedCount, Number(body.totalQuantity));
      }
      if (body.usageLimitPerUser !== undefined) {
        voucher.usageLimitPerUser = Math.max(1, Number(body.usageLimitPerUser));
      }
      if (body.assignedHostId !== undefined) voucher.assignedHostId = body.assignedHostId || null;
      if (body.startDate) voucher.startDate = new Date(body.startDate);
    }

    await voucher.save();
    res.json({ success: true, data: voucher });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
}

// POST /api/vouchers/preview (Người dùng nhập mã để xem trước số tiền giảm)
export async function previewVoucher(req, res) {
  try {
    const { code, orderValue, accommodationId, roomId, rentalRoomId, hostId, bookingMode } = req.body || {};
    const result = await validateAndComputeVoucher({
      code,
      userId: req.user?.userId || null,
      orderValue: Number(orderValue || 0),
      accommodationId,
      roomId,
      rentalRoomId,
      hostId,
      bookingMode,
    });

    if (!result.valid) {
      return res.status(400).json({ success: false, message: result.message });
    }

    res.json({
      success: true,
      data: {
        code: result.voucher.code,
        title: result.voucher.title,
        costBearer: result.voucher.costBearer,
        discountAmount: result.discountAmount,
        finalOrderValue: Math.max(0, Number(orderValue || 0) - result.discountAmount),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

// DELETE /api/vouchers/:id (Admin)
export async function deleteVoucher(req, res) {
  try {
    if (!isAdmin(req)) {
      return res.status(403).json({ success: false, message: 'Chỉ Admin mới có quyền xóa voucher.' });
    }
    const deleted = await Voucher.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ success: false, message: 'Không tìm thấy voucher.' });
    res.json({ success: true, message: 'Đã xóa voucher.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}