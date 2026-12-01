import { useState } from 'react';
import {
  Plus,
  Layers,
  DoorOpen,
  PackagePlus,
  KeyRound,
  MapPin,
  Image as ImageIcon,
  ChevronUp,
  EyeOff,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import Button from '../../components/ui/Button';
import AmenityIcon from '../../components/ui/AmenityIcon';
import MediaUploader from '../../components/ui/MediaUploader';
import LocationSelector from '../../components/ui/LocationSelector';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../api';
import { formatVND } from '../../lib/utils';

const CHECK_IN_OPTIONS = [
  { value: 'RECEPTION_24_7', label: 'Sảnh lễ tân 24/7' },
  { value: 'SELF_CHECKIN', label: 'Tự check-in' },
  { value: 'CONTACT_HOST', label: 'Liên hệ chủ nhà' },
  { value: 'EXPRESS_CHECKIN', label: 'Check-in nhanh' },
];

const CHECK_IN_LABELS = {
  RECEPTION_24_7: 'Lễ tân 24/7',
  SELF_CHECKIN: 'Tự check-in',
  CONTACT_HOST: 'Liên hệ chủ nhà',
  EXPRESS_CHECKIN: 'Check-in nhanh',
};

const ROOM_TYPES = ['STANDARD', 'SUPERIOR', 'DELUXE', 'EXECUTIVE', 'SUITE', 'VILLA', 'BUNGALOW'];

const INITIAL_ACC_FORM = {
  title: '',
  category: 'HOTEL',
  description: '',
  city: 'Thành phố Huế',
  ward: 'Phường Thuận Hóa',
  addressDetail: '',
  latitude: 16.4637,
  longitude: 107.5905,
  starRating: 4,
  checkInTime: '14:00',
  checkOutTime: '12:00',
  checkInTypes: ['RECEPTION_24_7'],
  checkInInstruction: '',
  amenityIds: [],
  media: [],
};

const INITIAL_RT_FORM = {
  name: '',
  roomCode: '',
  roomType: 'DELUXE',
  area: 30,
  maxAdults: 2,
  maxChildren: 1,
  bedType: '1 Giường đôi King',
  roomNumber: 'P.201',
  floor: 2,
  packageName: 'Nghỉ qua đêm tiêu chuẩn',
  bookingMode: 'OVERNIGHT',
  baseHours: 2,
  price: 500000,
  extraHourPrice: 50000,
  includedServices: 'Wifi miễn phí, Nước suối',
  amenityIds: [],
  media: [],
};

const INITIAL_PKG_FORM = {
  name: '',
  bookingMode: 'OVERNIGHT',
  baseHours: 2,
  price: 500000,
  extraHourPrice: 50000,
  includedServices: 'Wifi miễn phí, Dọn phòng hằng ngày',
};

export default function HostAccommodationsPage() {
  const { user } = useAuth();
  const [showCreateAcc, setShowCreateAcc] = useState(false);
  const [expandedAccId, setExpandedAccId] = useState(null);
  const [roomTypesByAcc, setRoomTypesByAcc] = useState({});
  const [loadingRoomsAccId, setLoadingRoomsAccId] = useState(null);

  const [showAddRoomTypeForm, setShowAddRoomTypeForm] = useState(false);
  const [unitFormTargetRtId, setUnitFormTargetRtId] = useState(null);
  const [newUnitForm, setNewUnitForm] = useState({
    roomNumber: '',
    floor: 2,
    packageName: 'Gói Qua Đêm Tiêu Chuẩn',
    bookingMode: 'OVERNIGHT',
    price: 500000,
    includedServices: 'Wifi miễn phí, Nước suối',
  });

  const [pkgTarget, setPkgTarget] = useState(null);
  const [mediaTargetRt, setMediaTargetRt] = useState(null);
  const [rtMediaDraft, setRtMediaDraft] = useState([]);

  const [accForm, setAccForm] = useState(INITIAL_ACC_FORM);
  const [rtForm, setRtForm] = useState(INITIAL_RT_FORM);
  const [pkgForm, setPkgForm] = useState(INITIAL_PKG_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState(null);

  function notify(message, isError = false) {
    setToast({ message, isError });
    setTimeout(() => setToast(null), 3500);
  }

  const { data, loading, reload } = useAsyncData(async () => {
    const currentUserId = String(user?.id || user?._id || '');
    const isAdmin = String(user?.role || '').toUpperCase() === 'ADMIN';

    const [accRes, amRes] = await Promise.all([
      api.accommodations.getMine(),
      api.amenities.getAll(),
    ]);

    const mine = (accRes.data || []).filter((item) => {
      if (isAdmin || !currentUserId) return true;
      const ownerId = typeof item.hostId === 'object' ? item.hostId?._id : item.hostId;
      return String(ownerId) === currentUserId;
    });

    return { accommodations: mine, amenities: amRes.data || [] };
  }, [user?.id, user?._id, user?.role]);

  async function refreshRoomTypes(accId) {
    setLoadingRoomsAccId(accId);
    try {
      const res = await api.roomTypes.getByAccommodation(accId);
      setRoomTypesByAcc((prev) => ({ ...prev, [accId]: res.data || [] }));
    } finally {
      setLoadingRoomsAccId(null);
    }
  }

  async function handleToggleExpand(acc) {
    if (expandedAccId === acc._id) {
      setExpandedAccId(null);
      setShowAddRoomTypeForm(false);
      setUnitFormTargetRtId(null);
      setPkgTarget(null);
      setMediaTargetRt(null);
      return;
    }
    setExpandedAccId(acc._id);
    setShowAddRoomTypeForm(false);
    setUnitFormTargetRtId(null);
    setPkgTarget(null);
    setMediaTargetRt(null);
    await refreshRoomTypes(acc._id);
  }

  function toggleCheckIn(val) {
    setAccForm((prev) => {
      const exists = prev.checkInTypes.includes(val);
      const next = exists ? prev.checkInTypes.filter((v) => v !== val) : [...prev.checkInTypes, val];
      return { ...prev, checkInTypes: next.length ? next : ['RECEPTION_24_7'] };
    });
  }

  async function handleCreateAcc(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.accommodations.create({
        title: accForm.title.trim(),
        category: accForm.category,
        description: accForm.description.trim(),
        location: {
          city: accForm.city.trim(),
          ward: accForm.ward.trim(),
          addressDetail: accForm.addressDetail.trim(),
          geo: {
            type: 'Point',
            coordinates: [Number(accForm.longitude || 107.5905), Number(accForm.latitude || 16.4637)],
          },
        },
        pricing: {
          minNightlyPrice: 0,
          checkInTime: accForm.checkInTime,
          checkOutTime: accForm.checkOutTime,
        },
        checkInTypes: accForm.checkInTypes,
        checkInInstruction: accForm.checkInInstruction.trim(),
        specs: { starRating: Number(accForm.starRating || 4), totalRoomsCount: 0 },
        amenityIds: accForm.amenityIds,
        media: accForm.media,
      });
      setAccForm(INITIAL_ACC_FORM);
      setShowCreateAcc(false);
      notify('Đã gửi đăng cơ sở lưu trú mới!');
      reload();
    } catch (err) {
      notify(err.message || 'Lỗi tạo cơ sở', true);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateRoomType(e, accId) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const mode = rtForm.bookingMode;
      await api.roomTypes.create(accId, {
        name: rtForm.name.trim(),
        roomCode: rtForm.roomCode.trim().toUpperCase(),
        roomType: rtForm.roomType,
        area: Number(rtForm.area || 28),
        maxAdults: Number(rtForm.maxAdults || 2),
        maxChildren: Number(rtForm.maxChildren || 1),
        bedType: rtForm.bedType.trim(),
        amenityIds: rtForm.amenityIds,
        media: rtForm.media,
        roomUnits: [
          {
            roomNumber: rtForm.roomNumber.trim(),
            floor: Number(rtForm.floor || 1),
            media: rtForm.media,
            ratePackages: [
              {
                name: rtForm.packageName.trim(),
                bookingMode: mode,
                baseHours: mode === 'HOURLY' ? Number(rtForm.baseHours || 2) : 2,
                minHours: mode === 'HOURLY' ? Number(rtForm.baseHours || 2) : 2,
                price: Number(rtForm.price || 0),
                extraHourPrice: mode === 'HOURLY' ? Number(rtForm.extraHourPrice || 0) : 0,
                includedServices: rtForm.includedServices
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
                isDefault: true,
              },
            ],
          },
        ],
      });
      setRtForm(INITIAL_RT_FORM);
      setShowAddRoomTypeForm(false);
      await refreshRoomTypes(accId);
      reload();
      notify('Đã thêm hạng phòng & phòng mẫu!');
    } catch (err) {
      notify(err.message || 'Lỗi thêm hạng phòng', true);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateUnit(e, accId) {
    e.preventDefault();
    if (!unitFormTargetRtId) return;
    setSubmitting(true);
    try {
      await api.roomTypes.addUnit(unitFormTargetRtId, {
        roomNumber: newUnitForm.roomNumber.trim(),
        floor: Number(newUnitForm.floor || 1),
        ratePackages: [
          {
            name: newUnitForm.packageName.trim() || 'Gói Tiêu Chuẩn',
            bookingMode: newUnitForm.bookingMode,
            price: Number(newUnitForm.price || 0),
            includedServices: newUnitForm.includedServices
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            isDefault: true,
          },
        ],
      });
      setUnitFormTargetRtId(null);
      await refreshRoomTypes(accId);
      reload();
      notify('Đã thêm phòng mới!');
    } catch (err) {
      notify(err.message || 'Lỗi thêm phòng', true);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddPackage(e, accId) {
    e.preventDefault();
    if (!pkgTarget) return;
    setSubmitting(true);
    try {
      const mode = pkgForm.bookingMode;
      await api.roomTypes.addRatePackage(pkgTarget.roomTypeId, pkgTarget.unitId, {
        name: pkgForm.name.trim(),
        bookingMode: mode,
        baseHours: mode === 'HOURLY' ? Number(pkgForm.baseHours || 2) : 2,
        minHours: mode === 'HOURLY' ? Number(pkgForm.baseHours || 2) : 2,
        price: Number(pkgForm.price || 0),
        extraHourPrice: mode === 'HOURLY' ? Number(pkgForm.extraHourPrice || 0) : 0,
        includedServices: pkgForm.includedServices
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setPkgTarget(null);
      setPkgForm(INITIAL_PKG_FORM);
      await refreshRoomTypes(accId);
      reload();
      notify('Đã thêm gói giá mới!');
    } catch (err) {
      notify(err.message || 'Lỗi thêm gói giá', true);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveMedia(e, accId) {
    e.preventDefault();
    if (!mediaTargetRt) return;
    setSubmitting(true);
    try {
      await api.roomTypes.update(mediaTargetRt._id, { media: rtMediaDraft });
      setMediaTargetRt(null);
      setRtMediaDraft([]);
      await refreshRoomTypes(accId);
      notify('Đã cập nhật hình ảnh phòng!');
    } catch (err) {
      notify(err.message || 'Lỗi lưu hình ảnh phòng', true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`fixed right-4 top-20 z-50 rounded-2xl border-l-4 bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-xl ${
            toast.isError ? 'border-rose-500' : 'border-emerald-500'
          }`}
        >
          {toast.message}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Khách sạn, Resort &amp; Homestay của tôi</h1>
          <p className="text-sm text-slate-500">
            Bấm <b>Hạng &amp; Gói</b> ngay dưới tên cơ sở để tạo hạng phòng, thêm phòng, gói giá &amp; ảnh phòng
          </p>
        </div>
        <Button onClick={() => setShowCreateAcc((v) => !v)}>
          <Plus size={16} /> Thêm cơ sở
        </Button>
      </div>

      {showCreateAcc && (
        <form
          onSubmit={handleCreateAcc}
          className="space-y-4 rounded-2xl border border-teal-200 bg-white p-5 shadow-xs"
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <input
              required
              placeholder="Tên khách sạn / resort / homestay *"
              value={accForm.title}
              onChange={(e) => setAccForm({ ...accForm, title: e.target.value })}
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <select
              value={accForm.category}
              onChange={(e) => setAccForm({ ...accForm, category: e.target.value })}
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            >
              <option value="HOTEL">HOTEL</option>
              <option value="RESORT">RESORT</option>
              <option value="HOMESTAY">HOMESTAY</option>
            </select>
            <input
              type="number"
              min="1"
              max="5"
              placeholder="Hạng sao"
              value={accForm.starRating}
              onChange={(e) => setAccForm({ ...accForm, starRating: e.target.value })}
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <textarea
            rows={2}
            placeholder="Mô tả ngắn về không gian, vị trí cơ sở..."
            value={accForm.description}
            onChange={(e) => setAccForm({ ...accForm, description: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
          />

          <LocationSelector
            city={accForm.city}
            ward={accForm.ward}
            addressDetail={accForm.addressDetail}
            latitude={accForm.latitude}
            longitude={accForm.longitude}
            onChange={(patch) => setAccForm((prev) => ({ ...prev, ...patch }))}
          />

          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
            <span className="block text-xs font-bold text-slate-700">Kiểu check-in hỗ trợ</span>
            <div className="flex flex-wrap gap-2">
              {CHECK_IN_OPTIONS.map((opt) => {
                const active = accForm.checkInTypes.includes(opt.value);
                return (
                  <button
                    type="button"
                    key={opt.value}
                    onClick={() => toggleCheckIn(opt.value)}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                      active
                        ? 'border-teal-600 bg-teal-50 text-teal-700'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-bold text-slate-700">
              Chọn tiện ích &amp; dịch vụ có sẵn của hệ thống
            </span>
            <div className="flex flex-wrap gap-2">
              {(data?.amenities || []).map((am) => {
                const checked = accForm.amenityIds.includes(am._id);
                return (
                  <button
                    type="button"
                    key={am._id}
                    onClick={() =>
                      setAccForm({
                        ...accForm,
                        amenityIds: checked
                          ? accForm.amenityIds.filter((id) => id !== am._id)
                          : [...accForm.amenityIds, am._id],
                      })
                    }
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium ${
                      checked
                        ? 'border-teal-600 bg-teal-50 text-teal-700'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    <AmenityIcon name={am.icon} size={14} />
                    <span>{am.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <MediaUploader
            mediaList={accForm.media}
            onChange={(nextMedia) => setAccForm({ ...accForm, media: nextMedia })}
          />

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setShowCreateAcc(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Đang lưu...' : 'Lưu cơ sở'}
            </Button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-400">
          Đang tải...
        </div>
      ) : (data?.accommodations || []).length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          Bạn chưa có cơ sở lưu trú nào. Bấm <b>+ Thêm cơ sở</b> để bắt đầu.
        </div>
      ) : (
        <div className="space-y-4">
          {(data?.accommodations || []).map((acc) => {
            const isExpanded = expandedAccId === acc._id;
            const roomTypes = roomTypesByAcc[acc._id] || [];
            const cover =
              acc.media?.find((m) => m.isCover)?.url ||
              acc.media?.[0]?.url ||
              'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80';
            const rate = acc.pricing?.defaultProfitPercent ?? 10;

            return (
              <div
                key={acc._id}
                className={`overflow-hidden rounded-2xl border bg-white shadow-2xs ${
                  isExpanded ? 'border-teal-500 ring-2 ring-teal-100' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:p-5">
                  <img
                    src={cover}
                    alt={acc.title}
                    className="h-24 w-36 shrink-0 rounded-xl object-cover"
                  />
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-extrabold text-slate-900">{acc.title}</h3>
                      <span className="rounded-lg bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-700">
                        {acc.category} • {acc.specs?.starRating || 4}★
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        {acc.status}
                      </span>
                    </div>

                    <p className="flex items-center gap-1 text-xs text-slate-500">
                      <MapPin size={13} />{' '}
                      {[acc.location?.addressDetail, acc.location?.ward, acc.location?.city]
                        .filter(Boolean)
                        .join(', ')}
                    </p>

                    <div className="flex flex-wrap gap-1.5">
                      {(acc.checkInTypes || []).map((t) => (
                        <span
                          key={t}
                          className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700"
                        >
                          <KeyRound size={11} /> {CHECK_IN_LABELS[t] || t}
                        </span>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      <Button
                        variant={isExpanded ? 'primary' : 'secondary'}
                        className="px-3 py-1.5 text-xs"
                        onClick={() => handleToggleExpand(acc)}
                      >
                        {isExpanded ? <ChevronUp size={14} /> : <Layers size={14} />}
                        {isExpanded ? 'Thu gọn Hạng & Gói' : 'Hạng & Gói'}
                      </Button>

                      {acc.status === 'ACTIVE' && (
                        <Button
                          variant="secondary"
                          className="px-3 py-1.5 text-xs"
                          onClick={async () => {
                            await api.accommodations.updateStatus(acc._id, 'INACTIVE');
                            notify('Đã tạm ẩn cơ sở với khách');
                            reload();
                          }}
                        >
                          <EyeOff size={14} /> Tạm ẩn
                        </Button>
                      )}
                      {acc.status === 'INACTIVE' && (
                        <Button
                          variant="success"
                          className="px-3 py-1.5 text-xs"
                          onClick={async () => {
                            await api.accommodations.updateStatus(acc._id, 'ACTIVE');
                            notify('Đã bật lại hiển thị cơ sở');
                            reload();
                          }}
                        >
                          <CheckCircle2 size={14} /> Bật lại
                        </Button>
                      )}
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="space-y-4 border-t border-teal-100 bg-teal-50/35 p-4 sm:p-5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold uppercase text-teal-900">
                        Hạng phòng, Phòng &amp; Gói giá — {acc.title}
                      </span>
                      <Button
                        type="button"
                        className="px-3 py-1.5 text-xs"
                        onClick={() => {
                          setShowAddRoomTypeForm((v) => !v);
                          setUnitFormTargetRtId(null);
                          setPkgTarget(null);
                          setMediaTargetRt(null);
                        }}
                      >
                        <Plus size={14} /> Thêm hạng phòng
                      </Button>
                    </div>

                    {showAddRoomTypeForm && (
                      <form
                        onSubmit={(e) => handleCreateRoomType(e, acc._id)}
                        className="space-y-3 rounded-2xl border border-teal-200 bg-white p-4"
                      >
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          <input
                            required
                            placeholder="Tên hạng phòng *"
                            value={rtForm.name}
                            onChange={(e) => setRtForm({ ...rtForm, name: e.target.value })}
                            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                          />
                          <select
                            value={rtForm.roomType}
                            onChange={(e) => setRtForm({ ...rtForm, roomType: e.target.value })}
                            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                          >
                            {ROOM_TYPES.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                          <input
                            required
                            placeholder="Số phòng (VD: P.201) *"
                            value={rtForm.roomNumber}
                            onChange={(e) => setRtForm({ ...rtForm, roomNumber: e.target.value })}
                            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                          />
                          <input
                            type="number"
                            required
                            placeholder="Giá gốc Host nhận *"
                            value={rtForm.price}
                            onChange={(e) => setRtForm({ ...rtForm, price: e.target.value })}
                            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {(data?.amenities || []).map((am) => {
                            const checked = rtForm.amenityIds.includes(am._id);
                            return (
                              <button
                                type="button"
                                key={am._id}
                                onClick={() =>
                                  setRtForm({
                                    ...rtForm,
                                    amenityIds: checked
                                      ? rtForm.amenityIds.filter((id) => id !== am._id)
                                      : [...rtForm.amenityIds, am._id],
                                  })
                                }
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs ${
                                  checked
                                    ? 'border-teal-600 bg-teal-50 text-teal-700'
                                    : 'border-slate-200 bg-white text-slate-600'
                                }`}
                              >
                                <Sparkles size={12} /> {am.name}
                              </button>
                            );
                          })}
                        </div>

                        <MediaUploader
                          mediaList={rtForm.media}
                          onChange={(nextMedia) => setRtForm({ ...rtForm, media: nextMedia })}
                        />

                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setShowAddRoomTypeForm(false)}
                          >
                            Hủy
                          </Button>
                          <Button type="submit" disabled={submitting}>
                            {submitting ? 'Đang lưu...' : 'Lưu hạng phòng'}
                          </Button>
                        </div>
                      </form>
                    )}

                    {loadingRoomsAccId === acc._id ? (
                      <div className="rounded-xl bg-white p-6 text-center text-xs text-slate-400">
                        Đang tải...
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {roomTypes.map((rt) => {
                          const isAddingUnit = unitFormTargetRtId === rt._id;
                          const isEditingMedia = mediaTargetRt?._id === rt._id;

                          return (
                            <div
                              key={rt._id}
                              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                                <div className="font-bold text-slate-900">
                                  {rt.name}{' '}
                                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                                    {rt.roomType}
                                  </span>
                                </div>
                                <div className="flex gap-2">
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    className="px-3 py-1 text-xs"
                                    onClick={() => {
                                      setUnitFormTargetRtId(isAddingUnit ? null : rt._id);
                                      setPkgTarget(null);
                                      setMediaTargetRt(null);
                                    }}
                                  >
                                    <DoorOpen size={13} /> Thêm phòng
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    className="px-3 py-1 text-xs"
                                    onClick={() => {
                                      if (isEditingMedia) setMediaTargetRt(null);
                                      else {
                                        setMediaTargetRt(rt);
                                        setRtMediaDraft(rt.media || []);
                                        setUnitFormTargetRtId(null);
                                        setPkgTarget(null);
                                      }
                                    }}
                                  >
                                    <ImageIcon size={13} /> Ảnh phòng ({(rt.media || []).length})
                                  </Button>
                                </div>
                              </div>

                              {isAddingUnit && (
                                <form
                                  onSubmit={(e) => handleCreateUnit(e, acc._id)}
                                  className="grid grid-cols-1 gap-2 rounded-xl bg-teal-50/50 p-3 sm:grid-cols-4"
                                >
                                  <input
                                    required
                                    placeholder="Số phòng (VD: P.202)"
                                    value={newUnitForm.roomNumber}
                                    onChange={(e) =>
                                      setNewUnitForm({ ...newUnitForm, roomNumber: e.target.value })
                                    }
                                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                                  />
                                  <input
                                    type="number"
                                    placeholder="Tầng"
                                    value={newUnitForm.floor}
                                    onChange={(e) =>
                                      setNewUnitForm({ ...newUnitForm, floor: e.target.value })
                                    }
                                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                                  />
                                  <input
                                    type="number"
                                    required
                                    placeholder="Giá gốc Host nhận"
                                    value={newUnitForm.price}
                                    onChange={(e) =>
                                      setNewUnitForm({ ...newUnitForm, price: e.target.value })
                                    }
                                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                                  />
                                  <Button type="submit" className="text-xs">
                                    Lưu phòng
                                  </Button>
                                </form>
                              )}

                              {isEditingMedia && (
                                <form
                                  onSubmit={(e) => handleSaveMedia(e, acc._id)}
                                  className="space-y-2 rounded-xl bg-indigo-50/40 p-3"
                                >
                                  <MediaUploader
                                    mediaList={rtMediaDraft}
                                    onChange={setRtMediaDraft}
                                  />
                                  <div className="flex justify-end gap-2">
                                    <Button
                                      type="button"
                                      variant="secondary"
                                      className="text-xs"
                                      onClick={() => setMediaTargetRt(null)}
                                    >
                                      Đóng
                                    </Button>
                                    <Button type="submit" className="text-xs">
                                      Lưu ảnh phòng
                                    </Button>
                                  </div>
                                </form>
                              )}

                              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                {(rt.roomUnits || []).map((unit) => {
                                  const isAddingPkg =
                                    pkgTarget?.roomTypeId === rt._id &&
                                    pkgTarget?.unitId === unit._id;
                                  return (
                                    <div
                                      key={unit._id}
                                      className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                                    >
                                      <div className="flex items-center justify-between">
                                        <span className="text-xs font-bold text-slate-800">
                                          Phòng {unit.roomNumber}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setPkgTarget(
                                              isAddingPkg
                                                ? null
                                                : { roomTypeId: rt._id, unitId: unit._id }
                                            )
                                          }
                                          className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700"
                                        >
                                          <PackagePlus size={13} /> Thêm gói
                                        </button>
                                      </div>

                                      <div className="mt-2 space-y-1.5">
                                        {(unit.ratePackages || []).map((pkg) => {
                                          const hostPrice = Number(pkg.price || 0);
                                          const customerPrice =
                                            pkg.customerPrice ??
                                            Math.round(hostPrice * (1 + rate / 100));
                                          return (
                                            <div
                                              key={pkg._id}
                                              className="rounded-lg border border-slate-200 bg-white p-2 text-xs"
                                            >
                                              <div className="flex justify-between font-semibold">
                                                <span>{pkg.name}</span>
                                                <span className="text-emerald-700">
                                                  Nhận: {formatVND(hostPrice)}
                                                </span>
                                              </div>
                                              <div className="text-[11px] text-slate-500">
                                                Khách trả: <b>{formatVND(customerPrice)}</b> (+
                                                {pkg.effectiveProfitPercent ?? rate}%)
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>

                                      {isAddingPkg && (
                                        <form
                                          onSubmit={(e) => handleAddPackage(e, acc._id)}
                                          className="mt-2 space-y-2 rounded-lg border border-teal-200 bg-white p-2.5"
                                        >
                                          <input
                                            required
                                            placeholder="Tên gói"
                                            value={pkgForm.name}
                                            onChange={(e) =>
                                              setPkgForm({ ...pkgForm, name: e.target.value })
                                            }
                                            className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                                          />
                                          <div className="grid grid-cols-2 gap-1.5">
                                            <select
                                              value={pkgForm.bookingMode}
                                              onChange={(e) =>
                                                setPkgForm({
                                                  ...pkgForm,
                                                  bookingMode: e.target.value,
                                                })
                                              }
                                              className="rounded border border-slate-300 px-2 py-1 text-xs"
                                            >
                                              <option value="HOURLY">HOURLY</option>
                                              <option value="OVERNIGHT">OVERNIGHT</option>
                                              <option value="DAILY">DAILY</option>
                                            </select>
                                            <input
                                              type="number"
                                              required
                                              placeholder="Giá gốc"
                                              value={pkgForm.price}
                                              onChange={(e) =>
                                                setPkgForm({ ...pkgForm, price: e.target.value })
                                              }
                                              className="rounded border border-slate-300 px-2 py-1 text-xs"
                                            />
                                          </div>
                                          <Button
                                            type="submit"
                                            className="w-full justify-center py-1 text-xs"
                                          >
                                            Lưu gói
                                          </Button>
                                        </form>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}