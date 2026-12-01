// controllers/settingController.js
import SystemSetting from '../models/SystemSetting.js';
import Accommodation from '../models/Accommodation.js';
import User from '../models/User.js';

export async function getProfitSetting(_req, res) {
  try {
    const config = await SystemSetting.getGlobalProfitConfig();
    res.json({ success: true, data: config });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

export async function updateGlobalProfitSetting(req, res) {
  try {
    const rate = Number(req.body.defaultProfitPercent);
    const applyToExisting = Boolean(req.body.applyToExisting);

    if (Number.isNaN(rate) || rate < 0 || rate > 200) {
      return res.status(400).json({
        success: false,
        message: 'Tỷ suất % lợi nhuận phải từ 0% đến 200%.',
      });
    }

    const config = await SystemSetting.findOneAndUpdate(
      { key: 'GLOBAL' },
      {
        $set: {
          defaultProfitPercent: rate,
          updatedBy: req.user?.userId || null,
        },
      },
      { new: true, upsert: true }
    );

    // Nếu Admin tích chọn "Áp dụng luôn cho các tài khoản Host & cơ sở đã có"
    if (applyToExisting) {
      await Promise.all([
        User.updateMany(
          { role: 'HOST' },
          { $set: { 'hostProfile.defaultProfitPercent': rate } }
        ),
        Accommodation.updateMany(
          {},
          { $set: { 'pricing.defaultProfitPercent': rate } }
        ),
      ]);
    }

    res.json({
      success: true,
      data: config,
      message: applyToExisting
        ? `Đã đặt mặc định +${rate}% cho tài khoản mới và đồng bộ toàn bộ cơ sở hiện có!`
        : `Đã lưu mặc định +${rate}% cho tất cả tài khoản & cơ sở tạo mới sau này!`,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}