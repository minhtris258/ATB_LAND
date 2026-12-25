import { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  X,
  Layers,
  DoorOpen,
  PackagePlus,
  CheckCircle,
  EyeOff,
  Eye,
  KeyRound,
  Percent,
  Image as ImageIcon,
  ChevronUp,
  MapPin,
  Sparkles,
  Star,
} from 'lucide-react';
import Button from '../../components/ui/Button';
import AmenityIcon from '../../components/ui/AmenityIcon';
import MediaUploader from '../../components/ui/MediaUploader';
import LocationSelector from '../../components/ui/LocationSelector';
import { useAsyncData } from '../../hooks/useAsyncData';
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

const VIEWER_STATUS_META = {
  ACTIVE: {
    label: 'Đang hiện với người xem',
    badgeClass: 'border border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  PENDING: {
    label: 'Chờ duyệt hiển thị',
    badgeClass: 'border border-amber-200 bg-amber-50 text-amber-700',
  },
  INACTIVE: {
    label: 'Đang ẩn với người xem',
    badgeClass: 'border border-slate-300 bg-slate-100 text-slate-700',
  },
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
  defaultProfitPercent: 10,
  checkInTime: '14:00',
  checkOutTime: '12:00',
  overnightCheckInTime: '19:00',
  overnightCheckOutTime: '12:00',
  checkInTypes: ['RECEPTION_24_7'],
  checkInInstruction: '',
  status: 'ACTIVE',
  isFeaturedHome: false,
  amenityIds: [],
  media: [],
};

const createEmptyUnitDraft = (index = 1) => ({
  id: `unit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  roomNumber: `P.${200 + index}`,
  floor: 2,
  packageName: 'theo ngày',
  bookingMode: 'DAILY',
  baseHours: 2,
  price: 550000,
  extraHourPrice: 50000,
  overnightStartTime: '19:00',
  overnightEndTime: '12:00',
  minDays: 1,
  includedServices: 'Wifi miễn phí, Nước suối',
});

const createEmptyRoomTypeDraft = (index = 1) => ({
  id: `rt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  name: index === 1 ? 'Deluxe Tiêu Chuẩn' : '',
  roomCode: '',
  roomType: 'DELUXE',
  area: 30,
  maxAdults: 2,
  maxChildren: 1,
  bedType: '1 Giường đôi King',
  amenityIds: [],
  media: [],
  units: [createEmptyUnitDraft(1)],
});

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
  packageName: '2 giờ đầu',
  bookingMode: 'HOURLY',
  baseHours: 2,
  price: 200000,
  extraHourPrice: 60000,
  overnightStartTime: '19:00',
  overnightEndTime: '12:00',
  minDays: 1,
  includedServices: 'Wifi miễn phí, Nước suối',
  amenityIds: [],
  media: [],
};

const INITIAL_PKG_FORM = {
  name: '',
  bookingMode: 'OVERNIGHT',
  baseHours: 2,
  price: 550000,
  extraHourPrice: 50000,
  overnightStartTime: '19:00',
  overnightEndTime: '12:00',
  minDays: 1,
  includedServices: 'Ăn sáng, Dọn phòng hằng ngày',
};

function getVideoPosterUrl(url = '') {
  const clean = String(url || '').trim();
  if (!clean) return '';
  if (clean.includes('/video/upload/')) {
    const [base, query] = clean.split('?');
    const withFrame = base.replace('/video/upload/', '/video/upload/so_1/');
    const asJpg = /\.(mp4|mov|webm|mkv|avi)$/i.test(withFrame)
      ? withFrame.replace(/\.(mp4|mov|webm|mkv|avi)$/i, '.jpg')
      : `${withFrame}.jpg`;
    return query ? `${asJpg}?${query}` : asJpg;
  }
  return '';
}

function normalizeMediaList(rawMedia = [], fallbackTitle = '') {
  if (!Array.isArray(rawMedia)) return [];
  const normalized = rawMedia
    .map((m) => {
      if (!m) return null;
      if (typeof m === 'string') {
        return {
          url: m,
          caption: fallbackTitle,
          isCover: false,
          isVisible: true,
        };
      }
      if (!m.url) return null;
      return {
        ...m,
        url: m.url,
        caption: typeof m.caption === 'string' ? m.caption : '',
        isCover: Boolean(m.isCover),
        isVisible: m.isVisible === false ? false : true,
      };
    })
    .filter(Boolean);

  if (normalized.length > 0 && !normalized.some((x) => x.isCover)) {
    normalized[0].isCover = true;
  }
  return normalized;
}

function isVideoMedia(itemOrUrl = '') {
  if (typeof itemOrUrl === 'object' && itemOrUrl !== null) {
    if (itemOrUrl.type === 'video') return true;
    return isVideoMedia(itemOrUrl.url || '');
  }
  const url = String(itemOrUrl || '');
  return /\.(mp4|mov|webm|mkv|avi)(\?|$)/i.test(url) || url.includes('/video/upload/');
}

