import { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  House,
  Sparkles,
  Star,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  X,
  Percent,
  Users,
  Globe,
  ExternalLink,
  LogOut,
  Settings,
  Palette,
  Image as ImageIcon,
  Check,
  RotateCcw,
  BadgePercent,
  TicketPercent,
} from 'lucide-react';
import { useAuth } from '../../../hooks/useAuth';
import { cn } from '../../../lib/utils';

const MENU_ITEMS = [
  { label: 'Tổng quan', path: '/admin', icon: LayoutDashboard },
  { label: 'Người dùng', path: '/admin/users', icon: Users },
  { label: 'Khách sạn & Resort', path: '/admin/accommodations', icon: Building2 },
  { label: 'Phòng trọ & Căn hộ', path: '/admin/rental-rooms', icon: House },
  { label: 'Tiện ích & Dịch vụ', path: '/admin/amenities', icon: Sparkles },
  { label: 'Ưu đãi & Khuyến mãi', path: '/admin/promotions', icon: BadgePercent },
  { label: 'Voucher giảm giá', path: '/admin/vouchers', icon: TicketPercent },
  { label: 'Đặt phòng & Lịch hẹn', path: '/admin/bookings', icon: CalendarCheck },
  { label: 'Đánh giá & Phản hồi', path: '/admin/ratings', icon: Star },
  { label: 'Tỷ suất % Lợi nhuận', path: '/admin/profit', icon: Percent },
];

export const BG_STORAGE_KEY = 'atb_land_site_bg_v1';

export const PRESET_COLOR_TONES = [
  {
    id: 'tone-slate',
    name: 'Xám ngọc loang nhẹ',
    subtitle: 'Sáng nhẹ, dễ đọc',
    value: '#f8fafc',
    backgroundImage:
      'radial-gradient(circle at 12% 18%, rgba(203, 213, 225, 0.55) 0%, transparent 45%), radial-gradient(circle at 88% 14%, rgba(226, 232, 240, 0.75) 0%, transparent 48%), linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
    swatchClass: 'border-slate-300',
  },
  {
    id: 'tone-warm-ivory',
    name: 'Kem ấm loang nắng',
    subtitle: 'Dịu mắt, ấm áp',
    value: '#fdf8f2',
    backgroundImage:
      'radial-gradient(circle at 15% 20%, rgba(253, 230, 138, 0.42) 0%, transparent 45%), radial-gradient(circle at 85% 25%, rgba(254, 215, 170, 0.45) 0%, transparent 48%), linear-gradient(135deg, #fffdf9 0%, #faefe2 100%)',
    swatchClass: 'border-amber-300',
  },
  {
    id: 'tone-mint-breeze',
    name: 'Bạc hà loang sương',
    subtitle: 'Tươi mát, thanh lịch',
    value: '#f0fdfa',
    backgroundImage:
      'radial-gradient(circle at 18% 18%, rgba(153, 246, 228, 0.5) 0%, transparent 45%), radial-gradient(circle at 85% 75%, rgba(186, 230, 253, 0.45) 0%, transparent 50%), linear-gradient(135deg, #f0fdfa 0%, #ecfeff 100%)',
    swatchClass: 'border-teal-300',
  },
  {
    id: 'tone-sky-mist',
    name: 'Xanh mây loang dịu',
    subtitle: 'Trong trẻo, hiện đại',
    value: '#eff6ff',
    backgroundImage:
      'radial-gradient(circle at 14% 16%, rgba(191, 219, 254, 0.58) 0%, transparent 46%), radial-gradient(circle at 86% 22%, rgba(224, 231, 255, 0.65) 0%, transparent 48%), linear-gradient(135deg, #eff6ff 0%, #f8fafc 100%)',
    swatchClass: 'border-blue-300',
  },
  {
    id: 'tone-rose-blush',
    name: 'Hồng phấn loang mềm',
    subtitle: 'Êm dịu, tinh tế',
    value: '#fff1f2',
    backgroundImage:
      'radial-gradient(circle at 16% 20%, rgba(254, 205, 211, 0.5) 0%, transparent 45%), radial-gradient(circle at 84% 78%, rgba(253, 230, 138, 0.35) 0%, transparent 48%), linear-gradient(135deg, #fff1f2 0%, #fdf2f8 100%)',
    swatchClass: 'border-rose-300',
  },
  {
    id: 'tone-sage-soft',
    name: 'Olive loang thảo mộc',
    subtitle: 'Gần gũi thiên nhiên',
    value: '#f7fee7',
    backgroundImage:
      'radial-gradient(circle at 15% 18%, rgba(217, 249, 157, 0.52) 0%, transparent 45%), radial-gradient(circle at 85% 24%, rgba(167, 243, 208, 0.45) 0%, transparent 48%), linear-gradient(135deg, #f7fee7 0%, #f0fdf4 100%)',
    swatchClass: 'border-lime-300',
  },
];

