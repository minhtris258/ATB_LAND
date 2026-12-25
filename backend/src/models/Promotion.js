import mongoose from 'mongoose';

const promotionSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true }, // VD: "Giảm sốc mùa hè", "Ưu đãi đặt sớm"
    description: { type: String, default: '' },
    
    // Phân biệt người tạo & nguồn chịu chi phí
    ownerType: {
      type: String,
      enum: ['ADMIN', 'HOST'],
      required: true,
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    hostId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, // Có giá trị nếu ownerType = 'HOST'
    costBearer: {
      type: String,
      enum: ['PLATFORM', 'HOST'],
      required: true, // ADMIN tạo -> 'PLATFORM' (host nhận đủ tiền gốc), HOST tạo -> 'HOST' (trừ vào tiền host)
    },

    // Cấu hình giảm giá
    discountType: {
      type: String,
      enum: ['PERCENT', 'FIXED'],
      required: true,
    },
    discountValue: { type: Number, required: true, min: 0 },
    maxDiscountAmount: { type: Number, default: null }, // Dùng khi discountType = 'PERCENT'

    // Phạm vi áp dụng (Admin có thể tùy ý chọn)
    scope: {
      type: String,
      enum: ['ALL_PLATFORM', 'SPECIFIC_ACCOMMODATIONS', 'SPECIFIC_ROOMS', 'SPECIFIC_RENTAL_ROOMS'],
      required: true,
    },
    accommodationIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Accommodation' }],
    roomIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Room' }],
    rentalRoomIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'RentalRoom' }],
    bookingModes: {
      type: [String],
      enum: ['HOURLY', 'OVERNIGHT', 'DAILY'],
      default: ['HOURLY', 'OVERNIGHT', 'DAILY'],
    },

    // Thời gian áp dụng & trạng thái
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    priority: { type: Number, default: 0 }, // Độ ưu tiên nếu trùng ưu đãi
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

promotionSchema.index({ ownerType: 1, isActive: 1, startDate: 1, endDate: 1 });
promotionSchema.index({ accommodationIds: 1 });
promotionSchema.index({ roomIds: 1 });
promotionSchema.index({ rentalRoomIds: 1 });

export default mongoose.model('Promotion', promotionSchema);