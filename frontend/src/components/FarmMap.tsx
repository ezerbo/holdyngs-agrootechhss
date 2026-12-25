'use client';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { Circle, CircleMarker, MapContainer, TileLayer, Polygon, Marker, useMap, useMapEvents } from 'react-leaflet';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, LocateFixed, RotateCcw, Undo2 } from 'lucide-react';

const markerIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [20, 32], iconAnchor: [10, 32],
});

function areaHa(pts: [number, number][]): number {
  if (pts.length < 3) return 0;
  const R = 6371000;
  const r = (d: number) => (d * Math.PI) / 180;
  let a = 0, n = pts.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    a += (r(pts[j][1]) - r(pts[i][1])) * (2 + Math.sin(r(pts[j][0])) + Math.sin(r(pts[i][0])));
  }
  return Math.abs((a * R * R) / 2) / 10000;
}

function ClickCapture({ onAdd }: { onAdd: (pt: [number, number]) => void }) {
  useMapEvents({ click: e => onAdd([e.latlng.lat, e.latlng.lng]) });
  return null;
}

/** Close enough to a field to start tracing its boundary. */
const FIELD_ZOOM = 17;

type LocateStatus = 'idle' | 'locating' | 'located' | 'denied' | 'unavailable';

export type Position = { lat: number; lng: number; accuracy: number };

/**
 * Centres the map on the farmer's own position when it opens.
 *
 * Farmers draw the field they are standing in, so opening on a country-wide view means
 * panning across Burkina Faso before they can start. Location is a courtesy, never a
 * requirement: if it is refused or unavailable the map simply stays on the default view
 * and the "Me localiser" button lets them try again.
 */
function LocateOnOpen({
  onStatus, onPosition, hasPoints, requestId,
}: {
  onStatus: (s: LocateStatus) => void;
  onPosition: (p: Position | null) => void;
  hasPoints: boolean;
  requestId: number;
}) {
  const map = useMap();
  // Don't yank the view out from under someone who has started drawing.
  const hasPointsRef = useRef(hasPoints);
  hasPointsRef.current = hasPoints;

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      onStatus('unavailable');
      return;
    }
    let cancelled = false;
    onStatus('locating');

    navigator.geolocation.getCurrentPosition(
      pos => {
        if (cancelled) return;
        const { latitude, longitude, accuracy } = pos.coords;
        onPosition({ lat: latitude, lng: longitude, accuracy });
        onStatus('located');
        // Automatic locate defers to work in progress; an explicit request never does.
        const explicit = requestId > 0;
        if (explicit || !hasPointsRef.current) {
          map.flyTo([latitude, longitude], FIELD_ZOOM, { duration: 1.2 });
        }
      },
      err => {
        if (cancelled) return;
        onStatus(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );

    return () => { cancelled = true; };
  }, [map, onStatus, onPosition, requestId]);

  return null;
}

export interface FarmMapResult { ring: number[][]; areaHa: number }

