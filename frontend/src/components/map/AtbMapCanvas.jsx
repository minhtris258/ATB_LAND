import { useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export const DEFAULT_MAP_CENTER = { lat: 16.4637, lng: 107.5905 }; // Trung tâm TP. Huế

export const MAP_CATEGORY_META = {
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

export const USER_GPS_ICON = L.divIcon({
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

export const SINGLE_PIN_ICON = L.divIcon({
  className: 'single-location-pin',
  html: `
    <div style="width:22px;height:22px;border-radius:9999px;background:#0f766e;border:3px solid #ffffff;box-shadow:0 6px 16px rgba(15,23,42,0.32);"></div>
  `,
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

export function createPricePinIcon(price = 0, category = 'HOMESTAY', isSelected = false) {
  const meta = MAP_CATEGORY_META[category] || MAP_CATEGORY_META.HOMESTAY;
  const num = Number(price || 0);
  const shortPrice =
    num <= 0
      ? 'Liên hệ'
      : num >= 1000000
        ? `${(num / 1000000).toFixed(1).replace('.0', '')}tr`
        : `${Math.round(num / 1000)}k`;

  return L.divIcon({
    className: 'custom-price-pin',
    html: `
      <div style="
        display:inline-flex;align-items:center;justify-content:center;
        background:${isSelected ? '#0f172a' : '#ffffff'};
        color:${isSelected ? '#ffffff' : '#0f172a'};
        padding:5px 10px;border-radius:9999px;font-size:11.5px;font-weight:800;white-space:nowrap;
        box-shadow:${
          isSelected
            ? '0 10px 24px -4px rgba(15,23,42,0.45), 0 0 0 3px rgba(13,148,136,0.35)'
            : '0 4px 12px rgba(15,23,42,0.16), 0 0 0 1px rgba(15,23,42,0.08)'
        };
        transform:${isSelected ? 'scale(1.14) translateY(-2px)' : 'scale(1)'};
        transition:all 0.2s cubic-bezier(0.16,1,0.3,1);
      ">
        <span style="width:7px;height:7px;border-radius:9999px;background:${meta.color};margin-right:5px;flex-shrink:0;"></span>
        ${shortPrice}
      </div>
    `,
    iconSize: [64, 30],
    iconAnchor: [32, 15],
  });
}

function MapFlyController({ flyTarget, onFlyDone }) {
  const map = useMap();
  useEffect(() => {
    if (!flyTarget?.lat || !flyTarget?.lng) return;
    const zoom = flyTarget.zoom || map.getZoom();
    const offsetY = flyTarget.offsetY ?? 0;
    const projected = map.project([flyTarget.lat, flyTarget.lng], zoom).subtract([0, offsetY]);
    const shifted = map.unproject(projected, zoom);
    map.flyTo(shifted, zoom, { animate: true, duration: 0.6 });
    onFlyDone?.();
  }, [flyTarget, map, onFlyDone]);
  return null;
}

function MapMoveWatcher({ enabled, onMoveEnd }) {
  useMapEvents({
    moveend(e) {
      if (!enabled) return;
      const c = e.target.getCenter();
      onMoveEnd?.({ lat: c.lat, lng: c.lng });
    },
  });
  return null;
}

export default function AtbMapCanvas({
  center = DEFAULT_MAP_CENTER,
  zoom = 14,
  className = 'h-full w-full',
  mapRef = null,
  flyTarget = null,
  onFlyDone = null,
  watchMove = false,
  onMoveEnd = null,
  userLocation = null,
  circle = null, // { lat, lng, radiusKm }
  markers = [], // [{ key, lat, lng, icon, zIndexOffset, popup, onClick, markerRef }]
  singleMarker = null, // { lat, lng, popupContent }
}) {
  const internalMapRef = useRef(null);
  const resolvedRef = mapRef || internalMapRef;

  return (
    <MapContainer
      ref={resolvedRef}
      center={[center.lat, center.lng]}
      zoom={zoom}
      className={`z-10 ${className}`}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <MapFlyController flyTarget={flyTarget} onFlyDone={onFlyDone} />
      <MapMoveWatcher enabled={watchMove} onMoveEnd={onMoveEnd} />

      {userLocation && (
        <Marker position={[userLocation.lat, userLocation.lng]} icon={USER_GPS_ICON}>
          <Popup className="atb-modern-popup">
            <div className="px-4 py-3 text-xs font-bold text-slate-900">
              Vị trí hiện tại của bạn
            </div>
          </Popup>
        </Marker>
      )}

      {circle && (
        <Circle
          center={[circle.lat, circle.lng]}
          radius={circle.radiusKm * 1000}
          pathOptions={{
            color: '#0d9488',
            weight: 1.75,
            dashArray: '6 6',
            fillColor: '#0d9488',
            fillOpacity: 0.07,
          }}
        />
      )}

      {singleMarker && (
        <Marker position={[singleMarker.lat, singleMarker.lng]} icon={SINGLE_PIN_ICON}>
          {singleMarker.popupContent && (
            <Popup className="atb-modern-popup">{singleMarker.popupContent}</Popup>
          )}
        </Marker>
      )}

      {markers.map((m) => (
        <Marker
          key={m.key}
          position={[m.lat, m.lng]}
          icon={m.icon}
          zIndexOffset={m.zIndexOffset || 0}
          ref={m.markerRef}
          eventHandlers={m.onClick ? { click: m.onClick } : undefined}
        >
          {m.popup}
        </Marker>
      ))}
    </MapContainer>
  );
}