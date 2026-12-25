import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar, {
  applySiteBackgroundToDom,
  readSavedSiteBackground,
} from '../components/layout/admin/Sidebar';
import Header from '../components/layout/admin/Header';
import { useSidebar } from '../hooks/useSidebar';

const PAGE_TITLES = [
  { path: '/admin', exact: true, title: 'Tổng quan hệ thống ATB LAND' },
  { path: '/admin/users', title: 'Quản lý người dùng' },
  { path: '/admin/accommodations', title: 'Quản lý Khách sạn, Resort & Homestay' },
  { path: '/admin/rental-rooms', title: 'Quản lý Phòng trọ & Căn hộ' },
  { path: '/admin/amenities', title: 'Quản lý Tiện ích & Dịch vụ' },
  { path: '/admin/promotions', title: 'Quản lý Ưu Đãi & Khuyến Mãi' },
  { path: '/admin/vouchers', title: 'Quản lý Voucher' },
  { path: '/admin/bookings', title: 'Quản lý Đặt phòng & Lịch hẹn' },
  { path: '/admin/ratings', title: 'Đánh giá & Phản hồi' },
  { path: '/admin/profit', title: 'Tỷ suất % Lợi nhuận' },
];

function resolvePageTitle(pathname = '') {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const exactMatch = PAGE_TITLES.find((item) => item.exact && item.path === cleanPath);
  if (exactMatch) return exactMatch.title;

  const prefixMatch = PAGE_TITLES.find(
    (item) => !item.exact && cleanPath.startsWith(item.path)
  );
  return prefixMatch ? prefixMatch.title : 'ATB LAND ADMIN';
}

export default function AdminLayout() {
  const { pathname, search } = useLocation();
  const [bgConfig, setBgConfig] = useState(() => readSavedSiteBackground());

  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname, search]);

  useEffect(() => {
    applySiteBackgroundToDom(bgConfig);
    const onBgChange = (event) => {
      if (event?.detail) {
        setBgConfig(event.detail);
      } else {
        setBgConfig(readSavedSiteBackground());
      }
    };
    window.addEventListener('atb-bg-change', onBgChange);
    return () => window.removeEventListener('atb-bg-change', onBgChange);
  }, []);

  const {
    isMobileOpen,
    toggleMobile,
    closeMobile,
    isCollapsed,
    toggleCollapse,
  } = useSidebar();

  const useCustomBg =
    bgConfig?.kind === 'image' ||
    (bgConfig?.kind === 'color' && bgConfig?.id !== 'tone-slate');

  const pageTitle = resolvePageTitle(pathname);

  return (
    <div
      className={`flex min-h-screen text-slate-900 ${
        useCustomBg ? 'bg-transparent' : 'bg-slate-50'
      }`}
    >
      <Sidebar
        isMobileOpen={isMobileOpen}
        onCloseMobile={closeMobile}
        isCollapsed={isCollapsed}
        onToggleCollapse={toggleCollapse}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header onMobileMenuClick={toggleMobile} pageTitle={pageTitle} />

        <main className="flex-1 p-4 lg:p-8">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}