import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { api } from '../../api/index';
import { formatDateVN } from '../../lib/utils';

const ROLE_TITLES = {
  ADMIN: 'Quản trị viên hệ thống ATB LAND',
  HOST: 'Đối tác Chủ cơ sở / Chủ trọ',
  GUEST: 'Thành viên Khách hàng ATB LAND',
};

async function saveBasicProfile(userId, payload) {
  if (typeof api.auth?.updateProfile === 'function') return api.auth.updateProfile(payload);
  if (typeof api.users?.updateMe === 'function') return api.users.updateMe(payload);
  if (typeof api.users?.update === 'function' && userId) return api.users.update(userId, payload);
  throw new Error('Chưa cấu hình API cập nhật thông tin cá nhân');
}

export default function ProfileIdentityCard({ user, role, refreshUser, notify }) {
  const userId = String(user?._id || user?.id || '');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    phone: '',
  });

  useEffect(() => {
    if (!user) return;
    setForm({
      fullName: user.fullName || '',
      phone: user.phone || '',
    });
  }, [user]);

  const initialChar =
    String(user?.fullName || 'U')
      .trim()
      .split(/\s+/)
      .pop()?.[0]
      ?.toUpperCase() || 'U';

  async function handleSave(e) {
    e.preventDefault();
    if (!form.fullName.trim() || !form.phone.trim()) {
      notify('Vui lòng nhập đầy đủ họ tên và số điện thoại.', true);
      return;
    }
    setSaving(true);
    try {
      await saveBasicProfile(userId, {
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
      });
      if (typeof refreshUser === 'function') await refreshUser();
      setEditing(false);
      notify('Đã cập nhật thông tin cơ bản!');
    } catch (err) {
      notify(err?.message || 'Lỗi cập nhật thông tin cơ bản', true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Card Avatar nền xanh đậm giống mẫu */}
      <div className="flex flex-col items-center justify-center rounded-2xl bg-[#0A2540] px-6 py-8 text-center text-white shadow-sm">
        <div className="flex h-28 w-28 items-center justify-center rounded-full border-4 border-white bg-blue-600 text-4xl font-extrabold text-white shadow-md">
          {initialChar}
        </div>
        <h2 className="mt-4 text-lg font-extrabold tracking-tight">
          {user?.fullName || 'Người dùng ATB LAND'}
        </h2>
        <p className="mt-1 text-xs font-medium text-slate-300">
          {ROLE_TITLES[role] || ROLE_TITLES.GUEST}
        </p>
      </div>

      {/* Card Thông tin cơ bản có vạch dọc xanh + nút Sửa */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="h-5 w-1 rounded-full bg-blue-600" />
            <h3 className="text-sm font-extrabold text-slate-900">Thông tin cơ bản</h3>
          </div>

          {!editing && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-1 text-xs font-bold text-blue-700 transition hover:bg-blue-100"
            >
              Sửa
            </button>
          )}
        </div>

        {editing ? (
          <form onSubmit={handleSave} className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Họ và tên *</label>
              <input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Điện thoại *</label>
              <input
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-blue-600"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setForm({ fullName: user?.fullName || '', phone: user?.phone || '' });
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                <X size={13} /> Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                <Check size={13} /> {saving ? 'Đang lưu...' : 'Lưu'}
              </button>
            </div>
          </form>
        ) : (
          <ul className="mt-4 space-y-3 text-xs text-slate-600">
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
              <span>
                <strong className="text-slate-800">Điện thoại:</strong>{' '}
                {user?.phone || 'Chưa cập nhật'}
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
              <span>
                <strong className="text-slate-800">Email:</strong> {user?.email || '—'}
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
              <span>
                <strong className="text-slate-800">Vai trò:</strong> {role}
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
              <span>
                <strong className="text-slate-800">Trạng thái:</strong>{' '}
                <span
                  className={
                    user?.status === 'INACTIVE'
                      ? 'font-bold text-rose-600'
                      : 'font-bold text-emerald-600'
                  }
                >
                  {user?.status === 'INACTIVE' ? 'Ngưng hoạt động' : 'Đang hoạt động'}
                </span>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
              <span>
                <strong className="text-slate-800">Ngày tạo:</strong>{' '}
                {user?.createdAt ? formatDateVN(user.createdAt) : '—'}
              </span>
            </li>
          </ul>
        )}
      </div>
    </div>
  );
}