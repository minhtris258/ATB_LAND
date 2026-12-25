import Accommodation from '../models/Accommodation.js';
import Room from '../models/Room.js';
import {
  applyProfitMarkup,
  resolveProfitPercent,
  enrichRoomWithCustomerPrices,
} from '../utils/pricingHelper.js';
import { findApplicablePromotions } from '../utils/promotionHelper.js';

export async function syncAccommodationMetrics(accommodationId) {
  const [accommodation, activeRooms] = await Promise.all([
    Accommodation.findById(accommodationId),
    Room.find({ accommodationId, status: 'ACTIVE' }),
  ]);
  if (!accommodation) return;

  let minCustomerPrice = Infinity;
  let totalUnits = 0;

  for (const room of activeRooms) {
    const units = Array.isArray(room.roomUnits) ? room.roomUnits : [];
    totalUnits += units.length;

    for (const unit of units) {
      if (unit.status === 'INACTIVE' || unit.status === 'MAINTENANCE') continue;
      for (const pkg of unit.ratePackages || []) {
        if (pkg.isActive !== false && typeof pkg.price === 'number') {
          const rate = resolveProfitPercent(pkg, accommodation);
          const { customerPrice } = applyProfitMarkup(pkg.price, rate);
          if (customerPrice < minCustomerPrice) {
            minCustomerPrice = customerPrice;
          }
        }
      }
    }
  }

  const updatePayload = {};
  if (minCustomerPrice !== Infinity) updatePayload['pricing.minNightlyPrice'] = minCustomerPrice;
  if (totalUnits > 0) updatePayload['specs.totalRoomsCount'] = totalUnits;

  if (Object.keys(updatePayload).length > 0) {
    await Accommodation.findByIdAndUpdate(accommodationId, updatePayload);
  }
}

export async function getRoomTypesByAccommodation(req, res) {
  try {
    const { accommodationId } = req.params;
    const { roomType } = req.query;

    const filter = { accommodationId, status: 'ACTIVE' };
    if (roomType && roomType !== 'ALL') {
      filter.roomType = String(roomType).trim().toUpperCase();
    }

    const [accommodation, list] = await Promise.all([
      Accommodation.findById(accommodationId),
      Room.find(filter)
        .populate('amenityIds', 'name slug icon group')
        .populate('roomUnits.ratePackages.includedAmenityIds', 'name slug icon group')
        .sort({ createdAt: 1 }),
    ]);

    if (!accommodation) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy cơ sở lưu trú.' });
    }

    const enriched = await Promise.all(
      list.map(async (r) => {
        const base = enrichRoomWithCustomerPrices(r, accommodation);
        const activePromotions = await findApplicablePromotions({
          accommodationId: accommodation._id,
          roomId: r._id,
          hostId: accommodation.hostId,
        }).catch(() => []);
        return { ...base, activePromotions };
      })
    );

    res.json({ success: true, total: enriched.length, data: enriched });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

export async function createRoomType(req, res) {
  try {
    const { accommodationId } = req.params;
    const accommodation = await Accommodation.findById(accommodationId);

    if (!accommodation) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy cơ sở lưu trú.' });
    }

    if (req.user.role !== 'ADMIN' && accommodation.hostId.toString() !== req.user.userId) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền thêm hạng phòng cho cơ sở này.' });
    }

    const roomTypeDoc = await Room.create({
      ...req.body,
      accommodationId,
      roomType: (req.body.roomType || 'STANDARD').toUpperCase(),
    });

    await syncAccommodationMetrics(accommodationId);

    const populated = await Room.findById(roomTypeDoc._id)
      .populate('amenityIds', 'name slug icon group')
      .populate('roomUnits.ratePackages.includedAmenityIds', 'name slug icon group');

    res.status(201).json({ success: true, data: populated });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
}

