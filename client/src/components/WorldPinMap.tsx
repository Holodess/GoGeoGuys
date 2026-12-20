import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import { ThemeMode } from '../types';

export interface MapPin {
  lat: number;
  lng: number;
  label?: string;
  color?: string;
}

interface WorldPinMapProps {
  pins: MapPin[];
  theme: ThemeMode;
  className?: string;
  interactive?: boolean;
  zoom?: number;
}

function getOpenFreeMapStyleUrl(theme: ThemeMode): string {
  return theme === 'dark'
    ? 'https://tiles.openfreemap.org/styles/dark'
    : 'https://tiles.openfreemap.org/styles/positron';
}

export function WorldPinMap({
  pins,
  theme,
  className = 'w-full h-32',
  interactive = true,
  zoom = 4.5
}: WorldPinMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);

  // Initialize map
  useEffect(() => {
    if (!containerRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: getOpenFreeMapStyleUrl(theme),
      center: pins.length > 0 ? [pins[0].lng, pins[0].lat] : [15, 35],
      zoom: pins.length === 1 ? zoom : 1.5,
      interactive,
      attributionControl: false
    });

    mapRef.current = map;

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme]);

  // Update markers & camera whenever pins change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    const validPins = pins.filter(
      (p) => typeof p.lat === 'number' && typeof p.lng === 'number' && Number.isFinite(p.lat) && Number.isFinite(p.lng)
    );

    const defaultColor = theme === 'dark' ? '#F5A524' : '#2563EB';

    for (const p of validPins) {
      const el = document.createElement('div');
      el.style.width = '18px';
      el.style.height = '18px';
      el.style.borderRadius = '999px';
      el.style.background = p.color || defaultColor;
      el.style.border = '3px solid #ffffff';
      el.style.boxShadow = '0 4px 12px rgba(0,0,0,0.35)';

      const marker = new maplibregl.Marker({ element: el }).setLngLat([p.lng, p.lat]);
      if (p.label) {
        marker.setPopup(new maplibregl.Popup({ offset: 14, closeButton: false }).setText(p.label));
      }
      marker.addTo(map);
      markersRef.current.push(marker);
    }

    if (validPins.length === 1) {
      map.flyTo({ center: [validPins[0].lng, validPins[0].lat], zoom, duration: 700 });
    } else if (validPins.length > 1) {
      const bounds = new maplibregl.LngLatBounds();
      validPins.forEach((p) => bounds.extend([p.lng, p.lat]));
      map.fitBounds(bounds, { padding: 42, maxZoom: 6, duration: 700 });
    } else {
      map.flyTo({ center: [15, 30], zoom: 1.2, duration: 500 });
    }
  }, [pins, theme, zoom]);

  return <div ref={containerRef} className={`${className} rounded-2xl overflow-hidden`} />;
}
