import { useEffect, useState } from 'react';
import SearchFilterForm from '../../ui/SearchFilterForm';

const HERO_SLIDES = [
  {
    src: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1920&q=80',
    alt: 'Không gian resort và khách sạn nghỉ dưỡng',
  },
  {
    src: 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1920&q=80',
    alt: 'Căn hộ và phòng trọ hiện đại, sạch đẹp',
  },
  {
    src: 'https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1920&q=80',
    alt: 'Homestay và villa tiện nghi',
  },
];

const SLIDE_INTERVAL_MS = 5000;

export default function HeroSearch({
  totalListings = 0,
  keyword,
  onKeywordChange,
  category,
  onCategoryChange,
  city,
  onCityChange,
  district,
  onDistrictChange,
  availableDistricts = [],
  priceRange,
  onPriceRangeChange,
  selectedAmenities = [],
  onToggleAmenity,
  onResetFilters,
  onSearchSubmit,
}) {
  const [activeSlide, setActiveSlide] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length);
    }, SLIDE_INTERVAL_MS);
    return () => clearInterval(timer);
  }, []);

  const categoryTabs = [
    { key: 'ALL', label: `Tất cả (${totalListings})` },
    { key: 'ROOM', label: 'Phòng trọ & Căn hộ' },
    { key: 'HOMESTAY', label: 'Homestay' },
    { key: 'HOTEL', label: 'Khách sạn' },
    { key: 'RESORT', label: 'Resort' },
  ];

  return (
    <section
      id="trang-chu"
      className="relative overflow-hidden bg-slate-900 pt-10 pb-16 sm:pt-14 sm:pb-20"
    >
      {/* Slide ảnh nền */}
      <div className="absolute inset-0">
        {HERO_SLIDES.map((slide, idx) => (
          <img
            key={slide.src}
            src={slide.src}
            alt={slide.alt}
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ease-in-out ${
              idx === activeSlide ? 'opacity-100' : 'opacity-0'
            }`}
          />
        ))}
        {/* Lớp phủ gradient giúp chữ và form nổi bật */}
        <div className="absolute inset-0 bg-gradient-to-br from-slate-900/80 via-teal-900/65 to-slate-900/75" />
      </div>

      {/* Nội dung chính */}
      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto mb-8 max-w-3xl text-center">
          <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/15 px-3.5 py-1 text-xs font-semibold tracking-wide text-white backdrop-blur">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
            Không thu cọc trực tuyến • Xác thực chính chủ 100%
          </span>
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl lg:text-5xl">
            ĐẶT PHÒNG TIỆN LỢI, MINH BẠCH CÙNG ATB LAND
          </h1>
          <p className="mx-auto mt-3.5 max-w-2xl text-base text-teal-100 sm:text-lg">
            Khám phá không gian lưu trú tại mọi địa điểm. Ảnh thực tế, đặt lịch hẹn - xem phòng - giữ phòng không cần đặt cọc trước.
          </p>
        </div>

        <div className="rounded-3xl border border-slate-100 bg-white p-4 text-slate-800 shadow-2xl sm:p-6">
          {/* Tab phân loại chỗ ở */}
          <div
            className="mb-4 flex flex-wrap items-center gap-2 border-b border-slate-100 pb-4"
            role="tablist"
          >
            {categoryTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => onCategoryChange(tab.key)}
                className={`rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
                  category === tab.key
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-teal-50 hover:text-accent-600'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Form tìm kiếm */}
          <SearchFilterForm
            keyword={keyword}
            onKeywordChange={onKeywordChange}
            city={city}
            onCityChange={onCityChange}
            district={district}
            onDistrictChange={onDistrictChange}
            availableDistricts={availableDistricts}
            priceRange={priceRange}
            onPriceRangeChange={onPriceRangeChange}
            selectedAmenities={selectedAmenities}
            onToggleAmenity={onToggleAmenity}
            onResetFilters={onResetFilters}
            onSearchSubmit={onSearchSubmit}
          />
        </div>

        {/* Chấm chuyển slide */}
        <div className="mt-6 flex items-center justify-center gap-2">
          {HERO_SLIDES.map((slide, idx) => (
            <button
              key={slide.src}
              type="button"
              onClick={() => setActiveSlide(idx)}
              aria-label={`Chuyển đến ảnh ${idx + 1}`}
              className={`h-2 rounded-full transition-all duration-300 ${
                idx === activeSlide
                  ? 'w-7 bg-white'
                  : 'w-2 bg-white/45 hover:bg-white/75'
              }`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}