export async function updateRoomType(req, res) {
  try {
    const { roomTypeId } = req.params;
    const roomTypeDoc = await Room.findById(roomTypeId);
    if (!roomTypeDoc) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy hạng phòng.' });
    }

    const accommodation = await Accommodation.findById(roomTypeDoc.accommodationId);
    if (req.user.role !== 'ADMIN' && accommodation.hostId.toString() !== req.user.userId) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền chỉnh sửa hạng phòng này.' });
    }

    const payload = { ...req.body };
    if (payload.roomType) payload.roomType = String(payload.roomType).toUpperCase();

    const updated = await Room.findByIdAndUpdate(roomTypeId, payload, { new: true })
      .populate('amenityIds', 'name slug icon group')
      .populate('roomUnits.ratePackages.includedAmenityIds', 'name slug icon group');

    await syncAccommodationMetrics(roomTypeDoc.accommodationId);

    res.json({ success: true, data: updated });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
}

export async function addRoomUnitToRoomType(req, res) {
  try {
    const { roomTypeId } = req.params;
    const roomTypeDoc = await Room.findById(roomTypeId);
    if (!roomTypeDoc) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy hạng phòng.' });
    }

    const accommodation = await Accommodation.findById(roomTypeDoc.accommodationId);
    if (req.user.role !== 'ADMIN' && accommodation.hostId.toString() !== req.user.userId) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền thêm phòng vào hạng phòng này.' });
    }

    roomTypeDoc.roomUnits.push(req.body);
    await roomTypeDoc.save();
    await syncAccommodationMetrics(roomTypeDoc.accommodationId);

    res.status(201).json({ success: true, data: roomTypeDoc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
}

export async function addRatePackageToUnit(req, res) {
  try {
    const { roomTypeId, unitId } = req.params;
    const roomTypeDoc = await Room.findById(roomTypeId);
    if (!roomTypeDoc) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy hạng phòng.' });
    }

    const accommodation = await Accommodation.findById(roomTypeDoc.accommodationId);
    if (req.user.role !== 'ADMIN' && accommodation.hostId.toString() !== req.user.userId) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền cập nhật gói giá phòng này.' });
    }

    const unit = roomTypeDoc.roomUnits.id(unitId);
    if (!unit) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy phòng cụ thể trong hạng phòng.' });
    }

    unit.ratePackages.push(req.body);
    await roomTypeDoc.save();
    await syncAccommodationMetrics(roomTypeDoc.accommodationId);

    res.status(201).json({ success: true, data: unit });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
}

export async function deleteRoomType(req, res) {
  try {
    const { roomTypeId } = req.params;
    const roomTypeDoc = await Room.findById(roomTypeId);
    if (!roomTypeDoc) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy hạng phòng.' });
    }

    const accommodation = await Accommodation.findById(roomTypeDoc.accommodationId);
    if (req.user.role !== 'ADMIN' && accommodation.hostId.toString() !== req.user.userId) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền xóa hạng phòng này.' });
    }

    const accId = roomTypeDoc.accommodationId;
    await Room.findByIdAndDelete(roomTypeId);
    await syncAccommodationMetrics(accId);

    res.json({ success: true, message: 'Đã xóa hạng phòng thành công.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

export async function updatePackageProfit(req, res) {
  try {
    const { roomTypeId, unitId, packageId } = req.params;
    const rawVal = req.body.profitPercent;
    const nextProfit =
      rawVal === '' || rawVal === null || rawVal === undefined ? null : Number(rawVal);

    if (nextProfit !== null && (Number.isNaN(nextProfit) || nextProfit < 0 || nextProfit > 200)) {
      return res.status(400).json({
        success: false,
        message: 'Tỷ lệ % lợi nhuận gói phải từ 0% đến 200% (hoặc để trống để theo cơ sở).',
      });
    }

    const roomType = await Room.findById(roomTypeId);
    if (!roomType) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy hạng phòng.' });
    }

    const accommodation = await Accommodation.findById(roomType.accommodationId);
    if (
      accommodation &&
      String(req.user?.role || '').toUpperCase() !== 'ADMIN' &&
      accommodation.hostId.toString() !== req.user.userId
    ) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền chỉnh sửa gói giá này.' });
    }

    const unit = roomType.roomUnits.id(unitId);
    if (!unit) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy phòng.' });
    }

    const pkg = unit.ratePackages.id(packageId);
    if (!pkg) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy gói giá.' });
    }

    pkg.profitPercent = nextProfit;
    await roomType.save();
    await syncAccommodationMetrics(roomType.accommodationId);

    res.json({ success: true, data: roomType });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