export default function FarmMap({ onResult, locale = 'fr' }: { onResult: (r: FarmMapResult) => void; locale?: string }) {
  const [pts, setPts] = useState<[number, number][]>([]);
  const [position, setPosition] = useState<Position | null>(null);
  const [status, setStatus] = useState<LocateStatus>('idle');
  const [requestId, setRequestId] = useState(0);
  const ha = areaHa(pts);
  const fr = locale === 'fr';

  // Identities stay stable so the locate effect only re-runs when asked to.
  const handleStatus = useCallback((s: LocateStatus) => setStatus(s), []);
  const handlePosition = useCallback((p: Position | null) => setPosition(p), []);

  const locateHint = {
    idle: '',
    locating: fr ? 'Recherche de votre position…' : 'Finding your location…',
    located: fr ? 'Vous êtes ici' : 'You are here',
    denied: fr
      ? "Accès à la position refusé — autorisez-le dans votre navigateur, ou placez les points à la main."
      : 'Location access denied — allow it in your browser, or place the points by hand.',
    unavailable: fr
      ? "Position indisponible — placez les points à la main."
      : 'Location unavailable — place the points by hand.',
  }[status];

  const confirm = () => {
    if (pts.length < 3) return;
    const ring = pts.map(([lat, lng]) => [lng, lat]);
    ring.push(ring[0]);
    onResult({ ring, areaHa: ha });
  };

  return (
    <div className="space-y-3">
      <MapContainer
        center={[12.3, -1.5]}
        zoom={6}
        className="h-80 w-full z-0"
        style={{ borderRadius: '16px', border: '1px solid #E1E8E1', overflow: 'hidden' }}
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='© <a href="https://openstreetmap.org">OpenStreetMap</a>'
        />
        <ClickCapture onAdd={pt => setPts(p => [...p, pt])} />
        <LocateOnOpen
          onStatus={handleStatus}
          onPosition={handlePosition}
          hasPoints={pts.length > 0}
          requestId={requestId}
        />

        {/* Where the farmer is standing. Non-interactive so clicks still drop parcel
            points, and visually distinct from the numbered boundary pins. */}
        {position && (
          <>
            <Circle
              center={[position.lat, position.lng]}
              radius={Math.max(position.accuracy, 5)}
              interactive={false}
              pathOptions={{ color: '#1D4ED8', fillColor: '#3B82F6', fillOpacity: 0.15, weight: 1 }}
            />
            <CircleMarker
              center={[position.lat, position.lng]}
              radius={7}
              interactive={false}
              pathOptions={{ color: '#fff', fillColor: '#1D4ED8', fillOpacity: 1, weight: 3 }}
            />
          </>
        )}

        {pts.length > 1 && (
          <Polygon
            positions={pts}
            pathOptions={{ color: '#14532D', fillColor: '#1E7A3C', fillOpacity: 0.25, weight: 2 }}
          />
        )}
        {pts.map((pt, i) => <Marker key={i} position={pt} icon={markerIcon} />)}
      </MapContainer>

      {locateHint && (
        <p className={`flex items-center gap-2 text-xs ${
          status === 'denied' || status === 'unavailable' ? 'text-[#B26A00]' : 'text-muted'
        }`}>
          {status === 'locating' && (
            <span className="h-3 w-3 shrink-0 animate-spin rounded-full border-2 border-vert border-t-transparent" />
          )}
          {status === 'located' && (
            <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#1D4ED8] ring-2 ring-white" />
          )}
          <span>
            {locateHint}
            {status === 'located' && position && (
              <> · {fr ? 'précision' : 'accuracy'} ±{Math.round(position.accuracy)} m</>
            )}
          </span>
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-muted">
          {pts.length < 3
            ? fr
              ? `Ajoutez encore ${3 - pts.length} point(s) pour fermer`
              : `Add ${3 - pts.length} more point(s) to close`
            : fr
              ? `~${ha.toFixed(2)} ha · ${pts.length} points`
              : `~${ha.toFixed(2)} ha · ${pts.length} points`}
        </span>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setRequestId(n => n + 1)}
            disabled={status === 'locating'}
            title={fr ? 'Centrer la carte sur ma position' : 'Centre the map on my location'}
            type="button" className="pick inline-flex items-center gap-1.5 disabled:opacity-40"
          >
            <LocateFixed size={14} aria-hidden /> {fr ? 'Me localiser' : 'Locate me'}
          </button>
          <button
            onClick={() => setPts(p => p.slice(0, -1))}
            disabled={!pts.length}
            type="button" className="pick inline-flex items-center gap-1.5 disabled:opacity-40"
          >
            <Undo2 size={14} aria-hidden /> {fr ? 'Annuler' : 'Undo'}
          </button>
          <button
            onClick={() => setPts([])}
            disabled={!pts.length}
            type="button" className="pick inline-flex items-center gap-1.5 disabled:opacity-40"
          >
            <RotateCcw size={14} aria-hidden /> {fr ? 'Réinitialiser' : 'Reset'}
          </button>
          <button
            onClick={confirm}
            disabled={pts.length < 3}
            type="button" className="pick on inline-flex items-center gap-1.5 disabled:opacity-40"
          >
            <Check size={14} aria-hidden /> {fr ? 'Valider' : 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
}