export const PRESET_BG_IMAGES = [
  {
    id: 'img-resort-pool',
    name: 'Dark City',
    subtitle: 'Ảnh resort ven biển',
    url: 'https://4kwallpapers.com/images/walls/thumbs_3t/16563.jpg',
  },
  {
    id: 'img-tropical-villa',
    name: 'Cảnh Đêm',
    subtitle: 'Thành Phố Về Đêm',
    url: 'https://wallpaper.forfun.com/fetch/81/81ab6c0ae76e98a78188b344f98a20b5.jpeg',
  },
  {
    id: 'img-coastal-sunset',
    name: 'Hoàng hôn ven biển',
    subtitle: 'Tone chiều ấm áp',
    url: 'https://wallpapershome.com/images/pages/pic_h/1128.jpg',
  },
  {
    id: 'img-mountain-mist',
    name: 'Đồi núi',
    subtitle: 'Yên bình, thư giãn',
    url: 'https://images.pexels.com/photos/1525041/pexels-photo-1525041.jpeg?_gl=1*1n6rkv4*_ga*MTY0MDc5MTk3MC4xNzk2NzE4ODIy*_ga_8JE65Q40S6*czE3OTY3MTg4MjEkbzEkZzEkdDE3OTY3MTg4MjgkajUzJGwwJGgw',
  },
];

function findPresetTone(parsed) {
  return (
    PRESET_COLOR_TONES.find(
      (t) => t.id === parsed?.id || (parsed?.value && t.value === parsed.value)
    ) || PRESET_COLOR_TONES[0]
  );
}

export function readSavedSiteBackground() {
  const fallbackTone = PRESET_COLOR_TONES[0];
  try {
    const raw = localStorage.getItem(BG_STORAGE_KEY);
    if (!raw) {
      return {
        kind: 'color',
        id: fallbackTone.id,
        value: fallbackTone.value,
        backgroundImage: fallbackTone.backgroundImage,
      };
    }
    const parsed = JSON.parse(raw);
    if (parsed?.kind === 'image' && parsed?.url) {
      return { kind: 'image', id: parsed.id || '', url: parsed.url };
    }
    const matched = findPresetTone(parsed);
    return {
      kind: 'color',
      id: matched.id,
      value: parsed?.value || matched.value,
      backgroundImage: parsed?.backgroundImage || matched.backgroundImage,
    };
  } catch {
    return {
      kind: 'color',
      id: fallbackTone.id,
      value: fallbackTone.value,
      backgroundImage: fallbackTone.backgroundImage,
    };
  }
}

export function applySiteBackgroundToDom(bgConfig) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const body = document.body;

  if (bgConfig?.kind === 'image' && bgConfig?.url) {
    root.style.setProperty('--site-bg-mode', 'image');
    root.style.setProperty('--site-bg-image', `url("${bgConfig.url}")`);
    root.style.setProperty('--site-bg-color', '#f8fafc');
    body.style.backgroundImage = `linear-gradient(rgba(0, 0, 0, 0.20), rgba(0, 0, 0, 0.20)), url("${bgConfig.url}")`;
    body.style.backgroundSize = 'cover';
    body.style.backgroundPosition = 'center';
    body.style.backgroundAttachment = 'fixed';
    body.style.backgroundColor = '#f8fafc';
  } else {
    const matched = findPresetTone(bgConfig);
    const colorVal = bgConfig?.value || matched.value;
    const loangBg = bgConfig?.backgroundImage || matched.backgroundImage;

    root.style.setProperty('--site-bg-mode', 'color');
    root.style.setProperty('--site-bg-image', loangBg);
    root.style.setProperty('--site-bg-color', colorVal);
    body.style.backgroundImage = loangBg;
    body.style.backgroundSize = 'cover';
    body.style.backgroundPosition = 'center';
    body.style.backgroundAttachment = 'fixed';
    body.style.backgroundColor = colorVal;
  }

  window.dispatchEvent(new CustomEvent('atb-bg-change', { detail: bgConfig }));
}

