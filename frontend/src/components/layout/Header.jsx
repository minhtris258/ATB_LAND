import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  Menu,
  X,
  LogOut,
  LayoutDashboard,
  Building2,
  User,
  CalendarCheck,
  Heart,
  ChevronDown,
  ArrowRight,
  MapPin,
  Search,
} from 'lucide-react';
import logoAtbLand from '../../assets/logo-atb-land.png';
import { useAuth } from '../../hooks/useAuth';
import VIETNAM_LOCALES from '../../data/vietnam-locales.json';
import QuickSearchMapModal from '../map/QuickSearchMapModal';

const PRIORITY_CITIES = ['Hà Nội', 'Hồ Chí Minh', 'Huế', 'Đà Nẵng'];

const MEGA_MENU_CONFIG = {
  '/rental-rooms': {
    label: 'Căn Hộ mini',
    basePath: '/rental-rooms',
    typesTitle: 'Theo loại phòng',
    types: [
      { label: 'Căn Hộ mini tiêu chuẩn', value: 'BOARDING_ROOM' },
      { label: 'Căn hộ Studio', value: 'STUDIO' },
      { label: 'Căn Hộ mini', value: 'MINI_APARTMENT' },
      { label: 'Nhà nguyên căn', value: 'WHOLE_HOUSE' },
      { label: 'Sleepbox tiện nghi', value: 'SLEEPBOX' },
    ],
    prices: [
      { label: 'Dưới 2 triệu / tháng', value: 'UNDER_2M' },
      { label: '2 – 4 triệu / tháng', value: '2M_TO_4M' },
      { label: '4 – 6 triệu / tháng', value: '4M_TO_6M' },
      { label: 'Trên 6 triệu / tháng', value: 'OVER_6M' },
    ],
    ctaTitle: 'Chưa tìm được phòng ưng ý?',
    ctaDesc: 'Khám phá bản đồ Căn Hộ mini chính chủ, không thu cọc online, hẹn xem trực tiếp.',
    ctaButton: 'Xem tất cả Căn Hộ mini',
    ctaLink: '/rental-rooms',
    guideText: 'Quy chế & chống tin ảo',
    guideLink: '/quy-che-phap-ly',
  },
  '/hotels': {
    label: 'Khách Sạn',
    basePath: '/hotels',
    typesTitle: 'Theo hình thức đặt',
    types: [
      { label: 'Combo nghỉ theo giờ', value: 'HOURLY' },
      { label: 'Nghỉ qua đêm (19h → 12h)', value: 'OVERNIGHT' },
      { label: 'Lưu trú theo ngày', value: 'DAILY' },
      { label: 'Hạng phòng Deluxe & Suite', value: 'DELUXE' },
    ],
    prices: [
      { label: 'Dưới 500k', value: 'UNDER_500K' },
      { label: '500k – 1 triệu', value: '500K_TO_1M' },
      { label: '1 – 2 triệu', value: '1M_TO_2M' },
      { label: 'Trên 2 triệu', value: 'OVER_2M' },
    ],
    ctaTitle: 'Đặt phòng linh hoạt theo giờ',
    ctaDesc: 'Chọn khung giờ đến & giờ đi trực quan, xác nhận tức thì và thanh toán tại chỗ.',
    ctaButton: 'Khám phá khách sạn',
    ctaLink: '/hotels',
    guideText: 'Booking tự động 24/7',
    guideLink: '/booking-tu-dong',
  },
  '/homestays': {
    label: 'Homestay',
    basePath: '/homestays',
    typesTitle: 'Phong cách Homestay',
    types: [
      { label: 'Homestay trung tâm phố', value: 'CITY_HOMESTAY' },
      { label: 'Homestay view sông / biển', value: 'VIEW_HOMESTAY' },
      { label: 'Combo nghỉ theo giờ', value: 'HOURLY' },
      { label: 'Nghỉ qua đêm (19h → 12h)', value: 'OVERNIGHT' },
    ],
    prices: [
      { label: 'Dưới 500k', value: 'UNDER_500K' },
      { label: '500k – 1 triệu', value: '500K_TO_1M' },
      { label: '1 – 2 triệu', value: '1M_TO_2M' },
      { label: 'Trên 2 triệu', value: 'OVER_2M' },
    ],
    ctaTitle: 'Không gian bản địa ấm cúng',
    ctaDesc: 'Homestay xác thực chính chủ tại Huế, Đà Nẵng, Hà Nội, TP.HCM.',
    ctaButton: 'Xem tất cả Homestay',
    ctaLink: '/homestay',
    guideText: 'Đăng ký làm Host ATB LAND',
    guideLink: '/register-enterprise',
  },
  '/resorts': {
    label: 'Resort',
    basePath: '/resorts',
    typesTitle: 'Loại hình nghỉ dưỡng',
    types: [
      { label: 'Resort ven biển', value: 'BEACH_RESORT' },
      { label: 'Villa & Bungalow riêng tư', value: 'VILLA' },
      { label: 'Nghỉ dưỡng cuối tuần', value: 'DAILY' },
      { label: 'Tiêu chuẩn 4★ – 5★', value: 'LUXURY' },
    ],
    prices: [
      { label: '1 – 2 triệu / đêm', value: '1M_TO_2M' },
      { label: '2 – 4 triệu / đêm', value: '2M_TO_4M' },
      { label: '4 – 6 triệu / đêm', value: '4M_TO_6M' },
      { label: 'Trên 6 triệu / đêm', value: 'OVER_6M' },
    ],
    ctaTitle: 'Kỳ nghỉ dưỡng trọn vẹn',
    ctaDesc: 'Đặt trực tiếp với khu nghỉ dưỡng đối tác, giá minh bạch không phí ẩn.',
    ctaButton: 'Xem tất cả Resort',
    ctaLink: '/resort',
    guideText: 'Tòa nhà & điểm đến nổi bật',
    guideLink: '/toa-nha-noi-bat',
  },
  '/villas': {
    label: 'Villa',
    basePath: '/villas',
    typesTitle: 'Loại hình villa',
    types: [
      { label: 'Villa nguyên căn', value: 'ENTIRE_VILLA' },
      { label: 'Villa hồ bơi riêng', value: 'PRIVATE_POOL' },
      { label: 'Villa nghỉ dưỡng nhóm', value: 'GROUP_STAY' },
      { label: 'Villa ven biển / sân vườn', value: 'GARDEN_BEACH' },
    ],
    prices: [
      { label: '2 – 4 triệu / đêm', value: '2M_TO_4M' },
      { label: '4 – 7 triệu / đêm', value: '4M_TO_7M' },
      { label: '7 – 12 triệu / đêm', value: '7M_TO_12M' },
      { label: 'Trên 12 triệu / đêm', value: 'OVER_12M' },
    ],
    ctaTitle: 'Không gian riêng tư đẳng cấp',
    ctaDesc: 'Đặt trực tiếp villa đối tác, đầy đủ tiện nghi, giá minh bạch không phí ẩn.',
    ctaButton: 'Xem tất cả Villa',
    ctaLink: '/villa',
    guideText: 'Tòa nhà & điểm đến nổi bật',
    guideLink: '/toa-nha-noi-bat',
  },
};

