import mongoose from 'mongoose';

const ratePackageSchema = new mongoose.Schema(
  {
    code: { type: String, trim: true, uppercase: true, default: '' },
    name: { type: String, required: [true, 'Vui lòng nhập tên gói/combo'], trim: true },
    // HOURLY: Combo theo giờ (2h, 4h, 6h...) | OVERNIGHT: Combo qua đêm (19:00 -> 12:00) | DAILY: Combo theo ngày
    bookingMode: {
      type: String,
      enum: ['HOURLY', 'OVERNIGHT', 'DAILY'],
      default: 'OVERNIGHT',
      required: true,
    },
    // Dùng cho HOURLY: số giờ của combo (VD: 2 giờ, 4 giờ, 6 giờ)
    baseHours: { type: Number, default: 2, min: 1 },
    minHours: { type: Number, default: 2, min: 1 },
    extraHourPrice: { type: Number, default: 0, min: 0 },
    // Dùng cho OVERNIGHT: mặc định 19:00 -> 12:00 hôm sau
    overnightStartTime: { type: String, trim: true, default: '19:00' },
    overnightEndTime: { type: String, trim: true, default: '12:00' },
    // Dùng cho DAILY: số ngày tối thiểu áp dụng combo (mặc định 1 ngày)
    minDays: { type: Number, default: 1, min: 1 },
    price: {
      type: Number,
      required: [true, 'Vui lòng nhập mức giá của combo'],
      min: [0, 'Giá combo không được nhỏ hơn 0'],
    },
    originalPrice: {
      type: Number,
      min: [0, 'Giá gốc không được nhỏ hơn 0'],
      default: null,
    },
    profitPercent: {
      type: Number,
      default: null,
      min: [0, '% lợi nhuận không được nhỏ hơn 0'],
      max: [200, '% lợi nhuận không được vượt quá 200%'],
    },
    includedServices: [{ type: String, trim: true }],
    includedAmenityIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Amenity' }],
    extraCharges: [
      {
        name: { type: String, trim: true, required: true },
        price: { type: Number, required: true, min: 0 },
        unit: { type: String, trim: true, default: '' },
      },
    ],
    cancellationPolicy: {
      type: String,
      trim: true,
      default: 'Miễn phí hủy trước 24 giờ',
    },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { _id: true }
);

const roomUnitSchema = new mongoose.Schema(
  {
    roomNumber: { type: String, required: [true, 'Vui lòng nhập số/mã phòng'], trim: true },
    floor: { type: Number, default: 1 },
    area: { type: Number, min: 8, default: null },
    viewType: { type: String, trim: true, default: '' },
    // Sức chứa riêng cho từng phòng (nếu để null sẽ kế thừa từ hạng phòng Room)
    maxAdults: { type: Number, min: 1, default: null },
    maxChildren: { type: Number, min: 0, default: null },
    maxGuests: { type: Number, min: 1, default: null },
    extraFeatures: [{ type: String, trim: true }],
    status: {
      type: String,
      enum: ['AVAILABLE', 'OCCUPIED', 'MAINTENANCE', 'INACTIVE'],
      default: 'AVAILABLE',
    },
    ratePackages: {
      type: [ratePackageSchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: 'Mỗi phòng cần có ít nhất 1 combo/gói giá',
      },
    },
    notes: { type: String, trim: true, default: '' },
  },
  { _id: true }
);

const roomSchema = new mongoose.Schema(
  {
    accommodationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Accommodation',
      required: [true, 'Thiếu liên kết cơ sở lưu trú (accommodationId)'],
      index: true,
    },
    name: { type: String, required: [true, 'Vui lòng nhập tên hạng phòng'], trim: true },
    roomCode: { type: String, trim: true, uppercase: true, default: '' },
    roomType: {
      type: String,
      enum: ['STANDARD', 'SUPERIOR', 'DELUXE', 'EXECUTIVE', 'SUITE', 'VILLA', 'BUNGALOW'],
      default: 'STANDARD',
    },
    description: { type: String, trim: true, default: '' },
    area: { type: Number, required: true, min: 8 },
    maxAdults: { type: Number, default: 2, min: 1 },
    maxChildren: { type: Number, default: 1, min: 0 },
    maxGuests: { type: Number, default: null, min: 1 },
    bedType: { type: String, trim: true, default: '1 Giường đôi King' },
    viewType: { type: String, trim: true, default: 'Hướng thành phố' },
    roomUnits: { type: [roomUnitSchema], default: [] },
    amenityIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Amenity' }],
    images: [
      {
        url: { type: String, required: true },
        caption: { type: String, default: '' },
        isCover: { type: Boolean, default: false },
      },
    ],
    status: {
      type: String,
      enum: ['ACTIVE', 'MAINTENANCE', 'INACTIVE'],
      default: 'ACTIVE',
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

roomSchema.virtual('effectiveMaxGuests').get(function () {
  if (this.maxGuests != null) return Number(this.maxGuests);
  return Number(this.maxAdults || 2) + Number(this.maxChildren || 0);
});

roomSchema.index({ accommodationId: 1, status: 1, roomType: 1 });
roomSchema.index({ accommodationId: 1, maxAdults: 1, maxGuests: 1 });
roomSchema.index({ 'roomUnits.roomNumber': 1 });
roomSchema.index({ 'roomUnits.maxGuests': 1, 'roomUnits.maxAdults': 1 });
roomSchema.index({ 'roomUnits.ratePackages.bookingMode': 1, 'roomUnits.ratePackages.price': 1 });

export default mongoose.model('Room', roomSchema);