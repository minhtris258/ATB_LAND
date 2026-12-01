import mongoose from 'mongoose';

const systemSettingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'GLOBAL',
    },
    defaultProfitPercent: {
      type: Number,
      default: 10,
      min: 0,
      max: 200,
    },
    // Có thể cấu hình riêng theo từng loại hình nếu muốn (để null sẽ dùng defaultProfitPercent)
    profitByCategory: {
      HOTEL: { type: Number, default: null },
      RESORT: { type: Number, default: null },
      HOMESTAY: { type: Number, default: null },
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

/**
 * Helper lấy cấu hình % lợi nhuận hiện hành (tự tạo bản ghi GLOBAL nếu chưa có)
 */
systemSettingSchema.statics.getGlobalProfitConfig = async function () {
  let doc = await this.findOne({ key: 'GLOBAL' });
  if (!doc) {
    doc = await this.create({ key: 'GLOBAL', defaultProfitPercent: 10 });
  }
  return doc;
};

export default mongoose.model('SystemSetting', systemSettingSchema);