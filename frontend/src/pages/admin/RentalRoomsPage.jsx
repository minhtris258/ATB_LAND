import { useRef, useState } from 'react';
import {
  Plus,
  Pencil,
  X,
  Star,
  Eye,
  CheckCircle,
  XCircle,
  MapPin,
  User,
  Home,
  EyeOff,
  Users,
} from 'lucide-react';
import Button from '../../components/ui/Button';
import DataTable from '../../components/ui/DataTable';
import AmenityIcon from '../../components/ui/AmenityIcon';
import MediaUploader from '../../components/ui/MediaUploader';
import LocationSelector from '../../components/ui/LocationSelector';
import { useAsyncData } from '../../hooks/useAsyncData';
import { api } from '../../api';
import { formatVND } from '../../lib/utils';

const RENTAL_CATEGORIES = [
  { value: 'BOARDING_ROOM', label: 'Phòng trọ' },
  { value: 'STUDIO', label: 'Căn hộ Studio' },
  { value: 'MINI_APARTMENT', label: 'Căn hộ mini' },
  { value: 'WHOLE_HOUSE', label: 'Nhà nguyên căn' },
  { value: 'SLEEPBOX', label: 'Sleepbox' },
];

const CATEGORY_LABEL_MAP = Object.fromEntries(
  RENTAL_CATEGORIES.map((c) => [c.value, c.label])
);

const STATUS_META = {
  PENDING: {
    label: 'Chờ duyệt',
    dot: 'bg-amber-500',
    cls: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200',
  },
  ACTIVE: {
    label: 'Đang hiện',
    dot: 'bg-emerald-500',
    cls: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200',
  },
  OCCUPIED: {
    label: 'Hết phòng',
    dot: 'bg-sky-500',
    cls: 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200',
  },
  INACTIVE: {
    label: 'Đã ẩn',
    dot: 'bg-slate-400',
    cls: 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200',
  },
  REJECTED: {
    label: 'Từ chối',
    dot: 'bg-rose-500',
    cls: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200',
  },
};

