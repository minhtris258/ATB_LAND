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

export const DEFAULT_PRICE_OPTIONS = [
  { value: 'ALL', label: 'Mọi mức giá' },
  { value: 'UNDER_500K', label: 'Dưới 500k' },
  { value: '500K_TO_1M', label: '500k – 1 triệu' },
  { value: '1M_TO_2M', label: '1 – 2 triệu' },
  { value: 'OVER_2M', label: 'Trên 2 triệu' },
  { value: 'UNDER_2M', label: 'Dưới 2 triệu' },
  { value: '2M_TO_4M', label: '2 - 4 triệu' },
  { value: '4M_TO_6M', label: '4 - 6 triệu' },
  { value: 'OVER_6M', label: 'Trên 6 triệu' },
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
        p.Code === cityValue ||
        p.Name?.toLowerCase().includes(q)
    ) || null
  );
}

function normalizeLocaleFullName(item, province) {
  if (!item) return '';

  if (typeof item === 'object') {
    if (item.FullName) return item.FullName;
    const rawName = item.Name || '';
    if (!rawName) return '';
    if (/^(phường|xã|đặc khu|quận|huyện|thị xã)\s+/i.test(rawName)) {
      return rawName;
    }
    const matchedWard = province?.Wards?.find(
      (w) => w.Name?.toLowerCase() === rawName.toLowerCase()
    );
    if (matchedWard?.FullName) return matchedWard.FullName;
    const matchedDistrict = province?.Districts?.find(
      (d) => d.Name?.toLowerCase() === rawName.toLowerCase()
    );
    if (matchedDistrict?.FullName) return matchedDistrict.FullName;
    return rawName;
  }

  const text = String(item).trim();
  if (!text) return '';
  if (/^(phường|xã|đặc khu|quận|huyện|thị xã)\s+/i.test(text)) {
    return text;
  }

  const lower = text.toLowerCase();
  for (const prov of province ? [province, ...VIETNAM_LOCALES] : VIETNAM_LOCALES) {
    const ward = prov.Wards?.find(
      (w) => w.FullName?.toLowerCase() === lower || w.Name?.toLowerCase() === lower
    );
    if (ward?.FullName) return ward.FullName;

    const district = prov.Districts?.find(
      (d) => d.FullName?.toLowerCase() === lower || d.Name?.toLowerCase() === lower
    );
    if (district?.FullName) return district.FullName;
  }

  return text;
}

export default function SearchFilterForm({
  keyword,
  onKeywordChange,
  searchPlaceholder = 'Tìm đường, phường, quận, khách sạn, phòng trọ...',
  city = 'ALL',
  onCityChange,
  district = 'ALL',
  onDistrictChange,
  availableDistricts,
  priceRange = 'ALL',
  onPriceRangeChange,
  priceOptions = DEFAULT_PRICE_OPTIONS,
  selectedAmenities = [],
  onToggleAmenity,
  amenitiesList,
  onResetFilters,
  onSearchSubmit,
  submitLabel = 'Tìm chỗ ở phù hợp',
  showAmenities = true,
}) {
  const [internalKeyword, setInternalKeyword] = useState('');
  const [backendAmenities, setBackendAmenities] = useState([]);
  const [showAllAmenities, setShowAllAmenities] = useState(false);

  const currentKeyword = keyword !== undefined ? keyword : internalKeyword;

  const updateKeyword = (nextValue) => {
    if (typeof onKeywordChange === 'function') {
      onKeywordChange(nextValue);
    } else {
      setInternalKeyword(nextValue);
    }
  };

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
    let baseList = [];
    if (Array.isArray(availableDistricts) && availableDistricts.length > 0) {
      baseList = availableDistricts
        .map((item) => normalizeLocaleFullName(item, selectedProvince))
        .filter(Boolean);
    } else if (selectedProvince?.Districts?.length) {
      baseList = selectedProvince.Districts.map((d) => d.FullName || d.Name).filter(Boolean);
    } else if (selectedProvince?.Wards?.length) {
      baseList = selectedProvince.Wards.map((w) => w.FullName || w.Name).filter(Boolean);
    }

    const dedupedList = Array.from(new Set(baseList));
    const normalizedDistrict =
      district && district !== 'ALL'
        ? normalizeLocaleFullName(district, selectedProvince)
        : district;

    // Giữ lại giá trị district từ URL nếu chưa nằm sẵn trong danh sách
    if (
      normalizedDistrict &&
      normalizedDistrict !== 'ALL' &&
      !dedupedList.includes(normalizedDistrict)
    ) {
      return [normalizedDistrict, ...dedupedList];
    }
    return dedupedList;
  }, [availableDistricts, selectedProvince, district]);

  const selectedDistrictValue = useMemo(() => {
    if (!district || district === 'ALL') return 'ALL';
    return normalizeLocaleFullName(district, selectedProvince);
  }, [district, selectedProvince]);

  const handleCitySelect = (e) => {
    const nextCity = e.target.value;
    if (typeof onCityChange === 'function') {
      if (onCityChange.length > 0) {
        onCityChange(e);
      } else {
        onCityChange(nextCity);
        onDistrictChange?.('ALL');
      }
    } else {
      onDistrictChange?.('ALL');
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSearchSubmit?.(e, currentKeyword);
  };

  const handleReset = () => {
    updateKeyword('');
    onResetFilters?.();
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="mb-4">
        <label
          htmlFor="filter-keyword"
          className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500"
        >
          Từ khóa tìm kiếm
        </label>
        <div className="relative">
          <svg
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 105.5 5.5a7.5 7.5 0 0011.15 11.15z"
            />
          </svg>
          <input
            id="filter-keyword"
            type="text"
            value={currentKeyword}
            onChange={(e) => updateKeyword(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-9 text-sm font-medium text-slate-800 outline-none transition focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-600/15"
          />
          {currentKeyword && (
            <button
              type="button"
              onClick={() => updateKeyword('')}
              aria-label="Xóa từ khóa"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>
      </div>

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
            value={selectedProvince ? selectedProvince.Name : city}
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
            Quận / Huyện / Phường
          </label>
          <select
            id="filter-district"
            value={selectedDistrictValue}
            onChange={(e) => onDistrictChange?.(e.target.value)}
            disabled={city === 'ALL' && wards.length === 0}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none transition focus:border-teal-600 focus:bg-white disabled:opacity-60"
          >
            <option value="ALL">Tất cả khu vực</option>
            {wards.map((wardFullName, idx) => (
              <option key={`${wardFullName}-${idx}`} value={wardFullName}>
                {wardFullName}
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
            {priceOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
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
              onClick={handleReset}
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