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
 */
export function parseMapsUrl(rawUrl: string): Partial<LocationInfo> | null {
  const url = rawUrl.trim();
  if (!url) return null;

  const atMatch = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch) {
    const lat = parseFloat(atMatch[1]);
    const lng = parseFloat(atMatch[2]);
    if (isValidCoords(lat, lng)) {
      return { lat, lng, mapsUrl: url };
    }
  }

  const bangMatch = url.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (bangMatch) {
    const lat = parseFloat(bangMatch[1]);
    const lng = parseFloat(bangMatch[2]);
    if (isValidCoords(lat, lng)) {
      return { lat, lng, mapsUrl: url };
    }
  }

  const qMatch = url.match(/[?&](?:q|query)=(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (qMatch) {
    const lat = parseFloat(qMatch[1]);
    const lng = parseFloat(qMatch[2]);
    if (isValidCoords(lat, lng)) {
      return { lat, lng, mapsUrl: url };
    }
  }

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

export async function reverseGeocode(lat: number, lng: number): Promise<{ city: string; address: string }> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&accept-language=ru&addressdetails=1`
    );
    if (!res.ok) return { city: '', address: '' };
    const data = await res.json();
    const addr = data?.address || {};
    const cityName = addr.city || addr.town || addr.village || addr.municipality || addr.state || '';
    const countryName = addr.country || '';
    const cityParts = [cityName, countryName].filter(Boolean);
    const streetParts = [addr.road || addr.pedestrian || addr.suburb, addr.house_number].filter(Boolean);
    return {
      city: cityParts.join(', '),
      address: streetParts.join(' ')
    };
  } catch {
    return { city: '', address: '' };
  }
}

function normalizeForMatch(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sharesRelevantToken(query: string, candidateText: string): boolean {
  const qTokens = normalizeForMatch(query)
    .split(' ')
    .filter((w) => w.length >= 3 && !/^\d+$/.test(w));
  const cNorm = normalizeForMatch(candidateText);
  if (qTokens.length === 0) return false;
  return qTokens.some((tok) => cNorm.includes(tok) || cNorm.includes(tok.slice(0, Math.min(4, tok.length))));
}

/**
 * Forward geocodes an OCR-detected text query via OSM Nominatim (full Russian/Cyrillic support!)
 * and verifies textual overlap so it never invents an unrelated fake pin.
 */
export async function forwardGeocode(
  streetLine: string,
  cityLine: string
): Promise<LocationInfo | null> {
  const cleanLine = (raw: string) =>
    raw
      .replace(/поиск на google картах|google\s*просмотр\s*улиц|google\s*street\s*view|посмотреть другие даты|google|street view|maps|©/gi, ' ')
      .replace(/\b(янв|фев|мар|апр|май|мая|июн|июл|авг|сен|окт|ноя|дек)[а-я]*\.?\s*\d{4}\s*г?\.?/gi, ' ')
      .replace(/[^\p{L}\p{N},.\s-]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const street = cleanLine(streetLine);
  const city = cleanLine(cityLine);

  // Prioritize city + street together, then city alone (most reliable on Google Street View Russian UI!)
  const queries: string[] = [];
  if (street && city) queries.push(`${street}, ${city}`);
  if (city && city.length >= 3) queries.push(city);
  if (street && street.length >= 4 && !city) queries.push(street);

  for (const q of queries) {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=3&accept-language=ru&addressdetails=1`
      );
      if (!res.ok) continue;
      const items = await res.json();
      if (!Array.isArray(items)) continue;

      for (const item of items) {
        const lat = parseFloat(item.lat);
        const lng = parseFloat(item.lon);
        const addr = item.address || {};
        const displayName: string = item.display_name || '';

        if (!sharesRelevantToken(city || q, `${displayName} ${addr.city || ''} ${addr.town || ''} ${addr.state || ''}`)) {
          continue;
        }

        const cityName = addr.city || addr.town || addr.village || addr.municipality || addr.state || item.name || '';
        const countryName = addr.country || '';
        const cityParts = [cityName, countryName].filter(Boolean);

        return {
          city: cityParts.join(', ') || city || street,
          address: street || [addr.road, addr.house_number].filter(Boolean).join(' '),
          lat: Number.isFinite(lat) ? lat : null,
          lng: Number.isFinite(lng) ? lng : null,
          mapsUrl:
            Number.isFinite(lat) && Number.isFinite(lng)
              ? `https://www.google.com/maps/@${lat.toFixed(5)},${lng.toFixed(5)},16z`
              : ''
        };
      }
    } catch {
      // try next query
    }
  }

  if (city && city.length >= 3) {
    return {
      city,
      address: street,
      lat: null,
      lng: null,
      mapsUrl: ''
    };
  }

  return null;
}

