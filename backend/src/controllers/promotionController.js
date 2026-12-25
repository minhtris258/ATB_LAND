import mongoose from 'mongoose';
import Promotion from '../models/Promotion.js';
import Accommodation from '../models/Accommodation.js';

function isAdmin(req) {
  return String(req.user?.role || '').toUpperCase() === 'ADMIN';
}

function normalizeScopeIds(body = {}) {
  const toIds = (arr) =>
    Array.isArray(arr)
      ? arr.filter((id) => mongoose.Types.ObjectId.isValid(id))
      : [];
  return {
    accommodationIds: toIds(body.accommodationIds),
    roomIds: toIds(body.roomIds),
    rentalRoomIds: toIds(body.rentalRoomIds),
  };
}

// GET /api/promotions
export async function getPromotions(req, res) {
  try {
    const admin = isAdmin(req);
    const { ownerType, isActive, accommodationId, roomId, rentalRoomId } = req.query;
    const filter = {};

    if (!admin) {
      if (req.user?.userId) {
        filter.$or = [{ ownerType: 'HOST', hostId: req.user.userId }, { ownerType: 'ADMIN', isActive: true }];
      } else {
        filter.isActive = true;
      }
    } else if (ownerType && ownerType !== 'ALL') {
      filter.ownerType = String(ownerType).toUpperCase();
    }

    if (isActive !== undefined && isActive !== 'ALL') {
      filter.isActive = String(isActive).toLowerCase() === 'true';
    }
    if (accommodationId && mongoose.Types.ObjectId.isValid(accommodationId)) {
      filter.accommodationIds = accommodationId;
    }
    if (roomId && mongoose.Types.ObjectId.isValid(roomId)) {
      filter.roomIds = roomId;
    }
    if (rentalRoomId && mongoose.Types.ObjectId.isValid(rentalRoomId)) {
      filter.rentalRoomIds = rentalRoomId;
    }

    const list = await Promotion.find(filter)
      .populate('hostId', 'fullName phone')
      .populate('accommodationIds', 'title category')
      .sort({ priority: -1, createdAt: -1 });

    res.json({ success: true, total: list.length, data: list });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

// POST /api/promotions
export async function createPromotion(req, res) {
  try {
    const admin = isAdmin(req);
    const body = req.body || {};

    const startDate = new Date(body.startDate);
    const endDate = new Date(body.endDate);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate < startDate) {
      return res.status(400).json({ success: false, message: 'Khoảng thời gian ưu đãi không hợp lệ.' });
    }

    const scope = String(body.scope || (admin ? 'ALL_PLATFORM' : 'SPECIFIC_ACCOMMODATIONS')).toUpperCase();
    if (!admin && scope === 'ALL_PLATFORM') {
      return res.status(403).json({ success: false, message: 'Host không thể tạo ưu đãi toàn hệ thống.' });
    }

    const scopeIds = normalizeScopeIds(body);
    let hostId = admin ? body.hostId || null : req.user.userId;

    if (!admin && scopeIds.accommodationIds.length > 0) {
      const ownedCount = await Accommodation.countDocuments({
        _id: { $in: scopeIds.accommodationIds },
        hostId: req.user.userId,
      });
      if (ownedCount !== scopeIds.accommodationIds.length) {
        return res.status(403).json({ success: false, message: 'Bạn chỉ có thể tạo ưu đãi cho cơ sở của mình.' });
      }
    }

    const ownerType = admin && body.ownerType === 'HOST' ? 'HOST' : admin ? 'ADMIN' : 'HOST';
    // Bắt buộc đồng bộ costBearer theo ownerType để tránh gian lận
    const costBearer = ownerType === 'ADMIN' ? 'PLATFORM' : 'HOST';

    const created = await Promotion.create({
      name: String(body.name || '').trim(),
      description: String(body.description || '').trim(),
      ownerType,
      createdBy: req.user.userId,
      hostId: ownerType === 'HOST' ? hostId : null,
      costBearer,
      discountType: String(body.discountType || 'PERCENT').toUpperCase(),
      discountValue: Number(body.discountValue || 0),
      maxDiscountAmount:
        body.maxDiscountAmount !== undefined && body.maxDiscountAmount !== null
          ? Number(body.maxDiscountAmount)
          : null,
      scope,
      ...scopeIds,
      bookingModes: Array.isArray(body.bookingModes) && body.bookingModes.length > 0
        ? body.bookingModes.map((m) => String(m).toUpperCase())
        : ['HOURLY', 'OVERNIGHT', 'DAILY'],
      startDate,
      endDate,
      priority: Number(body.priority || 0),
      isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
    });

    res.status(201).json({ success: true, data: created });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
}

// PATCH /api/promotions/:id
export async function updatePromotion(req, res) {
  try {
    const promo = await Promotion.findById(req.params.id);
    if (!promo) return res.status(404).json({ success: false, message: 'Không tìm thấy ưu đãi.' });

    const admin = isAdmin(req);
    if (!admin && String(promo.hostId) !== String(req.user.userId)) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền sửa ưu đãi này.' });
    }

    const body = req.body || {};
    if (body.name !== undefined) promo.name = String(body.name).trim();
    if (body.description !== undefined) promo.description = String(body.description).trim();
    if (body.discountType !== undefined) promo.discountType = String(body.discountType).toUpperCase();
    if (body.discountValue !== undefined) promo.discountValue = Number(body.discountValue);
    if (body.maxDiscountAmount !== undefined) {
      promo.maxDiscountAmount = body.maxDiscountAmount === null ? null : Number(body.maxDiscountAmount);
    }
    if (body.startDate) promo.startDate = new Date(body.startDate);
    if (body.endDate) promo.endDate = new Date(body.endDate);
    if (body.priority !== undefined && admin) promo.priority = Number(body.priority);
    if (body.isActive !== undefined) promo.isActive = Boolean(body.isActive);

    if (body.scope !== undefined) {
      const nextScope = String(body.scope).toUpperCase();
      if (!admin && nextScope === 'ALL_PLATFORM') {
        return res.status(403).json({ success: false, message: 'Host không thể đặt scope toàn hệ thống.' });
      }
      promo.scope = nextScope;
      const scopeIds = normalizeScopeIds(body);
      promo.accommodationIds = scopeIds.accommodationIds;
      promo.roomIds = scopeIds.roomIds;
      promo.rentalRoomIds = scopeIds.rentalRoomIds;
    }

    // Giữ nguyên costBearer chuẩn theo ownerType
    promo.costBearer = promo.ownerType === 'ADMIN' ? 'PLATFORM' : 'HOST';
    await promo.save();

    res.json({ success: true, data: promo });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
}

// DELETE /api/promotions/:id
export async function deletePromotion(req, res) {
  try {
    const promo = await Promotion.findById(req.params.id);
    if (!promo) return res.status(404).json({ success: false, message: 'Không tìm thấy ưu đãi.' });

    const admin = isAdmin(req);
    if (!admin && String(promo.hostId) !== String(req.user.userId)) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền xóa ưu đãi này.' });
    }

    await promo.deleteOne();
    res.json({ success: true, message: 'Đã xóa ưu đãi.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}