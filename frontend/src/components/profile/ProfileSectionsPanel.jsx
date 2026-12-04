import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileCheck2,
  ExternalLink,
  Star,
  MessageSquareReply,
  Heart,
} from 'lucide-react';
import { api } from '../../api/index';
import { ratingApi } from '../../api/ratingApi';
import { formatDateVN, formatVND } from '../../lib/utils';

async function updateHostProfileRequest(userId, payload) {
  if (typeof api.auth?.updateProfile === 'function') return api.auth.updateProfile(payload);
  if (typeof api.users?.updateMe === 'function') return api.users.updateMe(payload);
  if (typeof api.users?.update === 'function' && userId) return api.users.update(userId, payload);
  throw new Error('API cập nhật hồ sơ Host chưa được cấu hình');
}

function extractEntityId(val) {
  if (!val) return '';
  if (typeof val === 'object') return String(val._id || val.id || '');
  return String(val);
}

function readSavedList(user) {
  if (Array.isArray(user?.savedListings)) return user.savedListings;
  try {
    const raw = localStorage.getItem('user');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const u = parsed?.user || parsed?.data || parsed;
    return Array.isArray(u?.savedListings) ? u.savedListings : [];
  } catch {
    return [];
  }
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

  const [selectedCard, setSelectedCard] = useState(
    role === 'HOST' ? 'HOST_MODE' : 'PERSONAL_MODE'
  );

  const [editingHost, setEditingHost] = useState(false);
  const [hostForm, setHostForm] = useState({
    businessType: user?.hostProfile?.businessType || 'INDIVIDUAL',
    identityCardNumber: user?.hostProfile?.identityCardNumber || '',
  });
  const [savingHost, setSavingHost] = useState(false);

  const [allAccommodations, setAllAccommodations] = useState([]);
  const [allRentalRooms, setAllRentalRooms] = useState([]);
  const [ratingsList, setRatingsList] = useState([]);
  const [loadingActivity, setLoadingActivity] = useState(true);

  useEffect(() => {
    setHostForm({
      businessType: user?.hostProfile?.businessType || 'INDIVIDUAL',
      identityCardNumber: user?.hostProfile?.identityCardNumber || '',
    });
  }, [user?.hostProfile?.businessType, user?.hostProfile?.identityCardNumber]);

  // Chỉ tải danh sách cơ sở, phòng trọ và đánh giá 1 lần khi mount hoặc đổi userId
  useEffect(() => {
    let cancelled = false;

    async function loadCatalogAndRatings() {
      setLoadingActivity(true);
      try {
        const [accRes, rentalRes, ratingRes] = await Promise.all([
          api.accommodations?.getAll
            ? api.accommodations.getAll().catch(() => ({ data: [] }))
            : { data: [] },
          api.rentalRooms?.getAll
            ? api.rentalRooms.getAll().catch(() => ({ data: [] }))
            : { data: [] },
          ratingApi?.getAll
            ? ratingApi.getAll({ limit: 100 }).catch(() => ({ data: [] }))
            : { data: [] },
        ]);
        if (cancelled) return;

        setAllAccommodations(Array.isArray(accRes?.data) ? accRes.data : []);
        setAllRentalRooms(Array.isArray(rentalRes?.data) ? rentalRes.data : []);

        const rawRatings = Array.isArray(ratingRes?.data) ? ratingRes.data : [];
        const myRatings = userId
          ? rawRatings.filter((rt) => extractEntityId(rt.userId) === userId)
          : rawRatings;
        setRatingsList(myRatings);
      } finally {
        if (!cancelled) setLoadingActivity(false);
      }
    }

    loadCatalogAndRatings();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const rawSaved = readSavedList(user);
  const savedSet = new Set(
    rawSaved
      .map((entry) =>
        String(
          typeof entry === 'object' && entry !== null
            ? entry._id || entry.id || entry.listingId || entry.accommodationId || entry.rentalRoomId
            : entry
        ).trim()
      )
      .filter(Boolean)
  );

  const savedRentalRooms = allRentalRooms.filter((r) => savedSet.has(String(r._id)));
  const savedAccommodations = allAccommodations.filter((a) => savedSet.has(String(a._id)));
  const totalSavedCount = savedAccommodations.length + savedRentalRooms.length;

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
      {/* 1. Khối thiết lập hồ sơ & chế độ sử dụng */}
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
              className="rounded-xl bg-teal-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-teal-800"
            >
              + Đăng cơ sở mới
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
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

      {/* 2. Hồ sơ đối tác Host */}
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

      {/* 3. Danh sách phòng & cơ sở lưu trú đã lưu (saved) */}
      {(activeSection === 'overview' || activeSection === 'saved') && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <span className="h-5 w-1 rounded-full bg-rose-500" />
              <h3 className="inline-flex items-center gap-1.5 text-base font-extrabold text-slate-900">
                <Heart size={16} className="fill-rose-500 text-rose-500" />
                <span>Phòng &amp; chỗ ở đã lưu ({totalSavedCount})</span>
              </h3>
            </div>
          </div>

          {loadingActivity ? (
            <div className="py-6 text-center text-xs text-slate-400">Đang tải danh sách đã lưu...</div>
          ) : totalSavedCount === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
              Bạn chưa lưu phòng trọ hoặc cơ sở lưu trú nào.
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {savedRentalRooms.map((room) => (
                <div
                  key={`rental-${room._id}`}
                  onClick={() => navigate(`/rental-rooms/${room.slug || room._id}`)}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 transition hover:border-teal-500 hover:bg-teal-50/20"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                        Phòng trọ
                      </span>
                      <span className="text-sm font-bold text-slate-900">{room.title}</span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {[room.location?.ward, room.location?.district, room.location?.city]
                        .filter(Boolean)
                        .join(', ')}
                      {room.pricing?.monthlyRent
                        ? ` • ${formatVND(room.pricing.monthlyRent)}/tháng`
                        : ''}
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-700">
                    Xem phòng <ExternalLink size={12} />
                  </span>
                </div>
              ))}

              {savedAccommodations.map((item) => (
                <div
                  key={`acc-${item._id}`}
                  onClick={() => navigate(`/accommodation/${item.slug || item._id}`)}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 transition hover:border-teal-500 hover:bg-teal-50/20"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                        {item.category || 'Lưu trú'}
                      </span>
                      <span className="text-sm font-bold text-slate-900">{item.title}</span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {[item.location?.ward, item.location?.city].filter(Boolean).join(', ')}
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-700">
                    Xem <ExternalLink size={12} />
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. Hiển thị đánh giá & nhận phản hồi */}
      {(activeSection === 'overview' || activeSection === 'ratings') && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <span className="h-5 w-1 rounded-full bg-amber-500" />
              <h3 className="inline-flex items-center gap-1.5 text-base font-extrabold text-slate-900">
                <Star size={16} className="fill-amber-400 text-amber-500" />
                <span>Đánh giá &amp; phản hồi ({ratingsList.length})</span>
              </h3>
            </div>
          </div>

          {loadingActivity ? (
            <div className="py-6 text-center text-xs text-slate-400">
              Đang tải đánh giá &amp; phản hồi...
            </div>
          ) : ratingsList.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
              Bạn chưa có đánh giá hoặc phản hồi nào.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {ratingsList.map((rv) => {
                const targetName =
                  rv.staySnapshot?.roomName ||
                  rv.accommodationId?.title ||
                  rv.rentalRoomId?.title ||
                  'Chỗ ở đã trải nghiệm';
                const replyContent = rv.hostReply?.content || rv.reply?.content || '';

                return (
                  <div
                    key={rv._id}
                    className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/40 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-slate-900">{targetName}</div>
                        {rv.title && (
                          <div className="text-xs font-semibold text-slate-700">{rv.title}</div>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-extrabold text-amber-700">
                          <Star size={12} className="fill-amber-400 text-amber-500" />
                          {rv.overallScore || 5}/5
                        </span>
                        {rv.createdAt && (
                          <span className="text-[11px] text-slate-400">
                            {formatDateVN(rv.createdAt)}
                          </span>
                        )}
                      </div>
                    </div>

                    {rv.comment && (
                      <p className="text-xs leading-relaxed text-slate-600">{rv.comment}</p>
                    )}

                    {replyContent ? (
                      <div className="rounded-xl border border-teal-200 bg-teal-50/80 p-3 text-xs">
                        <div className="flex items-center gap-1.5 font-bold text-teal-800">
                          <MessageSquareReply size={14} />
                          <span>Phản hồi từ chủ cơ sở / quản trị:</span>
                        </div>
                        <p className="mt-1 leading-relaxed text-teal-900">{replyContent}</p>
                      </div>
                    ) : (
                      <div className="text-[11px] italic text-slate-400">
                        Chưa có phản hồi từ chủ cơ sở.
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
