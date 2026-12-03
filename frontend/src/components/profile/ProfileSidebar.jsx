import { useNavigate } from 'react-router-dom';
import {
  User,
  KeyRound,
  CalendarClock,
  Heart,
  Building2,
  ExternalLink,
  LogOut,
  PlusCircle,
  Search,
} from 'lucide-react';

export default function ProfileSidebar({ role, activeSection, onSelectSection, onLogout }) {
  const navigate = useNavigate();

  const navItems = [
    { id: 'overview', label: 'Hồ sơ cá nhân', icon: User },
    ...(role === 'HOST'
      ? [{ id: 'host-profile', label: 'Hồ sơ đối tác Host', icon: Building2 }]
      : []),
    { id: 'security', label: 'Đổi mật khẩu & Bảo mật', icon: KeyRound },
    { id: 'bookings', label: 'Đơn đặt & Lịch hẹn', icon: CalendarClock },
    { id: 'saved', label: 'Chỗ ở đã lưu', icon: Heart },
  ];

  const primaryAction =
    role === 'ADMIN'
      ? { label: 'Quản lý hệ thống', path: '/admin', icon: Building2 }
      : role === 'HOST'
        ? { label: 'Đăng cơ sở / phòng mới', path: '/host/accommodations', icon: PlusCircle }
        : { label: 'Tìm phòng & khách sạn', path: '/', icon: Search };

  const secondaryAction =
    role === 'ADMIN'
      ? { label: 'Quản lý người dùng', path: '/admin/users' }
      : role === 'HOST'
        ? { label: 'Quản lý đơn đặt phòng', path: '/host/bookings' }
        : { label: 'Xem phòng trọ cho thuê', path: '/#danh-sach-rental-rooms' };

  const PrimaryIcon = primaryAction.icon;

  return (
    <aside className="w-full space-y-3 lg:w-64 lg:shrink-0">
      {/* 2 nút hành động nhanh trên cùng giống mẫu */}
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => navigate(primaryAction.path)}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-800 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-teal-800"
        >
          <PrimaryIcon size={16} />
          <span>{primaryAction.label}</span>
        </button>

        <button
          type="button"
          onClick={() => navigate(secondaryAction.path)}
          className="flex w-full items-center justify-center rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-teal-700"
        >
          {secondaryAction.label}
        </button>
      </div>

      {/* Khối menu điều hướng */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-2xs">
        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition ${
                  active
                    ? 'bg-blue-50 font-bold bg-teal-700 text-white'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon size={17} className={active ? 'bg-teal-700' : 'text-slate-400'} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="my-2 border-t border-slate-100" />

        <div className="space-y-1">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          >
            <span className="inline-flex items-center gap-3">
              <ExternalLink size={17} className="text-slate-400" />
              <span>Xem trang web</span>
            </span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-rose-600 transition hover:bg-rose-50"
          >
            <LogOut size={17} />
            <span>Đăng xuất</span>
          </button>
        </div>
      </div>
    </aside>
  );
}