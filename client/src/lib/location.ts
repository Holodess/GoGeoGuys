import { LocationInfo } from '../types';

export function emptyLocation(): LocationInfo {
  return {
    city: '',
    address: '',
    lat: null,
    lng: null,
    mapsUrl: ''
  };
}

/**
 * Parses coordinates & clean URL from any Google Maps or Yandex Maps link.
 * Supports:
 *  - https://www.google.com/maps/@48.8540,2.3326,3a,75y,...
 *  - https://www.google.com/maps/place/.../@48.8540,2.3326,17z
 *  - https://maps.google.com/?q=48.8540,2.3326
 *  - https://yandex.ru/maps/?ll=37.6176%2C55.7558
 */
export function parseMapsUrl(rawUrl: string): Partial<LocationInfo> | null {
  const url = rawUrl.trim();
  if (!url) return null;

  // Google Maps @lat,lng
  const atMatch = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch) {
    const lat = parseFloat(atMatch[1]);
    const lng = parseFloat(atMatch[2]);
    if (isValidCoords(lat, lng)) {
      return { lat, lng, mapsUrl: url };
    }
  }

  // Google Maps !3dLAT!4dLNG
  const bangMatch = url.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (bangMatch) {
    const lat = parseFloat(bangMatch[1]);
    const lng = parseFloat(bangMatch[2]);
    if (isValidCoords(lat, lng)) {
      return { lat, lng, mapsUrl: url };
    }
  }

  // Query param ?q=lat,lng
  const qMatch = url.match(/[?&](?:q|query)=(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (qMatch) {
    const lat = parseFloat(qMatch[1]);
    const lng = parseFloat(qMatch[2]);
    if (isValidCoords(lat, lng)) {
      return { lat, lng, mapsUrl: url };
    }
  }

  // Yandex Maps ll=lng,lat (note reversed order!)
  const yMatch = url.match(/[?&]ll=(-?\d+\.\d+)(?:%2C|,)(-?\d+\.\d+)/i);
  if (yMatch) {
    const lng = parseFloat(yMatch[1]);
    const lat = parseFloat(yMatch[2]);
    if (isValidCoords(lat, lng)) {
      return { lat, lng, mapsUrl: url };
    }
  }

  if (/^https?:\/\//i.test(url)) {
    return { mapsUrl: url };
  }

  return null;
}

function isValidCoords(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

/**
 * Reverse geocodes lat/lng into a human-friendly Russian/local city & street via free OSM Photon.
 */
export async function reverseGeocode(lat: number, lng: number): Promise<{ city: string; address: string }> {
  try {
    const res = await fetch(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}&lang=default`);
    if (!res.ok) return { city: '', address: '' };
    const data = await res.json();
    const props = data?.features?.[0]?.properties;
    if (!props) return { city: '', address: '' };
    const cityParts = [props.city || props.town || props.village || props.state, props.country].filter(Boolean);
    const addrParts = [props.street || props.name, props.housenumber].filter(Boolean);
    return {
      city: cityParts.join(', '),
      address: addrParts.join(' ')
    };
  } catch {
    return { city: '', address: '' };
  }
}

/**
 * Forward geocodes an OCR-detected text query (e.g. "172 Bd Saint-Germain Paris") via free OSM Photon.
 */
export async function forwardGeocode(query: string): Promise<LocationInfo | null> {
  const cleaned = query
    .replace(/google|street view|maps|просмотр улиц|©|\d{4}/gi, ' ')
    .replace(/[^\p{L}\p{N},.\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length < 3) return null;

  try {
    const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(cleaned)}&limit=1`);
    if (!res.ok) return null;
    const data = await res.json();
    const feat = data?.features?.[0];
    if (!feat) return null;
    const [lng, lat] = feat.geometry?.coordinates || [];
    const props = feat.properties || {};
    const cityParts = [props.city || props.town || props.village || props.state || props.name, props.country].filter(
      Boolean
    );
    const address = [props.street || props.name, props.housenumber].filter(Boolean).join(' ');
    return {
      city: cityParts.join(', ') || cleaned.slice(0, 40),
      address: address || cleaned.slice(0, 60),
      lat: typeof lat === 'number' ? lat : null,
      lng: typeof lng === 'number' ? lng : null,
      mapsUrl:
        typeof lat === 'number' && typeof lng === 'number'
          ? `https://www.google.com/maps/@${lat.toFixed(5)},${lng.toFixed(5)},16z`
          : ''
    };
  } catch {
    return null;
  }
}

/**
 * Compresses an HTMLCanvasElement or Blob/File into a lightweight WebP data URL (< ~220 KB).
 */
export async function compressToWebP(source: HTMLCanvasElement | Blob, maxWidth = 1280): Promise<string> {
  let canvas: HTMLCanvasElement;
  if (source instanceof HTMLCanvasElement) {
    canvas = source;
  } else {
    const bitmap = await createImageBitmap(source);
    const scale = Math.min(1, maxWidth / bitmap.width);
    canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
  }

  if (canvas.width > maxWidth) {
    const scale = maxWidth / canvas.width;
    const resized = document.createElement('canvas');
    resized.width = Math.round(canvas.width * scale);
    resized.height = Math.round(canvas.height * scale);
    const rctx = resized.getContext('2d');
    if (rctx) rctx.drawImage(canvas, 0, 0, resized.width, resized.height);
    canvas = resized;
  }

  let dataUrl = canvas.toDataURL('image/webp', 0.78);
  if (!dataUrl.startsWith('data:image/webp')) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.8);
  }
  if (dataUrl.length > 750_000) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.62);
  }
  return dataUrl;
}

/**
 * Runs lightweight client-side OCR on the top-left corner of a captured Street View frame
 * (where Google Maps displays the street name and city badge) and geocodes it to a pin!
 */
export async function detectLocationFromScreenshot(imageDataUrl: string): Promise<LocationInfo | null> {
  try {
    const img = new Image();
    img.src = imageDataUrl;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('img load fail'));
    });

    // Crop top-left 34% width x 20% height (where Google Street View address badge sits)
    const cropW = Math.max(180, Math.round(img.width * 0.34));
    const cropH = Math.max(80, Math.round(img.height * 0.2));
    const cropCanvas = document.createElement('canvas');
    cropCanvas.width = cropW * 2;
    cropCanvas.height = cropH * 2;
    const ctx = cropCanvas.getContext('2d');
    if (!ctx) return null;

    // Upscale & slightly boost contrast for cleaner OCR on white-on-dark Google badge
    ctx.filter = 'contrast(1.35) grayscale(1)';
    ctx.drawImage(img, 0, 0, cropW, cropH, 0, 0, cropCanvas.width, cropCanvas.height);

    const Tesseract = await import('tesseract.js');
    const result = await Tesseract.recognize(cropCanvas, 'eng+rus');
    const rawText = (result?.data?.text || '')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length >= 3)
      .slice(0, 2)
      .join(' ');

    if (!rawText || rawText.length < 4) return null;
    return await forwardGeocode(rawText);
  } catch {
    return null;
  }
}

export function formatTimeSec(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}
