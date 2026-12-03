import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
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

  function notify(message, isError = false) {
    setToast({ message, isError });
    setTimeout(() => setToast(null), 3500);
  }

  function handleLogout() {
    if (typeof logout === 'function') logout();
    navigate('/login');
  }

  return (
    <div className="min-h-screen bg-slate-100/70 py-6">
      {toast && (
        <div
          className={`fixed right-4 top-20 z-50 rounded-2xl border-l-4 bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-xl ${
            toast.isError ? 'border-rose-500' : 'border-emerald-500'
          }`}
        >
          {toast.message}
        </div>
      )}

      <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 sm:px-6 lg:flex-row lg:items-start">
        {/* Cột 1: Sidebar điều hướng bên trái */}
        <ProfileSidebar
          role={role}
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          onLogout={handleLogout}
        />

        {/* Khu vực nội dung chính bên phải (chia 2 cột: Thẻ Avatar + Các khối thông tin) */}
        <div className="grid min-w-0 flex-1 grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Cột 2: Thẻ Avatar tối màu & Thông tin cơ bản */}
          <div className="xl:col-span-4">
            <ProfileIdentityCard
              user={user}
              role={role}
              refreshUser={refreshUser}
              notify={notify}
            />
          </div>

          {/* Cột 3: Các khối chức năng chi tiết */}
          <div className="space-y-5 xl:col-span-8">
            {(activeSection === 'overview' || activeSection === 'security') && (
              <ProfileSecurityCard user={user} notify={notify} />
            )}

            <ProfileSectionsPanel
              user={user}
              role={role}
              activeSection={activeSection}
              refreshUser={refreshUser}
              notify={notify}
            />
          </div>
        </div>
      </div>
    </div>
  );
}