/**
 * Compresses an HTMLCanvasElement or Blob/File into a lightweight WebP data URL.
 * When `cropGoogleMapsChrome` is true (used for tab captures), cleanly trims the top
 * white search bar / share bar (~6.5%) and tiny bottom watermark bar (~2.5%) so the photo looks clean!
 */
export async function compressToWebP(
  source: HTMLCanvasElement | Blob,
  maxWidth = 1280,
  options?: { cropGoogleMapsChrome?: boolean }
): Promise<string> {
  let srcCanvas: HTMLCanvasElement;
  if (source instanceof HTMLCanvasElement) {
    srcCanvas = source;
  } else {
    const bitmap = await createImageBitmap(source);
    srcCanvas = document.createElement('canvas');
    srcCanvas.width = bitmap.width;
    srcCanvas.height = bitmap.height;
    const ctx = srcCanvas.getContext('2d');
    if (ctx) ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
  }

  const sx = 0;
  const sy = options?.cropGoogleMapsChrome ? Math.round(srcCanvas.height * 0.068) : 0;
  const sh = options?.cropGoogleMapsChrome
    ? Math.round(srcCanvas.height * (1 - 0.068 - 0.025))
    : srcCanvas.height;
  const sw = srcCanvas.width;

  const scale = Math.min(1, maxWidth / sw);
  const outCanvas = document.createElement('canvas');
  outCanvas.width = Math.max(1, Math.round(sw * scale));
  outCanvas.height = Math.max(1, Math.round(sh * scale));
  const octx = outCanvas.getContext('2d');
  if (octx) {
    octx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, outCanvas.width, outCanvas.height);
  }

  let dataUrl = outCanvas.toDataURL('image/webp', 0.8);
  if (!dataUrl.startsWith('data:image/webp')) {
    dataUrl = outCanvas.toDataURL('image/jpeg', 0.82);
  }
  if (dataUrl.length > 750_000) {
    dataUrl = outCanvas.toDataURL('image/jpeg', 0.64);
  }
  return dataUrl;
}

/**
 * Auto-locates the dark translucent Google Street View address card in the top-left corner
 * regardless of monitor resolution (1080p, 2K 2560x1440, 4K) or browser zoom.
 */
