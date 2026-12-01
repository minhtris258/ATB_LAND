import { useState } from 'react';
import {
  Percent,
  Save,
  Layers,
  ChevronUp,
  Sparkles,
  Calculator,
  CheckCircle2,
  RotateCcw,
  Globe,
} from 'lucide-react';
import Button from '../../components/ui/Button';
import { useAsyncData } from '../../hooks/useAsyncData';
import { api } from '../../api';
import { formatVND } from '../../lib/utils';

export default function ProfitManagementPage() {
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [searchText, setSearchText] = useState('');

  // Cấu hình % lợi nhuận mặc định cho tài khoản & cơ sở tạo mới
  const [globalDefaultRate, setGlobalDefaultRate] = useState(10);
  const [savedGlobalRate, setSavedGlobalRate] = useState(10);
  const [applyToExisting, setApplyToExisting] = useState(false);

  // Form cập nhật hàng loạt
  const [bulkCategory, setBulkCategory] = useState('ALL');
  const [bulkRate, setBulkRate] = useState(10);

  // Giá trị % lợi nhuận đang nhập cho từng cơ sở: { [accId]: number }
  const [accRateDrafts, setAccRateDrafts] = useState({});

  // Mở chi tiết từng cơ sở để chỉnh % từng gói giá
  const [expandedAccId, setExpandedAccId] = useState(null);
  const [roomTypesByAcc, setRoomTypesByAcc] = useState({});
  const [loadingRoomsAccId, setLoadingRoomsAccId] = useState(null);
  const [pkgRateDrafts, setPkgRateDrafts] = useState({}); // { [packageId]: string | number }

  const [savingId, setSavingId] = useState('');
  const [toast, setToast] = useState(null);

  function showToast(message, isError = false) {
    setToast({ message, isError });
    setTimeout(() => setToast(null), 3500);
  }

  const { data, loading, reload } = useAsyncData(async () => {
    const [accRes, settingRes] = await Promise.all([
      api.accommodations.getAll({
        category: categoryFilter,
        includeInactive: true,
      }),
      api.settings?.getProfit
        ? api.settings.getProfit().catch(() => ({ data: { defaultProfitPercent: 10 } }))
        : Promise.resolve({ data: { defaultProfitPercent: 10 } }),
    ]);

    const currentGlobal = Number(settingRes?.data?.defaultProfitPercent ?? 10);
    setGlobalDefaultRate(currentGlobal);
    setSavedGlobalRate(currentGlobal);

    const list = accRes.data || [];
    const drafts = {};
    list.forEach((acc) => {
      drafts[acc._id] = acc.pricing?.defaultProfitPercent ?? currentGlobal;
    });
    setAccRateDrafts(drafts);
    return list;
  }, [categoryFilter]);

  async function loadRoomTypesForAcc(accId) {
    setLoadingRoomsAccId(accId);
    try {
      const res = await api.roomTypes.getByAccommodation(accId);
      const list = res.data || [];
      setRoomTypesByAcc((prev) => ({ ...prev, [accId]: list }));

      const nextPkgDrafts = {};
      list.forEach((rt) => {
        (rt.roomUnits || []).forEach((unit) => {
          (unit.ratePackages || []).forEach((pkg) => {
            nextPkgDrafts[pkg._id] =
              pkg.profitPercent !== null && pkg.profitPercent !== undefined
                ? pkg.profitPercent
                : '';
          });
        });
      });
      setPkgRateDrafts((prev) => ({ ...prev, ...nextPkgDrafts }));
    } finally {
      setLoadingRoomsAccId(null);
    }
  }

  async function handleToggleExpand(accId) {
    if (expandedAccId === accId) {
      setExpandedAccId(null);
      return;
    }
    setExpandedAccId(accId);
    await loadRoomTypesForAcc(accId);
  }

  async function handleSaveGlobalDefault(e) {
    e.preventDefault();
    const rate = Number(globalDefaultRate);
    if (Number.isNaN(rate) || rate < 0 || rate > 200) {
      showToast('Tỷ lệ % lợi nhuận phải nằm trong khoảng 0% - 200%.', true);
      return;
    }

    setSavingId('GLOBAL_DEFAULT');
    try {
      const res = await api.settings.updateGlobalProfit({
        defaultProfitPercent: rate,
        applyToExisting,
      });
      setSavedGlobalRate(rate);
      showToast(
        res?.message ||
          (applyToExisting
            ? `Đã lưu mặc định +${rate}% và đồng bộ cho toàn bộ cơ sở hiện có!`
            : `Đã lưu mặc định +${rate}% cho tài khoản & cơ sở tạo mới sau này!`)
      );
      await reload();
      if (expandedAccId) {
        await loadRoomTypesForAcc(expandedAccId);
      }
    } catch (err) {
      showToast(err.message || 'Lỗi lưu cấu hình mặc định', true);
    } finally {
      setSavingId('');
    }
  }

  async function handleBulkApply(e) {
    e.preventDefault();
    setSavingId('BULK');
    try {
      await api.accommodations.bulkUpdateProfit(bulkCategory, Number(bulkRate));
      showToast(
        `Đã áp dụng +${bulkRate}% lợi nhuận cho nhóm ${
          bulkCategory === 'ALL' ? 'tất cả cơ sở' : bulkCategory
        }!`
      );
      await reload();
      if (expandedAccId) await loadRoomTypesForAcc(expandedAccId);
    } catch (err) {
      showToast(err.message || 'Lỗi cập nhật hàng loạt', true);
    } finally {
      setSavingId('');
    }
  }

  async function handleSaveAccRate(acc) {
    const nextRate = Number(accRateDrafts[acc._id] ?? 0);
    setSavingId(acc._id);
    try {
      await api.accommodations.updateProfit(acc._id, nextRate);
      showToast(`Đã lưu mức lợi nhuận +${nextRate}% cho "${acc.title}"`);
      await reload();
      if (expandedAccId === acc._id) {
        await loadRoomTypesForAcc(acc._id);
      }
    } catch (err) {
      showToast(err.message || 'Lỗi lưu % lợi nhuận cơ sở', true);
    } finally {
      setSavingId('');
    }
  }

  async function handleSavePackageRate(accId, roomTypeId, unitId, pkg, customValue) {
    const rawValue = customValue !== undefined ? customValue : pkgRateDrafts[pkg._id];
    setSavingId(pkg._id);
    try {
      await api.roomTypes.updatePackageProfit(
        roomTypeId,
        unitId,
        pkg._id,
        rawValue === '' ? null : Number(rawValue)
      );
      showToast(
        rawValue === ''
          ? `Gói "${pkg.name}" đã chuyển về dùng % mặc định của cơ sở`
          : `Đã lưu mức +${rawValue}% cho gói "${pkg.name}"`
      );
      await loadRoomTypesForAcc(accId);
    } catch (err) {
      showToast(err.message || 'Lỗi lưu % lợi nhuận gói giá', true);
    } finally {
      setSavingId('');
    }
  }

  const filteredList = (data || []).filter((acc) => {
    const q = searchText.trim().toLowerCase();
    if (!q) return true;
    return (
      acc.title?.toLowerCase().includes(q) ||
      acc.location?.city?.toLowerCase().includes(q) ||
      acc.location?.district?.toLowerCase().includes(q)
    );
  });

  // Tính nhanh ví dụ minh họa theo % đang chọn ở khung hàng loạt hoặc mặc định hệ thống
  const previewRate = Number(bulkRate ?? savedGlobalRate ?? 0);
  const sampleHostPrice = 500000;
  const sampleCustomerPrice = Math.round(sampleHostPrice * (1 + previewRate / 100));
  const sampleProfit = sampleCustomerPrice - sampleHostPrice;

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

      {/* Header */}
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">
          Cấu hình Tỷ suất % Lợi nhuận Nền tảng
        </h1>
        <p className="text-sm text-slate-500">
          Cài % mặc định 1 lần cho tài khoản &amp; cơ sở mới • Hỗ trợ chỉnh hàng loạt, theo từng cơ sở hoặc từng gói giá
        </p>
      </div>

      {/* Khối 0: Cấu hình % lợi nhuận mặc định toàn hệ thống (áp dụng tự động cho TK & cơ sở tạo mới) */}
      <form
        onSubmit={handleSaveGlobalDefault}
        className="space-y-4 rounded-2xl border-2 border-teal-600/30 bg-teal-50/40 p-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-700 px-3 py-0.5 text-[11px] font-bold text-white">
              <Globe size={12} />
              <span>CẤU HÌNH MẶC ĐỊNH HỆ THỐNG (ĐANG ÁP DỤNG: +{savedGlobalRate}%)</span>
            </div>
            <h2 className="mt-1.5 text-base font-extrabold text-slate-900">
              Tự động áp dụng % lợi nhuận cho tài khoản Host &amp; cơ sở tạo mới
            </h2>
            <p className="text-xs text-slate-600">
              Chỉ cần cập nhật tại đây 1 lần: mọi tài khoản Host đăng ký mới và cơ sở lưu trú tạo sau đó sẽ tự động nhận mức % này.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <div className="flex items-center rounded-xl border border-slate-300 bg-white px-3 py-2">
            <span className="mr-2 text-xs font-bold text-slate-500">% Mặc định mới:</span>
            <input
              type="number"
              min="0"
              max="200"
              step="0.5"
              required
              value={globalDefaultRate}
              onChange={(e) => setGlobalDefaultRate(e.target.value)}
              className="w-20 text-right text-base font-extrabold text-teal-700 outline-none"
            />
            <span className="ml-1 text-sm font-bold text-slate-500">%</span>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={applyToExisting}
              onChange={(e) => setApplyToExisting(e.target.checked)}
              className="h-4 w-4 accent-teal-700"
            />
            <span>Áp dụng luôn cho các tài khoản Host &amp; cơ sở đã tạo trước đó</span>
          </label>

          <Button type="submit" disabled={savingId === 'GLOBAL_DEFAULT'}>
            <Save size={15} />
            {savingId === 'GLOBAL_DEFAULT' ? 'Đang lưu...' : 'Lưu cấu hình mặc định'}
          </Button>
        </div>
      </form>

      {/* Khối 1: Áp dụng hàng loạt + Máy tính xem trước chênh lệch */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <form
          onSubmit={handleBulkApply}
          className="space-y-4 rounded-2xl border border-teal-200 bg-white p-5 shadow-xs lg:col-span-7"
        >
          <div className="flex items-center gap-2 text-sm font-extrabold text-teal-900">
            <Sparkles size={16} className="text-teal-600" />
            <span>Áp dụng nhanh % lợi nhuận hàng loạt cho cơ sở hiện có</span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">Nhóm áp dụng</label>
              <select
                value={bulkCategory}
                onChange={(e) => setBulkCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium outline-none focus:border-teal-600"
              >
                <option value="ALL">Tất cả cơ sở</option>
                <option value="HOTEL">Khách sạn (HOTEL)</option>
                <option value="RESORT">Resort (RESORT)</option>
                <option value="HOMESTAY">Homestay (HOMESTAY)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Tỷ lệ % lợi nhuận mới
              </label>
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  max="200"
                  step="0.5"
                  required
                  value={bulkRate}
                  onChange={(e) => setBulkRate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 py-2 pl-3 pr-8 text-sm font-bold text-slate-900 outline-none focus:border-teal-600"
                />
                <Percent
                  size={14}
                  className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
              </div>
            </div>

            <div className="flex items-end">
              <Button
                type="submit"
                disabled={savingId === 'BULK'}
                className="w-full justify-center py-2.5 text-sm"
              >
                <CheckCircle2 size={16} />
                {savingId === 'BULK' ? 'Đang áp dụng...' : 'Áp dụng hàng loạt'}
              </Button>
            </div>
          </div>

          {/* Nút chọn nhanh các mốc % phổ biến */}
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
            <span className="font-semibold text-slate-500">Mốc gợi ý:</span>
            {[5, 8, 10, 12, 15, 20].map((preset) => (
              <button
                type="button"
                key={preset}
                onClick={() => setBulkRate(preset)}
                className={`rounded-lg border px-2.5 py-1 font-bold transition ${
                  Number(bulkRate) === preset
                    ? 'border-teal-600 bg-teal-50 text-teal-700'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                +{preset}%
              </button>
            ))}
          </div>
        </form>

        {/* Bảng mô phỏng cách tính giá hiển thị cho khách */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-900 p-5 text-white shadow-xs lg:col-span-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-300">
            <Calculator size={15} />
            <span>Mô phỏng công thức tính giá (+{previewRate}%)</span>
          </div>

          <div className="my-3 space-y-2 text-sm">
            <div className="flex justify-between text-slate-300">
              <span>Giá gốc Host niêm yết:</span>
              <span className="font-semibold text-white">{formatVND(sampleHostPrice)}</span>
            </div>
            <div className="flex justify-between text-emerald-300">
              <span>Lợi nhuận ATB LAND (+{previewRate}%):</span>
              <span className="font-bold">+{formatVND(sampleProfit)}</span>
            </div>
            <div className="flex justify-between border-t border-white/15 pt-2 text-base font-extrabold text-teal-300">
              <span>Giá khách thanh toán trên web:</span>
              <span>{formatVND(sampleCustomerPrice)}</span>
            </div>
          </div>

          <p className="text-[11px] text-slate-400">
            * Công thức: Giá khách trả = Giá gốc Host × (1 + % Lợi nhuận / 100). Nếu gói giá có % riêng sẽ ưu tiên theo gói.
          </p>
        </div>
      </div>

      {/* Khối 2: Danh sách cơ sở lưu trú & Chỉnh % từng cơ sở / từng gói */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-extrabold text-slate-900">
            Chi tiết % lợi nhuận theo từng Cơ sở &amp; Gói giá ({filteredList.length})
          </h2>

          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Tìm tên khách sạn, resort, homestay..."
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-teal-600"
            />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium outline-none focus:border-teal-600"
            >
              <option value="ALL">Tất cả loại hình</option>
              <option value="HOTEL">HOTEL</option>
              <option value="RESORT">RESORT</option>
              <option value="HOMESTAY">HOMESTAY</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-400">
            Đang tải danh sách cơ sở...
          </div>
        ) : filteredList.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-500">
            Không tìm thấy cơ sở lưu trú phù hợp.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredList.map((acc) => {
              const currentSavedRate = acc.pricing?.defaultProfitPercent ?? savedGlobalRate ?? 10;
              const draftRate = accRateDrafts[acc._id] ?? currentSavedRate;
              const isDirty = Number(draftRate) !== Number(currentSavedRate);
              const isExpanded = expandedAccId === acc._id;
              const roomTypes = roomTypesByAcc[acc._id] || [];

              return (
                <div
                  key={acc._id}
                  className={`overflow-hidden rounded-2xl border bg-white shadow-2xs transition ${
                    isExpanded ? 'border-teal-500 ring-2 ring-teal-100' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-slate-900">{acc.title}</span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                          {acc.category}
                        </span>
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                          Hiện tại: +{currentSavedRate}%
                        </span>
                      </div>
                      <div className="text-xs text-slate-500">
                        {acc.location?.district}, {acc.location?.city} •{' '}
                        {acc.specs?.totalRoomsCount || 0} phòng • Giá hiển thị từ{' '}
                        <b className="text-teal-700">{formatVND(acc.pricing?.minNightlyPrice)}</b>
                      </div>
                    </div>

                    {/* Cụm nhập % lợi nhuận cơ sở + Lưu + Mở chi tiết gói */}
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5">
                        <span className="mr-1.5 text-xs font-semibold text-slate-500">% Cơ sở:</span>
                        <input
                          type="number"
                          min="0"
                          max="200"
                          step="0.5"
                          value={draftRate}
                          onChange={(e) =>
                            setAccRateDrafts((prev) => ({
                              ...prev,
                              [acc._id]: e.target.value,
                            }))
                          }
                          className="w-16 bg-transparent text-right text-sm font-extrabold text-slate-900 outline-none"
                        />
                        <span className="ml-1 text-xs font-bold text-slate-500">%</span>
                      </div>

                      <Button
                        type="button"
                        variant={isDirty ? 'primary' : 'secondary'}
                        disabled={savingId === acc._id}
                        className="px-3 py-2 text-xs"
                        onClick={() => handleSaveAccRate(acc)}
                      >
                        <Save size={14} />
                        {savingId === acc._id ? 'Đang lưu...' : 'Lưu %'}
                      </Button>

                      <Button
                        type="button"
                        variant="secondary"
                        className="px-3 py-2 text-xs"
                        onClick={() => handleToggleExpand(acc._id)}
                      >
                        {isExpanded ? <ChevronUp size={14} /> : <Layers size={14} />}
                        {isExpanded ? 'Thu gọn gói' : 'Chỉnh % từng gói'}
                      </Button>
                    </div>
                  </div>

                  {/* Panel chỉnh % lợi nhuận riêng cho từng gói giá của cơ sở */}
                  {isExpanded && (
                    <div className="space-y-3 border-t border-teal-100 bg-teal-50/30 p-4">
                      <div className="text-xs font-bold text-teal-900">
                        Tinh chỉnh % lợi nhuận cho từng gói giá (để trống = áp dụng mức mặc định +{currentSavedRate}% của cơ sở)
                      </div>

                      {loadingRoomsAccId === acc._id ? (
                        <div className="rounded-xl bg-white p-6 text-center text-xs text-slate-400">
                          Đang tải danh sách phòng và gói giá...
                        </div>
                      ) : roomTypes.length === 0 ? (
                        <div className="rounded-xl bg-white p-6 text-center text-xs text-slate-500">
                          Cơ sở này chưa có hạng phòng hoặc gói giá nào.
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {roomTypes.map((rt) => (
                            <div
                              key={rt._id}
                              className="rounded-xl border border-slate-200 bg-white p-3.5"
                            >
                              <div className="mb-2.5 text-sm font-bold text-slate-900">
                                {rt.name}{' '}
                                <span className="text-xs font-normal text-slate-500">
                                  ({rt.roomType})
                                </span>
                              </div>

                              <div className="space-y-2">
                                {(rt.roomUnits || []).map((unit) =>
                                  (unit.ratePackages || []).map((pkg) => {
                                    const draftPkgVal =
                                      pkgRateDrafts[pkg._id] !== undefined
                                        ? pkgRateDrafts[pkg._id]
                                        : '';
                                    const effectiveRate =
                                      draftPkgVal !== ''
                                        ? Number(draftPkgVal)
                                        : Number(currentSavedRate);
                                    const hostPrice = Number(pkg.price || 0);
                                    const previewCustomerPrice = Math.round(
                                      hostPrice * (1 + effectiveRate / 100)
                                    );
                                    const previewProfit = previewCustomerPrice - hostPrice;

                                    return (
                                      <div
                                        key={pkg._id}
                                        className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 md:flex-row md:items-center"
                                      >
                                        <div className="space-y-0.5 text-xs">
                                          <div className="font-bold text-slate-900">
                                            Phòng {unit.roomNumber} • {pkg.name}{' '}
                                            <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                                              {pkg.bookingMode}
                                            </span>
                                          </div>
                                          <div className="text-slate-600">
                                            Giá gốc Host: <b>{formatVND(hostPrice)}</b> → Khách trả:{' '}
                                            <b className="text-teal-700">
                                              {formatVND(previewCustomerPrice)}
                                            </b>{' '}
                                            (Lời:{' '}
                                            <b className="text-emerald-700">
                                              +{formatVND(previewProfit)}
                                            </b>
                                            )
                                          </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2">
                                          <div className="flex items-center rounded-lg border border-slate-300 bg-white px-2.5 py-1">
                                            <input
                                              type="number"
                                              min="0"
                                              max="200"
                                              step="0.5"
                                              placeholder={`Mặc định (${currentSavedRate}%)`}
                                              value={draftPkgVal}
                                              onChange={(e) =>
                                                setPkgRateDrafts((prev) => ({
                                                  ...prev,
                                                  [pkg._id]: e.target.value,
                                                }))
                                              }
                                              className="w-28 text-xs font-bold text-slate-900 outline-none"
                                            />
                                            <span className="text-xs font-bold text-slate-400">%</span>
                                          </div>

                                          <Button
                                            type="button"
                                            variant="primary"
                                            disabled={savingId === pkg._id}
                                            className="px-2.5 py-1 text-xs"
                                            onClick={() =>
                                              handleSavePackageRate(
                                                acc._id,
                                                rt._id,
                                                unit._id,
                                                pkg
                                              )
                                            }
                                          >
                                            <Save size={13} /> Lưu
                                          </Button>

                                          {draftPkgVal !== '' && (
                                            <button
                                              type="button"
                                              title="Đặt lại về % mặc định của cơ sở"
                                              onClick={() => {
                                                setPkgRateDrafts((prev) => ({
                                                  ...prev,
                                                  [pkg._id]: '',
                                                }));
                                                handleSavePackageRate(
                                                  acc._id,
                                                  rt._id,
                                                  unit._id,
                                                  pkg,
                                                  ''
                                                );
                                              }}
                                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600 hover:bg-slate-100"
                                            >
                                              <RotateCcw size={12} /> Mặc định
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })
                                )}
                              </div>
                            </div>
                          ))}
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
    </div>
  );
}
