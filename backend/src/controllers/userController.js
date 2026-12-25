import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import User from '../models/User.js';
import Promotion from '../models/Promotion.js';
import Voucher from '../models/Voucher.js';

const MIN_PASSWORD_LENGTH = 6;
const RESET_OTP_TTL_MS = 15 * 60 * 1000; // 15 phút

function getCurrentUserId(req) {
  return String(req.user?.userId || req.user?.id || req.user?._id || '');
}

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

function normalizeStatusInput(rawStatus) {
  const s = String(rawStatus || '').trim().toUpperCase();
  if (s === 'LOCKED') return 'INACTIVE';
  if (s === 'ACTIVE' || s === 'INACTIVE') return s;
  return null;
}

function isBcryptHash(str) {
  return /^\$2[aby]\$\d{2}\$/.test(String(str || ''));
}

async function hashPasswordIfNeeded(rawPassword) {
  const plain = String(rawPassword);
  const hasPreSaveHook = Boolean(User.schema?.s?.hooks?._pres?.get('save')?.length);
  if (hasPreSaveHook) return plain;
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(plain, salt);
}

async function compareUserPassword(plainPassword, storedPassword) {
  if (!storedPassword) return false;
  if (isBcryptHash(storedPassword)) {
    return bcrypt.compare(String(plainPassword), String(storedPassword));
  }
  return String(plainPassword) === String(storedPassword);
}

function hashOtpCode(code) {
  return crypto.createHash('sha256').update(String(code).trim()).digest('hex');
}

// GET /api/users (Admin)
export async function getAllUsers(req, res) {
  try {
    const { role, status, search } = req.query;
    const filter = {};

    if (role && String(role).toUpperCase() !== 'ALL') {
      filter.role = String(role).toUpperCase();
    }

    if (status && String(status).toUpperCase() !== 'ALL') {
      const normalizedStatus = normalizeStatusInput(status) || String(status).toUpperCase();
      filter.status = normalizedStatus;
    }

    if (search && String(search).trim()) {
      const keyword = String(search).trim();
      const regex = new RegExp(keyword, 'i');
      filter.$or = [
        { fullName: regex },
        { email: regex },
        { phone: regex },
        { 'hostProfile.companyName': regex },
      ];
    }

    const users = await User.find(filter)
      .select('-passwordHash -resetPasswordTokenHash -resetPasswordExpiresAt')
      .sort({ createdAt: -1 });

    return res.json({
      success: true,
      total: users.length,
      data: users,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Lỗi tải danh sách người dùng',
    });
  }
}

// POST /api/users (Admin tạo tài khoản mới)
export async function createUser(req, res) {
  try {
    const { fullName, email, phone, password, role, hostProfile } = req.body;

    if (!fullName || !email || !phone || !password) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đầy đủ họ tên, email, số điện thoại và mật khẩu.',
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'Email này đã tồn tại trên hệ thống.',
      });
    }

    const nextRole = ['ADMIN', 'HOST', 'GUEST'].includes(String(role || '').toUpperCase())
      ? String(role).toUpperCase()
      : 'GUEST';

    const preparedPassword = await hashPasswordIfNeeded(password);

    const doc = await User.create({
      fullName: String(fullName).trim(),
      email: normalizedEmail,
      phone: String(phone).trim(),
      passwordHash: preparedPassword,
      role: nextRole,
      status: 'ACTIVE',
      hostProfile:
        nextRole === 'HOST'
          ? {
              businessType: hostProfile?.businessType || 'INDIVIDUAL',
              defaultProfitPercent: Number(hostProfile?.defaultProfitPercent ?? 10),
              isVerified: Boolean(hostProfile?.isVerified ?? true),
            }
          : undefined,
    });

    const created = await User.findById(doc._id).select(
      '-passwordHash -resetPasswordTokenHash -resetPasswordExpiresAt'
    );
    return res.status(201).json({
      success: true,
      message: 'Tạo tài khoản thành công.',
      data: created,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Lỗi tạo tài khoản',
    });
  }
}

