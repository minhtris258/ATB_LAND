import { useState } from 'react';
import { Plus } from 'lucide-react';
import Button from '../../components/ui/Button';
import DataTable from '../../components/ui/DataTable';
import AmenityIcon from '../../components/ui/AmenityIcon';
import MediaUploader from '../../components/ui/MediaUploader';
import LocationSelector from '../../components/ui/LocationSelector';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../api';
import { formatVND } from '../../lib/utils';

const RENTAL_CATEGORIES = [
  { value: 'BOARDING_ROOM', label: 'Phòng trọ' },
  { value: 'STUDIO', label: 'Căn hộ Studio' },
  { value: 'MINI_APARTMENT', label: 'Căn hộ mini' },
  { value: 'WHOLE_HOUSE', label: 'Nhà nguyên căn' },
  { value: 'SLEEPBOX', label: 'Sleepbox' },
];

const INITIAL_FORM = {
  title: '',
  category: 'STUDIO',
  city: 'Thành phố Huế',
  ward: 'Phường Thuận Hóa',
  addressDetail: '',
  latitude: 16.4637,
  longitude: 107.5905,
  monthlyRent: 3000000,
  electricityPrice: 3500,
  waterPrice: 25000,
  area: 25,
  availableRooms: 1,
  amenityIds: [],
  media: [],
};

export default function HostRentalRoomsPage() {
  const { user } = useAuth();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);

  const { data, loading, reload } = useAsyncData(async () => {
    const currentUserId = String(user?.id || user?._id || '');
    const isAdmin = String(user?.role || '').toUpperCase() === 'ADMIN';

    const [rentalRes, amRes] = await Promise.all([
      api.rentalRooms.getMine(),
      api.amenities.getAll({ target: 'RENTAL_ROOM' }),
    ]);

    const mine = (rentalRes.data || []).filter((item) => {
      if (isAdmin || !currentUserId) return true;
      const ownerId = typeof item.hostId === 'object' ? item.hostId?._id : item.hostId;
      return String(ownerId) === currentUserId;
    });

    return {
      rooms: mine,
      amenities: amRes.data || [],
    };
  }, [user?.id, user?._id, user?.role]);

  async function handleCreate(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.rentalRooms.create({
        title: form.title.trim(),
        category: form.category,
        location: {
          city: form.city.trim(),
          ward: form.ward.trim(),
          addressDetail: form.addressDetail.trim(),
          geo: {
            type: 'Point',
            coordinates: [Number(form.longitude || 107.5905), Number(form.latitude || 16.4637)],
          },
        },
        pricing: {
          monthlyRent: Number(form.monthlyRent),
          electricityPrice: Number(form.electricityPrice),
          waterPrice: Number(form.waterPrice),
        },
        specs: {
          area: Number(form.area),
          availableRooms: Number(form.availableRooms),
        },
        amenityIds: form.amenityIds,
        media: form.media,
      });
      setForm(INITIAL_FORM);
      setShowForm(false);
      reload();
    } finally {
      setSubmitting(false);
    }
  }

  const columns = [
    {
      header: 'Phòng trọ / Căn hộ',
      render: (row) => (
        <div>
          <div className="font-semibold text-slate-900">{row.title}</div>
          <div className="text-xs text-slate-500">{row.category}</div>
        </div>
      ),
    },
    {
      header: 'Địa chỉ',
      render: (row) =>
        [row.location?.addressDetail, row.location?.ward, row.location?.city]
          .filter(Boolean)
          .join(', '),
    },
    {
      header: 'Giá thuê',
      render: (row) => `${formatVND(row.pricing?.monthlyRent)}/tháng`,
    },
    {
      header: 'Trống',
      render: (row) => `${row.specs?.availableRooms ?? 0} phòng`,
    },
    {
      header: 'Trạng thái',
      render: (row) => (
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
          {row.status}
        </span>
      ),
    },
    {
      header: 'Thao tác',
      render: (row) => (
        <Button
          variant="secondary"
          className="px-2.5 py-1 text-xs"
          onClick={async () => {
            await api.rentalRooms.update(row._id, {
              status: row.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
            });
            reload();
          }}
        >
          {row.status === 'ACTIVE' ? 'Ẩn tin' : 'Kích hoạt'}
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Phòng trọ &amp; Căn hộ của tôi</h1>
          <p className="text-sm text-slate-500">
            Chọn Tỉnh/Thành phố → Phường/Xã chuẩn bản đồ để khách dễ tìm kiếm theo vị trí
          </p>
        </div>
        <Button onClick={() => setShowForm((v) => !v)}>
          <Plus size={16} /> Đăng phòng trọ
        </Button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="space-y-4 rounded-2xl border border-teal-200 bg-white p-5 shadow-xs"
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <input
              required
              placeholder="Tiêu đề tin đăng *"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              {RENTAL_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label} ({c.value})
                </option>
              ))}
            </select>
            <input
              type="number"
              required
              placeholder="Giá thuê/tháng (VNĐ) *"
              value={form.monthlyRent}
              onChange={(e) => setForm({ ...form, monthlyRent: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="number"
              placeholder="Giá điện (đ/kWh)"
              value={form.electricityPrice}
              onChange={(e) => setForm({ ...form, electricityPrice: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="number"
              placeholder="Giá nước (đ/m³)"
              value={form.waterPrice}
              onChange={(e) => setForm({ ...form, waterPrice: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                required
                placeholder="Diện tích (m²)"
                value={form.area}
                onChange={(e) => setForm({ ...form, area: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min="0"
                required
                placeholder="Phòng trống"
                value={form.availableRooms}
                onChange={(e) => setForm({ ...form, availableRooms: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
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
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                      checked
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
            onChange={(nextMedia) => setForm({ ...form, media: nextMedia })}
          />

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Đang lưu...' : 'Lưu phòng trọ'}
            </Button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-400">
          Đang tải...
        </div>
      ) : (
        <DataTable columns={columns} data={data?.rooms || []} />
      )}
    </div>
  );
}