export async function updateRatePackageInUnit(req, res) {
  try {
    const { roomTypeId, unitId, packageId } = req.params;
    const roomTypeDoc = await Room.findById(roomTypeId);
    if (!roomTypeDoc) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy hạng phòng.' });
    }

    const accommodation = await Accommodation.findById(roomTypeDoc.accommodationId);
    if (!accommodation) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy cơ sở lưu trú.' });
    }

    if (req.user.role !== 'ADMIN' && accommodation.hostId.toString() !== req.user.userId) {
      return res.status(403).json({
        success: false,
        message: 'Bạn không có quyền chỉnh sửa gói giá phòng này.',
      });
    }

    const unit = roomTypeDoc.roomUnits.id(unitId);
    if (!unit) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy phòng cụ thể trong hạng phòng.',
      });
    }

    const pkg = unit.ratePackages.id(packageId);
    if (!pkg) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy gói giá.' });
    }

    const {
      name,
      bookingMode,
      baseHours,
      minHours,
      price,
      extraHourPrice,
      includedServices,
      cancellationPolicy,
      isActive,
      isDefault,
      profitPercent,
    } = req.body;

    if (name !== undefined) pkg.name = String(name).trim();
    if (bookingMode !== undefined) pkg.bookingMode = String(bookingMode).toUpperCase();
    if (baseHours !== undefined || minHours !== undefined) {
      const hoursVal = Number(baseHours ?? minHours ?? 2);
      pkg.minHours = hoursVal;
      pkg.baseHours = hoursVal;
    }
    if (price !== undefined) pkg.price = Number(price);
    if (extraHourPrice !== undefined) pkg.extraHourPrice = Number(extraHourPrice);
    if (includedServices !== undefined) pkg.includedServices = includedServices;
    if (cancellationPolicy !== undefined) pkg.cancellationPolicy = cancellationPolicy;
    if (isActive !== undefined) pkg.isActive = Boolean(isActive);
    if (isDefault !== undefined) pkg.isDefault = Boolean(isDefault);
    if (profitPercent !== undefined && req.user.role === 'ADMIN') {
      pkg.profitPercent =
        profitPercent === '' || profitPercent === null ? null : Number(profitPercent);
    }

    await roomTypeDoc.save();
    await syncAccommodationMetrics(roomTypeDoc.accommodationId);

    const updated = await Room.findById(roomTypeId)
      .populate('amenityIds', 'name slug icon group')
      .populate('roomUnits.ratePackages.includedAmenityIds', 'name slug icon group');

    const enriched = enrichRoomWithCustomerPrices(updated, accommodation);
    res.json({ success: true, data: enriched });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
}

export async function deleteRatePackageFromUnit(req, res) {
  try {
    const { roomTypeId, unitId, packageId } = req.params;
    const roomTypeDoc = await Room.findById(roomTypeId);
    if (!roomTypeDoc) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy hạng phòng.' });
    }

    const accommodation = await Accommodation.findById(roomTypeDoc.accommodationId);
    if (!accommodation) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy cơ sở lưu trú.' });
    }

    if (req.user.role !== 'ADMIN' && accommodation.hostId.toString() !== req.user.userId) {
      return res.status(403).json({
        success: false,
        message: 'Bạn không có quyền xóa gói giá phòng này.',
      });
    }

    const unit = roomTypeDoc.roomUnits.id(unitId);
    if (!unit) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy phòng cụ thể trong hạng phòng.',
      });
    }

    const pkg = unit.ratePackages.id(packageId);
    if (!pkg) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy gói giá.' });
    }

    pkg.deleteOne();
    await roomTypeDoc.save();
    await syncAccommodationMetrics(roomTypeDoc.accommodationId);

    res.json({ success: true, message: 'Đã xóa gói giá thành công.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}