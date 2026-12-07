import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from '../components/layout/admin/Sidebar';
import Header from '../components/layout/admin/Header';
import { useSidebar } from '../hooks/useSidebar';

export default function AdminLayout() {
  const { pathname, search } = useLocation();

useEffect(() => {
  if ('scrollRestoration' in window.history) {
    window.history.scrollRestoration = 'manual';
  }
  window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
}, [pathname, search]);
  const {
    isMobileOpen,
    toggleMobile,
    closeMobile,
    isCollapsed,
    toggleCollapse,
  } = useSidebar();

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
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