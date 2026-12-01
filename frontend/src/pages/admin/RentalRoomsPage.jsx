import { useRef, useState } from 'react';
import { Plus, Pencil, X } from 'lucide-react';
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
  totalRooms: 1,
  availableRooms: 1,
  status: 'ACTIVE',
  amenityIds: [],
  media: [],
};

export default function RentalRoomsPage() {
  const formRef = useRef(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState(null);

  function notify(message, isError = false) {
    setToast({ message, isError });
    setTimeout(() => setToast(null), 3500);
  }

  const { data, loading, reload } = useAsyncData(async () => {
    const [rentalRes, amRes] = await Promise.all([
      api.rentalRooms.getAll(),
      api.amenities.getAll({ target: 'RENTAL_ROOM' }),
    ]);
    return {
      rooms: rentalRes.data || [],
      amenities: amRes.data || [],
    };
  }, []);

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
      totalRooms: total,
      availableRooms: avail,
      status: row.status || 'ACTIVE',
      amenityIds: normalizedAmenityIds,
      media: Array.isArray(row.media) ? row.media : [],
    });
    setShowForm(true);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(INITIAL_FORM);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const totalRooms = Math.max(1, Number(form.totalRooms || 1));
      const availableRooms = Math.min(totalRooms, Math.max(0, Number(form.availableRooms ?? 0)));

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
          totalRooms,
          availableRooms,
        },
        status: form.status,
        amenityIds: form.amenityIds,
        media: form.media,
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
        [
          row.location?.addressDetail,
          row.location?.ward || row.location?.district,
          row.location?.city,
        ]
          .filter(Boolean)
          .join(', '),
    },
    {
      header: 'Giá thuê & Điện nước',
      render: (row) => (
        <div className="text-xs">
          <div className="font-semibold text-slate-900">
            {formatVND(row.pricing?.monthlyRent)}/tháng
          </div>
          <div className="text-slate-500">
            Điện: {formatVND(row.pricing?.electricityPrice ?? 0)} • Nước:{' '}
            {formatVND(row.pricing?.waterPrice ?? 0)}
          </div>
        </div>
      ),
    },
    {
      header: 'Số phòng',
      render: (row) => (
        <span className="text-xs font-medium text-slate-700">
          Trống <b>{row.specs?.availableRooms ?? 0}</b>
          {row.specs?.totalRooms ? ` / ${row.specs.totalRooms}` : ''} phòng
        </span>
      ),
    },
    {
      header: 'Trạng thái',
      render: (row) => (
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
            row.status === 'ACTIVE'
              ? 'bg-emerald-50 text-emerald-700'
              : 'bg-slate-100 text-slate-700'
          }`}
        >
          {row.status}
        </span>
      ),
    },
    {
      header: 'Thao tác',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="secondary"
            className="px-2.5 py-1 text-xs"
            onClick={() => openEditForm(row)}
          >
            <Pencil size={13} /> Sửa
          </Button>
          <Button
            variant="secondary"
            className="px-2.5 py-1 text-xs"
            onClick={async () => {
              await api.rentalRooms.update(row._id, {
                status: row.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
              });
              notify(row.status === 'ACTIVE' ? 'Đã ẩn tin phòng trọ' : 'Đã kích hoạt lại tin');
              reload();
            }}
          >
            {row.status === 'ACTIVE' ? 'Ẩn tin' : 'Kích hoạt'}
          </Button>
        </div>
      ),
    },
  ];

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
          <h1 className="text-2xl font-bold text-slate-900">Quản lý Phòng trọ &amp; Căn hộ</h1>
          <p className="text-sm text-slate-500">
            Quản lý tin cho thuê dài hạn, chỉnh sửa thông tin, giá điện nước &amp; tiện ích
          </p>
        </div>
        <Button onClick={() => (showForm && !editingId ? closeForm() : openCreateForm())}>
          <Plus size={16} /> Đăng phòng trọ
        </Button>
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
                Điền đầy đủ thông tin cơ bản, mức giá minh bạch và tình trạng số phòng thực tế để khách dễ hẹn xem phòng.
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

          {/* Nhóm 1: Thông tin cơ bản */}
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

          {/* Nhóm 2: Giá thuê, giá điện, giá nước */}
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

          {/* Nhóm 3: Diện tích, tổng số phòng, số phòng trống & trạng thái */}
          <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Quy mô &amp; Tình trạng phòng trống
              </h3>
              <p className="text-[11px] text-slate-500">
                Cập nhật chính xác tổng số phòng hiện có và số phòng đang trống sẵn sàng bàn giao ngay.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2 lg:grid-cols-4">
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
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-400">
          Đang tải...
        </div>
      ) : (
        <DataTable columns={columns} data={data?.rooms || []} />
      )}
    </div>
  );
}