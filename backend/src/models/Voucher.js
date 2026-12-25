import mongoose from 'mongoose';

const voucherSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },

    // Phân loại nguồn gốc voucher & ai chịu chi phí
    ownerType: {
      type: String,
      enum: ['ADMIN', 'HOST'],
      required: true,
    },
    sourceType: {
      type: String,
      enum: ['ADMIN_GLOBAL', 'ADMIN_ASSIGNED_TO_HOST', 'HOST_CREATED'],
      default: 'ADMIN_GLOBAL',
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    assignedHostId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    costBearer: {
      type: String,
      enum: ['PLATFORM', 'HOST'],
      required: true, // Voucher Admin tung ra/cấp -> 'PLATFORM' (không đổi tiền host nhận)
    },

    // Giá trị giảm & điều kiện
    discountType: {
      type: String,
      enum: ['PERCENT', 'FIXED'],
      required: true,
    },
    discountValue: { type: Number, required: true, min: 0 },
    maxDiscountAmount: { type: Number, default: null },
    minOrderValue: { type: Number, default: 0, min: 0 },

    // Giới hạn số lượng & lượt dùng
    totalQuantity: { type: Number, required: true, min: 1 },
    usedCount: { type: Number, default: 0, min: 0 },
    usageLimitPerUser: { type: Number, default: 1, min: 1 },

    // Phạm vi áp dụng
    scope: {
      type: String,
      enum: ['ALL_PLATFORM', 'SPECIFIC_ACCOMMODATIONS', 'SPECIFIC_ROOMS', 'SPECIFIC_RENTAL_ROOMS'],
      default: 'ALL_PLATFORM',
    },
    accommodationIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Accommodation' }],
    roomIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Room' }],
    rentalRoomIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'RentalRoom' }],

    // Thời gian hiệu lực & trạng thái
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

voucherSchema.index({ code: 1, isActive: 1 });
voucherSchema.index({ startDate: 1, endDate: 1 });
voucherSchema.index({ assignedHostId: 1 });

export default mongoose.model('Voucher', voucherSchema);