// PUT /api/users/:id (Admin cập nhật thông tin người dùng)
export async function updateUser(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'ID người dùng không hợp lệ.' });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy người dùng.' });
    }

    const { fullName, phone, role, status, hostProfile, password } = req.body;
    if (fullName !== undefined) user.fullName = String(fullName).trim();
    if (phone !== undefined) user.phone = String(phone).trim();

    if (password !== undefined && String(password).trim() !== '') {
      if (String(password).length < MIN_PASSWORD_LENGTH) {
        return res.status(400).json({
          success: false,
          message: `Mật khẩu mới phải có ít nhất ${MIN_PASSWORD_LENGTH} ký tự.`,
        });
      }
      user.passwordHash = await hashPasswordIfNeeded(password);
    }

    if (role !== undefined && ['ADMIN', 'HOST', 'GUEST'].includes(String(role).toUpperCase())) {
      if (String(user._id) === getCurrentUserId(req) && String(role).toUpperCase() !== 'ADMIN') {
        return res.status(400).json({
          success: false,
          message: 'Không thể hạ quyền của tài khoản Admin đang đăng nhập.',
        });
      }
      user.role = String(role).toUpperCase();
    }

    if (status !== undefined) {
      const normalizedStatus = normalizeStatusInput(status);
      if (!normalizedStatus) {
        return res.status(400).json({ success: false, message: 'Trạng thái không hợp lệ.' });
      }
      if (String(user._id) === getCurrentUserId(req) && normalizedStatus === 'INACTIVE') {
        return res.status(400).json({
          success: false,
          message: 'Không thể tự khóa tài khoản đang đăng nhập.',
        });
      }
      user.status = normalizedStatus;
    }

    if (hostProfile && typeof hostProfile === 'object') {
  const nextProfit =
    hostProfile.defaultProfitPercent !== undefined
      ? Math.min(200, Math.max(0, Number(hostProfile.defaultProfitPercent)))
      : user.hostProfile?.defaultProfitPercent ?? 10;
  user.hostProfile = {
    ...(user.hostProfile?.toObject ? user.hostProfile.toObject() : user.hostProfile || {}),
    ...hostProfile,
    defaultProfitPercent: Number.isNaN(nextProfit) ? 10 : nextProfit,
  };
}

    await user.save();
    const updated = await User.findById(id).select(
      '-passwordHash -resetPasswordTokenHash -resetPasswordExpiresAt'
    );

    return res.json({
      success: true,
      message: 'Cập nhật người dùng thành công.',
      data: updated,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Lỗi cập nhật người dùng',
    });
  }
}

// PATCH /api/users/:id/role (Admin đổi vai trò)
export async function updateUserRole(req, res) {
  try {
    const { id } = req.params;
    const nextRole = String(req.body?.role || '').toUpperCase();

    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'ID người dùng không hợp lệ.' });
    }
    if (!['ADMIN', 'HOST', 'GUEST'].includes(nextRole)) {
      return res.status(400).json({ success: false, message: 'Vai trò không hợp lệ.' });
    }
    if (String(id) === getCurrentUserId(req) && nextRole !== 'ADMIN') {
      return res.status(400).json({
        success: false,
        message: 'Không thể tự thay đổi vai trò của tài khoản đang đăng nhập.',
      });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy người dùng.' });
    }

    user.role = nextRole;
    if (nextRole === 'HOST' && !user.hostProfile) {
      user.hostProfile = { defaultProfitPercent: 10, isVerified: false };
    }

    await user.save();
    const updated = await User.findById(id).select(
      '-passwordHash -resetPasswordTokenHash -resetPasswordExpiresAt'
    );

    return res.json({
      success: true,
      message: `Đã cập nhật vai trò thành ${nextRole}.`,
      data: updated,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Lỗi cập nhật vai trò',
    });
  }
}

// PATCH /api/users/:id/status (Admin khóa / mở khóa tài khoản)
export async function updateUserStatus(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'ID người dùng không hợp lệ.' });
    }

    const nextStatus = normalizeStatusInput(req.body?.status);
    if (!nextStatus) {
      return res.status(400).json({
        success: false,
        message: 'Trạng thái không hợp lệ. Chỉ hỗ trợ ACTIVE hoặc INACTIVE.',
      });
    }

    if (String(id) === getCurrentUserId(req) && nextStatus === 'INACTIVE') {
      return res.status(400).json({
        success: false,
        message: 'Không thể tự khóa/tạm ngưng tài khoản đang đăng nhập.',
      });
    }

    const updated = await User.findByIdAndUpdate(
      id,
      { $set: { status: nextStatus } },
      { new: true }
    ).select('-passwordHash -resetPasswordTokenHash -resetPasswordExpiresAt');

    if (!updated) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy người dùng.' });
    }

    return res.json({
      success: true,
      message:
        nextStatus === 'ACTIVE'
          ? 'Đã kích hoạt tài khoản người dùng.'
          : 'Đã tạm khóa / ngưng kích hoạt tài khoản người dùng.',
      data: updated,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Lỗi cập nhật trạng thái người dùng',
    });
  }
}

