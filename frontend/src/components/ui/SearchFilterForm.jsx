import { useEffect, useMemo, useState } from 'react';
import VIETNAM_LOCALES from '../../data/vietnam-locales.json';
import { api } from '../../api';
import AmenityIcon from './AmenityIcon';

export const DEFAULT_AMENITIES = [
  'Điều hòa',
  'Wifi',
  'Bể bơi',
  'Bãi đỗ xe',
  'Ban công',
  'Ăn sáng',
];

const INITIAL_VISIBLE_AMENITIES = 10;

function findProvince(cityValue) {
  if (!cityValue || cityValue === 'ALL') return null;
  const q = String(cityValue).trim().toLowerCase();
  return (
    VIETNAM_LOCALES.find(
      (p) =>
        p.Name?.toLowerCase() === q ||
        p.FullName?.toLowerCase() === q ||
        p.Code === cityValue
    ) || null
  );
}

export default function SearchFilterForm({
  city = 'ALL',
  onCityChange,
  district = 'ALL',
  onDistrictChange,
  availableDistricts,
  priceRange = 'ALL',
  onPriceRangeChange,
  selectedAmenities = [],
  onToggleAmenity,
  amenitiesList,
  onResetFilters,
  onSearchSubmit,
  submitLabel = 'Tìm chỗ ở phù hợp',
  showAmenities = true,
}) {
  const [backendAmenities, setBackendAmenities] = useState([]);
  const [showAllAmenities, setShowAllAmenities] = useState(false);

  useEffect(() => {
    if (!showAmenities || Array.isArray(amenitiesList)) return;
    let cancelled = false;
    api.amenities
      ?.getAll?.()
      .then((res) => {
        if (!cancelled && Array.isArray(res?.data) && res.data.length > 0) {
          setBackendAmenities(res.data);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [showAmenities, amenitiesList]);

  const amenityOptions = useMemo(() => {
    if (Array.isArray(amenitiesList) && amenitiesList.length > 0) {
      return amenitiesList.map((item) =>
        typeof item === 'object' ? item : { _id: item, name: item, icon: '' }
      );
    }
    if (backendAmenities.length > 0) {
      return backendAmenities;
    }
    return DEFAULT_AMENITIES.map((name) => ({ _id: name, name, icon: '' }));
  }, [amenitiesList, backendAmenities]);

  const visibleAmenities = useMemo(() => {
    if (showAllAmenities || amenityOptions.length <= INITIAL_VISIBLE_AMENITIES) {
      return amenityOptions;
    }
    return amenityOptions.slice(0, INITIAL_VISIBLE_AMENITIES);
  }, [amenityOptions, showAllAmenities]);

  const hiddenAmenitiesCount = Math.max(0, amenityOptions.length - INITIAL_VISIBLE_AMENITIES);

  const selectedProvince = useMemo(() => findProvince(city), [city]);

  const wards = useMemo(() => {
    if (Array.isArray(availableDistricts) && availableDistricts.length > 0) {
      return availableDistricts;
    }
    if (selectedProvince?.Wards?.length) {
      return selectedProvince.Wards.map((w) => w.FullName || w.Name).filter(Boolean);
    }
    return [];
  }, [availableDistricts, selectedProvince]);

  const handleCitySelect = (e) => {
    const nextCity = e.target.value;
    if (typeof onCityChange === 'function') {
      onCityChange.length > 0 ? onCityChange(e) : onCityChange(nextCity);
    }
    onDistrictChange?.('ALL');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSearchSubmit?.(e);
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label
            htmlFor="filter-city"
            className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500"
          >
            Tỉnh / Thành phố
          </label>
          <select
            id="filter-city"
            value={city}
            onChange={handleCitySelect}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none transition focus:border-teal-600 focus:bg-white"
          >
            <option value="ALL">Tất cả tỉnh / thành phố</option>
            {VIETNAM_LOCALES.map((prov) => (
              <option key={prov.Code} value={prov.Name}>
                {prov.FullName}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="filter-district"
            className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500"
          >
            Phường / Xã
          </label>
          <select
            id="filter-district"
            value={district}
            onChange={(e) => onDistrictChange?.(e.target.value)}
            disabled={city === 'ALL' && wards.length === 0}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none transition focus:border-teal-600 focus:bg-white disabled:opacity-60"
          >
            <option value="ALL">Tất cả Phường / Xã</option>
            {wards.map((wardName, idx) => (
              <option key={`${wardName}-${idx}`} value={wardName}>
                {wardName}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="filter-price"
            className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500"
          >
            Khoảng giá
          </label>
          <select
            id="filter-price"
            value={priceRange}
            onChange={(e) => onPriceRangeChange?.(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none transition focus:border-teal-600 focus:bg-white"
          >
            <option value="ALL">Mọi mức giá</option>
            <option value="UNDER_2M">Dưới 2 triệu</option>
            <option value="2M_TO_4M">2 - 4 triệu</option>
            <option value="4M_TO_6M">4 - 6 triệu</option>
            <option value="OVER_6M">Trên 6 triệu</option>
          </select>
        </div>

        <div className="flex items-end">
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white shadow-md transition hover:bg-teal-800"
          >
            <svg
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 105.5 5.5a7.5 7.5 0 0011.15 11.15z"
              />
            </svg>
            {submitLabel}
          </button>
        </div>
      </div>

      {/* Bộ lọc tiện ích từ backend (hiển thị 10 tiện ích đầu + nút mở rộng) */}
      {showAmenities && (
        <div className="mt-4 flex flex-col justify-between gap-3 border-t border-slate-100 pt-4 md:flex-row md:items-start">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs font-bold uppercase tracking-wider text-slate-500">
              Tiện ích:
            </span>
            {visibleAmenities.map((am) => {
              const label = am.name;
              const active = selectedAmenities.includes(label);
              return (
                <button
                  key={am._id || label}
                  type="button"
                  onClick={() => onToggleAmenity?.(label)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'border-teal-700 bg-teal-700 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-500'
                  }`}
                >
                  {am.icon && <AmenityIcon name={am.icon} size={13} />}
                  <span>{label}</span>
                </button>
              );
            })}

            {hiddenAmenitiesCount > 0 && (
              <button
                type="button"
                onClick={() => setShowAllAmenities((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-full border border-dashed border-teal-600 bg-teal-50/70 px-3 py-1.5 text-xs font-bold text-teal-700 transition hover:bg-teal-100"
              >
                {showAllAmenities ? 'Thu gọn' : `+${hiddenAmenitiesCount} tiện ích`}
              </button>
            )}
          </div>

          {onResetFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="shrink-0 self-start pt-1 text-xs font-semibold text-slate-500 underline hover:text-teal-700 md:self-auto"
            >
              Đặt lại bộ lọc
            </button>
          )}
        </div>
      )}
    </form>
  );
}