export default function Sidebar({
  isMobileOpen,
  onCloseMobile,
  isCollapsed,
  onToggleCollapse,
}) {
  const navigate = useNavigate();
  const { logout } = useAuth();

  const [isBgModalOpen, setIsBgModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('color');
  const [selectedBg, setSelectedBg] = useState(() => readSavedSiteBackground());

  useEffect(() => {
    applySiteBackgroundToDom(selectedBg);
  }, []);

  useEffect(() => {
    if (!isMobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isMobileOpen]);

  function handleViewWebsite() {
    if (onCloseMobile) onCloseMobile();
    navigate('/');
  }

  function handleLogout() {
    if (onCloseMobile) onCloseMobile();
    if (typeof logout === 'function') logout();
    navigate('/login');
  }

  function handleOpenBgModal() {
    const current = readSavedSiteBackground();
    setSelectedBg(current);
    setActiveTab(current.kind === 'image' ? 'image' : 'color');
    setIsBgModalOpen(true);
  }

  function handleSelectColorTone(tone) {
    setSelectedBg({
      kind: 'color',
      id: tone.id,
      value: tone.value,
      backgroundImage: tone.backgroundImage,
    });
  }

  function handleSelectPresetImage(img) {
    setSelectedBg({ kind: 'image', id: img.id, url: img.url });
  }

  function handleSaveBackground() {
    try {
      localStorage.setItem(BG_STORAGE_KEY, JSON.stringify(selectedBg));
    } catch {
      // Bỏ qua nếu trình duyệt chặn storage
    }
    applySiteBackgroundToDom(selectedBg);
    setIsBgModalOpen(false);
    if (onCloseMobile) onCloseMobile();
  }

  function handleResetDefault() {
    const fallbackTone = PRESET_COLOR_TONES[0];
    const defaultBg = {
      kind: 'color',
      id: fallbackTone.id,
      value: fallbackTone.value,
      backgroundImage: fallbackTone.backgroundImage,
    };
    setSelectedBg(defaultBg);
    try {
      localStorage.setItem(BG_STORAGE_KEY, JSON.stringify(defaultBg));
    } catch {
      // Bỏ qua nếu trình duyệt chặn storage
    }
    applySiteBackgroundToDom(defaultBg);
    setIsBgModalOpen(false);
    if (onCloseMobile) onCloseMobile();
  }

  return (
    <>
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 backdrop-blur-[1px] lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex h-dvh max-w-[82vw] flex-col border-r border-slate-200 bg-white transition-all duration-300 lg:sticky lg:top-0 lg:h-screen lg:max-w-none lg:translate-x-0',
          isMobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full',
          isCollapsed ? 'lg:w-20' : 'w-64'
        )}
      >
        <div
          className={cn(
            'flex h-16 shrink-0 items-center border-b border-slate-200 px-4',
            isCollapsed ? 'justify-center' : 'justify-between'
          )}
        >
          {!isCollapsed && (
            <span className="truncate text-lg font-bold tracking-tight text-blue-600">
              ATB LAND ADMIN
            </span>
          )}

          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:flex"
            title={isCollapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
          >
            {isCollapsed ? <ChevronRight size={20} /> : <ChevronLeft size={20} />}
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Đóng menu"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="flex-1 space-y-1.5 overflow-y-auto overscroll-contain p-3">
          {MENU_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/admin'}
                onClick={onCloseMobile}
                title={isCollapsed ? item.label : undefined}
                className={({ isActive }) =>
                  cn(
                    'flex items-center rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                    isCollapsed ? 'justify-center' : 'gap-3',
                    isActive
                      ? 'bg-blue-50 font-semibold text-blue-600'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  )
                }
              >
                <Icon size={20} className="shrink-0" />
                {!isCollapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        <div className="shrink-0 space-y-1.5 border-t border-slate-200 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className={cn('flex gap-1.5', isCollapsed ? 'flex-col' : 'items-center')}>
            <button
              type="button"
              onClick={handleViewWebsite}
              title={isCollapsed ? 'Xem trang web' : undefined}
              className={cn(
                'flex items-center rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900',
                isCollapsed ? 'w-full justify-center' : 'min-w-0 flex-1 justify-between'
              )}
            >
              <span className={cn('flex items-center', isCollapsed ? 'justify-center' : 'gap-2.5')}>
                <Globe size={19} className="shrink-0 text-slate-500" />
                {!isCollapsed && <span className="truncate">Xem trang web</span>}
              </span>
              {!isCollapsed && <ExternalLink size={14} className="shrink-0 text-slate-400" />}
            </button>

            <button
              type="button"
              onClick={handleOpenBgModal}
              title="Cài đặt hình nền trang web"
              aria-label="Cài đặt hình nền trang web"
              className={cn(
                'flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700',
                isCollapsed && 'w-full'
              )}
            >
              <Settings size={18} className="shrink-0" />
              {!isCollapsed && <span className="sr-only">Cài đặt</span>}
            </button>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            title={isCollapsed ? 'Đăng xuất' : undefined}
            className={cn(
              'flex w-full items-center rounded-xl px-3 py-2.5 text-sm font-semibold text-rose-600 transition-colors hover:bg-rose-50',
              isCollapsed ? 'justify-center' : 'gap-3'
            )}
          >
            <LogOut size={20} className="shrink-0" />
            {!isCollapsed && <span className="truncate">Đăng xuất</span>}
          </button>
        </div>
      </aside>

      {isBgModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/55 p-0 sm:items-center sm:p-4">
          <div className="flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-5 sm:py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Cài đặt hình nền trang web
                </h2>
                <p className="text-xs text-slate-500">
                  Chọn tone màu loang có sẵn hoặc ảnh nền có sẵn để áp dụng cho trang web
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsBgModalOpen(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Đóng cửa sổ cài đặt hình nền"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex shrink-0 gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-2.5 sm:px-5">
              <button
                type="button"
                onClick={() => setActiveTab('color')}
                className={cn(
                  'inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition sm:flex-initial sm:justify-start sm:px-3.5 sm:py-1.5',
                  activeTab === 'color'
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'bg-white text-slate-600 hover:bg-slate-100'
                )}
              >
                <Palette size={14} />
                <span>Tone màu loang</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('image')}
                className={cn(
                  'inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition sm:flex-initial sm:justify-start sm:px-3.5 sm:py-1.5',
                  activeTab === 'image'
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'bg-white text-slate-600 hover:bg-slate-100'
                )}
              >
                <ImageIcon size={14} />
                <span>Ảnh nền có sẵn</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
              {activeTab === 'color' ? (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
                  {PRESET_COLOR_TONES.map((tone) => {
                    const isPicked =
                      selectedBg.kind === 'color' && selectedBg.id === tone.id;
                    return (
                      <button
                        type="button"
                        key={tone.id}
                        onClick={() => handleSelectColorTone(tone)}
                        className={cn(
                          'flex items-center justify-between rounded-xl border p-3 text-left transition',
                          isPicked
                            ? 'border-blue-600 bg-blue-50/50 ring-2 ring-blue-100'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        )}
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={cn(
                              'h-10 w-10 shrink-0 rounded-lg border',
                              tone.swatchClass
                            )}
                            style={{
                              backgroundColor: tone.value,
                              backgroundImage: tone.backgroundImage,
                            }}
                          />
                          <div>
                            <div className="text-sm font-bold text-slate-900">
                              {tone.name}
                            </div>
                            <div className="text-xs text-slate-500">{tone.subtitle}</div>
                          </div>
                        </div>
                        {isPicked && (
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white">
                            <Check size={14} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-3.5">
                  {PRESET_BG_IMAGES.map((img) => {
                    const isPicked =
                      selectedBg.kind === 'image' && selectedBg.id === img.id;
                    return (
                      <button
                        type="button"
                        key={img.id}
                        onClick={() => handleSelectPresetImage(img)}
                        className={cn(
                          'group overflow-hidden rounded-xl border text-left transition',
                          isPicked
                            ? 'border-blue-600 ring-2 ring-blue-200'
                            : 'border-slate-200 hover:border-slate-300'
                        )}
                      >
                        <div className="relative h-28 w-full overflow-hidden bg-slate-100">
                          <img
                            src={img.url}
                            alt={img.name}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          {isPicked && (
                            <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-white shadow">
                              <Check size={14} />
                            </span>
                          )}
                        </div>
                        <div className="bg-white p-3">
                          <div className="text-sm font-bold text-slate-900">{img.name}</div>
                          <div className="text-xs text-slate-500">{img.subtitle}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-3.5">
              <button
                type="button"
                onClick={handleResetDefault}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <RotateCcw size={14} />
                <span>Mặc định</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsBgModalOpen(false)}
                  className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleSaveBackground}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Áp dụng hình nền
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}