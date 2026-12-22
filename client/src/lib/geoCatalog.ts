import { GeoRegion, PackId, RoomSettings } from '../types';

export interface GeoCountry {
  code: string;
  name: string;
  flag: string;
  lat: number;
  lng: number;
  zoom: number;
}

export interface GeoRegionInfo {
  id: GeoRegion;
  name: string;
  lat: number;
  lng: number;
  zoom: number;
}

export interface PackMeta {
  id: PackId;
  label: string;
  emoji: string;
}

export const TARGET_PACKS: PackMeta[] = [
  { id: 'classic', label: 'Классика', emoji: '🌍' },
  { id: 'cars', label: 'Авто-охота', emoji: '🚗' },
  { id: 'animals', label: 'Животные', emoji: '🐾' },
  { id: 'city', label: 'Уютный город', emoji: '☕' },
  { id: 'hardcore', label: 'Хардкор', emoji: '🔥' },
  { id: 'cis', label: 'СНГ-вайб', emoji: '🏙️' }
];

export const GEO_COUNTRIES: GeoCountry[] = [
  { code: 'AU', name: 'Австралия', flag: '🇦🇺', lat: -25.27, lng: 133.78, zoom: 4 },
  { code: 'AT', name: 'Австрия', flag: '🇦🇹', lat: 47.52, lng: 14.55, zoom: 7 },
  { code: 'AR', name: 'Аргентина', flag: '🇦🇷', lat: -38.42, lng: -63.62, zoom: 4 },
  { code: 'BE', name: 'Бельгия', flag: '🇧🇪', lat: 50.5, lng: 4.47, zoom: 8 },
  { code: 'BG', name: 'Болгария', flag: '🇧🇬', lat: 42.73, lng: 25.49, zoom: 7 },
  { code: 'BR', name: 'Бразилия', flag: '🇧🇷', lat: -14.24, lng: -51.93, zoom: 4 },
  { code: 'GB', name: 'Великобритания', flag: '🇬🇧', lat: 54.5, lng: -2.5, zoom: 6 },
  { code: 'HU', name: 'Венгрия', flag: '🇭🇺', lat: 47.16, lng: 19.5, zoom: 7 },
  { code: 'DE', name: 'Германия', flag: '🇩🇪', lat: 51.17, lng: 10.45, zoom: 6 },
  { code: 'GR', name: 'Греция', flag: '🇬🇷', lat: 39.07, lng: 21.82, zoom: 6 },
  { code: 'DK', name: 'Дания', flag: '🇩🇰', lat: 56.26, lng: 9.5, zoom: 7 },
  { code: 'IL', name: 'Израиль', flag: '🇮🇱', lat: 31.05, lng: 34.85, zoom: 8 },
  { code: 'IE', name: 'Ирландия', flag: '🇮🇪', lat: 53.14, lng: -7.69, zoom: 7 },
  { code: 'IS', name: 'Исландия', flag: '🇮🇸', lat: 64.96, lng: -19.02, zoom: 6 },
  { code: 'ES', name: 'Испания', flag: '🇪🇸', lat: 40.46, lng: -3.75, zoom: 6 },
  { code: 'IT', name: 'Италия', flag: '🇮🇹', lat: 41.87, lng: 12.57, zoom: 6 },
  { code: 'KZ', name: 'Казахстан', flag: '🇰🇿', lat: 48.02, lng: 66.92, zoom: 5 },
  { code: 'CA', name: 'Канада', flag: '🇨🇦', lat: 56.13, lng: -106.35, zoom: 4 },
  { code: 'CO', name: 'Колумбия', flag: '🇨🇴', lat: 4.57, lng: -74.3, zoom: 6 },
  { code: 'MX', name: 'Мексика', flag: '🇲🇽', lat: 23.63, lng: -102.55, zoom: 5 },
  { code: 'NL', name: 'Нидерланды', flag: '🇳🇱', lat: 52.13, lng: 5.29, zoom: 7 },
  { code: 'NZ', name: 'Новая Зеландия', flag: '🇳🇿', lat: -40.9, lng: 174.89, zoom: 5 },
  { code: 'NO', name: 'Норвегия', flag: '🇳🇴', lat: 60.47, lng: 8.47, zoom: 5 },
  { code: 'PE', name: 'Перу', flag: '🇵🇪', lat: -9.19, lng: -75.02, zoom: 5 },
  { code: 'PL', name: 'Польша', flag: '🇵🇱', lat: 51.92, lng: 19.15, zoom: 6 },
  { code: 'PT', name: 'Португалия', flag: '🇵🇹', lat: 39.4, lng: -8.22, zoom: 7 },
  { code: 'RU', name: 'Россия', flag: '🇷🇺', lat: 56.5, lng: 45.0, zoom: 4 },
  { code: 'RO', name: 'Румыния', flag: '🇷🇴', lat: 45.94, lng: 24.97, zoom: 7 },
  { code: 'US', name: 'США', flag: '🇺🇸', lat: 39.83, lng: -98.58, zoom: 4 },
  { code: 'TH', name: 'Таиланд', flag: '🇹🇭', lat: 15.87, lng: 100.99, zoom: 6 },
  { code: 'TR', name: 'Турция', flag: '🇹🇷', lat: 38.96, lng: 35.24, zoom: 6 },
  { code: 'UA', name: 'Украина', flag: '🇺🇦', lat: 48.38, lng: 31.17, zoom: 6 },
  { code: 'FI', name: 'Финляндия', flag: '🇫🇮', lat: 61.92, lng: 25.75, zoom: 5 },
  { code: 'FR', name: 'Франция', flag: '🇫🇷', lat: 46.23, lng: 2.21, zoom: 6 },
  { code: 'CZ', name: 'Чехия', flag: '🇨🇿', lat: 49.82, lng: 15.47, zoom: 7 },
  { code: 'CH', name: 'Швейцария', flag: '🇨🇭', lat: 46.82, lng: 8.23, zoom: 8 },
  { code: 'SE', name: 'Швеция', flag: '🇸🇪', lat: 60.13, lng: 18.64, zoom: 5 },
  { code: 'ZA', name: 'ЮАР', flag: '🇿🇦', lat: -30.56, lng: 22.94, zoom: 5 },
  { code: 'KR', name: 'Южная Корея', flag: '🇰🇷', lat: 35.91, lng: 127.77, zoom: 7 },
  { code: 'JP', name: 'Япония', flag: '🇯🇵', lat: 36.2, lng: 138.25, zoom: 6 }
];

