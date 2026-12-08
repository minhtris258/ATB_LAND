import { useMemo, useState } from 'react';
import {
  Users,
  Plus,
  Search,
  ShieldCheck,
  Lock,
  Unlock,
  Trash2,
  UserCheck,
  Building2,
  User as UserIcon,
  KeyRound,
  X,
} from 'lucide-react';
import Button from '../../components/ui/Button';
import DataTable from '../../components/ui/DataTable';
import StatCard from '../../components/ui/StatCard';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../api';
import { formatDateVN } from '../../lib/utils';

const ROLE_META = {
  ADMIN: { label: 'Quản trị viên', badge: 'bg-purple-50 text-purple-700 border-purple-200' },
  HOST: { label: 'Chủ cơ sở (Host)', badge: 'bg-teal-50 text-teal-700 border-teal-200' },
  GUEST: { label: 'Khách hàng', badge: 'bg-slate-100 text-slate-700 border-slate-200' },
  USER: { label: 'Khách hàng', badge: 'bg-slate-100 text-slate-700 border-slate-200' },
};

const STATUS_META = {
  ACTIVE: { label: 'Hoạt động', badge: 'bg-emerald-50 text-emerald-700' },
  INACTIVE: { label: 'Ngưng hoạt động', badge: 'bg-rose-50 text-rose-700' },
  LOCKED: { label: 'Ngưng hoạt động', badge: 'bg-rose-50 text-rose-700' },
};

const INITIAL_CREATE_FORM = {
  fullName: '',
  email: '',
  phone: '',
  password: '',
  role: 'HOST',
  companyName: '',
  defaultProfitPercent: 10,
};

function normalizeStatus(raw) {
  const s = String(raw || 'ACTIVE').toUpperCase();
  return s === 'LOCKED' || s === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
}

async function callUpdateRole(userId, role) {
  if (typeof api.users?.updateRole === 'function') return api.users.updateRole(userId, role);
  if (typeof api.users?.update === 'function') return api.users.update(userId, { role });
  throw new Error('Thiếu phương thức cập nhật vai trò người dùng');
}

async function callUpdateStatus(userId, status) {
  if (typeof api.users?.updateStatus === 'function') return api.users.updateStatus(userId, status);
  if (typeof api.users?.update === 'function') return api.users.update(userId, { status });
  throw new Error('Thiếu phương thức cập nhật trạng thái người dùng');
}

async function callVerifyHost(userId, isVerified) {
  if (typeof api.users?.verifyHost === 'function') return api.users.verifyHost(userId, isVerified);
  if (typeof api.users?.update === 'function') {
    return api.users.update(userId, { 'hostProfile.isVerified': isVerified });
  }
  throw new Error('Thiếu phương thức xác thực Host');
}

async function callChangePassword(userId, newPassword) {
  if (typeof api.users?.updatePassword === 'function') {
    return api.users.updatePassword(userId, newPassword);
  }
  if (typeof api.users?.changePassword === 'function') {
    return api.users.changePassword(userId, { newPassword, password: newPassword });
  }
  if (typeof api.users?.resetPassword === 'function') {
    return api.users.resetPassword(userId, { newPassword, password: newPassword });
  }
  if (typeof api.users?.update === 'function') {
    return api.users.update(userId, { password: newPassword });
  }
  throw new Error('Thiếu phương thức đổi mật khẩu người dùng trên API');
}

