import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import HeroSearch from '../components/layout/user/HeroSearch';
import NearbyMapSection from '../components/map/NearbyMapSection';

const DISTRICTS_BY_CITY = {
  'Hà Nội': ['Cầu Giấy', 'Đống Đa', 'Tây Hồ', 'Hoàn Kiếm', 'Ba Đình'],
  'TP. Hồ Chí Minh': ['Bình Thạnh', 'Quận 1', 'TP. Thủ Đức', 'Quận 7', 'Phú Nhuận'],
  'Huế': ['Thuận Hóa', 'Phú Xuân', 'Vỹ Dạ', 'Lăng Cô', 'Thuận An'],
};

const FEATURED_CITIES = [
  {
    name: 'Hà Nội',
    region: 'Miền Bắc',
    available: '128 chỗ ở trống',
    districts: 'Cầu Giấy, Đống Đa, Tây Hồ, Hoàn Kiếm, Ba Đình',
    priceRange: '1.1 – 5.2 triệu',
    image:
      'https://images.unsplash.com/photo-1555921015-5532091f6026?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'TP. Hồ Chí Minh',
    region: 'Miền Nam',
    available: '154 chỗ ở trống',
    districts: 'Bình Thạnh, Quận 1, TP. Thủ Đức, Quận 7, Phú Nhuận',
    priceRange: '1.4 – 6.8 triệu',
    image:
      'https://images.unsplash.com/photo-1583417319070-4a69db38a482?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Huế',
    region: 'Miền Trung',
    available: '82 chỗ ở trống',
    districts: 'Thuận Hóa, Phú Xuân, Vỹ Dạ, Lăng Cô, Thuận An',
    priceRange: '0.9 – 4.5 triệu',
    image:
      'https://focusasiatravel.vn/wp-content/uploads/2018/09/Kinh-th%C3%A0nh-Hu%E1%BA%BF1.jpg',
  },
];

const INITIAL_LISTINGS = [
  {
    id: 'room-1',
    category: 'ROOM',
    title: 'Studio Full Nội Thất Gần Công Viên Cầu Giấy',
    city: 'Hà Nội',
    district: 'Cầu Giấy',
    address: 'Ngõ 120 Trần Thái Tông, Cầu Giấy, Hà Nội',
    price: 4200000,
    priceLabel: '4.2 triệu / tháng',
    area: 32,
    amenities: ['Điều hòa', 'Wifi', 'Ban công'],
    images: [
      {
        url: 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=900&q=80',
        caption: 'Không gian phòng khách & giường ngủ',
      },
    ],
    description: 'Phòng studio thoáng sáng, giờ giấc tự do, thang máy và camera 24/7.',
  },
  {
    id: 'room-2',
    category: 'ROOM',
    title: 'Căn Hộ Dịch Vụ Ban Công Thoáng Gần Hàng Xanh',
    city: 'TP. Hồ Chí Minh',
    district: 'Bình Thạnh',
    address: '215 Điện Biên Phủ, Bình Thạnh, TP. Hồ Chí Minh',
    price: 5500000,
    priceLabel: '5.5 triệu / tháng',
    area: 38,
    amenities: ['Điều hòa', 'Wifi', 'Ban công', 'Bãi đỗ xe'],
    images: [
      {
        url: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=900&q=80',
        caption: 'Ban công đón nắng & khu bếp nhỏ',
      },
    ],
    description: 'Thuận tiện di chuyển sang Quận 1 và Thủ Đức, hỗ trợ xem phòng trực tiếp.',
  },
  {
    id: 'room-3',
    category: 'ROOM',
    title: 'Phòng Trọ Yên Tĩnh Gần Sông Hương',
    city: 'Huế',
    district: 'Thuận Hóa',
    address: '48 Lê Lợi, Thuận Hóa, Huế',
    price: 1800000,
    priceLabel: '1.8 triệu / tháng',
    area: 25,
    amenities: ['Điều hòa', 'Wifi'],
    images: [
      {
        url: 'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=900&q=80',
        caption: 'Phòng gọn gàng, sạch sẽ',
      },
    ],
    description: 'Khu dân cư an ninh, gần trường học và trung tâm thành phố Huế.',
  },
  {
    id: 'stay-1',
    category: 'HOTEL',
    title: 'Boutique Hotel Phố Cổ Hoàn Kiếm',
    city: 'Hà Nội',
    district: 'Hoàn Kiếm',
    address: '34 Hàng Bè, Hoàn Kiếm, Hà Nội',
    price: 1150000,
    priceLabel: '1.15 triệu / đêm',
    area: 30,
    stars: 4,
    amenities: ['Điều hòa', 'Wifi', 'Ăn sáng'],
    images: [
      {
        url: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=900&q=80',
        caption: 'Phòng nghỉ tiêu chuẩn khách sạn',
      },
    ],
    description: 'Vị trí trung tâm phố cổ, nhận phòng linh hoạt, không thu cọc trước.',
  },
  {
    id: 'stay-2',
    category: 'RESORT',
    title: 'Lagoon & Beach Resort Lăng Cô',
    city: 'Huế',
    district: 'Lăng Cô',
    address: 'Biển Lăng Cô, Huế',
    price: 2400000,
    priceLabel: '2.4 triệu / đêm',
    area: 54,
    stars: 5,
    amenities: ['Điều hòa', 'Wifi', 'Bể bơi', 'Bãi đỗ xe', 'Ăn sáng'],
    images: [
      {
        url: 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=900&q=80',
        caption: 'Hồ bơi & không gian nghỉ dưỡng',
      },
    ],
    description: 'Không gian nghỉ dưỡng ven biển yên bình, phù hợp gia đình và cặp đôi.',
  },
  {
    id: 'stay-3',
    category: 'HOTEL',
    title: 'City Center Suite Quận 1',
    city: 'TP. Hồ Chí Minh',
    district: 'Quận 1',
    address: '89 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh',
    price: 1650000,
    priceLabel: '1.65 triệu / đêm',
    area: 35,
    stars: 4,
    amenities: ['Điều hòa', 'Wifi', 'Bể bơi', 'Ăn sáng'],
    images: [
      {
        url: 'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=900&q=80',
        caption: 'Phòng suite hiện đại trung tâm',
      },
    ],
    description: 'Gần các tuyến phố đi bộ, nhà hàng và trung tâm thương mại.',
  },
];