function findDarkAddressCardBox(rawCanvas: HTMLCanvasElement): { sx: number; sy: number; sw: number; sh: number } {
  const w = rawCanvas.width;
  const h = rawCanvas.height;
  const scanW = Math.min(w, Math.round(Math.max(460, w * 0.28)));
  const scanH = Math.min(h, Math.round(Math.max(260, h * 0.24)));

  const tmp = document.createElement('canvas');
  tmp.width = scanW;
  tmp.height = scanH;
  const ctx = tmp.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { sx: Math.round(w * 0.02), sy: Math.round(h * 0.05), sw: Math.round(w * 0.16), sh: Math.round(h * 0.07) };
  }
  ctx.drawImage(rawCanvas, 0, 0, scanW, scanH, 0, 0, scanW, scanH);
  const data = ctx.getImageData(0, 0, scanW, scanH).data;

  // Detect horizontal rows that contain a wide dark block (brightness < 48, > 110px wide)
  const darkRows: { y: number; minX: number; maxX: number }[] = [];
  for (let y = 4; y < scanH - 4; y += 2) {
    let runStart = -1;
    let bestStart = -1;
    let bestEnd = -1;
    for (let x = 4; x < scanW - 4; x++) {
      const idx = (y * scanW + x) * 4;
      const lum = (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
      const isDark = lum < 52;
      if (isDark) {
        if (runStart < 0) runStart = x;
      } else {
        if (runStart >= 0 && x - runStart > bestEnd - bestStart) {
          bestStart = runStart;
          bestEnd = x;
        }
        runStart = -1;
      }
    }
    if (runStart >= 0 && scanW - 4 - runStart > bestEnd - bestStart) {
      bestStart = runStart;
      bestEnd = scanW - 4;
    }
    if (bestEnd - bestStart >= 110 && bestStart < 80) {
      darkRows.push({ y, minX: bestStart, maxX: bestEnd });
    }
  }

  if (darkRows.length >= 16) {
    const topY = darkRows[0].y;
    const botY = darkRows[darkRows.length - 1].y;
    const boxH = botY - topY;
    const leftX = darkRows[Math.floor(darkRows.length / 2)].minX;
    const rightX = darkRows[Math.floor(darkRows.length / 2)].maxX;
    const boxW = rightX - leftX;

    if (boxH >= 48 && boxW >= 110) {
      // Trim left back-arrow (~14% of boxW) and right menu icons (~15% of boxW), keep top 52% (Street + City lines)
      return {
        sx: Math.round(leftX + boxW * 0.13),
        sy: Math.round(topY + boxH * 0.06),
        sw: Math.max(80, Math.round(boxW * 0.72)),
        sh: Math.max(32, Math.round(boxH * 0.48))
      };
    }
  }

  // Fallback fixed-pixel heuristic (works for standard 1080p/2K Google Maps UI)
  return {
    sx: Math.round(Math.min(w * 0.025, 48)),
    sy: Math.round(Math.min(h * 0.06, 72)),
    sw: Math.round(Math.min(w * 0.16, 220)),
    sh: Math.round(Math.min(h * 0.065, 58))
  };
}

function isReadableLocationLine(line: string): boolean {
  const letters = line.match(/[\p{L}]/gu) || [];
  const totalNonSpace = line.replace(/\s/g, '').length;
  if (letters.length < 3) return false;
  if (totalNonSpace > 0 && letters.length / totalNonSpace < 0.55) return false;
  if (/google|просмотр|улиц|street|view|поиск|другие даты/i.test(line)) return false;
  return true;
}

/**
 * Resolution-independent OCR on Google Street View's dark address box + confidence filter
 * so unreadable noise is discarded instead of saving gibberish.
 */
export async function detectLocationFromCanvas(rawCanvas: HTMLCanvasElement): Promise<LocationInfo | null> {
  try {
    const w = rawCanvas.width;
    const h = rawCanvas.height;
    if (w < 300 || h < 200) return null;

    const { sx, sy, sw, sh } = findDarkAddressCardBox(rawCanvas);
    const crop = document.createElement('canvas');
    crop.width = sw * 3;
    crop.height = sh * 3;
    const ctx = crop.getContext('2d');
    if (!ctx) return null;

    ctx.filter = 'grayscale(1) invert(1) contrast(2.0) brightness(1.18)';
    ctx.drawImage(rawCanvas, sx, sy, sw, sh, 0, 0, crop.width, crop.height);

    const Tesseract = await import('tesseract.js');
    const result = await Tesseract.recognize(crop, 'rus+eng');
    const confidence = result?.data?.confidence ?? 0;
    if (confidence < 45) return null;

    const lines = (result?.data?.text || '')
      .split('\n')
      .map((l) => l.trim())
      .filter(isReadableLocationLine);

    if (lines.length === 0) return null;

    const line1 = lines[0] || '';
    const line2 = lines[1] || '';
    const geo = await forwardGeocode(line1, line2);
    // Only return if Nominatim actually found real coordinates (prevents saving gibberish text!)
    if (geo && typeof geo.lat === 'number' && typeof geo.lng === 'number') {
      return geo;
    }
    return null;
  } catch {
    return null;
  }
}

export async function detectLocationFromDataUrl(imageDataUrl: string): Promise<LocationInfo | null> {
  try {
    const img = new Image();
    img.src = imageDataUrl;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('img load fail'));
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    return await detectLocationFromCanvas(canvas);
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
