import mongoose from 'mongoose';
import User from '../models/User.js';

function getCurrentUserId(req) {
  return String(req.user?.userId || req.user?.id || req.user?._id || '');
}

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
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
      filter.status = String(status).toUpperCase();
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
      .select('-password')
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

    if (!fullName || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đầy đủ họ tên, email và mật khẩu.',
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

    const nextRole = ['ADMIN', 'HOST', 'USER'].includes(String(role || '').toUpperCase())
      ? String(role).toUpperCase()
      : 'USER';

    const doc = await User.create({
      fullName: String(fullName).trim(),
      email: normalizedEmail,
      phone: phone ? String(phone).trim() : '',
      password,
      role: nextRole,
      status: 'ACTIVE',
      hostProfile:
        nextRole === 'HOST'
          ? {
              companyName: hostProfile?.companyName ? String(hostProfile.companyName).trim() : '',
              defaultProfitPercent: Number(hostProfile?.defaultProfitPercent ?? 10),
              isVerified: Boolean(hostProfile?.isVerified ?? true),
            }
          : undefined,
    });

    const created = await User.findById(doc._id).select('-password');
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

    const { fullName, phone, role, status, hostProfile } = req.body;
    if (fullName !== undefined) user.fullName = String(fullName).trim();
    if (phone !== undefined) user.phone = String(phone).trim();

    if (role !== undefined && ['ADMIN', 'HOST', 'USER'].includes(String(role).toUpperCase())) {
      if (String(user._id) === getCurrentUserId(req) && String(role).toUpperCase() !== 'ADMIN') {
        return res.status(400).json({
          success: false,
          message: 'Không thể hạ quyền của tài khoản Admin đang đăng nhập.',
        });
      }
      user.role = String(role).toUpperCase();
    }

    if (status !== undefined && ['ACTIVE', 'LOCKED', 'PENDING'].includes(String(status).toUpperCase())) {
      if (String(user._id) === getCurrentUserId(req) && String(status).toUpperCase() === 'LOCKED') {
        return res.status(400).json({
          success: false,
          message: 'Không thể tự khóa tài khoản đang đăng nhập.',
        });
      }
      user.status = String(status).toUpperCase();
    }

    if (hostProfile && typeof hostProfile === 'object') {
      user.hostProfile = {
        ...(user.hostProfile?.toObject ? user.hostProfile.toObject() : user.hostProfile || {}),
        ...hostProfile,
      };
    }

    await user.save();
    const updated = await User.findById(id).select('-password');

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
    const { role } = req.body;
    const nextRole = String(role || '').toUpperCase();

    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'ID người dùng không hợp lệ.' });
    }
    if (!['ADMIN', 'HOST', 'USER'].includes(nextRole)) {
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
    const updated = await User.findById(id).select('-password');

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
    const nextStatus = String(req.body?.status || '').toUpperCase();

    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'ID người dùng không hợp lệ.' });
    }
    if (!['ACTIVE', 'LOCKED', 'PENDING'].includes(nextStatus)) {
      return res.status(400).json({ success: false, message: 'Trạng thái tài khoản không hợp lệ.' });
    }
    if (String(id) === getCurrentUserId(req) && nextStatus === 'LOCKED') {
      return res.status(400).json({
        success: false,
        message: 'Không thể tự khóa tài khoản đang đăng nhập.',
      });
    }

    const updated = await User.findByIdAndUpdate(
      id,
      { status: nextStatus },
      { new: true }
    ).select('-password');

    if (!updated) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy người dùng.' });
    }

    return res.json({
      success: true,
      message: `Đã cập nhật trạng thái thành ${nextStatus}.`,
      data: updated,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Lỗi cập nhật trạng thái',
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
    };

    await user.save();
    const updated = await User.findById(id).select('-password');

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