async function callDeleteUser(userId) {
  if (typeof api.users?.remove === 'function') return api.users.remove(userId);
  if (typeof api.users?.delete === 'function') return api.users.delete(userId);
  throw new Error('Thiếu phương thức xóa người dùng');
}

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const currentAdminId = String(currentUser?._id || currentUser?.id || '');
  const currentAdminEmail = String(currentUser?.email || '').toLowerCase();

  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchText, setSearchText] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState(INITIAL_CREATE_FORM);

  const [passwordTargetUser, setPasswordTargetUser] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [toast, setToast] = useState(null);

  function notify(message, isError = false) {
    setToast({ message, isError });
    setTimeout(() => setToast(null), 3500);
  }

  function isCurrentAccount(row) {
    const rowId = String(row?._id || row?.id || '');
    const rowEmail = String(row?.email || '').toLowerCase();
    return Boolean(
      (currentAdminId && rowId === currentAdminId) ||
        (currentAdminEmail && rowEmail === currentAdminEmail)
    );
  }

  const { data, loading, error, reload } = useAsyncData(async () => {
    const res = await api.users.getAll();
    return Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
  }, []);

  const stats = useMemo(() => {
    const list = Array.isArray(data) ? data : [];
    return {
      total: list.length,
      admins: list.filter((u) => String(u.role || '').toUpperCase() === 'ADMIN').length,
      hosts: list.filter((u) => String(u.role || '').toUpperCase() === 'HOST').length,
      guests: list.filter((u) =>
        ['GUEST', 'USER'].includes(String(u.role || '').toUpperCase())
      ).length,
    };
  }, [data]);

  const filteredUsers = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return (Array.isArray(data) ? data : []).filter((u) => {
      const rawRole = String(u.role || 'GUEST').toUpperCase();
      const role = rawRole === 'USER' ? 'GUEST' : rawRole;
      const status = normalizeStatus(u.status);
      if (roleFilter !== 'ALL' && role !== roleFilter) return false;
      if (statusFilter !== 'ALL' && status !== statusFilter) return false;
      if (!q) return true;
      return (
        u.fullName?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        u.phone?.toLowerCase().includes(q) ||
        u.hostProfile?.companyName?.toLowerCase().includes(q)
      );
    });
  }, [data, roleFilter, statusFilter, searchText]);

  async function handleCreateUser(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const role = createForm.role;
      await api.users.create({
        fullName: createForm.fullName.trim(),
        email: createForm.email.trim().toLowerCase(),
        phone: createForm.phone.trim(),
        password: createForm.password,
        role,
        ...(role === 'HOST'
          ? {
              hostProfile: {
                companyName: createForm.companyName.trim(),
                defaultProfitPercent: Number(createForm.defaultProfitPercent || 10),
                isVerified: true,
              },
            }
          : {}),
      });
      setCreateForm(INITIAL_CREATE_FORM);
      setShowCreate(false);
      notify('Đã tạo tài khoản người dùng mới!');
      await reload();
    } catch (err) {
      notify(err?.message || 'Lỗi tạo người dùng', true);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleChangeRole(targetUser, nextRole) {
    const targetId = targetUser._id || targetUser.id;
    if (!targetId) return;
    if (isCurrentAccount(targetUser)) {
      notify('Không thể tự thay đổi vai trò của tài khoản đang đăng nhập.', true);
      return;
    }

    setBusyId(String(targetId));
    try {
      await callUpdateRole(targetId, nextRole);
      notify(`Đã cập nhật vai trò "${targetUser.fullName}" thành ${nextRole}`);
      await reload();
    } catch (err) {
      notify(err?.message || 'Lỗi cập nhật vai trò', true);
    } finally {
      setBusyId('');
    }
  }

  async function handleToggleStatus(targetUser) {
    const targetId = targetUser._id || targetUser.id;
    if (!targetId) return;
    if (isCurrentAccount(targetUser)) {
      notify('Không thể tự khóa tài khoản đang đăng nhập.', true);
      return;
    }

    const currentStatus = normalizeStatus(targetUser.status);
    const nextStatus = currentStatus === 'INACTIVE' ? 'ACTIVE' : 'INACTIVE';

    setBusyId(String(targetId));
    try {
      await callUpdateStatus(targetId, nextStatus);
      notify(
        nextStatus === 'INACTIVE'
          ? `Đã chuyển ${targetUser.fullName} sang Ngưng hoạt động`
          : `Đã kích hoạt lại tài khoản ${targetUser.fullName}`
      );
      await reload();
    } catch (err) {
      notify(err?.message || 'Lỗi đổi trạng thái tài khoản', true);
    } finally {
      setBusyId('');
    }
  }

  async function handleToggleVerifyHost(targetUser) {
    const targetId = targetUser._id || targetUser.id;
    if (!targetId) return;

    const nextVerified = !Boolean(targetUser.hostProfile?.isVerified);
    setBusyId(String(targetId));
    try {
      await callVerifyHost(targetId, nextVerified);
      notify(
        nextVerified
          ? `Đã duyệt xác thực Host cho ${targetUser.fullName}`
          : `Đã bỏ xác thực Host của ${targetUser.fullName}`
      );
      await reload();
    } catch (err) {
      notify(err?.message || 'Lỗi cập nhật xác thực Host', true);
    } finally {
      setBusyId('');
    }
  }

  function openPasswordModal(row) {
    setPasswordTargetUser(row);
    setNewPassword('');
    setConfirmPassword('');
  }

  async function handleSubmitPasswordChange(e) {
    e.preventDefault();
    if (!passwordTargetUser) return;
    const targetId = passwordTargetUser._id || passwordTargetUser.id;
    if (!targetId) return;

    if (newPassword !== confirmPassword) {
      notify('Mật khẩu xác nhận không khớp.', true);
      return;
    }

    setSavingPassword(true);
    try {
      await callChangePassword(targetId, newPassword);
      notify(`Đã đổi mật khẩu cho ${passwordTargetUser.fullName}`);
      setPasswordTargetUser(null);
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      notify(err?.message || 'Lỗi khi đổi mật khẩu', true);
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleDeleteUser(targetUser) {
    const targetId = targetUser._id || targetUser.id;
    if (!targetId) return;
    if (isCurrentAccount(targetUser)) {
      notify('Không thể tự xóa tài khoản đang đăng nhập.', true);
      return;
    }

    if (!window.confirm(`Xác nhận xóa tài khoản "${targetUser.fullName}"?`)) return;

    setBusyId(String(targetId));
    try {
      await callDeleteUser(targetId);
      notify(`Đã xóa người dùng ${targetUser.fullName}`);
      await reload();
    } catch (err) {
      notify(err?.message || 'Lỗi xóa người dùng', true);
    } finally {
      setBusyId('');
    }
  }

  const columns = [
    {
      header: 'Người dùng',
      render: (row) => (
        <div className="min-w-[200px]">
          <div className="flex flex-wrap items-center gap-1.5 font-bold text-slate-900">
            <span>{row.fullName || 'Chưa cập nhật'}</span>
            {String(row.role || '').toUpperCase() === 'HOST' && row.hostProfile?.isVerified && (
              <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                <ShieldCheck size={12} /> Xác thực
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500">{row.email}</div>
          {row.phone && <div className="text-xs text-slate-500">SĐT: {row.phone}</div>}
          {row.hostProfile?.companyName && (
            <div className="mt-0.5 text-[11px] font-medium text-teal-700">
              Đơn vị: {row.hostProfile.companyName}
            </div>
          )}
        </div>
      ),
    },
    {
      header: 'Vai trò',
      render: (row) => {
        const rowId = String(row._id || row.id || '');
        const rawRole = String(row.role || 'GUEST').toUpperCase();
        const role = rawRole === 'USER' ? 'GUEST' : rawRole;
        const meta = ROLE_META[role] || ROLE_META.GUEST;
        const self = isCurrentAccount(row);

        return (
          <div className="space-y-1">
            <select
              value={role}
              disabled={busyId === rowId || self}
              onChange={(e) => handleChangeRole(row, e.target.value)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-bold outline-none ${meta.badge}`}
            >
              <option value="GUEST">GUEST (Khách)</option>
              <option value="HOST">HOST (Chủ cơ sở)</option>
              <option value="ADMIN">ADMIN (Quản trị)</option>
            </select>
            {role === 'HOST' && (
              <div className="text-[11px] text-slate-500">
                Hoa hồng mặc định: <b>+{row.hostProfile?.defaultProfitPercent ?? 10}%</b>
              </div>
            )}
          </div>
        );
      },
    },
    {
      header: 'Trạng thái',
      render: (row) => {
        const status = normalizeStatus(row.status);
        const meta = STATUS_META[status] || STATUS_META.ACTIVE;
        return (
          <span
            className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ${meta.badge}`}
          >
            {meta.label}
          </span>
        );
      },
    },
    {
      header: 'Ngày tạo',
      render: (row) => (
        <span className="whitespace-nowrap text-xs text-slate-600">
          {row.createdAt ? formatDateVN(row.createdAt) : '—'}
        </span>
      ),
    },
    {
      header: 'Thao tác',
      align: 'right',
      render: (row) => {
        const rowId = String(row._id || row.id || '');
        const self = isCurrentAccount(row);
        const isHost = String(row.role || '').toUpperCase() === 'HOST';
        const isInactive = normalizeStatus(row.status) === 'INACTIVE';
        const isRowBusy = busyId === rowId;

        return (
          <div className="flex items-center justify-end gap-2">
            {isHost && (
              <Button
                type="button"
                variant={row.hostProfile?.isVerified ? 'secondary' : 'success'}
                disabled={isRowBusy}
                className="h-8 w-[108px] shrink-0 justify-center whitespace-nowrap px-2.5 text-xs"
                onClick={() => handleToggleVerifyHost(row)}
              >
                <UserCheck size={13} />
                {row.hostProfile?.isVerified ? 'Bỏ xác thực' : 'Duyệt Host'}
              </Button>
            )}

            <Button
              type="button"
              variant="secondary"
              disabled={isRowBusy || self}
              className="h-8 w-[116px] shrink-0 justify-center whitespace-nowrap px-2.5 text-xs"
              onClick={() => openPasswordModal(row)}
            >
              <KeyRound size={13} /> Đổi mật khẩu
            </Button>

            <Button
              type="button"
              variant="secondary"
              disabled={isRowBusy || self}
              className="h-8 w-[84px] shrink-0 justify-center whitespace-nowrap px-2.5 text-xs"
              onClick={() => handleToggleStatus(row)}
            >
              {isInactive ? <Unlock size={13} /> : <Lock size={13} />}
              {isInactive ? 'Mở khóa' : 'Khóa'}
            </Button>

            <Button
              type="button"
              variant="danger"
              disabled={isRowBusy || self}
              className="h-8 w-[74px] shrink-0 justify-center whitespace-nowrap px-2.5 text-xs"
              onClick={() => handleDeleteUser(row)}
            >
              <Trash2 size={13} /> Xóa
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`fixed right-4 top-20 z-50 rounded-2xl border-l-4 bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-xl ${
            toast.isError ? 'border-rose-500' : 'border-emerald-500'
          }`}
        >
          {toast.message}
        </div>
      )}

      {passwordTargetUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form
            onSubmit={handleSubmitPasswordChange}
            className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Đổi mật khẩu tài khoản</h3>
                <p className="text-xs text-slate-500">
                  {passwordTargetUser.fullName} ({passwordTargetUser.email})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPasswordTargetUser(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Mật khẩu mới (tối thiểu 6 ký tự) *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  autoFocus
                  placeholder="Nhập mật khẩu mới..."
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Nhập lại mật khẩu mới *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Xác nhận mật khẩu mới..."
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setPasswordTargetUser(null)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={savingPassword}>
                {savingPassword ? 'Đang lưu...' : 'Cập nhật mật khẩu'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Nút Thêm tài khoản nằm bên phải */}
      <div className="flex items-center justify-end">
        <Button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="w-full justify-center sm:w-auto"
        >
          <Plus size={16} /> Thêm tài khoản
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Tổng người dùng"
          value={loading ? '...' : stats.total}
          subtitle="Tất cả tài khoản trên hệ thống"
          icon={<Users size={20} />}
        />
        <StatCard
          title="Chủ cơ sở (Host)"
          value={loading ? '...' : stats.hosts}
          subtitle="Đối tác đăng phòng & cơ sở lưu trú"
          icon={<Building2 size={20} />}
        />
        <StatCard
          title="Khách hàng (GUEST)"
          value={loading ? '...' : stats.guests}
          subtitle="Người dùng đặt phòng & xem trọ"
          icon={<UserIcon size={20} />}
        />
        <StatCard
          title="Quản trị viên (Admin)"
          value={loading ? '...' : stats.admins}
          subtitle="Tài khoản điều hành hệ thống"
          icon={<ShieldCheck size={20} />}
        />
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreateUser}
          className="space-y-4 rounded-2xl border border-blue-200 bg-white p-5 shadow-xs"
        >
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-800">
            Tạo tài khoản người dùng mới
          </h2>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <input
              required
              placeholder="Họ và tên *"
              value={createForm.fullName}
              onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })}
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <input
              type="email"
              required
              placeholder="Email đăng nhập *"
              value={createForm.email}
              onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <input
              required
              placeholder="Số điện thoại *"
              value={createForm.phone}
              onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="Mật khẩu (tối thiểu 6 ký tự) *"
              value={createForm.password}
              onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <select
              value={createForm.role}
              onChange={(e) => setCreateForm({ ...createForm, role: e.target.value })}
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-semibold"
            >
              <option value="HOST">HOST (Chủ cơ sở / Chủ trọ)</option>
              <option value="GUEST">GUEST (Khách hàng)</option>
              <option value="ADMIN">ADMIN (Quản trị viên)</option>
            </select>

            {createForm.role === 'HOST' && (
              <input
                placeholder="Tên khách sạn / doanh nghiệp Host"
                value={createForm.companyName}
                onChange={(e) => setCreateForm({ ...createForm, companyName: e.target.value })}
                className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            )}
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Đang tạo...' : 'Lưu tài khoản'}
            </Button>
          </div>
        </form>
      )}

      {/* Tìm kiếm & bộ lọc tối ưu cho mobile */}
      <div className="flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs sm:p-4 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:flex-1">
          <Search
            size={16}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Tìm họ tên, email, SĐT hoặc đơn vị Host..."
            className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3.5 text-sm outline-none focus:border-blue-600"
          />
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center md:shrink-0">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium outline-none focus:border-blue-600 sm:w-auto sm:text-sm"
          >
            <option value="ALL">Tất cả vai trò</option>
            <option value="ADMIN">ADMIN</option>
            <option value="HOST">HOST</option>
            <option value="GUEST">GUEST</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium outline-none focus:border-blue-600 sm:w-auto sm:text-sm"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="ACTIVE">Hoạt động</option>
            <option value="INACTIVE">Ngưng hoạt động</option>
          </select>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</div>
      ) : loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-400">
          Đang tải danh sách người dùng...
        </div>
      ) : (
        <DataTable columns={columns} data={filteredUsers} />
      )}
    </div>
  );
}
