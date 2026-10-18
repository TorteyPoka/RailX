import { useEffect } from 'react';
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import type { StampedLocation, TrainSummary } from '../../core/types';
import { liveState, useNow } from './location';

function Recenter({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => { map.setView([lat, lng], Math.max(map.getZoom(), 9)); }, [lat, lng, map]);
  return null;
}

export function TrainMap({ train, location }: { train: TrainSummary; location: StampedLocation }) {
  const now = useNow();
  const { state } = liveState(location, now);
  const stations = train.stations.filter((s) => s.lat != null && s.lng != null);
  const route = stations.map((s) => [s.lat!, s.lng!] as [number, number]);
  const hasPos = state !== 'UNAVAILABLE' && location.lat != null && location.lng != null;
  const center: [number, number] = hasPos ? [location.lat!, location.lng!] : route[0] ?? [23.8, 90.4];
  const color = state === 'LIVE' ? '#16a34a' : '#d97706';

  return (
    <div className="map-wrap">
      <MapContainer center={center} zoom={hasPos ? 9 : 7} scrollWheelZoom={false} style={{ height: '100%', width: '100%' }}>
        <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        {route.length > 1 && <Polyline positions={route} pathOptions={{ color: '#64748b', weight: 3, dashArray: '6 6' }} />}
        {stations.map((s) => (
          <CircleMarker key={s.name} center={[s.lat!, s.lng!]} radius={5} pathOptions={{ color: '#334155', fillColor: '#fff', fillOpacity: 1 }}>
            <Tooltip>{s.name}</Tooltip>
          </CircleMarker>
        ))}
        {hasPos && (
          <>
            <Recenter lat={location.lat!} lng={location.lng!} />
            <CircleMarker center={[location.lat!, location.lng!]} radius={10} pathOptions={{ color, fillColor: color, fillOpacity: 0.85 }}>
              <Tooltip permanent direction="top">{train.name}{state === 'STALE' ? ' (stale)' : ''}</Tooltip>
            </CircleMarker>
          </>
        )}
      </MapContainer>
      {!hasPos && <div className="map-overlay">Location unavailable — no update received from the driver yet.</div>}
    </div>
  );
}
