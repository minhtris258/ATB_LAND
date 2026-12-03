import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, CheckCircle2, FileCheck2, Trash2, ExternalLink } from 'lucide-react';
import { api } from '../../api/index';
import { formatDateVN, formatVND } from '../../lib/utils';

async function updateHostProfileRequest(userId, payload) {
  if (typeof api.auth?.updateProfile === 'function') return api.auth.updateProfile(payload);
  if (typeof api.users?.updateMe === 'function') return api.users.updateMe(payload);
  if (typeof api.users?.update === 'function' && userId) return api.users.update(userId, payload);
  throw new Error('API cập nhật hồ sơ Host chưa được cấu hình');
}

export default function ProfileSectionsPanel({
  user,
  role,
  activeSection,
  refreshUser,
  notify,
}) {
  const navigate = useNavigate();
  const userId = String(user?._id || user?.id || '');

  // Trạng thái thẻ lựa chọn trên cùng (tương tự 2 card chọn chế độ trong ảnh)
  const [selectedCard, setSelectedCard] = useState(role === 'HOST' ? 'HOST_MODE' : 'PERSONAL_MODE');

  // Chỉnh sửa thông tin đối tác Host
  const [editingHost, setEditingHost] = useState(false);
  const [hostForm, setHostForm] = useState({
    businessType: user?.hostProfile?.businessType || 'INDIVIDUAL',
    identityCardNumber: user?.hostProfile?.identityCardNumber || '',
  });
  const [savingHost, setSavingHost] = useState(false);

  // Dữ liệu đặt chỗ & yêu thích
  const [bookings, setBookings] = useState([]);
  const [savedList, setSavedList] = useState([]);
  const [loadingActivity, setLoadingActivity] = useState(true);

  useEffect(() => {
    setHostForm({
      businessType: user?.hostProfile?.businessType || 'INDIVIDUAL',
      identityCardNumber: user?.hostProfile?.identityCardNumber || '',
    });
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    async function loadData() {
      setLoadingActivity(true);
      try {
        const [bookingRes, accRes] = await Promise.all([
          api.bookings?.getAll ? api.bookings.getAll().catch(() => ({ data: [] })) : { data: [] },
          api.accommodations?.getAll
            ? api.accommodations.getAll().catch(() => ({ data: [] }))
            : { data: [] },
        ]);
        if (cancelled) return;

        setBookings(Array.isArray(bookingRes?.data) ? bookingRes.data : []);
        const savedSet = new Set(
          (user?.savedListings || []).map((entry) =>
            String(typeof entry === 'object' ? entry._id || entry.listingId : entry)
          )
        );
        const accs = Array.isArray(accRes?.data) ? accRes.data : [];
        setSavedList(accs.filter((a) => savedSet.has(String(a._id))));
      } finally {
        if (!cancelled) setLoadingActivity(false);
      }
    }
    loadData();
    return () => {
      cancelled = true;
    };
  }, [user?.savedListings]);

  async function handleSaveHostProfile(e) {
    e.preventDefault();
    setSavingHost(true);
    try {
      await updateHostProfileRequest(userId, {
        hostProfile: {
          ...(user?.hostProfile || {}),
          businessType: hostForm.businessType,
          identityCardNumber: hostForm.identityCardNumber.trim(),
        },
      });
      if (typeof refreshUser === 'function') await refreshUser();
      setEditingHost(false);
      notify('Đã cập nhật hồ sơ đối tác Host!');
    } catch (err) {
      notify(err?.message || 'Lỗi lưu hồ sơ Host', true);
    } finally {
      setSavingHost(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* 1. Khối trên cùng: 2 thẻ lựa chọn trực quan (giống Quản lý CV 2 thẻ radio trong ảnh) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="h-6 w-1 rounded-full bg-blue-600" />
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Thiết lập Hồ sơ &amp; Chế độ Sử dụng ATB LAND
              </h2>
              <p className="text-xs text-slate-500">
                Chọn chế độ hiển thị và thao tác nhanh phù hợp với vai trò tài khoản của bạn
              </p>
            </div>
          </div>

          {role === 'HOST' && (
            <button
              type="button"
              onClick={() => navigate('/host/accommodations')}
              className="rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-1.5 text-xs font-bold bg-teal-700 hover:bg-blue-100"
            >
              + Đăng cơ sở mới
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Card 1 */}
          <div
            onClick={() => setSelectedCard('PERSONAL_MODE')}
            className={`cursor-pointer rounded-2xl border-2 p-4 transition ${
              selectedCard === 'PERSONAL_MODE'
                ? 'border-blue-600 bg-blue-50/20'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <input
                  type="radio"
                  checked={selectedCard === 'PERSONAL_MODE'}
                  onChange={() => setSelectedCard('PERSONAL_MODE')}
                  className="h-4 w-4 accent-blue-600"
                />
                <span>1. Tài khoản Đặt phòng &amp; Hẹn xem trọ</span>
              </div>
              {selectedCard === 'PERSONAL_MODE' && (
                <span className="rounded-md bg-teal-700 px-2 py-0.5 text-[11px] font-bold text-white">
                  Đang chọn
                </span>
              )}
            </div>

            <div className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center">
              <p className="text-xs text-slate-500">
                Tự động điền họ tên &amp; số điện thoại khi đặt phòng theo giờ, qua đêm hoặc hẹn xem phòng trọ
              </p>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  navigate('/');
                }}
                className="mt-2.5 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-teal-800"
              >
                Khám phá chỗ ở ngay
              </button>
            </div>
          </div>

          {/* Card 2 */}
          <div
            onClick={() => setSelectedCard('HOST_MODE')}
            className={`cursor-pointer rounded-2xl border-2 p-4 transition ${
              selectedCard === 'HOST_MODE'
                ? 'border-blue-600 bg-blue-50/20'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <input
                  type="radio"
                  checked={selectedCard === 'HOST_MODE'}
                  onChange={() => setSelectedCard('HOST_MODE')}
                  className="h-4 w-4 accent-blue-600"
                />
                <span>
                  2. {role === 'ADMIN' ? 'Điều hành Quản trị Hệ thống' : 'Hồ sơ Đối tác Cho thuê (Host)'}
                </span>
              </div>
              {selectedCard === 'HOST_MODE' && (
                <span className="rounded-md bg-blue-600 px-2 py-0.5 text-[11px] font-bold text-white">
                  Đang sử dụng
                </span>
              )}
            </div>

            <div className="mt-3 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
                <FileCheck2 size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-bold text-slate-900">
                  {user?.email || 'Tài khoản đã kích hoạt'}
                </div>
                <div className="text-[11px] font-semibold text-emerald-700">
                  {role === 'ADMIN'
                    ? 'Quyền quản trị toàn bộ cơ sở & người dùng'
                    : role === 'HOST'
                      ? user?.hostProfile?.isVerified
                        ? 'Hồ sơ Host đã xác thực chính chủ'
                        : 'Hồ sơ Host đang hoạt động'
                      : 'Tài khoản khách hàng đã sẵn sàng đặt chỗ'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Khối Hồ sơ Đối tác Host (nếu là HOST) */}
      {(role === 'HOST' || activeSection === 'host-profile') && role === 'HOST' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <span className="h-5 w-1 rounded-full bg-blue-600" />
              <h3 className="text-base font-extrabold text-slate-900">
                Thông tin đối tác &amp; pháp lý Host
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setEditingHost((v) => !v)}
              className="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-1 text-xs font-bold text-blue-700 hover:bg-blue-100"
            >
              {editingHost ? 'Hủy' : 'Sửa'}
            </button>
          </div>

          {editingHost ? (
            <form onSubmit={handleSaveHostProfile} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Loại hình kinh doanh
                </label>
                <select
                  value={hostForm.businessType}
                  onChange={(e) => setHostForm({ ...hostForm, businessType: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="INDIVIDUAL">Cá nhân / Hộ gia đình</option>
                  <option value="ENTERPRISE">Doanh nghiệp</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Số CCCD / Mã số ĐKKD
                </label>
                <input
                  value={hostForm.identityCardNumber}
                  onChange={(e) =>
                    setHostForm({ ...hostForm, identityCardNumber: e.target.value })
                  }
                  placeholder="Nhập số CCCD hoặc ĐKKD..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end sm:col-span-2">
                <button
                  type="submit"
                  disabled={savingHost}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
                >
                  {savingHost ? 'Đang lưu...' : 'Lưu thông tin Host'}
                </button>
              </div>
            </form>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-3 text-xs text-slate-600 sm:grid-cols-3">
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-slate-400">Mô hình</div>
                <div className="mt-0.5 font-bold text-slate-800">
                  {user?.hostProfile?.businessType === 'ENTERPRISE'
                    ? 'Doanh nghiệp'
                    : 'Cá nhân / Hộ gia đình'}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-slate-400">CCCD / ĐKKD</div>
                <div className="mt-0.5 font-bold text-slate-800">
                  {user?.hostProfile?.identityCardNumber || 'Chưa cập nhật'}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-slate-400">Hoa hồng mặc định</div>
                <div className="mt-0.5 font-bold text-emerald-700">
                  +{user?.hostProfile?.defaultProfitPercent ?? 10}% •{' '}
                  {user?.hostProfile?.isVerified ? 'Đã xác thực' : 'Chờ duyệt'}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. Khối Lịch sử đặt phòng & hẹn xem phòng (dạng danh sách từng item có nút hành động) */}
      {(activeSection === 'overview' || activeSection === 'bookings') && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <span className="h-5 w-1 rounded-full bg-blue-600" />
              <h3 className="text-base font-extrabold text-slate-900">
                Lịch sử đặt phòng &amp; hẹn xem ({bookings.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-1 text-xs font-bold text-blue-700 hover:bg-blue-100"
            >
              Đặt thêm
            </button>
          </div>

          {loadingActivity ? (
            <div className="py-6 text-center text-xs text-slate-400">Đang tải dữ liệu...</div>
          ) : bookings.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
              Chưa có đơn đặt phòng hoặc lịch hẹn xem phòng nào.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {bookings.slice(0, 5).map((b) => {
                const title =
                  b.accommodationId?.title ||
                  b.rentalRoomId?.title ||
                  `Đơn đặt chỗ ${b.bookingCode}`;
                const total =
                  b.profitSummary?.customerTotal ??
                  b.hourlyBooking?.estimatedTotal ??
                  b.overnightOrDailyBooking?.estimatedTotal ??
                  0;

                return (
                  <div
                    key={b._id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="text-sm font-bold text-slate-900">{title}</div>
                      <div className="mt-0.5 text-xs font-semibold uppercase text-slate-500">
                        MÃ ĐƠN: {b.bookingCode} • {b.stayBookingMode || b.bookingType}
                      </div>
                      {total > 0 && (
                        <div className="mt-1 text-xs text-slate-600">
                          Tổng thanh toán: <strong className="text-blue-700">{formatVND(total)}</strong>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <span className="text-xs font-medium text-slate-500">
                        {b.createdAt ? formatDateVN(b.createdAt) : ''}
                      </span>
                      <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                        {b.status || 'CONFIRMED'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4. Khối Chỗ ở đã lưu */}
      {(activeSection === 'overview' || activeSection === 'saved') && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <span className="h-5 w-1 rounded-full bg-blue-600" />
              <h3 className="text-base font-extrabold text-slate-900">
                Chỗ ở yêu thích đã lưu ({savedList.length})
              </h3>
            </div>
          </div>

          {loadingActivity ? (
            <div className="py-6 text-center text-xs text-slate-400">Đang tải...</div>
          ) : savedList.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
              Bạn chưa lưu cơ sở lưu trú nào.
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {savedList.map((item) => (
                <div
                  key={item._id}
                  onClick={() => navigate(`/accommodation/${item.slug || item._id}`)}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 transition hover:border-blue-400 hover:bg-blue-50/20"
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900">{item.title}</div>
                    <div className="text-xs text-slate-500">
                      {[item.location?.ward, item.location?.city].filter(Boolean).join(', ')}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
                    Xem <ExternalLink size={12} />
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}