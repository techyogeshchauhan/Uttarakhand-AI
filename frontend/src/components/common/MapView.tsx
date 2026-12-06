import { useEffect, useState } from 'react';
import { Compass, ExternalLink, MapPin, Navigation } from 'lucide-react';

interface MapViewProps {
  location: string;
  locality?: string;
  latitude?: number;
  longitude?: number;
  zoom?: number;
}

const layers = [
  { label: 'Map', type: 'm' },
  { label: 'Satellite', type: 'k' },
  { label: 'Terrain', type: 'p' },
] as const;

function MapFrame({ src, title }: { src: string; title: string }) {
  const [state, setState] = useState<'loading' | 'ready' | 'slow'>('loading');

  useEffect(() => {
    if (state !== 'loading') return;
    const timeout = window.setTimeout(() => setState('slow'), 12000);
    return () => window.clearTimeout(timeout);
  }, [state]);

  return (
    <div className="relative bg-stone-100">
      <iframe src={src} title={title} allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
        className="block h-80 w-full border-0 sm:h-[26rem]"
        onLoad={() => setState('ready')} onError={() => setState('slow')} />
      {state !== 'ready' && (
        <p role="status" className="pointer-events-none absolute inset-x-0 top-4 mx-auto w-fit max-w-[90%] rounded bg-white px-3 py-2 text-sm text-stone-700 shadow">
          {state === 'loading' ? 'Loading map…' : 'Map taking too long? Use the Open in Google Maps link below.'}
        </p>
      )}
    </div>
  );
}

export default function MapView({ location, locality, latitude, longitude, zoom = 15 }: MapViewProps) {
  const [layer, setLayer] = useState<(typeof layers)[number]['type']>('m');
  const [userPosition, setUserPosition] = useState('');
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState('');
  const hasCoordinates = latitude != null && longitude != null && Number.isFinite(latitude)
    && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
  const placeName = location.replace(/\s*\([^()]*\)\s*$/, '').trim() || location;
  const destination = hasCoordinates ? `${latitude},${longitude}`
    : [placeName, locality, 'Uttarakhand, India'].filter(Boolean).join(', ');
  const query = new URLSearchParams({ q: userPosition || destination, z: String(zoom), t: layer, output: 'embed' });
  const src = `https://maps.google.com/maps?${query}`;
  const encodedDestination = encodeURIComponent(destination);

  function showMyLocation() {
    setNotice('');
    if (userPosition) {
      setUserPosition('');
      return;
    }
    if (!navigator.geolocation) {
      setNotice('Your browser cannot share your location.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setUserPosition(`${coords.latitude},${coords.longitude}`);
        setLocating(false);
      },
      () => {
        setNotice('Your location is unavailable. The map is showing the destination.');
        setLocating(false);
      },
      { timeout: 10000 }
    );
  }

  return (
    <section aria-label={`Map of ${location}`} className="overflow-hidden rounded-xl border border-stone-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <h3 className="flex min-w-0 items-start gap-2 font-semibold text-emerald-950">
          <MapPin size={18} className="mt-0.5 shrink-0" />{userPosition ? 'Your location' : location}
        </h3>
        <div role="group" aria-label="Map type" className="flex gap-1">
          {layers.map(({ label, type }) => (
            <button type="button" key={type} aria-pressed={layer === type} onClick={() => setLayer(type)}
              className={`rounded-full px-3 py-2 text-xs font-semibold ${layer === type ? 'bg-emerald-950 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <MapFrame key={src} src={src} title={userPosition ? 'Map of your location' : `Map of ${location}`} />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-sm font-medium text-emerald-900">
        <a href={`https://www.google.com/maps/search/?api=1&query=${encodedDestination}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:underline">
          <ExternalLink size={15} />Open in Google Maps
        </a>
        <a href={`https://www.google.com/maps/dir/?api=1&destination=${encodedDestination}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:underline">
          <Navigation size={15} />Directions
        </a>
        <button type="button" onClick={showMyLocation} disabled={locating} className="inline-flex items-center gap-1.5 hover:underline">
          <Compass size={15} />{locating ? 'Locating…' : userPosition ? 'Back to landmark' : 'My location'}
        </button>
      </div>
      {notice && <p role="status" className="px-4 pb-3 text-sm text-stone-600">{notice}</p>}
    </section>
  );
}
