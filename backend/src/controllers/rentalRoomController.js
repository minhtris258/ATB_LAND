import mongoose from 'mongoose';
import RentalRoom from '../models/RentalRoom.js';
import { findApplicablePromotions } from '../utils/promotionHelper.js';

function toSlug(text) {
  return (
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-') +
    '-' +
    Date.now().toString().slice(-5)
  );
}

export async function getMyRentalRooms(req, res) {
  try {
    const role = String(req.user?.role || '').toUpperCase();
    const filter = role === 'ADMIN' ? {} : { hostId: req.user.userId };

    const list = await RentalRoom.find(filter)
      .populate('hostId', 'fullName phone hostProfile')
      .populate('amenityIds', 'name slug icon group')
      .sort({ createdAt: -1 });

    res.json({ success: true, total: list.length, data: list });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

export async function getRentalRooms(req, res) {
  try {
    const {
      city,
      district,
      category,
      priceRange,
      amenityIds,
      sortBy,
      includeInactive,
      status,
      featuredOnly,
      guests,
      minOccupants,
    } = req.query;

    const isAdminRequest =
      String(includeInactive).toLowerCase() === 'true' &&
      String(req.user?.role || '').toUpperCase() === 'ADMIN';

    const filter = {};
    if (isAdminRequest) {
      if (status && status !== 'ALL') {
        filter.status = String(status).trim().toUpperCase();
      }
    } else {
      filter.status = 'ACTIVE';
    }

    if (String(featuredOnly).toLowerCase() === 'true') {
      filter.isFeaturedHome = true;
    }

    if (city && city !== 'ALL') filter['location.city'] = city;
    if (district && district !== 'ALL') filter['location.district'] = district;
    if (category && category !== 'ALL') {
      filter.category = String(category).trim().toUpperCase();
    }

    // Lọc theo số lượng khách / người ở tối đa
    const reqGuests = Math.max(0, Number(guests || minOccupants || 0) || 0);
    if (reqGuests > 0) {
      filter['specs.maxOccupants'] = { $gte: reqGuests };
    }

    if (priceRange && priceRange !== 'ALL') {
      if (priceRange === 'UNDER_2M') filter['pricing.monthlyRent'] = { $lt: 2000000 };
      if (priceRange === '2M_TO_4M') filter['pricing.monthlyRent'] = { $gte: 2000000, $lte: 4000000 };
      if (priceRange === '4M_TO_6M') filter['pricing.monthlyRent'] = { $gt: 4000000, $lte: 6000000 };
      if (priceRange === 'OVER_6M') filter['pricing.monthlyRent'] = { $gt: 6000000 };
    }

    if (amenityIds) {
      const ids = String(amenityIds)
        .split(',')
        .map((id) => id.trim())
        .filter((id) => mongoose.Types.ObjectId.isValid(id));
      if (ids.length > 0) {
        filter.amenityIds = { $all: ids };
      }
    }

    let sortOption = { isFeaturedHome: -1, createdAt: -1 };
    if (sortBy === 'price-asc') sortOption = { 'pricing.monthlyRent': 1 };
    if (sortBy === 'price-desc') sortOption = { 'pricing.monthlyRent': -1 };
    if (sortBy === 'area-desc') sortOption = { 'specs.area': -1 };

    const rooms = await RentalRoom.find(filter)
      .populate('hostId', 'fullName phone hostProfile')
      .populate('amenityIds', 'name slug icon group')
      .sort(sortOption);

    const now = new Date();
    const enrichedRooms = await Promise.all(
      rooms.map(async (item) => {
        const obj = item.toObject();
        const monthlyRent = Number(obj.pricing?.monthlyRent || 0);

        obj.isFeaturedHome = Boolean(obj.isFeaturedHome);
        obj.maxGuestsCapacity = Number(obj.specs?.maxOccupants || 2);

        const promos = await findApplicablePromotions({
          rentalRoomId: item._id,
          hostId: item.hostId?._id || item.hostId,
          now,
        }).catch(() => []);
        obj.activePromotions = promos;

        let running = Math.max(0, monthlyRent);
        let discountAmount = 0;
        for (const p of promos) {
          if (!p || running <= 0) continue;
          let d =
            p.discountType === 'PERCENT'
              ? (running * Number(p.discountValue || 0)) / 100
              : Number(p.discountValue || 0);
          if (p.discountType === 'PERCENT' && p.maxDiscountAmount != null) {
            d = Math.min(d, Number(p.maxDiscountAmount));
          }
          d = Math.max(0, Math.min(running, Math.round(d)));
          running -= d;
          discountAmount += d;
        }

        obj.promotionSummary = {
          originalPrice: monthlyRent,
          discountedPrice: running,
          discountAmount,
          discountPercent: monthlyRent > 0 ? Math.round((discountAmount / monthlyRent) * 100) : 0,
        };

        return obj;
      })
    );

    res.json({ success: true, total: enrichedRooms.length, data: enrichedRooms });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

export async function getRentalRoomDetail(req, res) {
  try {
    const { idOrSlug } = req.params;
    const query = mongoose.Types.ObjectId.isValid(idOrSlug) ? { _id: idOrSlug } : { slug: idOrSlug };

    const room = await RentalRoom.findOne(query)
      .populate('hostId', 'fullName phone hostProfile')
      .populate('amenityIds', 'name slug icon group');

    if (!room) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy phòng trọ / căn hộ.' });
    }

    const activePromotions = await findApplicablePromotions({
      rentalRoomId: room._id,
      hostId: room.hostId?._id || room.hostId,
    }).catch(() => []);

    res.json({
      success: true,
      data: {
        ...room.toObject(),
        activePromotions,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

export async function createRentalRoom(req, res) {
  try {
    const isAdmin = String(req.user?.role || '').toUpperCase() === 'ADMIN';
    const { title, category, description, location, pricing, specs, amenityIds, media } = req.body;
    const created = await RentalRoom.create({
      hostId: req.user.userId,
      title,
      slug: toSlug(title),
      category: (category || 'STUDIO').toUpperCase(),
      status: isAdmin ? 'ACTIVE' : 'PENDING',
      description,
      location,
      pricing,
      specs,
      amenityIds: amenityIds || [],
      media: media || [],
    });

    const populated = await created.populate('amenityIds', 'name slug icon group');
    res.status(201).json({ success: true, data: populated });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
}

export async function updateRentalRoom(req, res) {
  try {
    const isAdmin = String(req.user?.role || '').toUpperCase() === 'ADMIN';
    const room = await RentalRoom.findById(req.params.id);
    if (!room) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy phòng trọ.' });
    }

    if (!isAdmin && room.hostId.toString() !== req.user.userId) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền chỉnh sửa phòng này.' });
    }

    const nextPayload = { ...req.body, lastConfirmedAt: new Date() };
    if (!isAdmin) {
      delete nextPayload.isFeaturedHome;
      if (nextPayload.status === 'ACTIVE') {
        nextPayload.status = 'PENDING';
      }
    } else if (nextPayload.isFeaturedHome !== undefined) {
      nextPayload.isFeaturedHome = Boolean(nextPayload.isFeaturedHome);
    }

    const updated = await RentalRoom.findByIdAndUpdate(
      req.params.id,
      nextPayload,
      { new: true, runValidators: true }
    ).populate('amenityIds', 'name slug icon group');

    res.json({ success: true, data: updated });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
}