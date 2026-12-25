import mongoose from "mongoose";
import Accommodation from "../models/Accommodation.js";
import Room from "../models/Room.js";
import User from "../models/User.js";
import SystemSetting from "../models/SystemSetting.js";
import {
  enrichRoomWithCustomerPrices,
  resolveProfitPercent,
  applyProfitMarkup,
} from "../utils/pricingHelper.js";
import {
  findApplicablePromotions,
  enrichPackageWithPromotions,
  syncAccommodationMinPrice,
} from "../utils/promotionHelper.js";

function toSlug(text) {
  return (
    String(text || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/[^a-z0-9\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-") +
    "-" +
    Date.now().toString().slice(-5)
  );
}

export async function getMyAccommodations(req, res) {
  try {
    const role = String(req.user?.role || "").toUpperCase();
    const filter = role === "ADMIN" ? {} : { hostId: req.user.userId };

    const list = await Accommodation.find(filter)
      .populate("hostId", "fullName phone hostProfile")
      .populate("amenityIds", "name slug icon group")
      .sort({ createdAt: -1 });

    res.json({ success: true, total: list.length, data: list });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

export async function getAccommodations(req, res) {
  try {
    const {
      category,
      roomType,
      city,
      district,
      priceRange,
      amenityIds,
      checkInType,
      sortBy,
      includeInactive,
      status,
      featuredOnly,
      adults,
      children,
      guests,
    } = req.query;

    const reqAdults = Math.max(0, Number(adults || 0) || 0);
    const reqChildren = Math.max(0, Number(children || 0) || 0);
    const reqGuests = Math.max(
      Number(guests || 0) || 0,
      reqAdults + reqChildren,
    );

    const isAdminRequest =
      String(includeInactive).toLowerCase() === "true" &&
      String(req.user?.role || "").toUpperCase() === "ADMIN";

    const filter = {};
    if (isAdminRequest) {
      if (status && status !== "ALL") {
        filter.status = String(status).trim().toUpperCase();
      }
    } else {
      filter.status = "ACTIVE";
    }

    if (String(featuredOnly).toLowerCase() === "true") {
      filter.isFeaturedHome = true;
    }

    if (category && category !== "ALL") {
      filter.category = String(category).trim().toUpperCase();
    }

    if (city && city !== "ALL") filter["location.city"] = city;
    if (district && district !== "ALL") filter["location.district"] = district;

    if (checkInType && checkInType !== "ALL") {
      const types = String(checkInType)
        .split(",")
        .map((t) => t.trim().toUpperCase())
        .filter(Boolean);
      if (types.length > 0) {
        filter.checkInTypes = { $in: types };
      }
    }

    if (priceRange && priceRange !== "ALL") {
      if (priceRange === "UNDER_500K")
        filter["pricing.minNightlyPrice"] = { $lt: 500000 };
      if (priceRange === "500K_TO_1M") {
        filter["pricing.minNightlyPrice"] = { $gte: 500000, $lte: 1000000 };
      }
      if (priceRange === "1M_TO_2M") {
        filter["pricing.minNightlyPrice"] = { $gt: 1000000, $lte: 2000000 };
      }
      if (priceRange === "OVER_2M")
        filter["pricing.minNightlyPrice"] = { $gt: 2000000 };
    }

    if (amenityIds) {
      const ids = String(amenityIds)
        .split(",")
        .map((id) => id.trim())
        .filter((id) => mongoose.Types.ObjectId.isValid(id));
      if (ids.length > 0) {
        filter.amenityIds = { $all: ids };
      }
    }

    // Lọc theo roomType và/hoặc sức chứa khách (đặt trước khi chạy Accommodation.find)
    let allowedAccommodationIds = null;

    if (roomType && roomType !== "ALL") {
      const types = String(roomType)
        .split(",")
        .map((t) => t.trim().toUpperCase())
        .filter(Boolean);

      if (types.length > 0) {
        const idsByType = await Room.distinct("accommodationId", {
          roomType: { $in: types },
          status: "ACTIVE",
        });
        allowedAccommodationIds = idsByType.map((id) => String(id));
      }
    }

    if (reqAdults > 0 || reqGuests > 0) {
      const candidateRooms = await Room.find({
        status: "ACTIVE",
        ...(allowedAccommodationIds
          ? { accommodationId: { $in: allowedAccommodationIds } }
          : {}),
      })
        .select(
          "accommodationId maxAdults maxChildren maxGuests roomUnits.status roomUnits.maxAdults roomUnits.maxChildren roomUnits.maxGuests",
        )
        .lean();

      const guestMatchedSet = new Set();

      for (const r of candidateRooms) {
        const baseAdults = Number(r.maxAdults ?? 2);
        const baseChildren = Number(r.maxChildren ?? 1);
        const baseTotal = Number(r.maxGuests ?? baseAdults + baseChildren);
        const units = Array.isArray(r.roomUnits) ? r.roomUnits : [];

        const activeUnits = units.filter(
          (u) => u.status !== "INACTIVE" && u.status !== "MAINTENANCE",
        );

        const checkCapacity = (uAdults, uTotal) => {
          const okAdults = reqAdults <= 0 || uAdults >= reqAdults;
          const okTotal = reqGuests <= 0 || uTotal >= reqGuests;
          return okAdults && okTotal;
        };

        let matched = false;
        if (activeUnits.length > 0) {
          matched = activeUnits.some((u) => {
            const uAdults = Number(u.maxAdults ?? baseAdults);
            const uChildren = Number(u.maxChildren ?? baseChildren);
            const uTotal = Number(u.maxGuests ?? uAdults + uChildren);
            return checkCapacity(uAdults, uTotal);
          });
        } else {
          matched = checkCapacity(baseAdults, baseTotal);
        }

        if (matched) {
          guestMatchedSet.add(String(r.accommodationId));
        }
      }

      allowedAccommodationIds = Array.from(guestMatchedSet);
    }

    if (allowedAccommodationIds !== null) {
      filter._id = {
        $in: allowedAccommodationIds
          .filter((id) => mongoose.Types.ObjectId.isValid(id))
          .map((id) => new mongoose.Types.ObjectId(id)),
      };
    }

    let sortOption = { isFeaturedHome: -1, createdAt: -1 };
    if (sortBy === "price-asc") sortOption = { "pricing.minNightlyPrice": 1 };
    if (sortBy === "price-desc") sortOption = { "pricing.minNightlyPrice": -1 };
    if (sortBy === "star-desc") sortOption = { "specs.starRating": -1 };

    const listings = await Accommodation.find(filter)
      .populate("hostId", "fullName phone hostProfile")
      .populate("amenityIds", "name slug icon group")
      .sort(sortOption);

    const accIds = listings.map((item) => item._id);
    const activeRooms = accIds.length
      ? await Room.find({
          accommodationId: { $in: accIds },
          status: "ACTIVE",
        })
          .select(
            "accommodationId roomType name maxAdults maxChildren maxGuests roomUnits.status roomUnits.maxAdults roomUnits.maxChildren roomUnits.maxGuests roomUnits.ratePackages.price roomUnits.ratePackages.profitPercent roomUnits.ratePackages.isActive",
          )
          .lean()
      : [];

    const accById = new Map(listings.map((acc) => [String(acc._id), acc]));
    const roomTypesByAcc = new Map();
    const minPriceByAcc = new Map();
    const maxCapacityByAcc = new Map();

    for (const r of activeRooms) {
      const key = String(r.accommodationId);
      if (!roomTypesByAcc.has(key)) roomTypesByAcc.set(key, new Set());
      roomTypesByAcc.get(key).add(r.roomType);

      const baseAdults = Number(r.maxAdults ?? 2);
      const baseChildren = Number(r.maxChildren ?? 1);
      let roomMaxGuests = Number(r.maxGuests ?? baseAdults + baseChildren);

      const acc = accById.get(key);
      const defaultRate = Number(acc?.pricing?.defaultProfitPercent ?? 10);

      for (const u of r.roomUnits || []) {
        if (u.status === "INACTIVE" || u.status === "MAINTENANCE") continue;

        const uAdults = Number(u.maxAdults ?? baseAdults);
        const uChildren = Number(u.maxChildren ?? baseChildren);
        const uTotal = Number(u.maxGuests ?? uAdults + uChildren);
        if (uTotal > roomMaxGuests) roomMaxGuests = uTotal;

        for (const pkg of u.ratePackages || []) {
          if (pkg.isActive === false) continue;
          const raw = Number(pkg.price || 0);
          if (raw <= 0) continue;

          const rate =
            pkg.profitPercent !== null && pkg.profitPercent !== undefined
              ? Number(pkg.profitPercent)
              : defaultRate;
          const { customerPrice } = applyProfitMarkup(raw, rate);

          if (
            !minPriceByAcc.has(key) ||
            customerPrice < minPriceByAcc.get(key)
          ) {
            minPriceByAcc.set(key, customerPrice);
          }
        }
      }

      if (!maxCapacityByAcc.has(key) || roomMaxGuests > maxCapacityByAcc.get(key)) {
        maxCapacityByAcc.set(key, roomMaxGuests);
      }
    }

    const now = new Date();
    const enrichedListings = await Promise.all(
      listings.map(async (item) => {
        const key = String(item._id);
        const obj = item.toObject();
        const computedMinPrice = minPriceByAcc.get(key) || 0;
        const basePrice =
          Number(obj.pricing?.minNightlyPrice || 0) || computedMinPrice;

        obj.isFeaturedHome = Boolean(obj.isFeaturedHome);
        obj.minPackagePrice = computedMinPrice;
        obj.maxGuestsCapacity = maxCapacityByAcc.get(key) || 0;
        if (!Number(obj.pricing?.minNightlyPrice) && computedMinPrice > 0) {
          obj.pricing = {
            ...(obj.pricing || {}),
            minNightlyPrice: computedMinPrice,
          };
        }

        obj.availableRoomTypes = Array.from(roomTypesByAcc.get(key) || []);
        const promos = await findApplicablePromotions({
          accommodationId: item._id,
          hostId: item.hostId?._id || item.hostId,
          now,
        }).catch(() => []);
        obj.activePromotions = promos;

        let running = Math.max(0, basePrice);
        let discountAmount = 0;
        for (const p of promos) {
          if (!p || running <= 0) continue;
          let d =
            p.discountType === "PERCENT"
              ? (running * Number(p.discountValue || 0)) / 100
              : Number(p.discountValue || 0);
          if (p.discountType === "PERCENT" && p.maxDiscountAmount != null) {
            d = Math.min(d, Number(p.maxDiscountAmount));
          }
          d = Math.max(0, Math.min(running, Math.round(d)));
          running -= d;
          discountAmount += d;
        }
        obj.promotionSummary = {
          originalPrice: basePrice,
          discountedPrice: running,
          discountAmount,
          discountPercent:
            basePrice > 0 ? Math.round((discountAmount / basePrice) * 100) : 0,
        };

        return obj;
      }),
    );

    res.json({
      success: true,
      total: enrichedListings.length,
      data: enrichedListings,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

export async function getAccommodationDetail(req, res) {
  try {
    const rawParam = String(req.params.idOrSlug || "")
      .replace(/^:/, "")
      .trim();
    const { roomType } = req.query;

    const query = mongoose.Types.ObjectId.isValid(rawParam)
      ? { _id: rawParam }
      : { slug: rawParam };

    const item = await Accommodation.findOne(query)
      .populate("hostId", "fullName phone hostProfile")
      .populate("amenityIds", "name slug icon group");

    if (!item) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy cơ sở lưu trú." });
    }

    const roomFilter = { accommodationId: item._id, status: "ACTIVE" };
    if (roomType && roomType !== "ALL") {
      roomFilter.roomType = String(roomType).trim().toUpperCase();
    }

    const [rooms, allRoomTypes] = await Promise.all([
      Room.find(roomFilter)
        .populate("amenityIds", "name slug icon group")
        .populate(
          "roomUnits.ratePackages.includedAmenityIds",
          "name slug icon group",
        )
        .sort({ createdAt: 1 }),
      Room.distinct("roomType", {
        accommodationId: item._id,
        status: "ACTIVE",
      }),
    ]);

    const roomIds = rooms.map((r) => r._id);

    const promoSets = await Promise.all([
      findApplicablePromotions({
        accommodationId: item._id,
        hostId: item.hostId?._id || item.hostId,
      }),
      ...roomIds.map((rId) =>
        findApplicablePromotions({
          accommodationId: item._id,
          roomId: rId,
          hostId: item.hostId?._id || item.hostId,
        }),
      ),
    ]);

    const promoMap = new Map();
    for (const p of promoSets.flat()) {
      promoMap.set(String(p._id), p);
    }
    const promotionsList = Array.from(promoMap.values());

    const enrichedRooms = rooms.map((r) => {
      const rawRoom =
        typeof r?.toObject === "function" ? r.toObject() : { ...r };
      const pricedRoom = enrichRoomWithCustomerPrices(r, item) || {};

      const sourceUnits =
        Array.isArray(pricedRoom.roomUnits) && pricedRoom.roomUnits.length > 0
          ? pricedRoom.roomUnits
          : rawRoom.roomUnits || [];

      const units = sourceUnits.map((unit) => {
        const rawUnit =
          typeof unit?.toObject === "function" ? unit.toObject() : { ...unit };
        const packages = (rawUnit.ratePackages || []).map((pkg) =>
          enrichPackageWithPromotions(pkg, {
            accommodationId: item._id,
            roomId: rawRoom._id,
            promotions: promotionsList,
          }),
        );
        return { ...rawUnit, ratePackages: packages };
      });

      return {
        ...rawRoom,
        ...pricedRoom,
        roomUnits: units,
      };
    });

    res.json({
      success: true,
      data: {
        ...item.toObject(),
        availableRoomTypes: allRoomTypes,
        activePromotions: promotionsList,
        rooms: enrichedRooms,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

export async function createAccommodation(req, res) {
  try {
    const {
      title,
      category,
      description,
      location,
      pricing,
      specs,
      amenityIds,
      media,
      checkInTypes,
      checkInInstruction,
      roomTypes,
      hostId,
    } = req.body;

    const ownerId = hostId || req.user.userId;
    const [globalSetting, ownerUser] = await Promise.all([
      SystemSetting.getGlobalProfitConfig().catch(() => null),
      ownerId ? User.findById(ownerId).lean() : null,
    ]);

    const normalizedCategory = String(category || "HOTEL")
      .trim()
      .toUpperCase();
    const categoryOverride =
      globalSetting?.profitByCategory?.[normalizedCategory];
    const systemRate =
      categoryOverride !== null && categoryOverride !== undefined
        ? Number(categoryOverride)
        : Number(globalSetting?.defaultProfitPercent ?? 10);

    const hasExplicitProfit =
      pricing?.defaultProfitPercent !== undefined &&
      pricing?.defaultProfitPercent !== null &&
      pricing?.defaultProfitPercent !== "";

    const resolvedProfitPercent = hasExplicitProfit
      ? Number(pricing.defaultProfitPercent)
      : ownerUser?.hostProfile?.defaultProfitPercent !== undefined &&
          ownerUser?.hostProfile?.defaultProfitPercent !== null
        ? Number(ownerUser.hostProfile.defaultProfitPercent)
        : systemRate;

    const newItem = await Accommodation.create({
      hostId: ownerId,
      title,
      slug: toSlug(title),
      category: normalizedCategory,
      status:
        String(req.user.role || "").toUpperCase() === "ADMIN"
          ? "ACTIVE"
          : "PENDING",
      description,
      location,
      pricing: {
        minNightlyPrice: Number(pricing?.minNightlyPrice ?? 0),
        defaultProfitPercent: resolvedProfitPercent,
        checkInTime: pricing?.checkInTime || "14:00",
        checkOutTime: pricing?.checkOutTime || "12:00",
        overnightCheckInTime: pricing?.overnightCheckInTime || "19:00",
        overnightCheckOutTime: pricing?.overnightCheckOutTime || "12:00",
      },
      checkInTypes:
        Array.isArray(checkInTypes) && checkInTypes.length > 0
          ? checkInTypes.map((t) => String(t).trim().toUpperCase())
          : ["RECEPTION_24_7"],
      checkInInstruction: checkInInstruction || "",
      specs: {
        starRating: Number(specs?.starRating || 4),
        totalRoomsCount: Number(specs?.totalRoomsCount || 1),
      },
      amenityIds: amenityIds || [],
      media: media || [],
    });

    let createdRooms = [];
    if (Array.isArray(roomTypes) && roomTypes.length > 0) {
      const docs = roomTypes.map((rt) => ({
        ...rt,
        accommodationId: newItem._id,
        roomType: String(rt.roomType || "STANDARD").toUpperCase(),
        status: rt.status || "ACTIVE",
      }));
      createdRooms = await Room.insertMany(docs);

      let minCustomerPrice = Infinity;
      let totalUnits = 0;
      for (const r of createdRooms) {
        const units = Array.isArray(r.roomUnits) ? r.roomUnits : [];
        totalUnits += units.length;
        for (const u of units) {
          for (const pkg of u.ratePackages || []) {
            if (pkg.isActive !== false && typeof pkg.price === "number") {
              const rate = resolveProfitPercent(pkg, newItem);
              const { customerPrice } = applyProfitMarkup(pkg.price, rate);
              if (customerPrice < minCustomerPrice) {
                minCustomerPrice = customerPrice;
              }
            }
          }
        }
      }

      const updateFields = {};
      if (minCustomerPrice !== Infinity) {
        updateFields["pricing.minNightlyPrice"] = minCustomerPrice;
      }
      if (totalUnits > 0) {
        updateFields["specs.totalRoomsCount"] = totalUnits;
      }

      if (Object.keys(updateFields).length > 0) {
        await Accommodation.findByIdAndUpdate(newItem._id, updateFields);
      }
    }

    const finalAccommodation = await Accommodation.findById(newItem._id)
      .populate("hostId", "fullName phone hostProfile")
      .populate("amenityIds", "name slug icon group");

    res.status(201).json({
      success: true,
      data: {
        ...finalAccommodation.toObject(),
        rooms: createdRooms,
      },
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
}

export async function reportAccommodation(req, res) {
  try {
    const item = await Accommodation.findById(req.params.id);
    if (!item)
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy tin đăng." });

    item.reportCount += 1;
    if (item.reportCount >= 3) {
      item.status = "INACTIVE";
    }
    await item.save();

    res.json({
      success: true,
      message:
        "Đã ghi nhận báo cáo vi phạm. Hệ thống sẽ tự động ẩn tin nếu vượt ngưỡng kiểm duyệt.",
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

export async function updateAccommodation(req, res) {
  try {
    const item = await Accommodation.findById(req.params.id);
    if (!item) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy cơ sở lưu trú." });
    }

    const role = String(req.user?.role || "").toUpperCase();
    if (role !== "ADMIN" && item.hostId.toString() !== req.user.userId) {
      return res.status(403).json({
        success: false,
        message: "Bạn không có quyền chỉnh sửa cơ sở này.",
      });
    }

    const {
      title,
      category,
      description,
      location,
      pricing,
      specs,
      amenityIds,
      media,
      checkInTypes,
      checkInInstruction,
      status,
      isFeaturedHome,
    } = req.body;

    if (title !== undefined) item.title = String(title).trim();
    if (category !== undefined)
      item.category = String(category).trim().toUpperCase();
    if (description !== undefined)
      item.description = String(description).trim();

    if (location && typeof location === "object") {
      item.location = {
        ...(item.location?.toObject
          ? item.location.toObject()
          : item.location || {}),
        ...location,
      };
    }

    if (pricing && typeof pricing === "object") {
      const nextPricing = {
        ...(item.pricing?.toObject
          ? item.pricing.toObject()
          : item.pricing || {}),
        ...pricing,
      };
      if (role !== "ADMIN") {
        nextPricing.defaultProfitPercent =
          item.pricing?.defaultProfitPercent ?? 10;
      }
      item.pricing = nextPricing;
    }

    if (specs && typeof specs === "object") {
      const currentSpecs = item.specs?.toObject
        ? item.specs.toObject()
        : item.specs || {};
      const mergedSpecs = {
        ...currentSpecs,
        ...specs,
      };

      const parsedRoomsCount = Number(mergedSpecs.totalRoomsCount);
      mergedSpecs.totalRoomsCount =
        !Number.isNaN(parsedRoomsCount) && parsedRoomsCount >= 1
          ? parsedRoomsCount
          : Math.max(1, Number(currentSpecs.totalRoomsCount || 1));

      item.specs = mergedSpecs;
    }

    if (Array.isArray(checkInTypes) && checkInTypes.length > 0) {
      item.checkInTypes = checkInTypes.map((t) =>
        String(t).trim().toUpperCase(),
      );
    }
    if (checkInInstruction !== undefined) {
      item.checkInInstruction = String(checkInInstruction).trim();
    }
    if (Array.isArray(amenityIds)) item.amenityIds = amenityIds;
    if (Array.isArray(media)) item.media = media;

    if (role === "ADMIN") {
      if (status !== undefined) {
        item.status = String(status).trim().toUpperCase();
      }
      if (isFeaturedHome !== undefined) {
        item.isFeaturedHome = Boolean(isFeaturedHome);
      }
    }

    item.lastConfirmedAt = new Date();
    await item.save();

    const updated = await Accommodation.findById(item._id)
      .populate("hostId", "fullName phone hostProfile")
      .populate("amenityIds", "name slug icon group");

    res.json({ success: true, data: updated });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
}

export async function updateAccommodationProfit(req, res) {
  try {
    const profitPercent = Number(req.body.defaultProfitPercent);
    if (
      Number.isNaN(profitPercent) ||
      profitPercent < 0 ||
      profitPercent > 200
    ) {
      return res.status(400).json({
        success: false,
        message: "Tỷ lệ % lợi nhuận phải nằm trong khoảng 0% - 200%.",
      });
    }

    const updated = await Accommodation.findByIdAndUpdate(
      req.params.id,
      { $set: { "pricing.defaultProfitPercent": profitPercent } },
      { new: true },
    );

    if (!updated) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy cơ sở lưu trú." });
    }

    await syncAccommodationMinPrice(updated._id).catch(() => {});
    const refreshed = await Accommodation.findById(updated._id);

    res.json({ success: true, data: refreshed || updated });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

export async function bulkUpdateAccommodationProfit(req, res) {
  try {
    const profitPercent = Number(req.body.defaultProfitPercent);
    const category = String(req.body.category || "ALL").toUpperCase();

    if (
      Number.isNaN(profitPercent) ||
      profitPercent < 0 ||
      profitPercent > 200
    ) {
      return res.status(400).json({
        success: false,
        message: "Tỷ lệ % lợi nhuận phải nằm trong khoảng 0% - 200%.",
      });
    }

    const filter = category !== "ALL" ? { category } : {};
    const result = await Accommodation.updateMany(filter, {
      $set: { "pricing.defaultProfitPercent": profitPercent },
    });

    const affected = await Accommodation.find(filter).select("_id").lean();
    await Promise.all(
      affected.map((acc) => syncAccommodationMinPrice(acc._id).catch(() => {})),
    );

    res.json({
      success: true,
      modifiedCount: result.modifiedCount,
      message: `Đã cập nhật +${profitPercent}% cho ${result.modifiedCount} cơ sở.`,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

export async function updateAccommodationStatus(req, res) {
  try {
    const { status } = req.body;
    const updated = await Accommodation.findByIdAndUpdate(
      req.params.id,
      { status, lastConfirmedAt: new Date() },
      { new: true },
    );
    if (!updated) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy cơ sở lưu trú." });
    }
    res.json({ success: true, data: updated });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
}