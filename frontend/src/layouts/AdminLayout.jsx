import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar, {
  applySiteBackgroundToDom,
  readSavedSiteBackground,
} from '../components/layout/admin/Sidebar';
import Header from '../components/layout/admin/Header';
import { useSidebar } from '../hooks/useSidebar';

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
        <Header onMobileMenuClick={toggleMobile} />

        <main className="flex-1 p-4 lg:p-8">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}