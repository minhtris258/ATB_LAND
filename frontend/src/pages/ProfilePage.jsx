import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, CheckCircle2, AlertCircle, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import ProfileSidebar from '../components/profile/ProfileSidebar';
import ProfileIdentityCard from '../components/profile/ProfileIdentityCard';
import ProfileSecurityCard from '../components/profile/ProfileSecurityCard';
import ProfileSectionsPanel from '../components/profile/ProfileSectionsPanel';

export default function ProfilePage() {
  const navigate = useNavigate();
  const { user, logout, refreshUser } = useAuth();

  const rawRole = String(user?.role || 'GUEST').toUpperCase();
  const role = rawRole === 'USER' ? 'GUEST' : rawRole;

  const [activeSection, setActiveSection] = useState('overview');
  const [toast, setToast] = useState(null);
  const timerRef = useRef(null);

  function notify(message, isError = false) {
    if (timerRef.current) clearTimeout(timerRef.current);
    setToast({ message, isError });
    timerRef.current = setTimeout(() => {
      setToast(null);
    }, 3500);
  }

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  function handleLogout() {
    if (typeof logout === 'function') logout();
    navigate('/login');
  }

  return (
    <div className="min-h-screen bg-[#f4f6f8] pb-12">
      {/* Toast thông báo */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed right-5 top-20 z-50 flex max-w-sm items-center gap-3 rounded-2xl border bg-teal-800 px-4 py-3 text-sm font-medium text-white shadow-2xl ${
            toast.isError ? 'border-rose-400/60' : 'border-teal-300/40'
          }`}
        >
          {toast.isError ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-300" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-200" />
          )}
          <span className="flex-1 leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Đóng thông báo"
            className="rounded-lg bg-teal-700 p-1 text-white transition hover:bg-teal-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Banner top màu chủ đạo bg-teal-800 */}
      <div className="h-40 w-full bg-teal-800">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 pt-5 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-teal-700 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-teal-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Về trang chủ ATB LAND
          </Link>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-300/35 bg-teal-700 px-3.5 py-1.5 text-[11px] font-bold tracking-wider text-white">
            <ShieldCheck className="h-3.5 w-3.5 text-teal-200" />
            ATB LAND MEMBER • XÁC THỰC CHÍNH CHỦ
          </span>
        </div>
      </div>

      {/* Khung nội dung chính */}
      <div className="mx-auto -mt-16 max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
          {/* Cột trái */}
          <aside className="w-full shrink-0 space-y-4 lg:w-80">
            <ProfileIdentityCard
              user={user}
              role={role}
              refreshUser={refreshUser}
              notify={notify}
            />

            <ProfileSidebar
              role={role}
              activeSection={activeSection}
              onSelectSection={setActiveSection}
              onLogout={handleLogout}
            />
          </aside>

          {/* Cột phải */}
          <main className="min-w-0 flex-1 space-y-6">
            <ProfileSectionsPanel
              user={user}
              role={role}
              activeSection={activeSection}
              onSelectSection={setActiveSection}
              refreshUser={refreshUser}
              notify={notify}
            />

            {(activeSection === 'overview' || activeSection === 'security') && (
              <ProfileSecurityCard user={user} notify={notify} />
            )}
          </main>
        </div>
      </div>
    </div>
  );
}