// PATCH /api/users/:id/verify-host (Admin duyệt / bỏ xác thực Host)
export async function verifyHostUser(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'ID người dùng không hợp lệ.' });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy người dùng.' });
    }

    const isVerified =
      req.body?.isVerified !== undefined
        ? Boolean(req.body.isVerified)
        : !Boolean(user.hostProfile?.isVerified);

    user.hostProfile = {
      ...(user.hostProfile?.toObject ? user.hostProfile.toObject() : user.hostProfile || {}),
      defaultProfitPercent: Number(user.hostProfile?.defaultProfitPercent ?? 10),
      isVerified,
      verifiedAt: isVerified ? new Date() : null,
    };

    await user.save();
    const updated = await User.findById(id).select(
      '-passwordHash -resetPasswordTokenHash -resetPasswordExpiresAt'
    );

    return res.json({
      success: true,
      message: isVerified ? 'Đã xác thực tài khoản Host.' : 'Đã hủy xác thực tài khoản Host.',
      data: updated,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Lỗi xác thực Host',
    });
  }
}

// PATCH /api/users/:id/password (Admin đổi mật khẩu cho user)
export async function adminUpdateUserPassword(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'ID người dùng không hợp lệ.' });
    }

    if (String(req.user?.role || '').toUpperCase() !== 'ADMIN') {
      return res.status(403).json({
        success: false,
        message: 'Chỉ quản trị viên mới có quyền đổi mật khẩu cho người dùng khác.',
      });
    }

    const rawNewPassword = req.body?.newPassword ?? req.body?.password;
    if (!rawNewPassword || String(rawNewPassword).length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({
        success: false,
        message: `Mật khẩu mới phải có ít nhất ${MIN_PASSWORD_LENGTH} ký tự.`,
      });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy người dùng.' });
    }

    user.passwordHash = await hashPasswordIfNeeded(rawNewPassword);
    user.resetPasswordTokenHash = null;
    user.resetPasswordExpiresAt = null;
    await user.save();

    return res.json({
      success: true,
      message: `Đã đổi mật khẩu thành công cho ${user.email}.`,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Lỗi khi đổi mật khẩu người dùng',
    });
  }
}

// POST / PATCH /api/users/me/change-password (Người dùng tự đổi mật khẩu - bắt buộc nhập mật khẩu cũ)
export async function changeMyPassword(req, res) {
  try {
    const currentId = getCurrentUserId(req);
    if (!isValidObjectId(currentId)) {
      return res.status(401).json({ success: false, message: 'Vui lòng đăng nhập.' });
    }

    const oldPassword = req.body?.oldPassword ?? req.body?.currentPassword;
    const newPassword = req.body?.newPassword ?? req.body?.password;

    if (!oldPassword) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập lại mật khẩu cũ để xác nhận.',
      });
    }

    if (!newPassword || String(newPassword).length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({
        success: false,
        message: `Mật khẩu mới phải có ít nhất ${MIN_PASSWORD_LENGTH} ký tự.`,
      });
    }

    if (String(oldPassword) === String(newPassword)) {
      return res.status(400).json({
        success: false,
        message: 'Mật khẩu mới phải khác với mật khẩu cũ.',
      });
    }

    const user = await User.findById(currentId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản.' });
    }

    const isValidOld = await compareUserPassword(oldPassword, user.passwordHash);
    if (!isValidOld) {
      return res.status(400).json({
        success: false,
        message: 'Mật khẩu cũ không chính xác.',
      });
    }

    user.passwordHash = await hashPasswordIfNeeded(newPassword);
    await user.save();

    return res.json({
      success: true,
      message: 'Đổi mật khẩu thành công.',
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Lỗi khi đổi mật khẩu',
    });
  }
}
// POST /api/users/forgot-password (Quên mật khẩu - tạo mã OTP đặt lại mật khẩu)
export async function forgotPassword(req, res) {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const phone = String(req.body?.phone || '').trim();

    if (!email && !phone) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập email hoặc số điện thoại đã đăng ký.',
      });
    }

    const user = await User.findOne(email ? { email } : { phone });
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy tài khoản tương ứng.',
      });
    }

    const otp = String(Math.floor(100000 + Math.random() * 900000));
    user.resetPasswordTokenHash = hashOtpCode(otp);
    user.resetPasswordExpiresAt = new Date(Date.now() + RESET_OTP_TTL_MS);
    await user.save();

    return res.json({
      success: true,
      message: 'Đã tạo mã xác nhận đặt lại mật khẩu (hiệu lực 15 phút).',
      ...(process.env.NODE_ENV !== 'production' ? { otp } : {}),
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Lỗi khi xử lý quên mật khẩu',
    });
  }
}