const NAV_ITEMS = [
  { label: 'Khách Sạn', to: '/hotels', hasMega: true },
  { label: 'Resort', to: '/resorts', hasMega: true },
  { label: 'Villa', to: '/villas', hasMega: true },
  { label: 'Homestay', to: '/homestays', hasMega: true },
  { label: 'Căn Hộ mini', to: '/rental-rooms', hasMega: true },
  { label: 'Tòa nhà nổi bật', to: '/toa-nha-noi-bat' },
  { label: 'Quy chế & Pháp lý', to: '/quy-che-phap-ly' },
];

export default function Header({
  onOpenAuthModal,
  onOpenPostRoomGuide,
  isModalOpen = false,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [openMegaKey, setOpenMegaKey] = useState(null);
  const [selectedCityCode, setSelectedCityCode] = useState('');
  const [mobileExpandedNav, setMobileExpandedNav] = useState(null);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [headerHidden, setHeaderHidden] = useState(false);

  const dropdownRef = useRef(null);
  const headerRef = useRef(null);
  const lastScrollYRef = useRef(0);

  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAuthenticated, isAdminOrHost, logout } = useAuth();

  const hasAnyModalOpen = Boolean(quickSearchOpen || isModalOpen);

  const handleCloseQuickSearch = useCallback(() => {
    setQuickSearchOpen(false);
  }, []);

  const handleNavigateDetail = useCallback(
    (url) => {
      navigate(url);
    },
    [navigate]
  );

  const displayName = user?.fullName || user?.email || 'Người dùng';
  const avatarInitial = displayName.charAt(0).toUpperCase();

  const localeCities = useMemo(() => {
    const raw = Array.isArray(VIETNAM_LOCALES) ? VIETNAM_LOCALES : [];
    const normalized = raw
      .map((item, idx) => {
        const name = item.Name || item.FullName || '';
        const fullName = item.FullName || name;
        const districts = Array.isArray(item.Districts)
          ? item.Districts.map((d) => d.Name || d.FullName).filter(Boolean)
          : Array.isArray(item.Wards)
            ? item.Wards.map((w) => w.Name || w.FullName).filter(Boolean)
            : [];
        const pIndex = PRIORITY_CITIES.findIndex((p) =>
          name.toLowerCase().includes(p.toLowerCase())
        );
        return {
          code: item.Code || String(idx),
          name,
          fullName,
          districts,
          rank: pIndex === -1 ? 999 : pIndex,
          idx,
        };
      })
      .filter((c) => c.name);

    return normalized.sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.idx - b.idx));
  }, []);

  useEffect(() => {
    if (!selectedCityCode && localeCities.length > 0) {
      setSelectedCityCode(localeCities[0].code);
    }
  }, [localeCities, selectedCityCode]);

  const activeLocaleCity = useMemo(() => {
    return localeCities.find((c) => c.code === selectedCityCode) || localeCities[0] || null;
  }, [localeCities, selectedCityCode]);

  useEffect(() => {
    setOpenMegaKey(null);
    setUserMenuOpen(false);
    setMobileMenuOpen(false);
    setQuickSearchOpen(false);
    setHeaderHidden(false);
    lastScrollYRef.current = window.scrollY || 0;
  }, [location.pathname, location.search]);

  // Đồng bộ trạng thái modal với SearchFilterForm để thanh sticky không đè lên modal
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('atb:modal-visibility', {
        detail: { open: hasAnyModalOpen },
      })
    );

    if (hasAnyModalOpen) {
      setHeaderHidden(false);
      setOpenMegaKey(null);
      setUserMenuOpen(false);
      const headerHeight = headerRef.current?.getBoundingClientRect().height || 64;
      window.dispatchEvent(
        new CustomEvent('atb:header-visibility', {
          detail: { hidden: false, height: headerHeight },
        })
      );
    }
  }, [hasAnyModalOpen]);

  useEffect(() => {
    lastScrollYRef.current = window.scrollY || 0;
    let rafId = null;

    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const currentY = Math.max(0, window.scrollY || 0);
        const delta = currentY - lastScrollYRef.current;
        const hasOpenMenu = Boolean(
          openMegaKey || userMenuOpen || mobileMenuOpen || hasAnyModalOpen
        );

        let nextHidden = false;
        if (hasOpenMenu || currentY <= 80) {
          nextHidden = false;
        } else if (delta > 6) {
          nextHidden = true;
        } else if (delta < -6) {
          nextHidden = false;
        } else {
          nextHidden = headerHidden;
        }

        lastScrollYRef.current = currentY;
        setHeaderHidden((prev) => (prev === nextHidden ? prev : nextHidden));

        const headerHeight = headerRef.current?.getBoundingClientRect().height || 64;
        window.dispatchEvent(
          new CustomEvent('atb:header-visibility', {
            detail: { hidden: nextHidden, height: headerHeight },
          })
        );
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [openMegaKey, userMenuOpen, mobileMenuOpen, hasAnyModalOpen, headerHidden]);

  useEffect(() => {
    function handleClickOutside(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
      if (headerRef.current && !headerRef.current.contains(e.target)) {
        setOpenMegaKey(null);
      }
    }
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpenMegaKey(null);
        setQuickSearchOpen(true);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const navigateWithFilter = (basePath, paramsObj = {}) => {
    const searchParams = new URLSearchParams();
    Object.entries(paramsObj).forEach(([k, v]) => {
      if (v && v !== 'ALL') searchParams.set(k, v);
    });
    const qs = searchParams.toString();
    setOpenMegaKey(null);
    setMobileMenuOpen(false);
    navigate(`${basePath}${qs ? `?${qs}` : ''}`);
  };

  const handleLoginClick = () => {
    setMobileMenuOpen(false);
    setUserMenuOpen(false);
    if (typeof onOpenAuthModal === 'function') {
      onOpenAuthModal();
    } else {
      navigate('/login');
    }
  };

  const handleHostRegisterClick = () => {
    setMobileMenuOpen(false);
    setUserMenuOpen(false);
    if (typeof onOpenPostRoomGuide === 'function') {
      onOpenPostRoomGuide();
    } else if (isAdminOrHost) {
      navigate('/admin/accommodations');
    } else {
      navigate('/register-enterprise');
    }
  };

  const handleLogout = () => {
    setMobileMenuOpen(false);
    setUserMenuOpen(false);
    logout();
    navigate('/login');
  };

  const desktopNavClass = ({ isActive }) =>
    `relative inline-flex items-center gap-1 py-2 text-base transition ${
      isActive
        ? 'font-bold text-teal-700 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:bg-teal-700'
        : 'font-semibold text-slate-600 hover:text-teal-700'
    }`;

  const mobileNavClass = ({ isActive }) =>
    `block rounded-xl px-3 py-2.5 text-sm transition ${
      isActive
        ? 'bg-teal-50 font-bold text-teal-700'
        : 'font-semibold text-slate-700 hover:bg-slate-100 hover:text-teal-700'
    }`;

  const dropdownItemClass = ({ isActive }) =>
    `flex items-center gap-2.5 px-4 py-2 text-sm transition ${
      isActive
        ? 'bg-teal-50 font-bold text-teal-700'
        : 'text-slate-700 hover:bg-slate-50'
    }`;

  const isLoginActive = location.pathname === '/login';
  const isHostRegisterActive = location.pathname === '/register-enterprise';
  const activeMegaData = openMegaKey ? MEGA_MENU_CONFIG[openMegaKey] : null;

  return (
    <>
      <header
        ref={headerRef}
        onMouseLeave={() => setOpenMegaKey(null)}
        className={`sticky top-0 z-40 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur transition-transform duration-300 ease-out will-change-transform ${
          headerHidden ? '-translate-y-full' : 'translate-y-0'
        }`}
      >
        <div className="mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">
            <Link to="/" className="group flex items-center gap-2.5">
              <img
                src={logoAtbLand}
                alt="Logo ATB LAND"
                className="h-auto w-30 object-cover transition"
              />
            </Link>

            <nav className="hidden items-center gap-6 md:flex">
              {NAV_ITEMS.map((item) =>
                item.hasMega ? (
                  <div
                    key={item.to}
                    onMouseEnter={() => setOpenMegaKey(item.to)}
                    className="relative flex items-center"
                  >
                    <NavLink to={item.to} className={desktopNavClass}>
                      <span>{item.label}</span>
                      <ChevronDown
                        size={15}
                        className={`transition-transform duration-200 ${
                          openMegaKey === item.to ? 'rotate-180 text-teal-700' : 'text-slate-400'
                        }`}
                      />
                    </NavLink>
                  </div>
                ) : (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onMouseEnter={() => setOpenMegaKey(null)}
                    className={desktopNavClass}
                  >
                    {item.label}
                  </NavLink>
                )
              )}
            </nav>

            <div className="hidden items-center gap-2.5 md:flex">
              <button
                type="button"
                onClick={() => {
                  setOpenMegaKey(null);
                  setQuickSearchOpen(true);
                }}
                className="group inline-flex items-center overflow-hidden rounded-full border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-600 transition-all duration-300 hover:border-teal-600 hover:bg-white hover:px-3.5 hover:text-teal-700"
              >
                <Search size={15} className="shrink-0 text-teal-700" />
                <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-300 ease-in-out group-hover:ml-2 group-hover:max-w-[180px] group-hover:opacity-100">
                  Tìm trọ, homestay...
                </span>
              </button>

              {isAuthenticated ? (
                <>
                  {!isAdminOrHost && (
                    <button
                      type="button"
                      onClick={handleHostRegisterClick}
                      className={`group inline-flex items-center overflow-hidden rounded-full border border-teal-700 px-2.5 py-2 text-xs font-semibold transition-all duration-300 hover:px-3.5 ${
                        isHostRegisterActive
                          ? 'bg-teal-700 text-white'
                          : 'bg-white text-teal-700 hover:bg-teal-700 hover:text-white'
                      }`}
                    >
                      <Building2 size={15} className="shrink-0" />
                      <span className="grid grid-cols-[0fr] opacity-0 transition-all duration-300 ease-in-out group-hover:ml-2 group-hover:grid-cols-[1fr] group-hover:opacity-100">
                        <span className="overflow-hidden whitespace-nowrap">
                          Cho thuê chỗ ở
                        </span>
                      </span>
                    </button>
                  )}

                  <div className="relative" ref={dropdownRef}>
                    <button
                      type="button"
                      onClick={() => setUserMenuOpen((prev) => !prev)}
                      aria-expanded={userMenuOpen}
                      className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-1.5 transition hover:border-teal-300 hover:bg-white"
                    >
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white">
                        {avatarInitial}
                      </div>
                      <div className="text-left">
                        <span className="block max-w-[140px] truncate text-sm font-semibold text-slate-800">
                          {displayName}
                        </span>
                      </div>
                      <ChevronDown
                        size={16}
                        className={`text-slate-500 transition-transform duration-200 ${
                          userMenuOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {userMenuOpen && (
                      <div className="absolute right-0 mt-2 w-64 origin-top-right overflow-hidden rounded-2xl border border-slate-200 bg-white py-1.5 shadow-xl">
                        <div className="border-b border-slate-100 px-4 py-3">
                          <p className="truncate text-sm font-bold text-slate-900">{displayName}</p>
                          <p className="truncate text-xs text-slate-500">{user?.email || user?.phone}</p>
                          <span className="mt-1.5 inline-block rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-700">
                            {user?.role === 'ADMIN'
                              ? 'Quản trị viên'
                              : user?.role === 'HOST'
                                ? 'Chủ cơ sở / Doanh nghiệp'
                                : 'Thành viên cá nhân'}
                          </span>
                        </div>

                        <div className="py-1">
                          {isAdminOrHost && (
                            <NavLink
                              to="/admin"
                              onClick={() => setUserMenuOpen(false)}
                              className={({ isActive }) =>
                                `flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold transition ${
                                  isActive
                                    ? 'bg-teal-100 text-teal-800'
                                    : 'text-teal-700 hover:bg-teal-50'
                                }`
                              }
                            >
                              <LayoutDashboard size={16} />
                              Trang quản trị hệ thống
                            </NavLink>
                          )}

                          <NavLink
                            to="/profile"
                            onClick={() => setUserMenuOpen(false)}
                            className={dropdownItemClass}
                          >
                            <User size={16} className="shrink-0" />
                            Hồ sơ cá nhân (Profile)
                          </NavLink>

                          <NavLink
                            to="/my-bookings"
                            onClick={() => setUserMenuOpen(false)}
                            className={dropdownItemClass}
                          >
                            <CalendarCheck size={16} className="shrink-0" />
                            Lịch đặt phòng &amp; xem trọ
                          </NavLink>

                          <NavLink
                            to="/saved"
                            onClick={() => setUserMenuOpen(false)}
                            className={dropdownItemClass}
                          >
                            <Heart size={16} className="shrink-0" />
                            Chỗ ở đã lưu
                          </NavLink>
                        </div>

                        <div className="border-t border-slate-100 pt-1">
                          <button
                            type="button"
                            onClick={handleLogout}
                            className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm font-semibold text-rose-600 transition hover:bg-rose-50"
                          >
                            <LogOut size={16} />
                            Đăng xuất
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleHostRegisterClick}
                    className={`inline-flex items-center gap-1.5 rounded-xl border border-teal-700 px-3.5 py-1.5 text-sm font-semibold transition ${
                      isHostRegisterActive
                        ? 'bg-teal-700 text-white'
                        : 'text-teal-700 hover:bg-teal-700 hover:text-white'
                    }`}
                  >
                    <Building2 size={16} />
                    Cho thuê chỗ ở
                  </button>

                  <button
                    type="button"
                    onClick={handleLoginClick}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold text-white transition ${
                      isLoginActive ? 'bg-teal-900 ring-2 ring-teal-300' : 'bg-teal-700 hover:bg-teal-800'
                    }`}
                  >
                    Đăng nhập
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center gap-1 md:hidden">
              <button
                type="button"
                onClick={() => setQuickSearchOpen(true)}
                aria-label="Tìm kiếm nhanh"
                className="rounded-xl p-2.5 text-teal-700 transition hover:bg-teal-50"
              >
                <Search className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'}
                aria-expanded={mobileMenuOpen}
                className="rounded-xl p-2.5 text-slate-600 transition hover:bg-slate-100"
              >
                {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
              </button>
            </div>
          </div>
        </div>

        {activeMegaData && (
          <div
            onMouseEnter={() => setOpenMegaKey(activeMegaData.basePath)}
            onMouseLeave={() => setOpenMegaKey(null)}
            className="absolute inset-x-0 top-full z-50 hidden border-t border-slate-100 bg-white shadow-2xl md:block"
          >
            <div className="mx-auto max-w-7xl px-6 py-7 lg:px-8">
              <div className="mb-5 flex flex-wrap items-center gap-2 border-b border-slate-100 pb-4">
                <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-slate-400">
                  <MapPin size={15} className="text-teal-600" /> Thành phố:
                </span>
                {localeCities.slice(0, 8).map((c) => {
                  const isSelected = activeLocaleCity?.code === c.code;
                  return (
                    <button
                      key={c.code}
                      type="button"
                      onMouseEnter={() => setSelectedCityCode(c.code)}
                      onClick={() => navigateWithFilter(activeMegaData.basePath, { city: c.name })}
                      className={`rounded-full px-3 py-1 text-base font-bold transition ${
                        isSelected
                          ? 'bg-teal-700 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-teal-50 hover:text-teal-700'
                      }`}
                    >
                      {c.name}
                    </button>
                  );
                })}
                <select
                  aria-label="Chọn tỉnh thành phố khác"
                  value={activeLocaleCity?.code || ''}
                  onChange={(e) => setSelectedCityCode(e.target.value)}
                  className="ml-auto rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 outline-none focus:border-teal-600"
                >
                  {localeCities.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-12 gap-8">
                <div className="col-span-3 space-y-2.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Theo khu vực ({activeLocaleCity?.fullName || 'Toàn quốc'})
                  </div>
                  <ul className="space-y-1.5">
                    {(activeLocaleCity?.districts?.length > 0
                      ? activeLocaleCity.districts.slice(0, 7)
                      : ['Khu vực trung tâm', 'Gần đại học', 'Gần biển / Sông Hương']
                    ).map((dist) => {
                      const rawArea =
                        typeof dist === 'string' ? dist : dist?.fullName || dist?.name || '';
                      const areaFullName = /^(phường|xã|thị trấn|quận|huyện|thị xã)\b/i.test(
                        rawArea.trim()
                      )
                        ? rawArea.trim()
                        : /^(xã|thôn|ấp|bản)\b/i.test(rawArea.trim())
                          ? rawArea.trim()
                          : rawArea
                            ? `Phường ${rawArea.trim()}`
                            : '';

                      return (
                        <li key={areaFullName || rawArea}>
                          <button
                            type="button"
                            onClick={() =>
                              navigateWithFilter(activeMegaData.basePath, {
                                city: activeLocaleCity?.fullName,
                                district: areaFullName,
                              })
                            }
                            className="flex w-full items-center justify-between rounded-lg py-1 text-left text-sm font-semibold text-slate-800 transition hover:text-teal-700"
                          >
                            <span className="truncate">{areaFullName}</span>
                            <span className="text-xs font-normal text-slate-400">→</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  <button
                    type="button"
                    onClick={() =>
                      navigateWithFilter(activeMegaData.basePath, {
                        city: activeLocaleCity?.fullName,
                      })
                    }
                    className="inline-flex items-center gap-1 pt-1 text-xs font-extrabold text-teal-700 hover:underline"
                  >
                    Tất cả {activeLocaleCity?.fullName} <ArrowRight size={13} />
                  </button>
                </div>

                <div className="col-span-3 space-y-2.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    {activeMegaData.typesTitle}
                  </div>
                  <ul className="space-y-1.5">
                    {activeMegaData.types.map((t) => (
                      <li key={t.value}>
                        <button
                          type="button"
                          onClick={() =>
                            navigateWithFilter(activeMegaData.basePath, {
                              city: activeLocaleCity?.fullName,
                              type: t.value,
                            })
                          }
                          className="flex w-full items-center justify-between rounded-lg py-1 text-left text-sm font-semibold text-slate-800 transition hover:text-teal-700"
                        >
                          <span>{t.label}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="col-span-3 space-y-2.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Theo mức giá
                  </div>
                  <ul className="space-y-1.5">
                    {activeMegaData.prices.map((p) => (
                      <li key={p.value}>
                        <button
                          type="button"
                          onClick={() =>
                            navigateWithFilter(activeMegaData.basePath, {
                              city: activeLocaleCity?.fullName,
                              priceRange: p.value,
                            })
                          }
                          className="flex w-full items-center justify-between rounded-lg py-1 text-left text-sm font-semibold text-slate-800 transition hover:text-teal-700"
                        >
                          <span>{p.label}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="col-span-3">
                  <div className="flex h-full flex-col justify-between rounded-2xl border border-teal-100 bg-teal-50/70 p-5">
                    <div>
                      <h4 className="text-sm font-extrabold text-slate-900">
                        {activeMegaData.ctaTitle}
                      </h4>
                      <p className="mt-2 text-xs leading-relaxed text-slate-600">
                        {activeMegaData.ctaDesc}
                      </p>
                    </div>

                    <div className="mt-4 space-y-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          navigateWithFilter(activeMegaData.ctaLink, {
                            city: activeLocaleCity?.fullName,
                          })
                        }
                        className="w-full rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-teal-800"
                      >
                        {activeMegaData.ctaButton}
                      </button>
                      <Link
                        to={activeMegaData.guideLink}
                        onClick={() => setOpenMegaKey(null)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 hover:underline"
                      >
                        {activeMegaData.guideText} <ArrowRight size={13} />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {mobileMenuOpen && (
          <div className="space-y-1.5 border-t border-slate-100 bg-white px-4 py-4 md:hidden">
            {NAV_ITEMS.map((item) => {
              const mega = item.hasMega ? MEGA_MENU_CONFIG[item.to] : null;
              const isExpanded = mobileExpandedNav === item.to;

              return (
                <div key={item.to}>
                  {mega ? (
                    <>
                      <div className="flex items-center justify-between">
                        <NavLink
                          to={item.to}
                          onClick={() => setMobileMenuOpen(false)}
                          className={mobileNavClass}
                        >
                          {item.label}
                        </NavLink>
                        <button
                          type="button"
                          onClick={() =>
                            setMobileExpandedNav(isExpanded ? null : item.to)
                          }
                          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                          aria-label={`Mở bộ lọc ${item.label}`}
                        >
                          <ChevronDown
                            size={16}
                            className={`transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                          />
                        </button>
                      </div>

                      {isExpanded && (
                        <div className="mb-2 ml-3 space-y-2 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                          <div className="font-bold text-slate-500">Chọn thành phố:</div>
                          <div className="flex flex-wrap gap-1.5">
                            {localeCities.slice(0, 6).map((c) => (
                              <button
                                key={c.code}
                                type="button"
                                onClick={() => navigateWithFilter(mega.basePath, { city: c.name })}
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:border-teal-500 hover:text-teal-700"
                              >
                                {c.name}
                              </button>
                            ))}
                          </div>
                          <div className="pt-1 font-bold text-slate-500">Theo mức giá:</div>
                          <div className="flex flex-wrap gap-1.5">
                            {mega.prices.map((p) => (
                              <button
                                key={p.value}
                                type="button"
                                onClick={() =>
                                  navigateWithFilter(mega.basePath, { priceRange: p.value })
                                }
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:border-teal-500 hover:text-teal-700"
                              >
                                {p.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <NavLink
                      to={item.to}
                      onClick={() => setMobileMenuOpen(false)}
                      className={mobileNavClass}
                    >
                      {item.label}
                    </NavLink>
                  )}
                </div>
              );
            })}

            <div className="flex flex-col gap-1.5 border-t border-slate-100 pt-3">
              {isAuthenticated ? (
                <>
                  <div className="mb-1 flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-teal-700 text-sm font-bold text-white">
                      {avatarInitial}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-slate-800">{displayName}</div>
                      <div className="truncate text-xs text-slate-500">{user?.email || user?.role}</div>
                    </div>
                  </div>

                  {isAdminOrHost && (
                    <NavLink
                      to="/admin"
                      onClick={() => setMobileMenuOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold transition ${
                          isActive ? 'bg-teal-100 text-teal-800' : 'text-teal-700 hover:bg-teal-50'
                        }`
                      }
                    >
                      <LayoutDashboard size={16} />
                      Trang quản trị hệ thống
                    </NavLink>
                  )}

                  <NavLink
                    to="/profile"
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition ${
                        isActive
                          ? 'bg-teal-50 font-bold text-teal-700'
                          : 'font-medium text-slate-700 hover:bg-slate-100'
                      }`
                    }
                  >
                    <User size={16} />
                    Hồ sơ cá nhân (Profile)
                  </NavLink>

                  <NavLink
                    to="/my-bookings"
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition ${
                        isActive
                          ? 'bg-teal-50 font-bold text-teal-700'
                          : 'font-medium text-slate-700 hover:bg-slate-100'
                      }`
                    }
                  >
                    <CalendarCheck size={16} />
                    Lịch đặt phòng &amp; xem trọ
                  </NavLink>

                  <NavLink
                    to="/saved"
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition ${
                        isActive
                          ? 'bg-teal-50 font-bold text-teal-700'
                          : 'font-medium text-slate-700 hover:bg-slate-100'
                      }`
                    }
                  >
                    <Heart size={16} />
                    Chỗ ở đã lưu
                  </NavLink>

                  <button
                    type="button"
                    onClick={handleLogout}
                    className="mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-600 transition hover:bg-rose-100"
                  >
                    <LogOut size={16} />
                    Đăng xuất
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleLoginClick}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-teal-800"
                  >
                    Đăng nhập
                  </button>
                  <button
                    type="button"
                    onClick={handleHostRegisterClick}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-teal-700 px-4 py-2.5 text-sm font-semibold text-teal-700 transition hover:bg-teal-700 hover:text-white"
                  >
                    <Building2 size={16} />
                    Cho thuê chỗ ở
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <QuickSearchMapModal
        isOpen={quickSearchOpen}
        onClose={handleCloseQuickSearch}
        onNavigateDetail={handleNavigateDetail}
      />
    </>
  );
}
