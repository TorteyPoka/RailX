import { useEffect } from 'react';
import { divIcon } from 'leaflet';
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import type { StampedLocation, TrainSummary } from '../../core/types';
import { liveState, useNow } from './location';
import { iconSvg } from '../../ui/Icon';

const pin = (kind: 'live' | 'stale') =>
  divIcon({ className: '', iconSize: [34, 34], html: `<div class="train-pin ${kind}" style="width:34px;height:34px">${iconSvg('train')}</div>` });
const PIN = { live: pin('live'), stale: pin('stale') };

function Recenter({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => { map.setView([lat, lng], Math.max(map.getZoom(), 9)); }, [lat, lng, map]);
  return null;
}

export function TrainMap({ train, location, route }: { train: TrainSummary; location: StampedLocation; route: [number, number][] }) {
  const now = useNow();
  const { state } = liveState(location, now);
  const stations = train.stations.filter((s) => s.lat != null && s.lng != null);
  const hasPos = state !== 'UNAVAILABLE' && location.lat != null && location.lng != null;
  const center: [number, number] = hasPos ? [location.lat!, location.lng!] : route[0] ?? [23.8, 90.4];

  return (
    <div className="map-wrap">
      <MapContainer center={center} zoom={hasPos ? 9 : 7} scrollWheelZoom={false} style={{ height: '100%', width: '100%' }}>
        <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
        {route.length > 1 && <Polyline positions={route} pathOptions={{ color: '#0f766e', weight: 4, dashArray: '6 6' }} />}
        {stations.map((s) => (
          <CircleMarker key={s.name} center={[s.lat!, s.lng!]} radius={5} pathOptions={{ color: '#334155', fillColor: '#fff', fillOpacity: 1 }}>
            <Tooltip>{s.name}</Tooltip>
          </CircleMarker>
        ))}
        {hasPos && (
          <>
            <Recenter lat={location.lat!} lng={location.lng!} />
            <Marker position={[location.lat!, location.lng!]} icon={state === 'LIVE' ? PIN.live : PIN.stale}>
              <Tooltip permanent direction="top" offset={[0, -16]}>{train.name}{state === 'STALE' ? ' (stale)' : ''}</Tooltip>
            </Marker>
          </>
        )}
      </MapContainer>
      {!hasPos && <div className="map-overlay">Location unavailable — no update received from the Train Master yet.</div>}
    </div>
  );
}
