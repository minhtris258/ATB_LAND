import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar, {
  applySiteBackgroundToDom,
  readSavedSiteBackground,
} from '../components/layout/host/Sidebar';
import Header from '../components/layout/host/Header';
import { useSidebar } from '../hooks/useSidebar';

const HOST_PAGE_TITLES = [
  { path: '/host', exact: true, title: 'Tổng quan Kênh Chủ cơ sở' },
  { path: '/host/accommodations', title: 'Khách sạn, Resort & Homestay của tôi' },
  { path: '/host/rental-rooms', title: 'Phòng trọ & Căn hộ của tôi' },
  { path: '/host/bookings', title: 'Đặt phòng & Lịch hẹn' },
  { path: '/host/ratings', title: 'Đánh giá & Phản hồi' },
  { path: '/host/profit', title: 'Đối soát % Lợi nhuận Nền tảng' },
];

function resolveHostPageTitle(pathname = '') {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const exactMatch = HOST_PAGE_TITLES.find((item) => item.exact && item.path === cleanPath);
  if (exactMatch) return exactMatch.title;

  const prefixMatch = HOST_PAGE_TITLES.find(
    (item) => !item.exact && cleanPath.startsWith(item.path)
  );
  return prefixMatch ? prefixMatch.title : 'ATB LAND HOST';
}

export default function HostLayout() {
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

  const isImageBg = bgConfig?.kind === 'image' && Boolean(bgConfig?.url);
  const useCustomBg = bgConfig?.kind === 'image' || bgConfig?.kind === 'color';
  const pageTitle = resolveHostPageTitle(pathname);

  return (
    <div
      className={`flex min-h-screen ${
        isImageBg ? 'text-white' : 'text-slate-900'
      } ${useCustomBg ? 'bg-transparent' : 'bg-slate-50'}`}
    >
      <Sidebar
        isMobileOpen={isMobileOpen}
        onCloseMobile={closeMobile}
        isCollapsed={isCollapsed}
        onToggleCollapse={toggleCollapse}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          onMobileMenuClick={toggleMobile}
          pageTitle={pageTitle}
        />

        <main className="flex-1 p-4 lg:p-8">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}