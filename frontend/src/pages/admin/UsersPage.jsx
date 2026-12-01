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
  USER: { label: 'Khách hàng', badge: 'bg-slate-100 text-slate-700 border-slate-200' },
};

const STATUS_META = {
  ACTIVE: { label: 'Hoạt động', badge: 'bg-emerald-50 text-emerald-700' },
  LOCKED: { label: 'Đã khóa', badge: 'bg-rose-50 text-rose-700' },
  PENDING: { label: 'Chờ duyệt', badge: 'bg-amber-50 text-amber-700' },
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

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const currentAdminId = String(currentUser?.id || currentUser?._id || '');

  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchText, setSearchText] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState(INITIAL_CREATE_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [toast, setToast] = useState(null);

  function notify(message, isError = false) {
    setToast({ message, isError });
    setTimeout(() => setToast(null), 3500);
  }

  const { data, loading, error, reload } = useAsyncData(async () => {
    const res = await api.users.getAll();
    return res.data || [];
  }, []);

  const stats = useMemo(() => {
    const list = data || [];
    return {
      total: list.length,
      admins: list.filter((u) => String(u.role).toUpperCase() === 'ADMIN').length,
      hosts: list.filter((u) => String(u.role).toUpperCase() === 'HOST').length,
      users: list.filter((u) => String(u.role).toUpperCase() === 'USER').length,
    };
  }, [data]);

  const filteredUsers = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return (data || []).filter((u) => {
      const role = String(u.role || 'USER').toUpperCase();
      const status = String(u.status || 'ACTIVE').toUpperCase();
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
      reload();
    } catch (err) {
      notify(err.message || 'Lỗi tạo người dùng', true);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleChangeRole(targetUser, nextRole) {
    if (String(targetUser._id) === currentAdminId) {
      notify('Không thể tự thay đổi vai trò của tài khoản đang đăng nhập.', true);
      return;
    }
    setBusyId(targetUser._id);
    try {
      await api.users.updateRole(targetUser._id, nextRole);
      notify(`Đã chuyển vai trò "${targetUser.fullName}" sang ${nextRole}`);
      reload();
    } catch (err) {
      notify(err.message || 'Lỗi cập nhật vai trò', true);
    } finally {
      setBusyId('');
    }
  }

  async function handleToggleStatus(targetUser) {
    if (String(targetUser._id) === currentAdminId) {
      notify('Không thể tự khóa tài khoản đang đăng nhập.', true);
      return;
    }
    const nextStatus = targetUser.status === 'LOCKED' ? 'ACTIVE' : 'LOCKED';
    setBusyId(targetUser._id);
    try {
      await api.users.updateStatus(targetUser._id, nextStatus);
      notify(
        nextStatus === 'LOCKED'
          ? `Đã khóa tài khoản ${targetUser.fullName}`
          : `Đã mở khóa tài khoản ${targetUser.fullName}`
      );
      reload();
    } catch (err) {
      notify(err.message || 'Lỗi đổi trạng thái tài khoản', true);
    } finally {
      setBusyId('');
    }
  }

  async function handleToggleVerifyHost(targetUser) {
    const nextVerified = !targetUser.hostProfile?.isVerified;
    setBusyId(targetUser._id);
    try {
      await api.users.verifyHost(targetUser._id, nextVerified);
      notify(
        nextVerified
          ? `Đã cấp huy hiệu Host xác thực cho ${targetUser.fullName}`
          : `Đã gỡ trạng thái xác thực của ${targetUser.fullName}`
      );
      reload();
    } catch (err) {
      notify(err.message || 'Lỗi cập nhật xác thực Host', true);
    } finally {
      setBusyId('');
    }
  }

  async function handleDeleteUser(targetUser) {
    if (String(targetUser._id) === currentAdminId) {
      notify('Không thể tự xóa tài khoản đang đăng nhập.', true);
      return;
    }
    if (!window.confirm(`Xác nhận xóa vĩnh viễn tài khoản "${targetUser.fullName}"?`)) return;

    setBusyId(targetUser._id);
    try {
      await api.users.remove(targetUser._id);
      notify(`Đã xóa người dùng ${targetUser.fullName}`);
      reload();
    } catch (err) {
      notify(err.message || 'Lỗi xóa người dùng', true);
    } finally {
      setBusyId('');
    }
  }

  const columns = [
    {
      header: 'Người dùng',
      render: (row) => (
        <div>
          <div className="flex flex-wrap items-center gap-1.5 font-bold text-slate-900">
            <span>{row.fullName || 'Chưa cập nhật'}</span>
            {String(row.role).toUpperCase() === 'HOST' && row.hostProfile?.isVerified && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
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
        const role = String(row.role || 'USER').toUpperCase();
        const meta = ROLE_META[role] || ROLE_META.USER;
        return (
          <div className="space-y-1">
            <select
              value={role}
              disabled={busyId === row._id || String(row._id) === currentAdminId}
              onChange={(e) => handleChangeRole(row, e.target.value)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-bold outline-none ${meta.badge}`}
            >
              <option value="USER">USER (Khách)</option>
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
        const status = String(row.status || 'ACTIVE').toUpperCase();
        const meta = STATUS_META[status] || STATUS_META.ACTIVE;
        return (
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${meta.badge}`}>
            {meta.label}
          </span>
        );
      },
    },
    {
      header: 'Ngày tạo',
      render: (row) => (
        <span className="text-xs text-slate-600">
          {row.createdAt ? formatDateVN(row.createdAt) : '—'}
        </span>
      ),
    },
    {
      header: 'Thao tác',
      render: (row) => {
        const isSelf = String(row._id) === currentAdminId;
        const isHost = String(row.role).toUpperCase() === 'HOST';
        const isLocked = String(row.status).toUpperCase() === 'LOCKED';

        return (
          <div className="flex flex-wrap items-center gap-1.5">
            {isHost && (
              <Button
                variant={row.hostProfile?.isVerified ? 'secondary' : 'success'}
                disabled={busyId === row._id}
                className="px-2.5 py-1 text-xs"
                onClick={() => handleToggleVerifyHost(row)}
              >
                <UserCheck size={13} />
                {row.hostProfile?.isVerified ? 'Bỏ xác thực' : 'Duyệt Host'}
              </Button>
            )}

            <Button
              variant="secondary"
              disabled={busyId === row._id || isSelf}
              className="px-2.5 py-1 text-xs"
              onClick={() => handleToggleStatus(row)}
            >
              {isLocked ? <Unlock size={13} /> : <Lock size={13} />}
              {isLocked ? 'Mở khóa' : 'Khóa'}
            </Button>

            <Button
              variant="danger"
              disabled={busyId === row._id || isSelf}
              className="px-2.5 py-1 text-xs"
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

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Quản lý Người dùng &amp; Phân quyền</h1>
          <p className="text-sm text-slate-500">
            Quản lý tài khoản Khách hàng, Chủ cơ sở (Host) và Quản trị viên hệ thống ATB LAND
          </p>
        </div>
        <Button onClick={() => setShowCreate((v) => !v)}>
          <Plus size={16} /> Thêm tài khoản
        </Button>
      </div>

      {/* Thống kê nhanh */}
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
          title="Khách hàng (User)"
          value={loading ? '...' : stats.users}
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

      {/* Form tạo tài khoản mới */}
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
              <option value="USER">USER (Khách hàng)</option>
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

      {/* Thanh tìm kiếm & lọc */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="relative min-w-[240px] flex-1">
          <Search
            size={16}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Tìm theo họ tên, email, SĐT hoặc tên đơn vị Host..."
            className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3.5 text-sm outline-none focus:border-blue-600"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
          >
            <option value="ALL">Tất cả vai trò</option>
            <option value="ADMIN">ADMIN</option>
            <option value="HOST">HOST</option>
            <option value="USER">USER</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="ACTIVE">Đang hoạt động</option>
            <option value="LOCKED">Đã khóa</option>
            <option value="PENDING">Chờ duyệt</option>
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