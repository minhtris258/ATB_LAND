import { useEffect, useState, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  LocateFixed,
  Building2,
  Palmtree,
  Home,
  Hotel,
  Compass,
  MapPin,
  ArrowUpRight,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { formatVND } from '../../lib/utils';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const DEFAULT_CENTER = { lat: 16.4637, lng: 107.5905 }; // Trung tâm TP Huế

const CATEGORY_META = {
  HOMESTAY: {
    label: 'Homestay',
    color: '#0d9488',
    badgeBg: 'bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-600/20',
  },
  RESORT: {
    label: 'Resort',
    color: '#4f46e5',
    badgeBg: 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-600/20',
  },
  HOTEL: {
    label: 'Khách sạn',
    color: '#0284c7',
    badgeBg: 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/20',
  },
  RENTAL_ROOM: {
    label: 'Phòng trọ',
    color: '#d97706',
    badgeBg: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20',
  },
};

function createPricePinIcon(place, isSelected = false) {
  const meta = CATEGORY_META[place.category] || CATEGORY_META.HOMESTAY;
  const shortPrice =
    place.price >= 1000000
      ? `${(place.price / 1000000).toFixed(1).replace('.0', '')}tr`
      : `${Math.round(place.price / 1000)}k`;

  return L.divIcon({
    className: 'custom-price-pin',
    html: `
      <div style="
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: ${isSelected ? '#0f172a' : '#ffffff'};
        color: ${isSelected ? '#ffffff' : '#0f172a'};
        padding: 5px 10px;
        border-radius: 9999px;
        font-size: 12px;
        font-weight: 800;
        letter-spacing: -0.01em;
        white-space: nowrap;
        box-shadow: ${isSelected
        ? '0 10px 25px -5px rgba(15, 23, 42, 0.45), 0 0 0 3px rgba(13, 148, 136, 0.35)'
        : '0 4px 12px rgba(15, 23, 42, 0.16), 0 0 0 1px rgba(15, 23, 42, 0.08)'
      };
        transform: ${isSelected ? 'scale(1.14) translateY(-2px)' : 'scale(1)'};
        transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      ">
        <span style="
          width: 7px;
          height: 7px;
          border-radius: 9999px;
          background: ${meta.color};
          margin-right: 5px;
          flex-shrink: 0;
        "></span>
        ${shortPrice}
      </div>
    `,
    iconSize: [64, 30],
    iconAnchor: [32, 15],
  });
}

const userLocationIcon = L.divIcon({
  className: 'user-gps-pin',
  html: `
    <div style="position:relative;width:20px;height:20px;display:flex;align-items:center;justify-content:center;">
      <span style="position:absolute;inset:-8px;border-radius:9999px;background:rgba(13,148,136,0.22);animation:ping 2s cubic-bezier(0,0,0.2,1) infinite;"></span>
      <span style="position:relative;width:16px;height:16px;border-radius:9999px;background:#0d9488;border:3px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.3);"></span>
    </div>
  `,
  iconSize: [20, 20],
  iconAnchor: [10, 10],
});

function MapController({ viewTarget }) {
  const map = useMap();
  useEffect(() => {
    if (!viewTarget) return;
    const targetZoom = viewTarget.zoom || map.getZoom();
    // Dịch tâm lên trên 115px để Popup hiển thị trọn vẹn, không chạm mép trên
    const targetPoint = map.project([viewTarget.lat, viewTarget.lng], targetZoom).subtract([0, 115]);
    const shiftedLatLng = map.unproject(targetPoint, targetZoom);

    map.flyTo(shiftedLatLng, targetZoom, {
      animate: true,
      duration: 0.65,
    });
  }, [viewTarget, map]);
  return null;
}

export default function NearbyMapSection() {
  const [userLocation, setUserLocation] = useState(DEFAULT_CENTER);
  const [mapView, setMapView] = useState({ ...DEFAULT_CENTER, zoom: 13, ts: 0 });
  const [selectedPlaceKey, setSelectedPlaceKey] = useState(null);

  const [radiusKm, setRadiusKm] = useState(5);
  const [selectedType, setSelectedType] = useState('ALL');
  const [summary, setSummary] = useState({
    totalAll: 0,
    HOMESTAY: 0,
    RESORT: 0,
    HOTEL: 0,
    RENTAL_ROOM: 0,
  });
  const [places, setPlaces] = useState([]);
  const [loading, setLoading] = useState(false);
  const [gpsStatus, setGpsStatus] = useState('Đang dùng vị trí mặc định (TP. Huế)');

  const markerRefs = useRef({});
  const cardRefs = useRef({});

  const detectMyLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsStatus('Trình duyệt không hỗ trợ GPS');
      return;
    }
    setGpsStatus('Đang xác định vị trí của bạn...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setUserLocation(coords);
        setMapView({ ...coords, zoom: 14, ts: Date.now() });
        setSelectedPlaceKey(null);
        setGpsStatus('Đã cập nhật theo vị trí GPS của bạn');
      },
      () => {
        setGpsStatus('Chưa cấp quyền GPS • Đang xem quanh trung tâm Huế');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, []);

  useEffect(() => {
    detectMyLocation();
  }, [detectMyLocation]);

  useEffect(() => {
    let cancelled = false;
    async function fetchNearby() {
      setLoading(true);
      try {
        const res = await fetch(
          `${API_BASE}/map/nearby?lat=${userLocation.lat}&lng=${userLocation.lng}&radiusKm=${radiusKm}&type=${selectedType}`
        );
        const json = await res.json();
        if (!cancelled && json.success) {
          setSummary(json.summary);
          setPlaces(json.data || []);
        }
      } catch {
        // Bỏ qua lỗi mạng tạm thời
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchNearby();
    return () => {
      cancelled = true;
    };
  }, [userLocation.lat, userLocation.lng, radiusKm, selectedType]);

  const handleSelectPlace = (place) => {
    if (!place.lat || !place.lng) return;
    const key = `${place.entityType}-${place._id}`;
    setSelectedPlaceKey(key);
    setMapView({ lat: place.lat, lng: place.lng, zoom: 15, ts: Date.now() });

    const marker = markerRefs.current[key];
    if (marker) {
      marker.openPopup();
    }
  };

  const handleMarkerClick = (key) => {
    setSelectedPlaceKey(key);
    const cardEl = cardRefs.current[key];
    if (cardEl) {
      cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const filterPills = [
    { key: 'ALL', label: 'Tất cả', count: summary.totalAll, icon: Compass },
    { key: 'HOMESTAY', label: 'Homestay', count: summary.HOMESTAY, icon: Building2 },
    { key: 'RESORT', label: 'Resort', count: summary.RESORT, icon: Palmtree },
    { key: 'HOTEL', label: 'Khách sạn', count: summary.HOTEL, icon: Hotel },
    { key: 'RENTAL_ROOM', label: 'Phòng trọ', count: summary.RENTAL_ROOM, icon: Home },
  ];

  const getPlaceImage = (place) =>
    place.coverImage || place.image || place.thumbnail || place.media?.[0]?.url || null;

  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Tùy chỉnh CSS Popup Leaflet cho giao diện thẻ tràn viền hiện đại */}
      <style>{`
        .atb-modern-popup .leaflet-popup-content-wrapper {
          padding: 0;
          border-radius: 16px;
          overflow: hidden;
          box-shadow: 0 20px 25px -5px rgba(15, 23, 42, 0.18), 0 8px 10px -6px rgba(15, 23, 42, 0.1);
          border: 1px solid rgba(226, 232, 240, 0.9);
        }
        .atb-modern-popup .leaflet-popup-content {
          margin: 0;
          width: 260px !important;
        }
        .atb-modern-popup .leaflet-popup-tip {
          background: #ffffff;
        }
        .atb-modern-popup a.leaflet-popup-close-button {
          top: 8px;
          right: 8px;
          width: 26px;
          height: 26px;
          border-radius: 9999px;
          background: rgba(15, 23, 42, 0.65);
          color: #ffffff;
          font-size: 16px;
          line-height: 24px;
          text-align: center;
          backdrop-filter: blur(4px);
          transition: background 0.15s;
        }
        .atb-modern-popup a.leaflet-popup-close-button:hover {
          background: rgba(15, 23, 42, 0.9);
          color: #ffffff;
        }
      `}</style>

      <div className="overflow-hidden rounded-[28px] border border-slate-200/80 bg-white shadow-[0_12px_40px_-15px_rgba(15,23,42,0.08)]">
        {/* Top Bar: Tiêu đề + Bộ lọc Pill + Bán kính */}
        <div className="border-b border-slate-100 bg-gradient-to-b from-slate-50/80 to-white px-5 py-5 sm:px-7">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-[11px] font-bold tracking-wide text-teal-700 uppercase">
                <Sparkles size={13} />
                Khám phá trực quan
              </div>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-[26px]">
                Chỗ ở quanh bạn
              </h2>
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 sm:text-sm">
                <span className="inline-block h-2 w-2 rounded-full bg-teal-500" />
                <span>{gpsStatus}</span>
                <span className="text-slate-300">•</span>
                <span>
                  Có <strong className="font-bold text-slate-900">{summary.totalAll}</strong> lựa chọn
                  trong <strong className="font-bold text-teal-700">{radiusKm} km</strong>
                </span>
              </p>
            </div>

            {/* Cụm chọn bán kính & Định vị GPS */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 shadow-2xs">
                <SlidersHorizontal size={15} className="text-slate-400" />
                <select
                  value={radiusKm}
                  onChange={(e) => setRadiusKm(Number(e.target.value))}
                  className="bg-transparent text-xs font-bold text-slate-800 outline-none sm:text-sm"
                >
                  <option value={2}>Bán kính 2 km</option>
                  <option value={5}>Bán kính 5 km</option>
                  <option value={10}>Bán kính 10 km</option>
                  <option value={20}>Bán kính 20 km</option>
                </select>
              </div>

              <button
                type="button"
                onClick={detectMyLocation}
                className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700 active:scale-[0.98] sm:text-sm"
              >
                <LocateFixed size={16} />
                Vị trí của tôi
              </button>
            </div>
          </div>

          {/* Thanh Pill Filter hiện đại, gọn gàng */}
          <div className="mt-5 flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {filterPills.map((item) => {
              const IconComp = item.icon;
              const active = selectedType === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setSelectedType(item.key);
                    setSelectedPlaceKey(null);
                  }}
                  className={`group inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-all sm:text-sm ${active
                      ? 'bg-teal-700 text-white shadow-md shadow-teal-700/20'
                      : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                >
                  <IconComp
                    size={15}
                    className={active ? 'text-teal-200' : 'text-slate-400 group-hover:text-teal-600'}
                  />
                  <span>{item.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${active
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 text-slate-600 group-hover:bg-slate-200/70'
                      }`}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Split View: Bản đồ bên trái (8 cột) + Danh sách thẻ có ảnh bên phải (4 cột) */}
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Cột Bản đồ */}
          <div className="relative h-[440px] lg:col-span-8 lg:h-[560px]">
            <MapContainer
              center={[userLocation.lat, userLocation.lng]}
              zoom={13}
              className="z-10 h-full w-full"
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <MapController viewTarget={mapView} />

              {/* Vị trí hiện tại & vùng phủ bán kính */}
              <Marker position={[userLocation.lat, userLocation.lng]} icon={userLocationIcon}>
                <Popup className="atb-modern-popup">
                  <div className="px-4 py-3 text-xs font-bold text-slate-900">
                    Vị trí hiện tại của bạn
                  </div>
                </Popup>
              </Marker>
              <Circle
                center={[userLocation.lat, userLocation.lng]}
                radius={radiusKm * 1000}
                pathOptions={{
                  color: '#0d9488',
                  weight: 1.5,
                  dashArray: '6 6',
                  fillColor: '#0d9488',
                  fillOpacity: 0.06,
                }}
              />

              {/* Các ghim phòng */}
              {places.map((place) => {
                if (!place.lat || !place.lng) return null;
                const key = `${place.entityType}-${place._id}`;
                const isSelected = selectedPlaceKey === key;
                const imgUrl = getPlaceImage(place);

                return (
                  <Marker
                    key={key}
                    position={[place.lat, place.lng]}
                    icon={createPricePinIcon(place, isSelected)}
                    zIndexOffset={isSelected ? 1000 : 0}
                    ref={(el) => {
                      if (el) {
                        markerRefs.current[key] = el;
                      } else {
                        delete markerRefs.current[key];
                      }
                    }}
                    eventHandlers={{
                      click: () => handleMarkerClick(key),
                    }}
                  >
                    <Popup
                      className="atb-modern-popup"
                      autoPanPaddingTopLeft={[30, 130]}
                      autoPanPaddingBottomRight={[30, 30]}
                    >
                      <div className="bg-white">
                        {/* Ảnh tràn viền */}
                        <div className="relative h-32 w-full bg-slate-100">
                          {imgUrl ? (
                            <img
                              src={imgUrl}
                              alt={place.title}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-teal-700 to-slate-900 text-xs font-extrabold tracking-wider text-white">
                              ATB LAND
                            </div>
                          )}
                          <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/50 to-transparent" />
                          <span
                            className={`absolute left-2.5 top-2.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold backdrop-blur-md ${CATEGORY_META[place.category]?.badgeBg || 'bg-white/90 text-slate-800'
                              }`}
                          >
                            {CATEGORY_META[place.category]?.label || place.category}
                          </span>
                          <span className="absolute bottom-2 right-2.5 rounded-md bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs">
                            Cách {place.distanceKm} km
                          </span>
                        </div>

                        {/* Nội dung Popup */}
                        <div className="p-3.5">
                          <h3 className="line-clamp-2 text-[13px] font-extrabold leading-snug text-slate-900">
                            {place.title}
                          </h3>
                          <p className="mt-1 flex items-center gap-1 truncate text-[11px] text-slate-500">
                            <MapPin size={11} className="shrink-0 text-slate-400" />
                            <span className="truncate">{place.address}</span>
                          </p>

                          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                            <div>
                              <span className="text-sm font-extrabold text-teal-700">
                                {formatVND(place.price)}
                              </span>
                              <span className="text-[11px] text-slate-400">/{place.priceLabel}</span>
                            </div>
                            <Link
                              to={
                                place.entityType === 'RENTAL_ROOM'
                                  ? `/rental-rooms/${place.slug || place._id}`
                                  : `/accommodation/${place.slug || place._id}`
                              }
                              className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3 py-1.5 text-[11px] font-bold !text-white shadow-xs transition hover:bg-teal-800"
                            >
                              Chi tiết
                              <ArrowUpRight size={13} />
                            </Link>
                          </div>
                        </div>
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
            </MapContainer>

            {/* Nút GPS nổi góc dưới bên phải bản đồ */}
            <button
              type="button"
              onClick={detectMyLocation}
              title="Về vị trí của tôi"
              className="absolute bottom-5 right-4 z-20 flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-lg transition hover:bg-teal-50 hover:text-teal-700"
            >
              <LocateFixed size={18} />
            </button>
          </div>

          {/* Cột Danh sách chỗ ở bên phải */}
          <div className="flex max-h-[560px] flex-col border-t border-slate-100 bg-slate-50/40 lg:col-span-4 lg:border-l lg:border-t-0">
            <div className="flex items-center justify-between border-b border-slate-100 bg-white px-4 py-3">
              <span className="text-xs font-bold tracking-wide text-slate-500 uppercase">
                Danh sách đề xuất ({places.length})
              </span>
              <span className="text-[11px] text-slate-400">Chạm để xem trên bản đồ</span>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
              {loading ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="flex animate-pulse gap-3 rounded-2xl border border-slate-100 bg-white p-3"
                  >
                    <div className="h-20 w-24 shrink-0 rounded-xl bg-slate-200" />
                    <div className="flex-1 space-y-2 py-1">
                      <div className="h-3 w-1/3 rounded bg-slate-200" />
                      <div className="h-4 w-4/5 rounded bg-slate-200" />
                      <div className="h-3 w-2/3 rounded bg-slate-200" />
                    </div>
                  </div>
                ))
              ) : places.length === 0 ? (
                <div className="flex h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center">
                  <Compass size={32} className="text-slate-300" />
                  <p className="mt-2 text-sm font-bold text-slate-700">Chưa tìm thấy chỗ ở phù hợp</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Thử mở rộng bán kính lên 10–20 km hoặc chọn mục &ldquo;Tất cả&rdquo;.
                  </p>
                </div>
              ) : (
                places.map((place) => {
                  const key = `${place.entityType}-${place._id}`;
                  const isSelected = selectedPlaceKey === key;
                  const imgUrl = getPlaceImage(place);

                  return (
                    <div
                      key={key}
                      ref={(el) => {
                        if (el) cardRefs.current[key] = el;
                      }}
                      onClick={() => handleSelectPlace(place)}
                      className={`group flex cursor-pointer gap-3.5 rounded-2xl border p-3 transition-all ${isSelected
                          ? 'border-teal-600 bg-white shadow-md shadow-teal-900/5 ring-2 ring-teal-600/15'
                          : 'border-slate-200/70 bg-white hover:border-teal-300 hover:shadow-sm'
                        }`}
                    >
                      {/* Thumbnail ảnh bên trái thẻ */}
                      <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                        {imgUrl ? (
                          <img
                            src={imgUrl}
                            alt={place.title}
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-teal-700 to-slate-800 text-[10px] font-extrabold text-white">
                            ATB LAND
                          </div>
                        )}
                        <span className="absolute bottom-1 left-1 rounded-md bg-slate-900/75 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs">
                          {place.distanceKm} km
                        </span>
                      </div>

                      {/* Thông tin bên phải thẻ */}
                      <div className="flex min-w-0 flex-1 flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between gap-1.5">
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${CATEGORY_META[place.category]?.badgeBg || 'bg-slate-100 text-slate-700'
                                }`}
                            >
                              {CATEGORY_META[place.category]?.label || place.category}
                            </span>
                            {isSelected && (
                              <span className="text-[10px] font-bold text-teal-700">Đang xem</span>
                            )}
                          </div>

                          <h3 className="mt-1 line-clamp-1 text-sm font-bold text-slate-900 group-hover:text-teal-700">
                            {place.title}
                          </h3>
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
                            {place.address}
                          </p>
                        </div>

                        <div className="mt-2 flex items-baseline justify-between">
                          <div>
                            <span className="text-sm font-extrabold text-teal-700">
                              {formatVND(place.price)}
                            </span>
                            <span className="text-[11px] text-slate-400">/{place.priceLabel}</span>
                          </div>
                          <span className="text-[11px] font-semibold text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-teal-700">
                            Xem →
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}