import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Menu, ShieldCheck, LogOut } from 'lucide-react';
import { BG_STORAGE_KEY } from './Sidebar';

function checkIsImageBackground(detail) {
  if (detail && typeof detail === 'object') {
    return detail.kind === 'image' && Boolean(detail.url);
  }
  try {
    const raw = localStorage.getItem(BG_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return parsed?.kind === 'image' && Boolean(parsed?.url);
  } catch {
    return false;
  }
}

export default function Header({ onMobileMenuClick, pageTitle = 'Tổng quan' }) {
  const navigate = useNavigate();
  const [isImageBg, setIsImageBg] = useState(() => checkIsImageBackground());

  useEffect(() => {
    const onBgChange = (event) => {
      setIsImageBg(checkIsImageBackground(event?.detail));
    };
    window.addEventListener('atb-bg-change', onBgChange);
    return () => window.removeEventListener('atb-bg-change', onBgChange);
  }, []);

  const user = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || 'null');
    } catch {
      return null;
    }
  })();

  const displayName = user?.fullName || 'AdminATB';
  const initial = displayName.charAt(0).toUpperCase();

  function handleLogout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/login', { replace: true });
  }

  return (
    <header
      className={`sticky top-0 z-20 grid h-16 shrink-0 grid-cols-[40px_1fr_40px] items-center border-b px-3 transition-colors lg:flex lg:justify-between lg:px-8 ${
        isImageBg
          ? 'border-white/25 bg-slate-950/35 text-white backdrop-blur-md'
          : 'border-slate-200 bg-white text-slate-900'
      }`}
    >
      <div className="flex items-center justify-start lg:min-w-0 lg:gap-2.5">
        <button
          type="button"
          onClick={onMobileMenuClick}
          className={`rounded-lg p-2 lg:hidden ${
            isImageBg
              ? 'text-white hover:bg-white/15'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
          aria-label="Mở menu"
        >
          <Menu size={22} />
        </button>

        <h3
          className={`hidden truncate text-base font-bold sm:text-lg lg:block ${
            isImageBg ? 'text-white drop-shadow-xs' : 'text-slate-900'
          }`}
        >
          {pageTitle}
        </h3>
      </div>

      <h3
        className={`truncate text-center text-base font-bold lg:hidden ${
          isImageBg ? 'text-white drop-shadow-xs' : 'text-slate-900'
        }`}
      >
        {pageTitle}
      </h3>

      <div className="lg:hidden" aria-hidden="true" />

      <div className="ml-auto hidden items-center gap-3 lg:flex">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
            isImageBg
              ? 'bg-white/20 text-white'
              : 'bg-blue-50 text-blue-700'
          }`}
        >
          <ShieldCheck size={14} />
          {user?.role || 'ADMIN'}
        </span>

        <span
          className={`text-sm font-medium ${
            isImageBg ? 'text-white' : 'text-slate-700'
          }`}
        >
          {displayName}
        </span>

        <div
          className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold ${
            isImageBg
              ? 'bg-white text-slate-900'
              : 'bg-blue-600 text-white'
          }`}
        >
          {initial}
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
            isImageBg
              ? 'border-white/30 bg-white/10 text-white hover:border-rose-400 hover:bg-rose-500/80'
              : 'border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-red-600'
          }`}
          title="Đăng xuất"
        >
          <LogOut size={15} />
          <span>Đăng xuất</span>
        </button>
      </div>
    </header>
  );
}