const INITIAL_FORM = {
  title: '',
  category: 'STUDIO',
  description: '',
  city: 'Thành phố Huế',
  ward: 'Phường Thuận Hóa',
  addressDetail: '',
  latitude: 16.4637,
  longitude: 107.5905,
  monthlyRent: 3000000,
  electricityPrice: 3500,
  waterPrice: 25000,
  area: 25,
  maxOccupants: 2,
  totalRooms: 1,
  availableRooms: 1,
  status: 'ACTIVE',
  isFeaturedHome: false,
  amenityIds: [],
  media: [],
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

                  {!isVideo && (
                    <button
                      type="button"
                      onClick={() => setCoverPhoto(idx)}
                      title={isVideo ? 'Đặt video làm bìa' : 'Đặt làm ảnh bìa'}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold transition ${item.isCover
                        ? 'bg-amber-100 text-amber-800 ring-1 ring-amber-300'
                        : 'bg-slate-100 text-slate-500 hover:bg-amber-50 hover:text-amber-700'
                        }`}
                    >
                      <Star size={10} className={item.isCover ? 'fill-current' : ''} />
                      <span>{item.isCover ? 'Ảnh bìa' : 'Đặt bìa'}</span>
                    </button>
                  )}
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

export default function RentalRoomsPage() {
  const formRef = useRef(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState(null);

  function notify(message, isError = false) {
    setToast({ message, isError });
    setTimeout(() => setToast(null), 3500);
  }

  async function fetchAllRentalRoomsForAdmin() {
    if (typeof api.rentalRooms.getMine === 'function') {
      return api.rentalRooms.getMine();
    }
    return api.rentalRooms.getAll({ includeInactive: true });
  }

  const { data, loading, reload } = useAsyncData(async () => {
    const [rentalRes, amRes] = await Promise.all([
      fetchAllRentalRoomsForAdmin(),
      api.amenities.getAll({ target: 'RENTAL_ROOM' }),
    ]);
    return {
      rooms: rentalRes.data || [],
      amenities: amRes.data || [],
    };
  }, []);

  const allRooms = data?.rooms || [];

  const counts = {
    ALL: allRooms.length,
    PENDING: allRooms.filter((r) => String(r.status || '').toUpperCase() === 'PENDING').length,
    ACTIVE: allRooms.filter((r) => String(r.status || '').toUpperCase() === 'ACTIVE').length,
    INACTIVE: allRooms.filter((r) => String(r.status || '').toUpperCase() === 'INACTIVE').length,
  };

  const filteredRooms = allRooms.filter((room) => {
    if (statusFilter === 'ALL') return true;
    return String(room.status || '').toUpperCase() === statusFilter;
  });

  function openCreateForm() {
    setEditingId(null);
    setForm(INITIAL_FORM);
    setShowForm(true);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  function openEditForm(row) {
    const coords = row.location?.geo?.coordinates || [];
    const lng = Number(coords[0]);
    const lat = Number(coords[1]);

    const normalizedAmenityIds = (row.amenityIds || [])
      .map((am) => (typeof am === 'object' ? am._id : am))
      .filter(Boolean);

    const avail = Number(row.specs?.availableRooms ?? 1);
    const total = Number(row.specs?.totalRooms ?? Math.max(avail, 1));

    setEditingId(row._id);
    setForm({
      title: row.title || '',
      category: row.category || 'STUDIO',
      description: row.description || '',
      city: row.location?.city || 'Thành phố Huế',
      ward: row.location?.ward || row.location?.district || '',
      addressDetail: row.location?.addressDetail || '',
      latitude: Number.isFinite(lat) && lat !== 0 ? lat : 16.4637,
      longitude: Number.isFinite(lng) && lng !== 0 ? lng : 107.5905,
      monthlyRent: Number(row.pricing?.monthlyRent ?? 3000000),
      electricityPrice: Number(row.pricing?.electricityPrice ?? 3500),
      waterPrice: Number(row.pricing?.waterPrice ?? 25000),
      area: Number(row.specs?.area ?? 25),
      maxOccupants: Math.max(1, Number(row.specs?.maxOccupants ?? 2)),
      totalRooms: total,
      availableRooms: avail,
      status: row.status || 'ACTIVE',
      isFeaturedHome: Boolean(row.isFeaturedHome),
      amenityIds: normalizedAmenityIds,
      media: normalizeMediaList(row.media || [], row.title),
    });
    setShowForm(true);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(INITIAL_FORM);
  }

  async function handleChangeRoomStatus(row, nextStatus, successMsg) {
    setSubmitting(true);
    try {
      await api.rentalRooms.update(row._id, { status: nextStatus });
      notify(successMsg);
      reload();
    } catch (err) {
      notify(err.message || 'Không thể cập nhật trạng thái phòng trọ', true);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleFeaturedHome(row) {
    const nextFeatured = !Boolean(row.isFeaturedHome);
    setSubmitting(true);
    try {
      await api.rentalRooms.update(row._id, { isFeaturedHome: nextFeatured });
      notify(
        nextFeatured
          ? `Đã thêm "${row.title}" vào Gợi ý trang chủ`
          : `Đã gỡ "${row.title}" khỏi Gợi ý trang chủ`
      );
      reload();
    } catch (err) {
      notify(err.message || 'Không thể cập nhật cờ gợi ý trang chủ', true);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const totalRooms = Math.max(1, Number(form.totalRooms || 1));
      const availableRooms = Math.min(totalRooms, Math.max(0, Number(form.availableRooms ?? 0)));
      const maxOccupants = Math.max(1, Number(form.maxOccupants || 2));

      const cleanMedia = normalizeMediaList(form.media, form.title.trim())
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
          caption: String(m.caption || form.title.trim() || '').trim(),
          isCover: Boolean(m.isCover),
          isVisible: m.isVisible !== false,
        }));

      const payload = {
        title: form.title.trim(),
        category: form.category,
        description: form.description.trim(),
        location: {
          city: form.city.trim(),
          ward: form.ward.trim(),
          addressDetail: form.addressDetail.trim(),
          geo: {
            type: 'Point',
            coordinates: [
              Number(form.longitude || 107.5905),
              Number(form.latitude || 16.4637),
            ],
          },
        },
        pricing: {
          monthlyRent: Number(form.monthlyRent),
          electricityPrice: Number(form.electricityPrice),
          waterPrice: Number(form.waterPrice),
        },
        specs: {
          area: Number(form.area),
          maxOccupants,
          totalRooms,
          availableRooms,
        },
        status: form.status,
        isFeaturedHome: Boolean(form.isFeaturedHome),
        amenityIds: form.amenityIds,
        media: cleanMedia,
      };

      if (editingId) {
        await api.rentalRooms.update(editingId, payload);
        notify('Đã cập nhật bài đăng phòng trọ!');
      } else {
        await api.rentalRooms.create(payload);
        notify('Đã đăng phòng trọ mới!');
      }

      closeForm();
      reload();
    } catch (err) {
      notify(err.message || 'Lỗi lưu thông tin phòng trọ', true);
    } finally {
      setSubmitting(false);
    }
  }

  const columns = [
    {
      header: 'Phòng trọ / Căn hộ',
      render: (row) => {
        const mediaArr = Array.isArray(row.media) ? row.media : [];
        const visibleMedia = mediaArr.filter((m) => m.isVisible !== false);
        const coverObj =
          visibleMedia.find((m) => m.isCover) ||
          visibleMedia[0] ||
          mediaArr.find((m) => m.isCover) ||
          mediaArr[0];
        const isCoverVideo = isVideoMedia(coverObj);
        const hostName = typeof row.hostId === 'object' ? row.hostId?.fullName : '';
        const hostPhone = typeof row.hostId === 'object' ? row.hostId?.phone : '';
        const catLabel = CATEGORY_LABEL_MAP[row.category] || row.category;

        return (
          <div className="flex min-w-[270px] max-w-[360px] items-start gap-3">
            {coverObj?.url && (
              <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-950">
                {isCoverVideo ? (
                  <video
                    src={`${coverObj.url}#t=1`}
                    poster={getVideoPosterUrl(coverObj.url) || undefined}
                    muted
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <img
                    src={coverObj.url}
                    alt={coverObj.caption || row.title}
                    className="h-full w-full object-cover"
                  />
                )}
                {isCoverVideo && (
                  <span className="pointer-events-none absolute bottom-1 left-1 rounded bg-slate-950/80 px-1 py-0.5 text-[9px] font-bold text-white">
                    Video bìa
                  </span>
                )}
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="line-clamp-2 font-bold leading-snug text-slate-900">
                {row.title}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                  <Home size={11} className="text-slate-500" />
                  {catLabel}
                </span>
                {row.isFeaturedHome && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 font-bold text-amber-800 ring-1 ring-inset ring-amber-200">
                    <Star size={10} className="fill-current" />
                    Gợi ý Home
                  </span>
                )}
                {mediaArr.length > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-0.5 font-semibold text-teal-700">
                    <Eye size={11} />
                    {visibleMedia.length}/{mediaArr.length} media
                  </span>
                )}
              </div>
              {(hostName || hostPhone) && (
                <div className="flex items-center gap-1 text-xs text-slate-500">
                  <User size={12} className="shrink-0 text-slate-400" />
                  <span className="truncate">
                    {hostName}
                    {hostPhone ? ` • ${hostPhone}` : ''}
                  </span>
                </div>
              )}
            </div>
          </div>
        );
      },
    },
    {
      header: 'Địa chỉ',
      render: (row) => {
        const street = row.location?.addressDetail;
        const area = [row.location?.ward || row.location?.district, row.location?.city]
          .filter(Boolean)
          .join(', ');
        return (
          <div className="min-w-[180px] max-w-[240px] space-y-0.5 text-xs">
            {street && (
              <div className="flex items-start gap-1 font-medium text-slate-800">
                <MapPin size={12} className="mt-0.5 shrink-0 text-teal-600" />
                <span className="line-clamp-1">{street}</span>
              </div>
            )}
            {area && <div className="pl-4 text-slate-500">{area}</div>}
          </div>
        );
      },
    },
    {
      header: 'Giá thuê & Điện nước',
      render: (row) => (
        <div className="whitespace-nowrap text-xs">
          <div className="text-sm font-bold text-teal-700">
            {formatVND(row.pricing?.monthlyRent)}
            <span className="text-[11px] font-normal text-slate-500">/tháng</span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            Điện: <b className="font-medium text-slate-700">{formatVND(row.pricing?.electricityPrice ?? 0)}</b> • Nước:{' '}
            <b className="font-medium text-slate-700">{formatVND(row.pricing?.waterPrice ?? 0)}</b>
          </div>
        </div>
      ),
    },
    {
      header: 'Số phòng & Khách',
      render: (row) => {
        const avail = Number(row.specs?.availableRooms ?? 0);
        const total = row.specs?.totalRooms;
        const maxGuests = Number(row.specs?.maxOccupants ?? 2);
        return (
          <div className="space-y-1 whitespace-nowrap">
            <span
              className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-semibold ${avail > 0
                ? 'bg-teal-50/80 text-teal-800 ring-1 ring-inset ring-teal-200/70'
                : 'bg-slate-100 text-slate-600'
                }`}
            >
              Trống {avail}
              {total ? ` / ${total}` : ''} phòng
            </span>
            <div className="flex items-center gap-1 text-[11px] font-medium text-slate-600">
              <Users size={11} className="text-teal-700" />
              <span>Tối đa {maxGuests} khách</span>
            </div>
          </div>
        );
      },
    },
    {
      header: 'Trạng thái',
      render: (row) => {
        const st = String(row.status || 'ACTIVE').toUpperCase();
        const info = STATUS_META[st] || {
          label: st,
          dot: 'bg-slate-400',
          cls: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200',
        };
        return (
          <span
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${info.cls}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${info.dot}`} />
            {info.label}
          </span>
        );
      },
    },
    {
      header: 'Thao tác',
      render: (row) => {
        const currentStatus = String(row.status || '').toUpperCase();
        return (
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            {currentStatus !== 'ACTIVE' && (
              <Button
                variant="success"
                disabled={submitting}
                className="px-2.5 py-1.5 text-xs whitespace-nowrap"
                onClick={() =>
                  handleChangeRoomStatus(
                    row,
                    'ACTIVE',
                    `Đã duyệt và hiển thị phòng trọ "${row.title}"!`
                  )
                }
              >
                <CheckCircle size={13} /> Duyệt
              </Button>
            )}
            {currentStatus === 'PENDING' && (
              <Button
                variant="secondary"
                disabled={submitting}
                className="border-rose-200 px-2.5 py-1.5 text-xs text-rose-700 hover:bg-rose-50 whitespace-nowrap"
                onClick={() =>
                  handleChangeRoomStatus(
                    row,
                    'INACTIVE',
                    `Đã từ chối / ẩn tin "${row.title}"`
                  )
                }
              >
                <XCircle size={13} /> Từ chối
              </Button>
            )}
            <Button
              variant={row.isFeaturedHome ? 'primary' : 'secondary'}
              disabled={submitting}
              className="px-2.5 py-1.5 text-xs whitespace-nowrap"
              onClick={() => handleToggleFeaturedHome(row)}
            >
              <Star size={13} className={row.isFeaturedHome ? 'fill-current' : ''} />
              {row.isFeaturedHome ? 'Bỏ gợi ý' : 'Gợi ý Home'}
            </Button>
            <Button
              variant="secondary"
              className="px-2.5 py-1.5 text-xs whitespace-nowrap"
              onClick={() => openEditForm(row)}
            >
              <Pencil size={13} /> Sửa
            </Button>
            <Button
              variant="secondary"
              disabled={submitting}
              className="px-2.5 py-1.5 text-xs whitespace-nowrap"
              onClick={() =>
                handleChangeRoomStatus(
                  row,
                  currentStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
                  currentStatus === 'ACTIVE' ? 'Đã ẩn tin phòng trọ' : 'Đã kích hoạt lại tin'
                )
              }
            >
              {currentStatus === 'ACTIVE' ? (
                <>
                  <EyeOff size={13} /> Ẩn tin
                </>
              ) : (
                <>
                  <Eye size={13} /> Kích hoạt
                </>
              )}
            </Button>
          </div>
        );
      },
    },
  ];

  const filterTabs = [
    { key: 'ALL', label: 'Tất cả', count: counts.ALL },
    { key: 'PENDING', label: 'Chờ duyệt', count: counts.PENDING, highlight: counts.PENDING > 0 },
    { key: 'ACTIVE', label: 'Đang hiện', count: counts.ACTIVE },
    { key: 'INACTIVE', label: 'Đã ẩn', count: counts.INACTIVE },
  ];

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

      <div className="flex flex-col gap-3 border-b border-slate-200 pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {filterTabs.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${active
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'bg-white text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-50'
                  }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${active
                    ? 'bg-white/20 text-white'
                    : tab.highlight
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-slate-100 text-slate-600'
                    }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex justify-end sm:shrink-0">
          <Button
            onClick={() => (showForm && !editingId ? closeForm() : openCreateForm())}
            className="w-full justify-center sm:w-auto"
          >
            <Plus size={16} /> Đăng phòng trọ
          </Button>
        </div>
      </div>

      {showForm && (
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="space-y-5 rounded-2xl border border-teal-200 bg-white p-5 shadow-xs"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-800">
                {editingId ? 'Chỉnh sửa bài đăng phòng trọ / căn hộ' : 'Đăng phòng trọ / căn hộ mới'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Điền đầy đủ thông tin cơ bản, mức giá minh bạch, số khách tối đa, caption &amp; chọn ảnh hiển thị và tình trạng số phòng.
              </p>
            </div>
            <button
              type="button"
              onClick={closeForm}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Đóng biểu mẫu"
            >
              <X size={18} />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Tiêu đề bài đăng *
              </label>
              <input
                required
                placeholder="VD: Căn hộ Studio full nội thất ban công thoáng gần Đại học Huế"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Nên nêu rõ loại phòng, điểm nổi bật (gác lửng, ban công, full nội thất) và khu vực lân cận.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Loại hình chỗ ở *
              </label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              >
                {RENTAL_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label} ({c.value})
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-slate-500">
                Chọn đúng mô hình để hiển thị đúng bộ lọc cho khách thuê.
              </p>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs font-bold text-amber-950 sm:text-sm">
            <input
              type="checkbox"
              checked={Boolean(form.isFeaturedHome)}
              onChange={(e) => setForm({ ...form, isFeaturedHome: e.target.checked })}
              className="h-4 w-4 rounded accent-teal-700"
            />
            <span>Gợi ý ở trang chủ (Home) — hiện trong container Phòng trọ được gợi ý</span>
          </label>

          <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Chi phí thuê &amp; Sinh hoạt hàng tháng
              </h3>
              <p className="text-[11px] text-slate-500">
                Công khai rõ ràng giá thuê và đơn giá điện, nước giúp tăng tỷ lệ khách đặt lịch xem phòng.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 pt-1 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Giá thuê phòng (VNĐ / tháng) *
                </label>
                <input
                  type="number"
                  min="0"
                  step="50000"
                  required
                  placeholder="VD: 3000000"
                  value={form.monthlyRent}
                  onChange={(e) => setForm({ ...form, monthlyRent: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Hiển thị: <b className="text-teal-700">{formatVND(form.monthlyRent || 0)}/tháng</b>
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Giá điện (VNĐ / kWh)
                </label>
                <input
                  type="number"
                  min="0"
                  step="100"
                  placeholder="VD: 3500"
                  value={form.electricityPrice}
                  onChange={(e) => setForm({ ...form, electricityPrice: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Nhập <b>0</b> nếu tính theo giá nhà nước hoặc đã bao gồm trong tiền phòng.
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Giá nước (VNĐ / m³ hoặc người)
                </label>
                <input
                  type="number"
                  min="0"
                  step="1000"
                  placeholder="VD: 25000"
                  value={form.waterPrice}
                  onChange={(e) => setForm({ ...form, waterPrice: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  VD: 25.000đ/m³ hoặc 80.000đ/người/tháng (nhập <b>0</b> nếu miễn phí).
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Quy mô &amp; Tình trạng phòng trống
              </h3>
              <p className="text-[11px] text-slate-500">
                Cập nhật diện tích, số khách tối đa, tổng số phòng hiện có và số phòng đang trống sẵn sàng bàn giao ngay.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Diện tích sử dụng (m²) *
                </label>
                <input
                  type="number"
                  min="5"
                  required
                  placeholder="VD: 25"
                  value={form.area}
                  onChange={(e) => setForm({ ...form, area: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Diện tích thông thủy của 1 phòng/căn hộ tiêu chuẩn.
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-teal-900">
                  Số khách tối đa *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  placeholder="VD: 2"
                  value={form.maxOccupants}
                  onChange={(e) => setForm({ ...form, maxOccupants: e.target.value })}
                  className="w-full rounded-xl border border-teal-300 bg-white px-3.5 py-2 text-sm font-bold text-teal-800"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Dùng cho bộ lọc tìm kiếm theo số người.
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Tổng số phòng của khu *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  placeholder="VD: 10"
                  value={form.totalRooms}
                  onChange={(e) => {
                    const nextTotal = Math.max(1, Number(e.target.value || 1));
                    setForm((prev) => ({
                      ...prev,
                      totalRooms: nextTotal,
                      availableRooms: Math.min(Number(prev.availableRooms || 0), nextTotal),
                    }));
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Tổng số phòng cùng loại hình trong dãy trọ / tòa nhà này.
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Số phòng đang trống *
                </label>
                <input
                  type="number"
                  min="0"
                  max={form.totalRooms || 999}
                  required
                  placeholder="VD: 2"
                  value={form.availableRooms}
                  onChange={(e) => setForm({ ...form, availableRooms: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-teal-700"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Nếu hết phòng trống hãy nhập <b>0</b> để khách biết tình trạng hiện tại.
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Trạng thái hiển thị
                </label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
                >
                  <option value="ACTIVE">ACTIVE (Hiển thị công khai)</option>
                  <option value="PENDING">PENDING (Chờ duyệt)</option>
                  <option value="INACTIVE">INACTIVE (Tạm ẩn tin)</option>
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  Chọn <b>ACTIVE</b> để khách tìm kiếm và đặt lịch xem được ngay.
                </p>
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Mô tả chi tiết phòng trọ &amp; nội quy
            </label>
            <textarea
              rows={2}
              placeholder="Mô tả nội thất sẵn có (giường, tủ, máy lạnh, máy giặt), giờ giấc tự do, chỗ để xe, hợp đồng cọc..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <LocationSelector
            city={form.city}
            ward={form.ward}
            addressDetail={form.addressDetail}
            latitude={form.latitude}
            longitude={form.longitude}
            onChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
          />

          <div className="space-y-1.5">
            <span className="block text-xs font-bold text-slate-700">
              Chọn tiện ích phòng trọ có sẵn
            </span>
            <div className="flex flex-wrap gap-2">
              {(data?.amenities || []).map((am) => {
                const checked = form.amenityIds.includes(am._id);
                return (
                  <button
                    type="button"
                    key={am._id}
                    onClick={() =>
                      setForm({
                        ...form,
                        amenityIds: checked
                          ? form.amenityIds.filter((id) => id !== am._id)
                          : [...form.amenityIds, am._id],
                      })
                    }
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${checked
                      ? 'border-teal-600 bg-teal-50 text-teal-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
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
            mediaList={form.media}
            onChange={(nextMedia) =>
              setForm((prev) => ({
                ...prev,
                media: normalizeMediaList(nextMedia, prev.title),
              }))
            }
          />

          <MediaCaptionVisibilityEditor
            mediaList={form.media}
            label="Caption & chọn ảnh hiển thị cho phòng trọ"
            onChange={(nextMedia) => setForm((prev) => ({ ...prev, media: nextMedia }))}
          />

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={closeForm}>
              Hủy
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting
                ? 'Đang lưu...'
                : editingId
                  ? 'Cập nhật bài đăng'
                  : 'Lưu phòng trọ'}
            </Button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-400">
          Đang tải danh sách phòng trọ...
        </div>
      ) : (
        <DataTable columns={columns} data={filteredRooms} />
      )}
    </div>
  );
}