export const GEO_REGIONS: GeoRegionInfo[] = [
  { id: 'europe', name: 'Европа', lat: 49.5, lng: 13.0, zoom: 4 },
  { id: 'asia', name: 'Азия', lat: 32.0, lng: 105.0, zoom: 4 },
  { id: 'americas', name: 'Америка', lat: 16.0, lng: -85.0, zoom: 3 },
  { id: 'cis', name: 'СНГ', lat: 53.0, lng: 55.0, zoom: 4 }
];

export function findCountry(code: string | null | undefined): GeoCountry | undefined {
  if (!code) return undefined;
  return GEO_COUNTRIES.find((c) => c.code === code);
}

export function findRegion(id: GeoRegion): GeoRegionInfo {
  return GEO_REGIONS.find((r) => r.id === id) || GEO_REGIONS[0];
}

export function getGeoLabel(settings: RoomSettings): string {
  if (settings.geoScope === 'country') {
    const c = findCountry(settings.geoCountryCode) || GEO_COUNTRIES[0];
    return `${c.flag} ${c.name}`;
  }
  if (settings.geoScope === 'region') {
    return findRegion(settings.geoRegion).name;
  }
  return 'Вся планета';
}

export function getMapsCenterForSettings(settings: RoomSettings): { lat: number; lng: number; zoom: number } {
  if (settings.geoScope === 'country') {
    const c = findCountry(settings.geoCountryCode);
    if (c) return { lat: c.lat, lng: c.lng, zoom: c.zoom };
  }
  if (settings.geoScope === 'region') {
    const r = findRegion(settings.geoRegion);
    return { lat: r.lat, lng: r.lng, zoom: r.zoom };
  }
  return { lat: 25.0, lng: 15.0, zoom: 3 };
}

export function getActiveRuleBadges(settings: RoomSettings): string[] {
  const badges: string[] = [];
  if (settings.geoScope !== 'world') {
    badges.push(getGeoLabel(settings));
  }
  if (settings.challengeNoCapitals) {
    badges.push('Без столиц');
  }
  if (settings.challengeUniqueCountries && settings.geoScope !== 'country') {
    badges.push('Новая страна для каждой цели');
  }
  return badges;
}