function MediaCaptionVisibilityEditor({
  mediaList = [],
  onChange,
  label = 'Caption & chọn ảnh hiển thị',
}) {
  const items = normalizeMediaList(mediaList);

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-400">
        Tải hoặc thêm ảnh ở khung phía trên để nhập <b>caption</b> và chọn ảnh nào được hiển thị.
      </div>
    );
  }

  function updateCaption(index, captionText) {
    const next = items.map((item, idx) =>
      idx === index ? { ...item, caption: captionText } : item
    );
    onChange(next);
  }

  function toggleVisible(index) {
    const next = items.map((item, idx) => {
      if (idx !== index) return item;
      const nextVisible = item.isVisible === false ? true : false;
      return {
        ...item,
        isVisible: nextVisible,
        isCover: !nextVisible ? false : item.isCover,
      };
    });

    if (!next.some((x) => x.isCover)) {
      const firstVisibleIdx = next.findIndex((x) => x.isVisible !== false);
      if (firstVisibleIdx !== -1) next[firstVisibleIdx].isCover = true;
    }
    onChange(next);
  }

  function setCoverPhoto(index) {
    const next = items.map((item, idx) => ({
      ...item,
      isVisible: idx === index ? true : item.isVisible,
      isCover: idx === index,
    }));
    onChange(next);
  }

  function setAllVisibility(visible) {
    const next = items.map((item, idx) => ({
      ...item,
      isVisible: visible,
      isCover: visible ? item.isCover || idx === 0 : false,
    }));
    onChange(next);
  }

  const visibleCount = items.filter((x) => x.isVisible !== false).length;

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-extrabold text-slate-800">{label}</div>
          <div className="text-[11px] text-slate-500">
            Đang chọn hiển thị <b>{visibleCount}/{items.length}</b> ảnh • Nhập chú thích cho từng ảnh
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAllVisibility(true)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-teal-700 hover:bg-teal-50"
          >
            Chọn tất cả
          </button>
          <button
            type="button"
            onClick={() => setAllVisibility(false)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
          >
            Bỏ chọn tất cả
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
        {items.map((item, idx) => {
          const isShown = item.isVisible !== false;
          const isVideo = isVideoMedia(item);
          return (
            <div
              key={`${item.url}-${item._id || idx}`}
              className={`flex items-start gap-3 rounded-xl border p-2.5 transition ${isShown
                ? 'border-teal-200 bg-white shadow-2xs'
                : 'border-slate-200/80 bg-slate-100/70 opacity-70'
                }`}
            >
              {isVideo ? (
                <video
                  src={item.url}
                  muted
                  playsInline
                  preload="metadata"
                  className="h-16 w-20 shrink-0 rounded-lg border border-slate-200 bg-slate-950 object-cover"
                />
              ) : (
                <img
                  src={item.url}
                  alt={item.caption || `Media ${idx + 1}`}
                  className="h-16 w-20 shrink-0 rounded-lg border border-slate-200 object-cover"
                />
              )}

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center justify-between gap-1.5">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-slate-800">
                    <input
                      type="checkbox"
                      checked={isShown}
                      onChange={() => toggleVisible(idx)}
                      className="h-3.5 w-3.5 rounded accent-teal-700"
                    />
                    <span>Hiển thị {isVideo ? 'video' : 'ảnh'}</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => setCoverPhoto(idx)}
                    title={isVideo ? 'Đặt video làm ảnh/media bìa' : 'Đặt làm ảnh bìa'}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold transition ${item.isCover
                      ? 'bg-amber-100 text-amber-800 ring-1 ring-amber-300'
                      : 'bg-slate-100 text-slate-500 hover:bg-amber-50 hover:text-amber-700'
                      }`}
                  >
                    <Star size={10} className={item.isCover ? 'fill-current' : ''} />
                    <span>{item.isCover ? 'Ảnh bìa' : 'Đặt bìa'}</span>
                  </button>
                </div>

                <input
                  type="text"
                  value={item.caption || ''}
                  onChange={(e) => updateCaption(idx, e.target.value)}
                  placeholder="Nhập caption cho ảnh / video..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 outline-none focus:border-teal-600"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function buildComboPayload(raw) {
  const mode = String(raw.bookingMode || 'DAILY').toUpperCase();
  const baseHours = Math.max(1, Number(raw.baseHours || 2));
  return {
    name: String(raw.name || '').trim(),
    bookingMode: mode,
    baseHours: mode === 'HOURLY' ? baseHours : 2,
    minHours: mode === 'HOURLY' ? baseHours : 2,
    price: Math.max(0, Number(raw.price || 0)),
    extraHourPrice: mode === 'HOURLY' ? Math.max(0, Number(raw.extraHourPrice || 0)) : 0,
    overnightStartTime: raw.overnightStartTime || '19:00',
    overnightEndTime: raw.overnightEndTime || '12:00',
    minDays: mode === 'DAILY' ? Math.max(1, Number(raw.minDays || 1)) : 1,
    includedServices: String(raw.includedServices || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  };
}

async function deleteRoomTypeRequest(roomTypeId) {
  if (typeof api.roomTypes.remove === 'function') return api.roomTypes.remove(roomTypeId);
  if (typeof api.roomTypes.delete === 'function') return api.roomTypes.delete(roomTypeId);
  throw new Error('API xóa hạng phòng chưa được cấu hình');
}

async function updateRatePackageRequest(roomTypeId, unitId, packageId, payload) {
  if (typeof api.roomTypes.updateRatePackage === 'function') {
    return api.roomTypes.updateRatePackage(roomTypeId, unitId, packageId, payload);
  }
  if (typeof api.roomTypes.updatePackage === 'function') {
    return api.roomTypes.updatePackage(roomTypeId, unitId, packageId, payload);
  }
  throw new Error('API sửa gói giá chưa được cấu hình');
}

async function deleteRatePackageRequest(roomTypeId, unitId, packageId) {
  if (typeof api.roomTypes.removeRatePackage === 'function') {
    return api.roomTypes.removeRatePackage(roomTypeId, unitId, packageId);
  }
  if (typeof api.roomTypes.deleteRatePackage === 'function') {
    return api.roomTypes.deleteRatePackage(roomTypeId, unitId, packageId);
  }
  if (typeof api.roomTypes.removePackage === 'function') {
    return api.roomTypes.removePackage(roomTypeId, unitId, packageId);
  }
  throw new Error('API xóa gói giá chưa được cấu hình');
}

function AutoResizeTextarea({ value, onChange, minRows = 3, className = '', ...props }) {
  const textareaRef = useRef(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <textarea
      ref={textareaRef}
      rows={minRows}
      value={value}
      onChange={onChange}
      className={`resize-none overflow-hidden ${className}`}
      {...props}
    />
  );
}

export default function AccommodationsPage() {
  const formRef = useRef(null);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchText, setSearchText] = useState('');
  const [showAccForm, setShowAccForm] = useState(false);
  const [editingAccId, setEditingAccId] = useState(null);

  const [initialRoomTypes, setInitialRoomTypes] = useState([createEmptyRoomTypeDraft(1)]);

  const [expandedAccId, setExpandedAccId] = useState(null);
  const [roomTypesByAcc, setRoomTypesByAcc] = useState({});
  const [loadingRoomsAccId, setLoadingRoomsAccId] = useState(null);

  const [showAddRoomTypeForm, setShowAddRoomTypeForm] = useState(false);
  const [unitFormTargetRtId, setUnitFormTargetRtId] = useState(null);
  const [newUnitForm, setNewUnitForm] = useState({
    roomNumber: '',
    floor: 2,
    packageName: 'Theo Ngày',
    bookingMode: 'DAILY',
    baseHours: 2,
    price: 550000,
    extraHourPrice: 50000,
    overnightStartTime: '19:00',
    overnightEndTime: '12:00',
    minDays: 1,
    includedServices: 'Wifi miễn phí, Nước suối',
  });

  const [pkgTarget, setPkgTarget] = useState(null);
  const [editingPkgId, setEditingPkgId] = useState(null);
  const [pkgForm, setPkgForm] = useState(INITIAL_PKG_FORM);

  const [mediaTargetRt, setMediaTargetRt] = useState(null);
  const [rtMediaDraft, setRtMediaDraft] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState(null);

  const [accForm, setAccForm] = useState(INITIAL_ACC_FORM);
  const [rtForm, setRtForm] = useState(INITIAL_RT_FORM);

  function showToast(message, isError = false) {
    setToast({ message, isError });
    setTimeout(() => setToast(null), 3500);
  }

  const { data, loading, reload } = useAsyncData(async () => {
    const [accRes, amRes] = await Promise.all([
      api.accommodations.getAll({ category: categoryFilter, includeInactive: true }),
      api.amenities.getAll(),
    ]);
    return {
      accommodations: accRes.data || [],
      amenities: amRes.data || [],
    };
  }, [categoryFilter]);

  async function refreshRoomTypes(accId) {
    setLoadingRoomsAccId(accId);
    try {
      const res = await api.roomTypes.getByAccommodation(accId);
      const list = res.data || [];
      setRoomTypesByAcc((prev) => ({ ...prev, [accId]: list }));
      return list;
    } finally {
      setLoadingRoomsAccId(null);
    }
  }

  function resetPackagePanel() {
    setPkgTarget(null);
    setEditingPkgId(null);
    setPkgForm(INITIAL_PKG_FORM);
  }

  async function handleToggleRoomsUnderName(acc) {
    if (expandedAccId === acc._id) {
      setExpandedAccId(null);
      resetPackagePanel();
      setMediaTargetRt(null);
      setUnitFormTargetRtId(null);
      return;
    }
    setExpandedAccId(acc._id);
    resetPackagePanel();
    setMediaTargetRt(null);
    setUnitFormTargetRtId(null);
    await refreshRoomTypes(acc._id);
  }

  function openCreateAccForm() {
    setEditingAccId(null);
    setAccForm(INITIAL_ACC_FORM);
    setInitialRoomTypes([createEmptyRoomTypeDraft(1)]);
    setShowAccForm(true);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  function openEditAccForm(acc) {
    const coords = acc.location?.geo?.coordinates || [];
    const lng = Number(coords[0]);
    const lat = Number(coords[1]);

    const normalizedAmenityIds = (acc.amenityIds || [])
      .map((am) => (typeof am === 'object' ? am._id : am))
      .filter(Boolean);

    setEditingAccId(acc._id);
    setAccForm({
      title: acc.title || '',
      category: acc.category || 'HOTEL',
      description: acc.description || '',
      city: acc.location?.city || 'Thành phố Huế',
      ward: acc.location?.ward || acc.location?.district || '',
      addressDetail: acc.location?.addressDetail || '',
      latitude: Number.isFinite(lat) && lat !== 0 ? lat : 16.4637,
      longitude: Number.isFinite(lng) && lng !== 0 ? lng : 107.5905,
      starRating: Number(acc.specs?.starRating ?? 4),
      defaultProfitPercent: Number(acc.pricing?.defaultProfitPercent ?? 10),
      checkInTime: acc.pricing?.checkInTime || '14:00',
      checkOutTime: acc.pricing?.checkOutTime || '12:00',
      overnightCheckInTime: acc.pricing?.overnightCheckInTime || '19:00',
      overnightCheckOutTime: acc.pricing?.overnightCheckOutTime || '12:00',
      checkInTypes:
        Array.isArray(acc.checkInTypes) && acc.checkInTypes.length > 0
          ? acc.checkInTypes
          : ['RECEPTION_24_7'],
      checkInInstruction: acc.checkInInstruction || '',
      status: acc.status || 'ACTIVE',
      isFeaturedHome: Boolean(acc.isFeaturedHome),
      amenityIds: normalizedAmenityIds,
      media: normalizeMediaList(acc.media || [], acc.title),
    });
    setShowAccForm(true);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  function closeAccForm() {
    setShowAccForm(false);
    setEditingAccId(null);
    setAccForm(INITIAL_ACC_FORM);
    setInitialRoomTypes([createEmptyRoomTypeDraft(1)]);
  }

  function addInitialRoomType() {
    setInitialRoomTypes((prev) => [...prev, createEmptyRoomTypeDraft(prev.length + 1)]);
  }

  function removeInitialRoomType(rtIndex) {
    setInitialRoomTypes((prev) => prev.filter((_, idx) => idx !== rtIndex));
  }

  function updateInitialRoomType(rtIndex, patch) {
    setInitialRoomTypes((prev) =>
      prev.map((rt, idx) => (idx === rtIndex ? { ...rt, ...patch } : rt))
    );
  }

  function toggleInitialRtAmenity(rtIndex, amenityId) {
    setInitialRoomTypes((prev) =>
      prev.map((rt, idx) => {
        if (idx !== rtIndex) return rt;
        const exists = rt.amenityIds.includes(amenityId);
        return {
          ...rt,
          amenityIds: exists
            ? rt.amenityIds.filter((id) => id !== amenityId)
            : [...rt.amenityIds, amenityId],
        };
      })
    );
  }

  function addInitialUnit(rtIndex) {
    setInitialRoomTypes((prev) =>
      prev.map((rt, idx) => {
        if (idx !== rtIndex) return rt;
        const nextIdx = rt.units.length + 1;
        return {
          ...rt,
          units: [...rt.units, createEmptyUnitDraft(nextIdx)],
        };
      })
    );
  }

  function removeInitialUnit(rtIndex, unitIndex) {
    setInitialRoomTypes((prev) =>
      prev.map((rt, idx) => {
        if (idx !== rtIndex) return rt;
        if (rt.units.length <= 1) return rt;
        return {
          ...rt,
          units: rt.units.filter((_, uIdx) => uIdx !== unitIndex),
        };
      })
    );
  }

  function updateInitialUnit(rtIndex, unitIndex, patch) {
    setInitialRoomTypes((prev) =>
      prev.map((rt, idx) => {
        if (idx !== rtIndex) return rt;
        return {
          ...rt,
          units: rt.units.map((u, uIdx) => (uIdx === unitIndex ? { ...u, ...patch } : u)),
        };
      })
    );
  }

  function toggleAccCheckIn(typeValue) {
    setAccForm((prev) => {
      const exists = prev.checkInTypes.includes(typeValue);
      const nextTypes = exists
        ? prev.checkInTypes.filter((v) => v !== typeValue)
        : [...prev.checkInTypes, typeValue];
      return {
        ...prev,
        checkInTypes: nextTypes.length > 0 ? nextTypes : ['RECEPTION_24_7'],
      };
    });
  }

  async function handleToggleViewerVisibility(acc) {
    const nextStatus = acc.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setSubmitting(true);
    try {
      await api.accommodations.updateStatus(acc._id, nextStatus);
      showToast(
        nextStatus === 'ACTIVE'
          ? `Đã bật hiển thị "${acc.title}" cho người xem`
          : `Đã ẩn "${acc.title}" khỏi người xem (vẫn hiển thị trên Admin)`
      );
      await reload();
    } catch (err) {
      showToast(err.message || 'Không cập nhật được trạng thái hiển thị', true);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleFeaturedHome(acc) {
    const nextFeatured = !Boolean(acc.isFeaturedHome);
    setSubmitting(true);
    try {
      await api.accommodations.update(acc._id, { isFeaturedHome: nextFeatured });
      showToast(
        nextFeatured
          ? `Đã thêm "${acc.title}" vào Gợi ý trang chủ`
          : `Đã gỡ "${acc.title}" khỏi Gợi ý trang chủ`
      );
      await reload();
    } catch (err) {
      showToast(err.message || 'Không cập nhật được cờ gợi ý trang chủ', true);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitAcc(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const cleanMedia = normalizeMediaList(accForm.media, accForm.title.trim())
        .filter((m) => typeof m.url === 'string' && !m.url.startsWith('blob:'))
        .map((m) => ({
          ...(m._id ? { _id: m._id } : {}),
          url: m.url,
          publicId: m.publicId || '',
          type:
            m.type ||
            (/\.(mp4|mov|webm)(\?|$)/i.test(m.url) || m.url.includes('/video/upload/')
              ? 'video'
              : 'image'),
          caption: String(m.caption || accForm.title.trim() || '').trim(),
          isCover: Boolean(m.isCover),
          isVisible: m.isVisible !== false,
        }));

      let roomTypesPayload = [];
      let totalInitialUnits = 0;

      if (!editingAccId) {
        roomTypesPayload = initialRoomTypes
          .filter((rt) => String(rt.name || '').trim())
          .map((rt) => {
            const rtTitle = String(rt.name || '').trim();
            const cleanRtMedia = normalizeMediaList(rt.media, rtTitle)
              .filter((m) => typeof m.url === 'string' && !m.url.startsWith('blob:'))
              .map((m) => ({
                url: m.url,
                publicId: m.publicId || '',
                type:
                  m.type ||
                  (/\.(mp4|mov|webm)(\?|$)/i.test(m.url) || m.url.includes('/video/upload/')
                    ? 'video'
                    : 'image'),
                caption: String(m.caption || rtTitle).trim(),
                isCover: Boolean(m.isCover),
                isVisible: m.isVisible !== false,
              }));

            const validUnits = (rt.units || [])
              .filter((u) => String(u.roomNumber || '').trim())
              .map((u) => ({
                roomNumber: String(u.roomNumber).trim(),
                floor: Number(u.floor || 1),
                media: cleanRtMedia,
                ratePackages: [
                  {
                    ...buildComboPayload({
                      name: u.packageName || 'Theo Ngày',
                      bookingMode: u.bookingMode,
                      baseHours: u.baseHours,
                      price: u.price,
                      extraHourPrice: u.extraHourPrice,
                      overnightStartTime: u.overnightStartTime,
                      overnightEndTime: u.overnightEndTime,
                      minDays: u.minDays,
                      includedServices: u.includedServices,
                    }),
                    isDefault: true,
                  },
                ],
              }));

            totalInitialUnits += validUnits.length;

            return {
              name: rtTitle,
              roomCode: String(rt.roomCode || '').trim().toUpperCase(),
              roomType: String(rt.roomType || 'DELUXE').toUpperCase(),
              area: Number(rt.area || 28),
              maxAdults: Number(rt.maxAdults || 2),
              maxChildren: Number(rt.maxChildren || 1),
              bedType: String(rt.bedType || '1 Giường đôi King').trim(),
              amenityIds: rt.amenityIds || [],
              media: cleanRtMedia,
              roomUnits: validUnits,
            };
          })
          .filter((rt) => rt.roomUnits.length > 0);
      }

      const payload = {
        title: accForm.title.trim(),
        category: accForm.category,
        description: accForm.description.trim(),
        location: {
          city: accForm.city.trim(),
          ward: accForm.ward.trim(),
          addressDetail: accForm.addressDetail.trim(),
          geo: {
            type: 'Point',
            coordinates: [
              Number(accForm.longitude || 107.5905),
              Number(accForm.latitude || 16.4637),
            ],
          },
        },
        pricing: {
          minNightlyPrice: 0,
          defaultProfitPercent: Number(accForm.defaultProfitPercent || 0),
          checkInTime: accForm.checkInTime || '14:00',
          checkOutTime: accForm.checkOutTime || '12:00',
          overnightCheckInTime: accForm.overnightCheckInTime || '19:00',
          overnightCheckOutTime: accForm.overnightCheckOutTime || '12:00',
        },
        checkInTypes: accForm.checkInTypes,
        checkInInstruction: accForm.checkInInstruction.trim(),
        specs: {
          starRating: Number(accForm.starRating || 4),
          totalRoomsCount: Math.max(1, totalInitialUnits || Number(accForm.totalRoomsCount || 1)),
        },
        status: accForm.status,
        isFeaturedHome: Boolean(accForm.isFeaturedHome),
        amenityIds: accForm.amenityIds,
        media: cleanMedia,
        ...(!editingAccId && roomTypesPayload.length > 0 ? { roomTypes: roomTypesPayload } : {}),
      };

      if (editingAccId) {
        await api.accommodations.update(editingAccId, payload);
        showToast('Đã cập nhật thông tin cơ sở lưu trú!');
      } else {
        const createdRes = await api.accommodations.create(payload);
        const createdAccId = createdRes?.data?._id;
        showToast(
          roomTypesPayload.length > 0
            ? `Đã tạo cơ sở cùng ${roomTypesPayload.length} hạng phòng & ${totalInitialUnits} phòng!`
            : 'Đã thêm cơ sở lưu trú mới!'
        );
        if (createdAccId && roomTypesPayload.length > 0) {
          setExpandedAccId(createdAccId);
          await refreshRoomTypes(createdAccId);
        }
      }

      closeAccForm();
      reload();
    } catch (err) {
      showToast(err.message || 'Lỗi khi lưu cơ sở', true);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateRoomType(e, accId) {
    e.preventDefault();
    if (!accId) return;
    setSubmitting(true);
    try {
      const cleanRtMedia = normalizeMediaList(rtForm.media, rtForm.name.trim()).map((m) => ({
        ...(m._id ? { _id: m._id } : {}),
        url: m.url,
        caption: String(m.caption || rtForm.name.trim() || '').trim(),
        isCover: Boolean(m.isCover),
        isVisible: m.isVisible !== false,
      }));

      const pkgPayload = {
        ...buildComboPayload({
          name: rtForm.packageName,
          bookingMode: rtForm.bookingMode,
          baseHours: rtForm.baseHours,
          price: rtForm.price,
          extraHourPrice: rtForm.extraHourPrice,
          overnightStartTime: rtForm.overnightStartTime,
          overnightEndTime: rtForm.overnightEndTime,
          minDays: rtForm.minDays,
          includedServices: rtForm.includedServices,
        }),
        isDefault: true,
      };

      await api.roomTypes.create(accId, {
        name: rtForm.name.trim(),
        roomCode: rtForm.roomCode.trim().toUpperCase(),
        roomType: rtForm.roomType,
        area: Number(rtForm.area || 28),
        maxAdults: Number(rtForm.maxAdults || 2),
        maxChildren: Number(rtForm.maxChildren || 1),
        bedType: rtForm.bedType.trim(),
        amenityIds: rtForm.amenityIds,
        media: cleanRtMedia,
        roomUnits: [
          {
            roomNumber: rtForm.roomNumber.trim(),
            floor: Number(rtForm.floor || 1),
            media: cleanRtMedia,
            ratePackages: [pkgPayload],
          },
        ],
      });

      setRtForm(INITIAL_RT_FORM);
      setShowAddRoomTypeForm(false);
      await refreshRoomTypes(accId);
      reload();
      showToast('Đã thêm hạng phòng & loại hình thành công!');
    } catch (err) {
      showToast(err.message || 'Lỗi khi thêm hạng phòng', true);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteRoomType(rt, accId) {
    if (!window.confirm(`Xác nhận xóa hạng phòng "${rt.name}" cùng các phòng/loại hình bên trong?`)) {
      return;
    }
    setSubmitting(true);
    try {
      await deleteRoomTypeRequest(rt._id);
      if (unitFormTargetRtId === rt._id) setUnitFormTargetRtId(null);
      if (pkgTarget?.roomTypeId === rt._id) resetPackagePanel();
      if (mediaTargetRt?._id === rt._id) setMediaTargetRt(null);
      await refreshRoomTypes(accId);
      reload();
      showToast(`Đã xóa hạng phòng "${rt.name}"`);
    } catch (err) {
      showToast(err.message || 'Lỗi khi xóa hạng phòng', true);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateRoomUnit(e, accId) {
    e.preventDefault();
    if (!unitFormTargetRtId || !newUnitForm.roomNumber.trim()) return;
    setSubmitting(true);
    try {
      await api.roomTypes.addUnit(unitFormTargetRtId, {
        roomNumber: newUnitForm.roomNumber.trim(),
        floor: Number(newUnitForm.floor || 1),
        ratePackages: [
          {
            ...buildComboPayload({
              name: newUnitForm.packageName || 'Qua Đêm',
              bookingMode: newUnitForm.bookingMode,
              baseHours: newUnitForm.baseHours,
              price: newUnitForm.price,
              extraHourPrice: newUnitForm.extraHourPrice,
              overnightStartTime: newUnitForm.overnightStartTime,
              overnightEndTime: newUnitForm.overnightEndTime,
              minDays: newUnitForm.minDays,
              includedServices: newUnitForm.includedServices,
            }),
            isDefault: true,
          },
        ],
      });
      setUnitFormTargetRtId(null);
      setNewUnitForm({
        roomNumber: '',
        floor: 2,
        packageName: 'Qua Đêm',
        bookingMode: 'OVERNIGHT',
        baseHours: 2,
        price: 550000,
        extraHourPrice: 50000,
        overnightStartTime: '19:00',
        overnightEndTime: '12:00',
        minDays: 1,
        includedServices: 'Wifi miễn phí, Nước suối',
      });
      await refreshRoomTypes(accId);
      reload();
      showToast('Đã thêm phòng mới vào hạng phòng!');
    } catch (err) {
      showToast(err.message || 'Lỗi khi thêm phòng', true);
    } finally {
      setSubmitting(false);
    }
  }

  function openAddPackageForm(roomTypeId, unitId, presetMode = 'HOURLY') {
    setEditingPkgId(null);
    setPkgTarget({ roomTypeId, unitId });
    setPkgForm({
      ...INITIAL_PKG_FORM,
      bookingMode: presetMode,
      name:
        presetMode === 'HOURLY'
          ? '4 giờ'
          : presetMode === 'DAILY'
            ? 'Theo ngày'
            : 'Qua Đêm',
      baseHours: presetMode === 'HOURLY' ? 4 : 2,
      price: presetMode === 'HOURLY' ? 350000 : 550000,
    });
  }

  function openEditPackageForm(roomTypeId, unitId, pkg) {
    const mode = String(pkg.bookingMode || 'OVERNIGHT').toUpperCase();
    setPkgTarget({ roomTypeId, unitId });
    setEditingPkgId(pkg._id);
    setPkgForm({
      name: pkg.name || '',
      bookingMode: mode,
      baseHours: Number(pkg.baseHours || pkg.minHours || 2),
      price: Number(pkg.price ?? 0),
      extraHourPrice: Number(pkg.extraHourPrice ?? 0),
      overnightStartTime: pkg.overnightStartTime || '19:00',
      overnightEndTime: pkg.overnightEndTime || '12:00',
      minDays: Number(pkg.minDays || 1),
      includedServices: Array.isArray(pkg.includedServices) ? pkg.includedServices.join(', ') : '',
    });
  }

  async function handleSavePackage(e, accId) {
    e.preventDefault();
    if (!pkgTarget || !accId) return;
    setSubmitting(true);
    try {
      const pkgPayload = buildComboPayload(pkgForm);

      if (editingPkgId) {
        await updateRatePackageRequest(
          pkgTarget.roomTypeId,
          pkgTarget.unitId,
          editingPkgId,
          pkgPayload
        );
        showToast('Đã cập nhật loại hình!');
      } else {
        await api.roomTypes.addRatePackage(pkgTarget.roomTypeId, pkgTarget.unitId, pkgPayload);
        showToast('Đã thêm loại hình mới!');
      }

      resetPackagePanel();
      await refreshRoomTypes(accId);
      reload();
    } catch (err) {
      showToast(err.message || 'Lỗi khi lưu loại hình', true);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeletePackage(rtId, unitId, pkg, accId) {
    if (!window.confirm(`Xác nhận xóa loại hình "${pkg.name}"?`)) return;
    setSubmitting(true);
    try {
      await deleteRatePackageRequest(rtId, unitId, pkg._id);
      if (editingPkgId === pkg._id) resetPackagePanel();
      await refreshRoomTypes(accId);
      reload();
      showToast(`Đã xóa loại hình "${pkg.name}"`);
    } catch (err) {
      showToast(err.message || 'Lỗi khi xóa loại hình', true);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveRoomTypeMedia(e, accId) {
    e.preventDefault();
    if (!mediaTargetRt) return;
    setSubmitting(true);
    try {
      const cleanMedia = normalizeMediaList(rtMediaDraft, mediaTargetRt.name).map((m) => ({
        ...(m._id ? { _id: m._id } : {}),
        url: m.url,
        caption: String(m.caption || mediaTargetRt.name || '').trim(),
        isCover: Boolean(m.isCover),
        isVisible: m.isVisible !== false,
      }));

      await api.roomTypes.update(mediaTargetRt._id, {
        media: cleanMedia,
      });
      setMediaTargetRt(null);
      setRtMediaDraft([]);
      await refreshRoomTypes(accId);
      showToast('Đã cập nhật caption, trạng thái hiển thị & hình ảnh hạng phòng!');
    } catch (err) {
      showToast(err.message || 'Lỗi lưu ảnh hạng phòng', true);
    } finally {
      setSubmitting(false);
    }
  }

  const filteredAccommodations = (data?.accommodations || []).filter((item) => {
    if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
    const q = searchText.trim().toLowerCase();
    if (!q) return true;
    return (
      item.title?.toLowerCase().includes(q) ||
      item.location?.ward?.toLowerCase().includes(q) ||
      item.location?.district?.toLowerCase().includes(q) ||
      item.location?.city?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`fixed right-4 top-20 z-50 rounded-2xl border-l-4 bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-xl ${toast.isError ? 'border-rose-500' : 'border-emerald-500'
            }`}
        >
          {toast.message}
        </div>
      )}

      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
        <input
          type="text"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          placeholder="Tìm tên cơ sở, phường/xã, thành phố..."
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-teal-600 sm:w-64"
        />

        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium outline-none focus:border-teal-600 sm:w-auto sm:text-sm"
          >
            <option value="ALL">Tất cả loại hình</option>
            <option value="HOTEL">Khách sạn (HOTEL)</option>
            <option value="RESORT">Resort (RESORT)</option>
            <option value="HOMESTAY">Homestay (HOMESTAY)</option>
            <option value="VILLA">Villa (VILLA)</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium outline-none focus:border-teal-600 sm:w-auto sm:text-sm"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="ACTIVE">Đang hiện</option>
            <option value="PENDING">Chờ duyệt</option>
            <option value="INACTIVE">Đang ẩn</option>
          </select>
        </div>

        <Button
          onClick={() => (showAccForm && !editingAccId ? closeAccForm() : openCreateAccForm())}
          className="w-full justify-center sm:w-auto"
        >
          <Plus size={16} /> Thêm cơ sở
        </Button>
      </div>

      {showAccForm && (
        <form
          ref={formRef}
          onSubmit={handleSubmitAcc}
          className="space-y-5 rounded-3xl border border-teal-200 bg-white p-6 shadow-md"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                {editingAccId
                  ? 'Chỉnh sửa cơ sở lưu trú'
                  : 'Thêm cơ sở lưu trú, hạng phòng & phòng (1 bước)'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {editingAccId
                  ? 'Cập nhật thông tin cơ sở, khung qua đêm mặc định (19:00 → 12:00), caption & ảnh hiển thị.'
                  : 'Khai báo thông tin cơ sở đồng thời tạo ngay các hạng phòng, số phòng và gói giá ban đầu.'}
              </p>
            </div>
            <button
              type="button"
              onClick={closeAccForm}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Đóng biểu mẫu cơ sở"
            >
              <X size={18} />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Tên khách sạn / resort / homestay *
              </label>
              <input
                required
                placeholder="VD: Khách sạn Imperial Huế"
                value={accForm.title}
                onChange={(e) => setAccForm({ ...accForm, title: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Loại hình cơ sở *
              </label>
              <select
                value={accForm.category}
                onChange={(e) => setAccForm({ ...accForm, category: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              >
                <option value="HOTEL">HOTEL (Khách sạn)</option>
                <option value="RESORT">RESORT (Khu nghỉ dưỡng)</option>
                <option value="HOMESTAY">HOMESTAY (Homestay)</option>
                <option value="VILLA">VILLA (Villa)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Hạng sao (1–5★)
                </label>
                <input
                  type="number"
                  min="1"
                  max="5"
                  value={accForm.starRating}
                  onChange={(e) => setAccForm({ ...accForm, starRating: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  % Lợi nhuận mặc định
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={accForm.defaultProfitPercent}
                  onChange={(e) =>
                    setAccForm({ ...accForm, defaultProfitPercent: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 md:grid-cols-5">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Nhận qua đêm (mặc định 19:00)
              </label>
              <input
                type="time"
                value={accForm.overnightCheckInTime}
                onChange={(e) =>
                  setAccForm({ ...accForm, overnightCheckInTime: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Trả qua đêm (mặc định 12:00)
              </label>
              <input
                type="time"
                value={accForm.overnightCheckOutTime}
                onChange={(e) =>
                  setAccForm({ ...accForm, overnightCheckOutTime: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Giờ nhận loại hình ngày
              </label>
              <input
                type="time"
                value={accForm.checkInTime}
                onChange={(e) => setAccForm({ ...accForm, checkInTime: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Giờ trả loại hình ngày
              </label>
              <input
                type="time"
                value={accForm.checkOutTime}
                onChange={(e) => setAccForm({ ...accForm, checkOutTime: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Trạng thái hiển thị
              </label>
              <select
                value={accForm.status}
                onChange={(e) => setAccForm({ ...accForm, status: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="ACTIVE">ACTIVE (Hiển thị)</option>
                <option value="PENDING">PENDING (Chờ duyệt)</option>
                <option value="INACTIVE">INACTIVE (Ẩn)</option>
              </select>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs font-bold text-amber-950 sm:text-sm">
            <input
              type="checkbox"
              checked={Boolean(accForm.isFeaturedHome)}
              onChange={(e) => setAccForm({ ...accForm, isFeaturedHome: e.target.checked })}
              className="h-4 w-4 rounded accent-teal-700"
            />
            <span>Gợi ý ở trang chủ (Home) — hiện trong container Lưu trú được gợi ý</span>
          </label>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Mô tả tổng quan cơ sở
            </label>
            <AutoResizeTextarea
              minRows={3}
              placeholder="Giới thiệu không gian nghỉ dưỡng, vị trí gần trung tâm/biển, dịch vụ nổi bật..."
              value={accForm.description}
              onChange={(e) => setAccForm({ ...accForm, description: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm leading-relaxed"
            />
          </div>

          <LocationSelector
            city={accForm.city}
            ward={accForm.ward}
            addressDetail={accForm.addressDetail}
            latitude={accForm.latitude}
            longitude={accForm.longitude}
            onChange={(patch) => setAccForm((prev) => ({ ...prev, ...patch }))}
          />

          <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
            <span className="block text-xs font-bold text-slate-700">
              Kiểu check-in hỗ trợ (chọn nhiều)
            </span>
            <div className="flex flex-wrap gap-2">
              {CHECK_IN_OPTIONS.map((opt) => {
                const active = accForm.checkInTypes.includes(opt.value);
                return (
                  <button
                    type="button"
                    key={opt.value}
                    onClick={() => toggleAccCheckIn(opt.value)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${active
                      ? 'border-teal-600 bg-teal-50 text-teal-700'
                      : 'border-slate-200 bg-white text-slate-600'
                      }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <input
              placeholder="Hướng dẫn nhận phòng (VD: Xuất trình CCCD tại quầy lễ tân tầng 1)..."
              value={accForm.checkInInstruction}
              onChange={(e) => setAccForm({ ...accForm, checkInInstruction: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-bold text-slate-700">
              Tiện ích chung của cơ sở lưu trú
            </span>
            <div className="flex flex-wrap gap-2 pt-1">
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
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${checked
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
            onChange={(nextMedia) =>
              setAccForm((prev) => ({
                ...prev,
                media: normalizeMediaList(nextMedia, prev.title),
              }))
            }
          />

          <MediaCaptionVisibilityEditor
            mediaList={accForm.media}
            label="Caption & chọn ảnh hiển thị cho cơ sở lưu trú"
            onChange={(nextMedia) => setAccForm((prev) => ({ ...prev, media: nextMedia }))}
          />

          {!editingAccId && (
            <div className="space-y-4 rounded-2xl border-2 border-teal-200/80 bg-teal-50/35 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-200/70 pb-3">
                <div>
                  <div className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-teal-900">
                    <Layers size={16} className="text-teal-700" />
                    <span>Hạng phòng &amp; Phòng khởi tạo cùng cơ sở</span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Thiết lập luôn các hạng phòng và danh sách số phòng bên trong để lưu hoàn chỉnh trong 1 lần bấm.
                  </p>
                </div>

                <Button
                  type="button"
                  variant="secondary"
                  className="px-3 py-1.5 text-xs"
                  onClick={addInitialRoomType}
                >
                  <Plus size={14} /> Thêm hạng phòng
                </Button>
              </div>

              {initialRoomTypes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-center text-xs text-slate-500">
                  Chưa có hạng phòng khởi tạo. Bạn có thể bấm <b>+ Thêm hạng phòng</b> ở trên hoặc lưu cơ sở trước rồi thêm sau.
                </div>
              ) : (
                <div className="space-y-4">
                  {initialRoomTypes.map((rt, rtIdx) => (
                    <div
                      key={rt.id}
                      className="space-y-3.5 rounded-2xl border border-teal-200 bg-white p-4 shadow-2xs"
                    >
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                        <span className="text-xs font-extrabold uppercase tracking-wide text-teal-800">
                          Hạng phòng #{rtIdx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeInitialRoomType(rtIdx)}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 size={13} /> Xóa hạng này
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Tên hạng phòng *
                          </label>
                          <input
                            required
                            placeholder="VD: Deluxe Sông Hương"
                            value={rt.name}
                            onChange={(e) =>
                              updateInitialRoomType(rtIdx, { name: e.target.value })
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Phân loại phòng
                          </label>
                          <select
                            value={rt.roomType}
                            onChange={(e) =>
                              updateInitialRoomType(rtIdx, { roomType: e.target.value })
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                          >
                            {ROOM_TYPES.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Diện tích (m²)
                          </label>
                          <input
                            type="number"
                            min="5"
                            value={rt.area}
                            onChange={(e) =>
                              updateInitialRoomType(rtIdx, { area: e.target.value })
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Loại giường
                          </label>
                          <input
                            placeholder="VD: 1 Giường đôi King"
                            value={rt.bedType}
                            onChange={(e) =>
                              updateInitialRoomType(rtIdx, { bedType: e.target.value })
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="mb-1 block text-xs font-bold text-slate-700">
                              Người lớn
                            </label>
                            <input
                              type="number"
                              min="1"
                              value={rt.maxAdults}
                              onChange={(e) =>
                                updateInitialRoomType(rtIdx, { maxAdults: e.target.value })
                              }
                              className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-bold text-slate-700">
                              Trẻ em
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={rt.maxChildren}
                              onChange={(e) =>
                                updateInitialRoomType(rtIdx, { maxChildren: e.target.value })
                              }
                              className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-700">
                          <Sparkles size={13} className="text-teal-600" /> Tiện ích riêng hạng phòng
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {(data?.amenities || []).map((am) => {
                            const checked = rt.amenityIds.includes(am._id);
                            return (
                              <button
                                type="button"
                                key={am._id}
                                onClick={() => toggleInitialRtAmenity(rtIdx, am._id)}
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium ${checked
                                  ? 'border-teal-600 bg-teal-50 text-teal-700'
                                  : 'border-slate-200 bg-white text-slate-600'
                                  }`}
                              >
                                <AmenityIcon name={am.icon} size={13} />
                                <span>{am.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/50 p-3">
                        <span className="block text-xs font-bold text-slate-700">
                          Ảnh / Video của hạng phòng #{rtIdx + 1}
                        </span>
                        <MediaUploader
                          mediaList={rt.media}
                          onChange={(nextMedia) =>
                            updateInitialRoomType(rtIdx, {
                              media: normalizeMediaList(nextMedia, rt.name),
                            })
                          }
                        />
                        {rt.media.length > 0 && (
                          <MediaCaptionVisibilityEditor
                            mediaList={rt.media}
                            label={`Caption & hiển thị ảnh hạng ${rt.name || `#${rtIdx + 1}`}`}
                            onChange={(nextMedia) =>
                              updateInitialRoomType(rtIdx, { media: nextMedia })
                            }
                          />
                        )}
                      </div>

                      <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                            <DoorOpen size={14} className="text-teal-700" />
                            Danh sách phòng thuộc hạng này ({rt.units.length} phòng)
                          </span>
                          <button
                            type="button"
                            onClick={() => addInitialUnit(rtIdx)}
                            className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-white px-2.5 py-1 text-xs font-bold text-teal-700 hover:bg-teal-50"
                          >
                            <Plus size={13} /> Thêm phòng
                          </button>
                        </div>

                        <div className="space-y-2.5">
                          {rt.units.map((unit, uIdx) => (
                            <div
                              key={unit.id}
                              className="space-y-2 rounded-xl border border-slate-200 bg-white p-3"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold uppercase text-slate-500">
                                  Phòng #{uIdx + 1}
                                </span>
                                {rt.units.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => removeInitialUnit(rtIdx, uIdx)}
                                    className="text-[11px] font-semibold text-rose-600 hover:underline"
                                  >
                                    Xóa phòng
                                  </button>
                                )}
                              </div>

                              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
                                <div>
                                  <label className="mb-1 block text-[11px] font-bold text-slate-700">
                                    Số phòng *
                                  </label>
                                  <input
                                    required
                                    placeholder="VD: P.201"
                                    value={unit.roomNumber}
                                    onChange={(e) =>
                                      updateInitialUnit(rtIdx, uIdx, {
                                        roomNumber: e.target.value,
                                      })
                                    }
                                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
                                  />
                                </div>

                                <div>
                                  <label className="mb-1 block text-[11px] font-bold text-slate-700">
                                    Tầng
                                  </label>
                                  <input
                                    type="number"
                                    value={unit.floor}
                                    onChange={(e) =>
                                      updateInitialUnit(rtIdx, uIdx, { floor: e.target.value })
                                    }
                                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                                  />
                                </div>

                                <div>
                                  <label className="mb-1 block text-[11px] font-bold text-slate-700">
                                    Loại hình khởi tạo
                                  </label>
                                  <select
                                    value={unit.bookingMode}
                                    onChange={(e) => {
                                      const nextMode = e.target.value;
                                      updateInitialUnit(rtIdx, uIdx, {
                                        bookingMode: nextMode,
                                        packageName:
                                          nextMode === 'HOURLY'
                                            ? '2 giờ đầu'
                                            : nextMode === 'DAILY'
                                              ? 'theo ngày'
                                              : 'Qua Đêm',
                                      });
                                    }}
                                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                                  >
                                    <option value="OVERNIGHT">Qua đêm (OVERNIGHT)</option>
                                    <option value="HOURLY">Theo giờ (HOURLY)</option>
                                    <option value="DAILY">Theo ngày (DAILY)</option>
                                  </select>
                                </div>

                                <div>
                                  <label className="mb-1 block text-[11px] font-bold text-slate-700">
                                    Tên loại hình *
                                  </label>
                                  <input
                                    required
                                    value={unit.packageName}
                                    onChange={(e) =>
                                      updateInitialUnit(rtIdx, uIdx, {
                                        packageName: e.target.value,
                                      })
                                    }
                                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                                  />
                                </div>

                                <div>
                                  <label className="mb-1 block text-[11px] font-bold text-slate-700">
                                    Giá gốc (VNĐ) *
                                  </label>
                                  <input
                                    type="number"
                                    min="0"
                                    required
                                    value={unit.price}
                                    onChange={(e) =>
                                      updateInitialUnit(rtIdx, uIdx, { price: e.target.value })
                                    }
                                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-teal-800"
                                  />
                                </div>

                                <div>
                                  <label className="mb-1 block text-[11px] font-bold text-slate-700">
                                    Dịch vụ kèm theo
                                  </label>
                                  <input
                                    placeholder="Wifi, Nước suối"
                                    value={unit.includedServices}
                                    onChange={(e) =>
                                      updateInitialUnit(rtIdx, uIdx, {
                                        includedServices: e.target.value,
                                      })
                                    }
                                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                                  />
                                </div>
                              </div>

                              {unit.bookingMode === 'HOURLY' && (
                                <div className="grid grid-cols-2 gap-2 pt-1 sm:max-w-md">
                                  <div>
                                    <label className="mb-1 block text-[11px] font-bold text-amber-900">
                                      Số giờ của loại hình
                                    </label>
                                    <input
                                      type="number"
                                      min="1"
                                      value={unit.baseHours}
                                      onChange={(e) =>
                                        updateInitialUnit(rtIdx, uIdx, {
                                          baseHours: e.target.value,
                                        })
                                      }
                                      className="w-full rounded-lg border border-amber-300 bg-amber-50/40 px-2.5 py-1 text-xs"
                                    />
                                  </div>
                                  <div>
                                    <label className="mb-1 block text-[11px] font-bold text-amber-900">
                                      Phụ thu giờ thêm (VNĐ/h)
                                    </label>
                                    <input
                                      type="number"
                                      min="0"
                                      value={unit.extraHourPrice}
                                      onChange={(e) =>
                                        updateInitialUnit(rtIdx, uIdx, {
                                          extraHourPrice: e.target.value,
                                        })
                                      }
                                      className="w-full rounded-lg border border-amber-300 bg-amber-50/40 px-2.5 py-1 text-xs"
                                    />
                                  </div>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={closeAccForm}>
              Hủy
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting
                ? 'Đang lưu...'
                : editingAccId
                  ? 'Cập nhật cơ sở'
                  : 'Lưu cơ sở, hạng & phòng'}
            </Button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-400">
          Đang tải danh sách cơ sở lưu trú...
        </div>
      ) : filteredAccommodations.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-500">
          Chưa có cơ sở lưu trú nào phù hợp.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredAccommodations.map((acc) => {
            const isExpanded = expandedAccId === acc._id;
            const roomTypes = roomTypesByAcc[acc._id] || [];
            const visibleMedia = (acc.media || []).filter((m) => m.isVisible !== false);
            const coverObj =
              visibleMedia.find((m) => m.isCover) ||
              visibleMedia[0] ||
              acc.media?.find((m) => m.isCover) ||
              acc.media?.[0];
            const coverUrl =
              coverObj?.url ||
              'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80';
            const statusInfo = VIEWER_STATUS_META[acc.status] || {
              label: acc.status || 'Không rõ trạng thái',
              badgeClass: 'border border-slate-200 bg-slate-100 text-slate-700',
            };

            return (
              <div
                key={acc._id}
                className={`overflow-hidden rounded-2xl border bg-white shadow-2xs transition ${isExpanded
                  ? 'border-teal-500 ring-2 ring-teal-100'
                  : acc.status === 'INACTIVE'
                    ? 'border-slate-300 bg-slate-50/50'
                    : 'border-slate-200'
                  }`}
              >
                <div className="flex flex-col gap-4 p-4 sm:p-5 md:flex-row md:items-center md:justify-between">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                    {(() => {
                      const isCoverVideo = isVideoMedia(coverObj);
                      if (isCoverVideo && coverObj?.url) {
                        return (
                          <div className="relative h-28 w-full shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-950 sm:h-24 sm:w-36">
                            <video
                              src={`${coverObj.url}#t=1`}
                              poster={getVideoPosterUrl(coverObj.url) || undefined}
                              muted
                              playsInline
                              preload="metadata"
                              className={`h-full w-full object-cover ${acc.status === 'INACTIVE' ? 'opacity-75' : ''
                                }`}
                            />
                            <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded bg-slate-950/80 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              Video bìa
                            </span>
                          </div>
                        );
                      }

                      return (
                        <img
                          src={coverUrl}
                          alt={coverObj?.caption || acc.title}
                          className={`h-28 w-full shrink-0 rounded-xl object-cover sm:h-24 sm:w-36 ${acc.status === 'INACTIVE' ? 'opacity-75' : ''
                            }`}
                        />
                      );
                    })()}

                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-extrabold text-slate-900">{acc.title}</h3>
                        <span className="rounded-lg bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-700">
                          {acc.category} • {acc.specs?.starRating || 4}★
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusInfo.badgeClass}`}
                        >
                          {statusInfo.label}
                        </span>
                        {acc.isFeaturedHome && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                            <Star size={11} className="fill-current" /> Gợi ý Home
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={13} className="text-slate-400" />
                          {[
                            acc.location?.addressDetail,
                            acc.location?.ward || acc.location?.district,
                            acc.location?.city,
                          ]
                            .filter(Boolean)
                            .join(', ')}
                        </span>
                        <span className="font-semibold text-slate-700">
                          Qua đêm: {acc.pricing?.overnightCheckInTime || '19:00'} →{' '}
                          {acc.pricing?.overnightCheckOutTime || '12:00'} • Từ{' '}
                          <span className="text-teal-700">
                            {formatVND(acc.pricing?.minNightlyPrice)}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <Percent size={12} /> Lợi nhuận +{acc.pricing?.defaultProfitPercent ?? 10}%
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                          <Eye size={12} className="text-teal-700" />
                          Hiển thị {visibleMedia.length}/{(acc.media || []).length} ảnh
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {(acc.checkInTypes || []).map((t) => (
                          <span
                            key={t}
                            className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                          >
                            <KeyRound size={11} />
                            {CHECK_IN_LABELS[t] || t}
                          </span>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2">
                        <Button
                          variant={isExpanded ? 'primary' : 'secondary'}
                          className="px-3 py-1.5 text-xs"
                          onClick={() => handleToggleRoomsUnderName(acc)}
                        >
                          {isExpanded ? <ChevronUp size={14} /> : <Layers size={14} />}
                          {isExpanded ? 'Thu gọn Hạng & Gói' : 'Hạng & Gói'}
                        </Button>

                        <Button
                          variant="secondary"
                          className="px-3 py-1.5 text-xs"
                          disabled={submitting}
                          onClick={() => openEditAccForm(acc)}
                        >
                          <Pencil size={13} /> Sửa cơ sở
                        </Button>

                        <Button
                          variant={acc.isFeaturedHome ? 'primary' : 'secondary'}
                          className="px-3 py-1.5 text-xs"
                          disabled={submitting}
                          onClick={() => handleToggleFeaturedHome(acc)}
                        >
                          <Star size={13} className={acc.isFeaturedHome ? 'fill-current' : ''} />
                          {acc.isFeaturedHome ? 'Bỏ gợi ý Home' : 'Gợi ý Home'}
                        </Button>

                        {acc.status !== 'ACTIVE' ? (
                          <Button
                            variant="success"
                            className="px-3 py-1.5 text-xs"
                            disabled={submitting}
                            onClick={() => handleToggleViewerVisibility(acc)}
                          >
                            <CheckCircle size={14} /> Hiện với người xem
                          </Button>
                        ) : (
                          <Button
                            variant="secondary"
                            className="px-3 py-1.5 text-xs"
                            disabled={submitting}
                            onClick={() => handleToggleViewerVisibility(acc)}
                          >
                            <EyeOff size={14} /> Ẩn với người xem
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="space-y-4 border-t border-teal-100 bg-teal-50/35 p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-extrabold uppercase tracking-wide text-teal-900">
                          Hạng phòng, Phòng &amp; giá của {acc.title}
                        </h4>
                        <p className="text-xs text-slate-500">
                          Thêm/sửa/xóa loại hình giờ (2h, 4h...), loại hình qua đêm (19:00 → 12:00) &amp; loại hình theo ngày
                        </p>
                      </div>

                      <Button
                        type="button"
                        className="px-3 py-1.5 text-xs"
                        onClick={() => {
                          setShowAddRoomTypeForm((v) => !v);
                          resetPackagePanel();
                          setMediaTargetRt(null);
                          setUnitFormTargetRtId(null);
                        }}
                      >
                        <Plus size={14} /> Thêm hạng phòng
                      </Button>
                    </div>

                    {showAddRoomTypeForm && (
                      <form
                        onSubmit={(e) => handleCreateRoomType(e, acc._id)}
                        className="space-y-4 rounded-2xl border border-teal-200 bg-white p-4 shadow-xs"
                      >
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                          <div>
                            <span className="text-sm font-bold text-slate-900">
                              Tạo hạng phòng mới cho {acc.title}
                            </span>
                            <p className="text-[11px] text-slate-500">
                              Khai báo hạng phòng, số phòng đầu tiên và loại hình giá khởi tạo.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowAddRoomTypeForm(false)}
                            className="text-xs font-semibold text-slate-400 hover:text-slate-700"
                          >
                            Hủy
                          </button>
                        </div>

                        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                          <div>
                            <label className="mb-1 block text-xs font-bold text-slate-700">
                              Tên hạng phòng *
                            </label>
                            <input
                              required
                              placeholder="VD: Deluxe Sông Hương"
                              value={rtForm.name}
                              onChange={(e) => setRtForm({ ...rtForm, name: e.target.value })}
                              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-bold text-slate-700">
                              Phân loại phòng
                            </label>
                            <select
                              value={rtForm.roomType}
                              onChange={(e) => setRtForm({ ...rtForm, roomType: e.target.value })}
                              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                            >
                              {ROOM_TYPES.map((t) => (
                                <option key={t} value={t}>
                                  {t}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-bold text-slate-700">
                              Số phòng đầu tiên *
                            </label>
                            <input
                              required
                              placeholder="VD: P.201"
                              value={rtForm.roomNumber}
                              onChange={(e) => setRtForm({ ...rtForm, roomNumber: e.target.value })}
                              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-bold text-slate-700">
                              Diện tích (m²)
                            </label>
                            <input
                              type="number"
                              min="5"
                              value={rtForm.area}
                              onChange={(e) => setRtForm({ ...rtForm, area: e.target.value })}
                              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-bold text-slate-700">
                              Loại loại hình đầu tiên
                            </label>
                            <select
                              value={rtForm.bookingMode}
                              onChange={(e) => setRtForm({ ...rtForm, bookingMode: e.target.value })}
                              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                            >
                              <option value="HOURLY">Theo Giờ (HOURLY)</option>
                              <option value="OVERNIGHT">Qua Đêm (OVERNIGHT)</option>
                              <option value="DAILY">Theo Ngày (DAILY)</option>
                            </select>
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-bold text-slate-700">
                              Tên loại hình *
                            </label>
                            <input
                              required
                              placeholder="VD: 2 giờ đầu"
                              value={rtForm.packageName}
                              onChange={(e) =>
                                setRtForm({ ...rtForm, packageName: e.target.value })
                              }
                              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-bold text-slate-700">
                              Giá gốc loại hình (VNĐ) *
                            </label>
                            <input
                              type="number"
                              min="0"
                              required
                              value={rtForm.price}
                              onChange={(e) => setRtForm({ ...rtForm, price: e.target.value })}
                              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-bold text-slate-700">
                              Dịch vụ kèm theo
                            </label>
                            <input
                              placeholder="Wifi miễn phí, Nước suối"
                              value={rtForm.includedServices}
                              onChange={(e) =>
                                setRtForm({ ...rtForm, includedServices: e.target.value })
                              }
                              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                            />
                          </div>

                          {rtForm.bookingMode === 'HOURLY' && (
                            <>
                              <div>
                                <label className="mb-1 block text-xs font-bold text-slate-700">
                                  Số giờ của loại hình (VD: 2, 4)
                                </label>
                                <input
                                  type="number"
                                  min="1"
                                  value={rtForm.baseHours}
                                  onChange={(e) =>
                                    setRtForm({ ...rtForm, baseHours: e.target.value })
                                  }
                                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-xs font-bold text-slate-700">
                                  Phụ thu mỗi giờ thêm (VNĐ)
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  value={rtForm.extraHourPrice}
                                  onChange={(e) =>
                                    setRtForm({ ...rtForm, extraHourPrice: e.target.value })
                                  }
                                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                                />
                              </div>
                            </>
                          )}

                          {rtForm.bookingMode === 'OVERNIGHT' && (
                            <>
                              <div>
                                <label className="mb-1 block text-xs font-bold text-slate-700">
                                  Giờ nhận qua đêm
                                </label>
                                <input
                                  type="time"
                                  value={rtForm.overnightStartTime}
                                  onChange={(e) =>
                                    setRtForm({ ...rtForm, overnightStartTime: e.target.value })
                                  }
                                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-xs font-bold text-slate-700">
                                  Giờ trả hôm sau
                                </label>
                                <input
                                  type="time"
                                  value={rtForm.overnightEndTime}
                                  onChange={(e) =>
                                    setRtForm({ ...rtForm, overnightEndTime: e.target.value })
                                  }
                                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                                />
                              </div>
                            </>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-700">
                            <Sparkles size={13} className="text-teal-600" /> Tiện ích riêng của hạng phòng
                          </span>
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
                                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium ${checked
                                    ? 'border-teal-600 bg-teal-50 text-teal-700'
                                    : 'border-slate-200 bg-white text-slate-600'
                                    }`}
                                >
                                  <AmenityIcon name={am.icon} size={13} />
                                  <span>{am.name}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <MediaUploader
                          mediaList={rtForm.media}
                          onChange={(nextMedia) =>
                            setRtForm((prev) => ({
                              ...prev,
                              media: normalizeMediaList(nextMedia, prev.name),
                            }))
                          }
                        />

                        <MediaCaptionVisibilityEditor
                          mediaList={rtForm.media}
                          label="Caption & chọn ảnh hiển thị cho hạng phòng"
                          onChange={(nextMedia) =>
                            setRtForm((prev) => ({ ...prev, media: nextMedia }))
                          }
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
                      <div className="rounded-xl bg-white p-6 text-center text-sm text-slate-400">
                        Đang tải hạng phòng &amp; loại hình giá...
                      </div>
                    ) : roomTypes.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
                        Cơ sở này chưa có hạng phòng nào. Bấm <b>+ Thêm hạng phòng</b> để bắt đầu.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {roomTypes.map((rt) => {
                          const visibleRtMedia = (rt.media || []).filter(
                            (m) => m.isVisible !== false
                          );
                          const rtCoverObj =
                            visibleRtMedia.find((m) => m.isCover) ||
                            visibleRtMedia[0] ||
                            rt.media?.find((m) => m.isCover) ||
                            rt.media?.[0];
                          const rtCover = rtCoverObj?.url;
                          const isAddingUnitHere = unitFormTargetRtId === rt._id;
                          const isEditingMediaHere = mediaTargetRt?._id === rt._id;

                          return (
                            <div
                              key={rt._id}
                              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                                <div className="flex items-center gap-3">
                                  {rtCover ? (
                                    <img
                                      src={rtCover}
                                      alt={rtCoverObj?.caption || rt.name}
                                      className="h-12 w-16 rounded-lg border border-slate-200 object-cover"
                                    />
                                  ) : (
                                    <div className="flex h-12 w-16 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
                                      <ImageIcon size={18} />
                                    </div>
                                  )}
                                  <div>
                                    <div className="font-bold text-slate-900">
                                      {rt.name}{' '}
                                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                                        {rt.roomType}
                                      </span>
                                    </div>
                                    <div className="text-xs text-slate-500">
                                      {rt.area ? `${rt.area}m² • ` : ''}
                                      {rt.bedType || 'Giường tiêu chuẩn'} • Hiển thị{' '}
                                      {visibleRtMedia.length}/{(rt.media || []).length} ảnh phòng
                                    </div>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    className="px-3 py-1.5 text-xs"
                                    onClick={() => {
                                      setUnitFormTargetRtId(isAddingUnitHere ? null : rt._id);
                                      resetPackagePanel();
                                      setMediaTargetRt(null);
                                    }}
                                  >
                                    <DoorOpen size={14} /> Thêm phòng
                                  </Button>

                                  <Button
                                    type="button"
                                    variant="secondary"
                                    className="px-3 py-1.5 text-xs"
                                    onClick={() => {
                                      if (isEditingMediaHere) {
                                        setMediaTargetRt(null);
                                      } else {
                                        setMediaTargetRt(rt);
                                        setRtMediaDraft(
                                          normalizeMediaList(rt.media || [], rt.name)
                                        );
                                        resetPackagePanel();
                                        setUnitFormTargetRtId(null);
                                      }
                                    }}
                                  >
                                    <ImageIcon size={14} /> Hình ảnh phòng ({visibleRtMedia.length}/
                                    {(rt.media || []).length})
                                  </Button>

                                  <Button
                                    type="button"
                                    variant="danger"
                                    disabled={submitting}
                                    className="px-3 py-1.5 text-xs"
                                    onClick={() => handleDeleteRoomType(rt, acc._id)}
                                  >
                                    <Trash2 size={14} /> Xóa hạng
                                  </Button>
                                </div>
                              </div>

                              {isAddingUnitHere && (
                                <form
                                  onSubmit={(e) => handleCreateRoomUnit(e, acc._id)}
                                  className="grid grid-cols-1 gap-2.5 rounded-xl border border-teal-200 bg-teal-50/40 p-3 sm:grid-cols-6"
                                >
                                  <div>
                                    <label className="mb-1 block text-[11px] font-bold text-slate-700">
                                      Số phòng *
                                    </label>
                                    <input
                                      required
                                      placeholder="VD: P.202"
                                      value={newUnitForm.roomNumber}
                                      onChange={(e) =>
                                        setNewUnitForm({ ...newUnitForm, roomNumber: e.target.value })
                                      }
                                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                                    />
                                  </div>
                                  <div>
                                    <label className="mb-1 block text-[11px] font-bold text-slate-700">
                                      Tầng
                                    </label>
                                    <input
                                      type="number"
                                      placeholder="VD: 2"
                                      value={newUnitForm.floor}
                                      onChange={(e) =>
                                        setNewUnitForm({ ...newUnitForm, floor: e.target.value })
                                      }
                                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                                    />
                                  </div>
                                  <div>
                                    <label className="mb-1 block text-[11px] font-bold text-slate-700">
                                      Kiểu loại hình
                                    </label>
                                    <select
                                      value={newUnitForm.bookingMode}
                                      onChange={(e) =>
                                        setNewUnitForm({
                                          ...newUnitForm,
                                          bookingMode: e.target.value,
                                        })
                                      }
                                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                                    >
                                      <option value="OVERNIGHT">Qua đêm (19:00→12:00)</option>
                                      <option value="HOURLY">Theo giờ (HOURLY)</option>
                                      <option value="DAILY">Theo ngày (DAILY)</option>
                                    </select>
                                  </div>
                                  <div>
                                    <label className="mb-1 block text-[11px] font-bold text-slate-700">
                                      Giá gốc loại hình (VNĐ) *
                                    </label>
                                    <input
                                      type="number"
                                      required
                                      value={newUnitForm.price}
                                      onChange={(e) =>
                                        setNewUnitForm({ ...newUnitForm, price: e.target.value })
                                      }
                                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                                    />
                                  </div>
                                  {newUnitForm.bookingMode === 'HOURLY' && (
                                    <div>
                                      <label className="mb-1 block text-[11px] font-bold text-slate-700">
                                        Số giờ / Phụ thu/h
                                      </label>
                                      <div className="grid grid-cols-2 gap-1">
                                        <input
                                          type="number"
                                          min="1"
                                          value={newUnitForm.baseHours}
                                          onChange={(e) =>
                                            setNewUnitForm({
                                              ...newUnitForm,
                                              baseHours: e.target.value,
                                            })
                                          }
                                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                                        />
                                        <input
                                          type="number"
                                          min="0"
                                          value={newUnitForm.extraHourPrice}
                                          onChange={(e) =>
                                            setNewUnitForm({
                                              ...newUnitForm,
                                              extraHourPrice: e.target.value,
                                            })
                                          }
                                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                                        />
                                      </div>
                                    </div>
                                  )}
                                  <div className="flex items-end">
                                    <Button type="submit" disabled={submitting} className="w-full text-xs">
                                      {submitting ? 'Đang thêm...' : 'Lưu phòng'}
                                    </Button>
                                  </div>
                                </form>
                              )}

                              {isEditingMediaHere && (
                                <form
                                  onSubmit={(e) => handleSaveRoomTypeMedia(e, acc._id)}
                                  className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5"
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-indigo-900">
                                      Hình ảnh, caption &amp; hiển thị cho hạng: {rt.name}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setMediaTargetRt(null)}
                                      className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                                    >
                                      Đóng
                                    </button>
                                  </div>
                                  <MediaUploader
                                    mediaList={rtMediaDraft}
                                    onChange={(nextMedia) =>
                                      setRtMediaDraft(normalizeMediaList(nextMedia, rt.name))
                                    }
                                  />
                                  <MediaCaptionVisibilityEditor
                                    mediaList={rtMediaDraft}
                                    label="Caption & chọn ảnh hiển thị của hạng phòng"
                                    onChange={setRtMediaDraft}
                                  />
                                  <div className="flex justify-end gap-2">
                                    <Button
                                      type="button"
                                      variant="secondary"
                                      className="px-3 py-1.5 text-xs"
                                      onClick={() => setMediaTargetRt(null)}
                                    >
                                      Hủy
                                    </Button>
                                    <Button type="submit" disabled={submitting} className="text-xs">
                                      {submitting ? 'Đang lưu ảnh...' : 'Lưu hình ảnh phòng'}
                                    </Button>
                                  </div>
                                </form>
                              )}

                              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                {(rt.roomUnits || []).map((unit) => {
                                  const isPanelOpenHere =
                                    pkgTarget?.roomTypeId === rt._id &&
                                    pkgTarget?.unitId === unit._id;

                                  return (
                                    <div
                                      key={unit._id}
                                      className="rounded-xl border border-slate-200 bg-slate-50/80 p-3"
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                                        <span className="text-sm font-bold text-slate-800">
                                          Phòng {unit.roomNumber}
                                          {unit.floor ? (
                                            <span className="ml-1.5 text-xs font-normal text-slate-500">
                                              (Tầng {unit.floor})
                                            </span>
                                          ) : null}
                                        </span>
                                        <div className="flex items-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              openAddPackageForm(rt._id, unit._id, 'DAILY')
                                            }
                                            className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2 py-1 text-[11px] font-semibold text-teal-700 hover:bg-teal-100"
                                          >
                                            <PackagePlus size={12} /> Thêm Gói
                                          </button>
                                        </div>
                                      </div>

                                      <div className="mt-2 space-y-1.5">
                                        {(unit.ratePackages || []).map((pkg) => (
                                          <div
                                            key={pkg._id}
                                            className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs"
                                          >
                                            <div className="flex items-center justify-between gap-2 font-semibold">
                                              <span>
                                                {pkg.name}{' '}
                                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                                                  {pkg.bookingMode}
                                                </span>
                                              </span>
                                              <span className="text-emerald-700">
                                                {formatVND(pkg.customerPrice ?? pkg.price)}
                                              </span>
                                            </div>
                                            <div className="mt-0.5 text-[11px] text-slate-500">
                                              Gốc: {formatVND(pkg.price)} (+
                                              {pkg.effectiveProfitPercent ?? 0}%)
                                              {pkg.bookingMode === 'HOURLY' &&
                                                ` • ${pkg.baseHours || pkg.minHours || 2}h, phụ thu ${formatVND(
                                                  pkg.extraHourPrice || 0
                                                )}/h`}
                                              {pkg.bookingMode === 'OVERNIGHT' &&
                                                ` • Khung ${pkg.overnightStartTime || '19:00'} → ${pkg.overnightEndTime || '12:00'
                                                }`}
                                            </div>
                                            {pkg.includedServices?.length > 0 && (
                                              <div className="mt-0.5 text-[11px] text-slate-500">
                                                {pkg.includedServices.join(' • ')}
                                              </div>
                                            )}

                                            <div className="mt-2 flex items-center justify-end gap-2 border-t border-slate-100 pt-1.5">
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  openEditPackageForm(rt._id, unit._id, pkg)
                                                }
                                                className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold text-teal-700 hover:bg-teal-50"
                                              >
                                                <Pencil size={11} /> Sửa loại hình
                                              </button>
                                              <button
                                                type="button"
                                                disabled={submitting}
                                                onClick={() =>
                                                  handleDeletePackage(rt._id, unit._id, pkg, acc._id)
                                                }
                                                className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                                              >
                                                <Trash2 size={11} /> Xóa loại hình
                                              </button>
                                            </div>
                                          </div>
                                        ))}
                                      </div>

                                      {isPanelOpenHere && (
                                        <form
                                          onSubmit={(e) => handleSavePackage(e, acc._id)}
                                          className="mt-2.5 space-y-2.5 rounded-xl border border-teal-200 bg-white p-3"
                                        >
                                          <div className="text-[11px] font-extrabold uppercase text-teal-800">
                                            {editingPkgId ? 'Sửa loại hình giá' : 'Thêm loại hình giá mới'}
                                          </div>

                                          <div>
                                            <label className="mb-1 block text-[11px] font-bold text-slate-700">
                                              Tên loại hình *
                                            </label>
                                            <input
                                              required
                                              placeholder="VD: 4 giờ hoặc qua đêm"
                                              value={pkgForm.name}
                                              onChange={(e) =>
                                                setPkgForm({ ...pkgForm, name: e.target.value })
                                              }
                                              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                                            />
                                          </div>

                                          <div className="grid grid-cols-2 gap-2">
                                            <div>
                                              <label className="mb-1 block text-[11px] font-bold text-slate-700">
                                                Loại loại hình
                                              </label>
                                              <select
                                                value={pkgForm.bookingMode}
                                                onChange={(e) =>
                                                  setPkgForm({
                                                    ...pkgForm,
                                                    bookingMode: e.target.value,
                                                  })
                                                }
                                                className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                                              >
                                                <option value="HOURLY">HOURLY (Theo giờ)</option>
                                                <option value="OVERNIGHT">OVERNIGHT (Qua đêm)</option>
                                                <option value="DAILY">DAILY (Theo ngày)</option>
                                              </select>
                                            </div>

                                            <div>
                                              <label className="mb-1 block text-[11px] font-bold text-slate-700">
                                                Giá gốc (VNĐ) *
                                              </label>
                                              <input
                                                type="number"
                                                min="0"
                                                required
                                                value={pkgForm.price}
                                                onChange={(e) =>
                                                  setPkgForm({ ...pkgForm, price: e.target.value })
                                                }
                                                className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                                              />
                                            </div>
                                          </div>

                                          {pkgForm.bookingMode === 'HOURLY' && (
                                            <div className="grid grid-cols-2 gap-2 rounded-lg border border-amber-200 bg-amber-50/60 p-2">
                                              <div>
                                                <label className="mb-1 block text-[11px] font-bold text-amber-900">
                                                  Số giờ loại hình (VD: 2, 4)
                                                </label>
                                                <input
                                                  type="number"
                                                  min="1"
                                                  value={pkgForm.baseHours}
                                                  onChange={(e) =>
                                                    setPkgForm({
                                                      ...pkgForm,
                                                      baseHours: e.target.value,
                                                    })
                                                  }
                                                  className="w-full rounded-lg border border-amber-300 bg-white px-2 py-1 text-xs"
                                                />
                                              </div>
                                              <div>
                                                <label className="mb-1 block text-[11px] font-bold text-amber-900">
                                                  Phụ thu giờ thêm (VNĐ/h)
                                                </label>
                                                <input
                                                  type="number"
                                                  min="0"
                                                  value={pkgForm.extraHourPrice}
                                                  onChange={(e) =>
                                                    setPkgForm({
                                                      ...pkgForm,
                                                      extraHourPrice: e.target.value,
                                                    })
                                                  }
                                                  className="w-full rounded-lg border border-amber-300 bg-white px-2 py-1 text-xs"
                                                />
                                              </div>
                                            </div>
                                          )}

                                          {pkgForm.bookingMode === 'OVERNIGHT' && (
                                            <div className="grid grid-cols-2 gap-2 rounded-lg border border-indigo-200 bg-indigo-50/50 p-2">
                                              <div>
                                                <label className="mb-1 block text-[11px] font-bold text-indigo-900">
                                                  Giờ nhận (mặc định 19:00)
                                                </label>
                                                <input
                                                  type="time"
                                                  value={pkgForm.overnightStartTime}
                                                  onChange={(e) =>
                                                    setPkgForm({
                                                      ...pkgForm,
                                                      overnightStartTime: e.target.value,
                                                    })
                                                  }
                                                  className="w-full rounded-lg border border-indigo-300 bg-white px-2 py-1 text-xs"
                                                />
                                              </div>
                                              <div>
                                                <label className="mb-1 block text-[11px] font-bold text-indigo-900">
                                                  Giờ trả hôm sau (12:00)
                                                </label>
                                                <input
                                                  type="time"
                                                  value={pkgForm.overnightEndTime}
                                                  onChange={(e) =>
                                                    setPkgForm({
                                                      ...pkgForm,
                                                      overnightEndTime: e.target.value,
                                                    })
                                                  }
                                                  className="w-full rounded-lg border border-indigo-300 bg-white px-2 py-1 text-xs"
                                                />
                                              </div>
                                            </div>
                                          )}

                                          <div>
                                            <label className="mb-1 block text-[11px] font-bold text-slate-700">
                                              Dịch vụ kèm theo
                                            </label>
                                            <input
                                              placeholder="VD: Ăn sáng, Dọn phòng hằng ngày"
                                              value={pkgForm.includedServices}
                                              onChange={(e) =>
                                                setPkgForm({
                                                  ...pkgForm,
                                                  includedServices: e.target.value,
                                                })
                                              }
                                              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                                            />
                                          </div>

                                          <div className="flex justify-end gap-1.5">
                                            <button
                                              type="button"
                                              onClick={resetPackagePanel}
                                              className="rounded-lg px-2.5 py-1 text-xs text-slate-500 hover:bg-slate-100"
                                            >
                                              Hủy
                                            </button>
                                            <Button
                                              type="submit"
                                              variant="success"
                                              disabled={submitting}
                                              className="px-3 py-1 text-xs"
                                            >
                                              {editingPkgId ? 'Cập nhật loại hình' : 'Lưu loại hình'}
                                            </Button>
                                          </div>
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