// POST /api/users/reset-password (Quên mật khẩu - xác nhận OTP & lưu mật khẩu mới)
export async function resetPassword(req, res) {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const phone = String(req.body?.phone || '').trim();
    const otp = String(req.body?.otp ?? req.body?.token ?? req.body?.code ?? '').trim();
    const newPassword = req.body?.newPassword ?? req.body?.password;

    if ((!email && !phone) || !otp || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đầy đủ email/SĐT, mã xác nhận và mật khẩu mới.',
      });
    }

    if (String(newPassword).length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({
        success: false,
        message: `Mật khẩu mới phải có ít nhất ${MIN_PASSWORD_LENGTH} ký tự.`,
      });
    }

    const user = await User.findOne(email ? { email } : { phone });
    if (
      !user ||
      !user.resetPasswordTokenHash ||
      !user.resetPasswordExpiresAt ||
      new Date(user.resetPasswordExpiresAt).getTime() < Date.now()
    ) {
      return res.status(400).json({
        success: false,
        message: 'Mã xác nhận không hợp lệ hoặc đã hết hạn.',
      });
    }

    if (hashOtpCode(otp) !== user.resetPasswordTokenHash) {
      return res.status(400).json({
        success: false,
        message: 'Mã xác nhận không chính xác.',
      });
    }

    user.passwordHash = await hashPasswordIfNeeded(newPassword);
    user.resetPasswordTokenHash = null;
    user.resetPasswordExpiresAt = null;
    await user.save();

    return res.json({
      success: true,
      message: 'Đặt lại mật khẩu thành công.',
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Lỗi khi đặt lại mật khẩu',
    });
  }
}

// DELETE /api/users/:id (Admin xóa người dùng)
export async function deleteUser(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'ID người dùng không hợp lệ.' });
    }
    if (String(id) === getCurrentUserId(req)) {
      return res.status(400).json({
        success: false,
        message: 'Không thể tự xóa tài khoản đang đăng nhập.',
      });
    }

    const deleted = await User.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy người dùng.' });
    }

    return res.json({
      success: true,
      message: 'Đã xóa người dùng.',
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Lỗi xóa người dùng',
    });
  }
}

export async function getHostPromotionSummary(req, res) {
  try {
    const targetHostId =
      String(req.user?.role || '').toUpperCase() === 'ADMIN' && req.query.hostId
        ? req.query.hostId
        : req.user.userId;

    if (!isValidObjectId(targetHostId)) {
      return res.status(400).json({ success: false, message: 'hostId không hợp lệ.' });
    }

    const [hostPromotions, assignedVouchers, hostVouchers] = await Promise.all([
      Promotion.find({ ownerType: 'HOST', hostId: targetHostId }).lean(),
      Voucher.find({ sourceType: 'ADMIN_ASSIGNED_TO_HOST', assignedHostId: targetHostId }).lean(),
      Voucher.find({ ownerType: 'HOST', assignedHostId: targetHostId }).lean(),
    ]);

    res.json({
      success: true,
      data: {
        hostId: targetHostId,
        hostPromotionsCount: hostPromotions.length,
        assignedVouchersCount: assignedVouchers.length,
        hostVouchersCount: hostVouchers.length,
        hostPromotions,
        assignedVouchers,
        hostVouchers,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}