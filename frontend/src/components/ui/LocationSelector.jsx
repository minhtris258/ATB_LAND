import { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, Navigation, Crosshair, Loader2 } from 'lucide-react';
import vietnamLocations from '../../data/vietnamLocations.json';

const LOCATIONS = Array.isArray(vietnamLocations) ? vietnamLocations : [];

let leafletPromise = null;

function loadLeaflet() {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.L) return Promise.resolve(window.L);
  if (leafletPromise) return leafletPromise;

  leafletPromise = new Promise((resolve) => {
    if (!document.getElementById('leaflet-css')) {
      const link = document.createElement('link');
      link.id = 'leaflet-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    const script = document.createElement('script');
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.async = true;
    script.onload = () => resolve(window.L || null);
    script.onerror = () => resolve(null);
    document.body.appendChild(script);
  });

  return leafletPromise;
}

function getCityName(item) {
  return String(item?.FullName || item?.Name || '').trim();
}

function getWardName(w) {
  if (typeof w === 'string') return w.trim();
  return String(w?.FullName || w?.Name || '').trim();
}

async function geocodeVietnamLocale({ addressDetail, wardName, cityName }) {
  const queries = [
    [addressDetail, wardName, cityName, 'Việt Nam'],
    [wardName, cityName, 'Việt Nam'],
    [cityName, 'Việt Nam'],
  ]
    .map((parts) =>
      parts
        .map((p) => String(p || '').trim())
        .filter(Boolean)
        .join(', ')
    )
    .filter(Boolean);

  for (const q of queries) {
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=vn&q=${encodeURIComponent(q)}`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) continue;
      const items = await res.json();
      if (Array.isArray(items) && items.length > 0) {
        return {
          latitude: Number(items[0].lat),
          longitude: Number(items[0].lon),
          displayName: items[0].display_name,
        };
      }
    } catch {
      // Thử truy vấn rộng hơn tiếp theo
    }
  }
  return null;
}

export default function LocationSelector({
  city,
  ward,
  addressDetail,
  latitude,
  longitude,
  onChange,
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [locating, setLocating] = useState(false);
  const [geoNote, setGeoNote] = useState('');

  const selectedCityObj = useMemo(() => {
    if (!LOCATIONS.length) return null;
    if (!city) return LOCATIONS[0];
    const normalized = String(city).trim().toLowerCase();
    return (
      LOCATIONS.find(
        (item) =>
          getCityName(item).toLowerCase() === normalized ||
          String(item?.Name || '').trim().toLowerCase() === normalized
      ) ||
      LOCATIONS.find((item) => getCityName(item).toLowerCase().includes(normalized)) ||
      LOCATIONS[0]
    );
  }, [city]);

  const resolvedCityName = getCityName(selectedCityObj);

  const wardOptions = useMemo(() => {
    const rawWards = Array.isArray(selectedCityObj?.Wards) ? selectedCityObj.Wards : [];
    return rawWards
      .map((w, idx) => ({
        key: typeof w === 'object' && w?.Code ? `${w.Code}-${idx}` : `${getWardName(w)}-${idx}`,
        ward: getWardName(w),
      }))
      .filter((w) => Boolean(w.ward));
  }, [selectedCityObj]);

  const selectedWardObj = useMemo(() => {
    if (!wardOptions.length) return null;
    if (!ward) return wardOptions[0];
    const normalizedWard = String(ward).trim().toLowerCase();
    return (
      wardOptions.find((w) => w.ward.toLowerCase() === normalizedWard) ||
      wardOptions.find((w) => w.ward.toLowerCase().includes(normalizedWard)) ||
      wardOptions[0]
    );
  }, [wardOptions, ward]);

  const resolvedWardName = selectedWardObj?.ward || '';

  const safeLat =
    Number.isFinite(Number(latitude)) && Number(latitude) !== 0
      ? Number(latitude)
      : 16.4637;
  const safeLng =
    Number.isFinite(Number(longitude)) && Number(longitude) !== 0
      ? Number(longitude)
      : 107.5905;

  // Đồng bộ giá trị Thành phố & Phường ban đầu và tự tìm tọa độ phường khi mở form
  useEffect(() => {
    if (!resolvedCityName) return;
    const cityMatches = String(city || '').trim() === resolvedCityName;
    const wardMatches = !resolvedWardName || String(ward || '').trim() === resolvedWardName;

    if (!cityMatches || !wardMatches) {
      onChangeRef.current({
        city: resolvedCityName,
        ward: resolvedWardName,
      });
    }

    let active = true;
    geocodeVietnamLocale({
      addressDetail,
      wardName: resolvedWardName,
      cityName: resolvedCityName,
    }).then((found) => {
      if (!active || !found) return;
      onChangeRef.current({
        latitude: Number(found.latitude.toFixed(6)),
        longitude: Number(found.longitude.toFixed(6)),
      });
    });

    return () => {
      active = false;
    };
  }, [resolvedCityName, resolvedWardName]);

  // Khởi tạo bản đồ Leaflet
  useEffect(() => {
    let cancelled = false;
    loadLeaflet().then((L) => {
      if (cancelled || !L || !mapContainerRef.current || mapInstanceRef.current) return;

      const map = L.map(mapContainerRef.current, {
        center: [safeLat, safeLng],
        zoom: 14,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
        maxZoom: 19,
      }).addTo(map);

      const marker = L.marker([safeLat, safeLng], { draggable: true }).addTo(map);

      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        onChangeRef.current({
          latitude: Number(pos.lat.toFixed(6)),
          longitude: Number(pos.lng.toFixed(6)),
        });
        setGeoNote('Đã cập nhật tọa độ theo vị trí kéo ghim.');
      });

      map.on('click', (e) => {
        const { lat, lng } = e.latlng;
        marker.setLatLng([lat, lng]);
        onChangeRef.current({
          latitude: Number(lat.toFixed(6)),
          longitude: Number(lng.toFixed(6)),
        });
        setGeoNote('Đã ghim vị trí mới trên bản đồ.');
      });

      mapInstanceRef.current = map;
      markerRef.current = marker;
      setTimeout(() => map.invalidateSize(), 200);
    });

    return () => {
      cancelled = true;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markerRef.current = null;
      }
    };
  }, []);

  // Di chuyển tâm bản đồ và ghim khi tọa độ thay đổi
  useEffect(() => {
    if (!mapInstanceRef.current || !markerRef.current) return;
    markerRef.current.setLatLng([safeLat, safeLng]);
    mapInstanceRef.current.setView([safeLat, safeLng], 14);
    mapInstanceRef.current.invalidateSize();
  }, [safeLat, safeLng]);

  async function handleCityChange(nextCityName) {
    const cityObj = LOCATIONS.find((c) => getCityName(c) === nextCityName);
    const rawWards = Array.isArray(cityObj?.Wards) ? cityObj.Wards : [];
    const firstWardName = getWardName(rawWards[0]);

    setGeoNote(`Đang chuyển bản đồ tới ${firstWardName || nextCityName}...`);
    onChange({
      city: nextCityName,
      ward: firstWardName,
    });

    setLocating(true);
    try {
      const found = await geocodeVietnamLocale({
        addressDetail,
        wardName: firstWardName,
        cityName: nextCityName,
      });
      if (found) {
        onChange({
          latitude: Number(found.latitude.toFixed(6)),
          longitude: Number(found.longitude.toFixed(6)),
        });
        setGeoNote(`Đã trỏ bản đồ tới: ${found.displayName}`);
      } else {
        setGeoNote('Không tự tìm thấy tọa độ, hãy kéo ghim trên bản đồ để chọn vị trí.');
      }
    } finally {
      setLocating(false);
    }
  }

  async function handleWardChange(nextWardName) {
    setGeoNote(`Đang chuyển bản đồ tới ${nextWardName}...`);
    onChange({
      ward: nextWardName,
    });

    setLocating(true);
    try {
      const found = await geocodeVietnamLocale({
        addressDetail,
        wardName: nextWardName,
        cityName: resolvedCityName || city,
      });
      if (found) {
        onChange({
          latitude: Number(found.latitude.toFixed(6)),
          longitude: Number(found.longitude.toFixed(6)),
        });
        setGeoNote(`Đã trỏ bản đồ tới: ${found.displayName}`);
      } else {
        setGeoNote('Không tự tìm thấy tọa độ phường này, hãy kéo ghim trên bản đồ.');
      }
    } finally {
      setLocating(false);
    }
  }

  async function handleLocatePin() {
    setLocating(true);
    setGeoNote('');
    try {
      const found = await geocodeVietnamLocale({
        addressDetail,
        wardName: resolvedWardName || ward,
        cityName: resolvedCityName || city,
      });
      if (found) {
        onChange({
          latitude: Number(found.latitude.toFixed(6)),
          longitude: Number(found.longitude.toFixed(6)),
        });
        setGeoNote(`Đã định vị: ${found.displayName}`);
      } else {
        setGeoNote('Hãy bấm hoặc kéo ghim trực tiếp lên bản đồ để chọn vị trí chính xác.');
      }
    } finally {
      setLocating(false);
    }
  }

  const fullAddress = [addressDetail, resolvedWardName || ward, resolvedCityName || city]
    .map((s) => String(s || '').trim())
    .filter(Boolean)
    .join(', ');

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
          <MapPin size={14} className="text-teal-600" />
          Thành phố, Phường &amp; Địa chỉ trên bản đồ
        </span>
        <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
          <Navigation size={11} className="text-teal-600" />
          {safeLat.toFixed(5)}, {safeLng.toFixed(5)}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-700">Thành phố *</label>
          <select
            required
            value={resolvedCityName}
            onChange={(e) => handleCityChange(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
          >
            {LOCATIONS.map((item, idx) => {
              const name = getCityName(item);
              return (
                <option key={`${item?.Code || name}-${idx}`} value={name}>
                  {name}
                </option>
              );
            })}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-slate-700">Phường *</label>
          <select
            required
            value={resolvedWardName}
            onChange={(e) => handleWardChange(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
          >
            {wardOptions.map((w) => (
              <option key={w.key} value={w.ward}>
                {w.ward}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        <div className="flex gap-2 md:col-span-8">
          <input
            required
            value={addressDetail}
            onChange={(e) => onChange({ addressDetail: e.target.value })}
            onBlur={() => {
              if (addressDetail.trim()) handleLocatePin();
            }}
            placeholder="Địa chỉ chi tiết (số nhà, tên đường) *"
            className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-teal-600"
          />
          <button
            type="button"
            onClick={handleLocatePin}
            disabled={locating}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-teal-700 px-3 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {locating ? <Loader2 size={14} className="animate-spin" /> : <Crosshair size={14} />}
            <span>{locating ? 'Đang tìm...' : 'Tìm vị trí'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 md:col-span-4">
          <input
            type="number"
            step="any"
            value={latitude}
            onChange={(e) => onChange({ latitude: e.target.value })}
            placeholder="Vĩ độ (Lat)"
            className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
          />
          <input
            type="number"
            step="any"
            value={longitude}
            onChange={(e) => onChange({ longitude: e.target.value })}
            placeholder="Kinh độ (Lng)"
            className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
          />
        </div>
      </div>

      <div
        ref={mapContainerRef}
        className="z-0 h-56 w-full overflow-hidden rounded-xl border border-slate-300 bg-slate-200"
      />

      {geoNote && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
          {geoNote}
        </div>
      )}

      {fullAddress && (
        <div className="rounded-xl border border-teal-100 bg-white px-3 py-2 text-xs text-slate-700">
          <span className="font-bold text-teal-700">Địa chỉ đầy đủ: </span>
          {fullAddress}
        </div>
      )}
    </div>
  );
}