function matchPriceRange(price, range) {
  switch (range) {
    case 'UNDER_2M':
      return price < 2000000;
    case '2M_TO_4M':
      return price >= 2000000 && price <= 4000000;
    case '4M_TO_6M':
      return price > 4000000 && price <= 6000000;
    case 'OVER_6M':
      return price > 6000000;
    default:
      return true;
  }
}

export default function Home() {
  const navigate = useNavigate();
  const cityScrollRef = useRef(null);

  const [listings] = useState(INITIAL_LISTINGS);
  const [category, setCategory] = useState('ALL');
  const [city, setCity] = useState('ALL');
  const [district, setDistrict] = useState('ALL');
  const [priceRange, setPriceRange] = useState('ALL');
  const [selectedAmenities, setSelectedAmenities] = useState([]);
  const [sortBy, setSortBy] = useState('featured');
  const [savedIds, setSavedIds] = useState([]);
  const [onlySaved, setOnlySaved] = useState(false);
  const [selectedListing, setSelectedListing] = useState(null);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [toasts, setToasts] = useState([]);

  const showToast = (message) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2800);
  };

  const availableDistricts = useMemo(() => {
    if (city === 'ALL') {
      return Object.values(DISTRICTS_BY_CITY).flat();
    }
    return DISTRICTS_BY_CITY[city] || [];
  }, [city]);

  const handleCityChange = (e) => {
    setCity(e.target.value);
    setDistrict('ALL');
  };

  const toggleAmenity = (amenity) => {
    setSelectedAmenities((prev) =>
      prev.includes(amenity) ? prev.filter((a) => a !== amenity) : [...prev, amenity]
    );
  };

  const toggleSaved = (id, e) => {
    if (e) e.stopPropagation();
    setSavedIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((item) => item !== id) : [...prev, id];
      showToast(exists ? 'Đã bỏ lưu khỏi danh sách yêu thích' : 'Đã lưu vào danh sách yêu thích');
      return next;
    });
  };

  const resetAllFilters = () => {
    setCategory('ALL');
    setCity('ALL');
    setDistrict('ALL');
    setPriceRange('ALL');
    setSelectedAmenities([]);
    setOnlySaved(false);
    setSortBy('featured');
  };

  const filterByFeaturedCity = (selectedCity) => {
    setCity(selectedCity);
    setDistrict('ALL');
    document.getElementById('danh-sach-cho-o')?.scrollIntoView({ behavior: 'smooth' });
    showToast(`Đang lọc chỗ ở tại ${selectedCity}`);
  };

  const filteredListings = useMemo(() => {
    const list = listings.filter((item) => {
      if (category !== 'ALL' && item.category !== category) return false;
      if (city !== 'ALL' && item.city !== city) return false;
      if (district !== 'ALL' && item.district !== district) return false;
      if (!matchPriceRange(item.price, priceRange)) return false;
      if (onlySaved && !savedIds.includes(item.id)) return false;
      if (
        selectedAmenities.length > 0 &&
        !selectedAmenities.every((am) => item.amenities.includes(am))
      ) {
        return false;
      }
      return true;
    });

    if (sortBy === 'price-asc') return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === 'price-desc') return [...list].sort((a, b) => b.price - a.price);
    if (sortBy === 'area-desc') return [...list].sort((a, b) => b.area - a.area);
    return list;
  }, [
    listings,
    category,
    city,
    district,
    priceRange,
    onlySaved,
    savedIds,
    selectedAmenities,
    sortBy,
  ]);

  const rooms = filteredListings.filter((item) => item.category === 'ROOM');
  const stays = filteredListings.filter(
    (item) => item.category === 'HOTEL' || item.category === 'RESORT'
  );

  useEffect(() => {
    if (selectedListing) {
      setPhotoIndex(0);
    }
  }, [selectedListing]);

  const openDetailModal = (item) => {
    setSelectedListing(item);
    setPhotoIndex(0);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    document.getElementById('danh-sach-cho-o')?.scrollIntoView({ behavior: 'smooth' });
  };

  const renderCard = (item) => {
    const isSaved = savedIds.includes(item.id);
    const cover = item.images?.[0]?.url || 'https://placehold.co/800x500?text=ATB+LAND';

    return (
      <article
        key={item.id}
        onClick={() => openDetailModal(item)}
        className="group flex cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition hover:border-teal-500 hover:shadow-lg"
      >
        <div>
          <div className="relative h-48 overflow-hidden bg-slate-100">
            <img
              src={cover}
              alt={item.title}
              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
            />
            <button
              type="button"
              onClick={(e) => toggleSaved(item.id, e)}
              aria-label="Lưu yêu thích"
              className="absolute right-3 top-3 rounded-full bg-white/90 p-2 shadow-sm transition hover:bg-white"
            >
              <svg
                className={`h-4 w-4 ${isSaved ? 'fill-current text-rose-500' : 'text-slate-400'}`}
                viewBox="0 0 24 24"
                fill={isSaved ? 'currentColor' : 'none'}
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
              </svg>
            </button>
          </div>

          <div className="p-4">
            <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>
                {item.district}, {item.city}
              </span>
              <span>{item.area} m²</span>
            </div>
            <h3 className="line-clamp-2 text-base font-bold text-slate-900 transition group-hover:text-teal-700">
              {item.title}
            </h3>
            <p className="mt-1 line-clamp-2 text-xs text-slate-500">{item.address}</p>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {item.amenities.slice(0, 3).map((am) => (
                <span
                  key={am}
                  className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600"
                >
                  {am}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-4 py-3">
          <span className="text-sm font-extrabold text-teal-700">{item.priceLabel}</span>
          <span className="text-xs font-bold text-slate-700 group-hover:text-teal-700">
            Xem chi tiết →
          </span>
        </div>
      </article>
    );
  };

  const activePhotos = selectedListing?.images || [];
  const currentPhoto = activePhotos[photoIndex] || activePhotos[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 antialiased">
      {/* Toast */}
      <div className="pointer-events-none fixed right-4 top-5 z-50 flex w-full max-w-sm flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="rounded-xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-lg sm:text-sm"
          >
            {t.message}
          </div>
        ))}
      </div>

      <HeroSearch
        totalListings={listings.length}
        category={category}
        onCategoryChange={setCategory}
        city={city}
        onCityChange={handleCityChange}
        district={district}
        onDistrictChange={setDistrict}
        availableDistricts={availableDistricts}
        priceRange={priceRange}
        onPriceRangeChange={setPriceRange}
        selectedAmenities={selectedAmenities}
        onToggleAmenity={toggleAmenity}
        onResetFilters={resetAllFilters}
        onSearchSubmit={handleSearchSubmit}
      />

      <NearbyMapSection />

      {/* 3. THÀNH PHỐ NỔI BẬT */}
      <section id="thanh-pho-noi-bat" className="border-b border-slate-200 bg-white py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
                Khám phá theo điểm đến
              </span>
              <h2 className="mt-1 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                Thành phố nổi bật
              </h2>
            </div>
            <p className="text-sm text-slate-500">
              Bấm vào từng thẻ thành phố để lọc nhanh quỹ phòng trọ, khách sạn &amp; resort
            </p>
          </div>

          <div ref={cityScrollRef} className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {FEATURED_CITIES.map((cityItem) => (
              <div
                key={cityItem.name}
                onClick={() => filterByFeaturedCity(cityItem.name)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') filterByFeaturedCity(cityItem.name);
                }}
                className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-5 transition hover:border-teal-500 hover:bg-white hover:shadow-lg"
              >
                <div>
                  <div className="relative mb-4 h-36 overflow-hidden rounded-xl bg-slate-200">
                    <img
                      src={cityItem.image}
                      alt={cityItem.name}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/20 to-transparent" />
                    <div className="absolute left-3 top-3">
                      <span className="rounded-lg bg-white/90 px-2.5 py-1 text-xs font-bold text-teal-800">
                        {cityItem.region}
                      </span>
                    </div>
                    <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 text-white">
                      <h3 className="truncate text-xl font-extrabold">{cityItem.name}</h3>
                      <span className="shrink-0 rounded-lg bg-emerald-500/90 px-2.5 py-1 text-xs font-bold">
                        {cityItem.available}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600">
                    <strong className="text-slate-800">Khu vực trọng điểm:</strong> {cityItem.districts}.
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-200/80 pt-3 text-xs">
                  <span className="text-slate-600">
                    Giá phổ biến: <strong className="text-sm text-teal-700">{cityItem.priceRange}</strong>
                  </span>
                  <span className="font-bold text-teal-700 transition group-hover:translate-x-1">
                    Xem phòng →
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. DANH SÁCH CHỖ Ở */}
      <div
        id="danh-sach-cho-o"
        className="mx-auto max-w-7xl space-y-16 px-4 py-12 sm:px-6 sm:py-16 lg:px-8"
      >
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:p-5">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
              Cập nhật quỹ phòng theo thời gian thực
            </span>
            <p className="mt-0.5 text-sm font-bold text-slate-900 sm:text-base">
              Hiển thị {rooms.length} phòng trọ &amp; căn hộ và {stays.length} khách sạn &amp; resort
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setOnlySaved((prev) => !prev)}
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                onlySaved
                  ? 'border-rose-300 bg-rose-50 text-rose-600'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-rose-200 hover:bg-rose-50'
              }`}
            >
              <svg className="h-4 w-4 fill-current text-rose-500" viewBox="0 0 24 24">
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
              </svg>
              <span>Đã lưu ({savedIds.length})</span>
            </button>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sắp xếp chỗ ở"
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-teal-600 sm:text-sm"
            >
              <option value="featured">Đề xuất nổi bật</option>
              <option value="price-asc">Giá: Thấp đến cao</option>
              <option value="price-desc">Giá: Cao đến thấp</option>
              <option value="area-desc">Diện tích: Rộng nhất</option>
            </select>
          </div>
        </div>

        {/* KHU VỰC 1: PHÒNG TRỌ & CĂN HỘ */}
        <section id="danh-sach-phong-tro" className="scroll-mt-24">
          <div className="mb-6 flex flex-col justify-between gap-3 border-b-2 border-teal-600/20 pb-4 sm:flex-row sm:items-end">
            <div>
              <span className="inline-block rounded-lg bg-teal-100 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-teal-700">
                Thuê dài hạn theo tháng • Hẹn lịch xem phòng
              </span>
              <h2 className="mt-1.5 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                Phòng trọ &amp; Căn hộ
              </h2>
              <p className="mt-1 text-sm font-semibold text-teal-700">
                {rooms.length} phòng trọ &amp; căn hộ
              </p>
            </div>
            <p className="text-xs text-slate-500 sm:text-sm">
              Minh bạch giá/tháng, điện nước &amp; đặt lịch xem trực tiếp
            </p>
          </div>

          {rooms.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {rooms.map(renderCard)}
            </div>
          ) : (
            <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-12 text-center">
              <h3 className="text-base font-bold text-slate-900">
                Không có phòng trọ &amp; căn hộ phù hợp
              </h3>
              <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                Thử đổi thành phố, mức giá hoặc đặt lại bộ lọc để xem các phòng trọ &amp; căn hộ khác.
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="mt-4 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 sm:text-sm"
              >
                Đặt lại bộ lọc
              </button>
            </div>
          )}
        </section>

        {/* KHU VỰC 2: KHÁCH SẠN & RESORT */}
        <section id="danh-sach-ks-resort" className="scroll-mt-24">
          <div className="mb-6 flex flex-col justify-between gap-3 border-b-2 border-teal-600/25 pb-4 sm:flex-row sm:items-end">
            <div>
              <span className="inline-block rounded-lg bg-teal-100 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-teal-700">
                Lưu trú theo đêm • Không thu cọc trước
              </span>
              <h2 className="mt-1.5 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                Khách sạn &amp; Resort
              </h2>
              <p className="mt-1 text-sm font-semibold text-teal-700">
                {stays.length} khách sạn &amp; resort
              </p>
            </div>
            <p className="text-xs text-slate-500 sm:text-sm">
              Hiển thị giá/đêm, hạng sao &amp; thanh toán trực tiếp tại nơi ở
            </p>
          </div>

          {stays.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {stays.map(renderCard)}
            </div>
          ) : (
            <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-12 text-center">
              <h3 className="text-base font-bold text-slate-900">
                Không có khách sạn &amp; resort phù hợp
              </h3>
              <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                Thử đổi thành phố, mức giá hoặc đặt lại bộ lọc để xem các khách sạn &amp; resort khác.
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="mt-4 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 sm:text-sm"
              >
                Đặt lại bộ lọc
              </button>
            </div>
          )}
        </section>
      </div>

      {/* 5. CAM KẾT PHÁP LÝ & DÀNH CHO CHỦ TRỌ */}
      <section id="danh-cho-chu-tro" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="mb-12 rounded-3xl bg-slate-900 p-6 text-white shadow-xl sm:p-10">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <span className="mb-3 inline-block rounded-full border border-teal-500/30 bg-teal-500/20 px-3 py-1 text-xs font-bold text-teal-300">
                DÀNH CHO CHỦ TRỌ &amp; NHÀ ĐẦU TƯ
              </span>
              <h2 className="text-2xl font-extrabold leading-snug sm:text-3xl">
                Quản lý phòng trống, bộ sưu tập ảnh &amp; lịch hẹn xem phòng tập trung
              </h2>
              <p className="mt-3 text-sm text-slate-300 sm:text-base">
                Đăng tin trực tiếp trên giao diện hiện đại, tải nhiều góc ảnh thực tế, bật/tắt trạng thái phòng chỉ với 1 chạm và tiếp nhận lịch hẹn xem phòng rõ ràng.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => navigate('/register-enterprise')}
                  className="rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-bold text-white shadow-md transition hover:bg-teal-700"
                >
                  Đăng tin cho thuê ngay
                </button>
                <a
                  href="#cam-ket-phap-ly"
                  className="rounded-xl bg-white/10 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
                >
                  Xem quy chế vận hành
                </a>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-5">
              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur">
                <div className="text-sm font-bold text-teal-300">Chủ trọ Xác thực</div>
                <p className="mt-1 text-xs text-slate-200">
                  Gắn huy hiệu uy tín khi xác minh thông tin chủ sở hữu hoặc hợp đồng quản lý.
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur">
                <div className="text-sm font-bold text-teal-300">Tự động ẩn sau 21 ngày</div>
                <p className="mt-1 text-xs text-slate-200">
                  Yêu cầu xác nhận còn phòng định kỳ để đảm bảo dữ liệu luôn chính xác.
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur">
                <div className="text-sm font-bold text-teal-300">Ảnh thực tế đa góc nhìn</div>
                <p className="mt-1 text-xs text-slate-200">
                  Hiển thị đầy đủ không gian phòng, khu bếp, nhà vệ sinh và ban công trước khi hẹn xem.
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur">
                <div className="text-sm font-bold text-teal-300">Báo cáo tin sai sự thật</div>
                <p className="mt-1 text-xs text-slate-200">
                  Cơ chế tiếp nhận phản hồi từ người tìm thuê để kiểm duyệt và xử lý kịp thời.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div id="cam-ket-phap-ly" className="pt-2">
          <div className="mx-auto mb-8 max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
              Minh bạch &amp; An toàn
            </span>
            <h2 className="mt-1 text-2xl font-extrabold text-slate-900 sm:text-3xl">
              Cam kết chống tin ảo &amp; Tuân thủ pháp lý
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              ATB LAND xây dựng quy chuẩn vận hành rõ ràng, bảo vệ quyền lợi người thuê, chủ trọ và tuân thủ quy định pháp luật tại Việt Nam.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 font-bold text-emerald-600">
                01
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Chống tin ảo &amp; Môi giới mạo danh
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Kiểm duyệt nội dung trước khi đăng, yêu cầu xác thực thông tin chủ cho thuê, tự động ẩn tin sau 21 ngày nếu không xác nhận còn trống và hỗ trợ nút báo cáo tin sai sự thật.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 font-bold text-indigo-600">
                02
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Minh bạch chi phí &amp; Quy chế hoạt động
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Công khai giá thuê, giá điện/nước và tiện ích ngay trên tin đăng; quy định rõ quy trình hẹn xem phòng trực tiếp, trao đổi trực tiếp với chủ trọ và cơ chế hỗ trợ giải quyết khiếu nại.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 font-bold text-amber-600">
                03
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Tuân thủ TMĐT &amp; Bảo vệ dữ liệu cá nhân
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Hướng tới đăng ký sàn/website thương mại điện tử theo quy định hiện hành và áp dụng chính sách bảo vệ dữ liệu cá nhân (như họ tên, số điện thoại, lịch hẹn) an toàn, đúng mục đích.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6. MODAL CHI TIẾT */}
      {selectedListing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/75 p-3 backdrop-blur-xs sm:p-5"
          role="dialog"
          aria-modal="true"
        >
          <div className="my-auto w-full max-w-4xl overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4 sm:px-6">
              <div>
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-bold text-teal-700">
                    {selectedListing.category}
                  </span>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                    ✓ Xác thực chính chủ
                  </span>
                </div>
                <h3 className="text-lg font-extrabold text-slate-900 sm:text-xl">
                  {selectedListing.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedListing(null)}
                aria-label="Đóng chi tiết"
                className="rounded-xl p-2 text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800"
              >
                <svg
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="max-h-[80vh] space-y-5 overflow-y-auto p-5 sm:p-6">
              <div className="space-y-3">
                <div className="relative aspect-[16/9] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 sm:aspect-[16/8]">
                  <img
                    src={currentPhoto?.url}
                    alt={currentPhoto?.caption || selectedListing.title}
                    className="h-full w-full object-cover"
                  />
                  {activePhotos.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setPhotoIndex((i) => (i - 1 + activePhotos.length) % activePhotos.length)
                        }
                        aria-label="Ảnh trước"
                        className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2.5 text-slate-800 shadow-md transition hover:bg-white"
                      >
                        <svg
                          className="h-5 w-5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.4"
                          viewBox="0 0 24 24"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPhotoIndex((i) => (i + 1) % activePhotos.length)}
                        aria-label="Ảnh tiếp theo"
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2.5 text-slate-800 shadow-md transition hover:bg-white"
                      >
                        <svg
                          className="h-5 w-5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.4"
                          viewBox="0 0 24 24"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                        </svg>
                      </button>
                    </>
                  )}
                  <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
                    <span className="rounded-full bg-slate-900/75 px-3 py-1 text-xs font-semibold text-white">
                      {currentPhoto?.caption || selectedListing.title}
                    </span>
                    <span className="rounded-full bg-slate-900/75 px-3 py-1 text-xs font-bold text-white">
                      {photoIndex + 1} / {activePhotos.length}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2.5">
                  {activePhotos.map((img, idx) => (
                    <button
                      key={img.url + idx}
                      type="button"
                      onClick={() => setPhotoIndex(idx)}
                      className={`h-16 overflow-hidden rounded-xl border-2 transition ${
                        idx === photoIndex
                          ? 'border-teal-600'
                          : 'border-transparent opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img src={img.url} alt={img.caption} className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="text-2xl font-extrabold text-teal-700">
                    {selectedListing.priceLabel}
                  </div>
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                    Không thu cọc trước
                  </span>
                </div>
                <p className="text-sm font-medium text-slate-600">{selectedListing.address}</p>
                <p className="text-sm leading-relaxed text-slate-600">
                  {selectedListing.description}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}