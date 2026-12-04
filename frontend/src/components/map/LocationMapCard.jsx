import { useState } from 'react';
import { MapPin, ExternalLink, Copy, Check, Navigation } from 'lucide-react';

export default function LocationMapCard({
  title = 'Vị trí trên bản đồ',
  address = '',
  latitude = null,
  longitude = null,
  heightClass = 'h-72',
}) {
  const [copied, setCopied] = useState(false);

  const hasCoords =
    latitude !== null &&
    longitude !== null &&
    !Number.isNaN(Number(latitude)) &&
    !Number.isNaN(Number(longitude)) &&
    (Number(latitude) !== 0 || Number(longitude) !== 0);

  const queryParam = hasCoords
    ? `${Number(latitude)},${Number(longitude)}`
    : encodeURIComponent(address || title || 'Việt Nam');

  const embedSrc = hasCoords
    ? `https://maps.google.com/maps?q=${Number(latitude)},${Number(longitude)}&z=16&output=embed`
    : `https://maps.google.com/maps?q=${encodeURIComponent(address || title)}&z=15&output=embed`;

  const externalMapUrl = `https://www.google.com/maps/search/?api=1&query=${queryParam}`;
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${queryParam}`;

  async function handleCopyAddress() {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Bỏ qua nếu trình duyệt chặn clipboard
    }
  }

  if (!address && !hasCoords) return null;

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-base font-extrabold text-slate-900">
            <MapPin size={18} className="shrink-0 text-teal-700" />
            <span>{title}</span>
          </div>
          {address && (
            <p className="mt-1 text-xs font-medium leading-relaxed text-slate-600 sm:text-sm">
              {address}
            </p>
          )}
          {hasCoords && (
            <span className="mt-1.5 inline-block rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-500">
              GPS: {Number(latitude).toFixed(6)}, {Number(longitude).toFixed(6)}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {address && (
            <button
              type="button"
              onClick={handleCopyAddress}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
            >
              {copied ? (
                <>
                  <Check size={14} className="text-emerald-600" />
                  <span className="text-emerald-700">Đã chép địa chỉ</span>
                </>
              ) : (
                <>
                  <Copy size={14} />
                  <span>Sao chép</span>
                </>
              )}
            </button>
          )}

          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3 py-1.5 text-xs font-bold text-white shadow-2xs transition hover:bg-teal-800"
          >
            <Navigation size={13} />
            <span>Chỉ đường</span>
          </a>

          <a
            href={externalMapUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 transition hover:bg-teal-100"
          >
            <span>Google Maps</span>
            <ExternalLink size={13} />
          </a>
        </div>
      </div>

      <div className={`relative w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 ${heightClass}`}>
        <iframe
          title={`Bản đồ - ${title}`}
          src={embedSrc}
          className="h-full w-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      </div>
    </div>
  );
}