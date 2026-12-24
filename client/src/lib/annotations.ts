/**
 * Extracts a vivid primary hex color from a player's avatarColor CSS gradient.
 */
export function extractPlayerColor(avatarColor?: string): string {
  if (!avatarColor) return '#FBBF24';
  const match = avatarColor.match(/#[0-9a-fA-F]{6}/);
  return match ? match[0] : '#FBBF24';
}

/**
 * Builds ONE unified smooth SVG path for a modern tapered arrow (zero seam between shaft and head!).
 * Coordinates (x1,y1) -> (x2,y2) are in real pixel space (e.g. width x height of the image box).
 */
export function buildSleekArrowPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  scale = 1
): string | null {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 10) return null;

  const ux = dx / len;
  const uy = dy / len;
  // Perpendicular unit vector
  const px = -uy;
  const py = ux;

  const s = 1 / Math.sqrt(Math.max(1, scale));
  const headLen = Math.min(len * 0.42, 22 * s);
  const headHalfW = Math.min(len * 0.24, 11 * s);
  const neckHalfW = 3.2 * s;
  const tailHalfW = 1.6 * s;

  const bx = x2 - ux * headLen;
  const by = y2 - uy * headLen;
  // Slight inward notch at the base of the arrowhead for a refined Figma/Miro look
  const notchX = bx + ux * (headLen * 0.14);
  const notchY = by + uy * (headLen * 0.14);

  const pTailL = [x1 + px * tailHalfW, y1 + py * tailHalfW];
  const pTailR = [x1 - px * tailHalfW, y1 - py * tailHalfW];
  const pNeckL = [notchX + px * neckHalfW, notchY + py * neckHalfW];
  const pNeckR = [notchX - px * neckHalfW, notchY - py * neckHalfW];
  const pWingL = [bx + px * headHalfW, by + py * headHalfW];
  const pWingR = [bx - px * headHalfW, by - py * headHalfW];

  const f = (n: number) => n.toFixed(1);
  return [
    `M ${f(pTailL[0])} ${f(pTailL[1])}`,
    `L ${f(pNeckL[0])} ${f(pNeckL[1])}`,
    `L ${f(pWingL[0])} ${f(pWingL[1])}`,
    `L ${f(x2)} ${f(y2)}`,
    `L ${f(pWingR[0])} ${f(pWingR[1])}`,
    `L ${f(pNeckR[0])} ${f(pNeckR[1])}`,
    `L ${f(pTailR[0])} ${f(pTailR[1])}`,
    `A ${f(tailHalfW)} ${f(tailHalfW)} 0 0 1 ${f(pTailL[0])} ${f(pTailL[1])}`,
    'Z'
  ].join(' ');
}

/**
 * Crops a zoomed region of an image data URL and returns a crisp WebP data URL.
 * panX / panY are normalized shifts (-0.5..0.5 of full image width/height).
 */
export async function cropZoomedImage(
  imageDataUrl: string,
  zoom: number,
  panX: number,
  panY: number
): Promise<string> {
  if (zoom <= 1.02) return imageDataUrl;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      const cropW = iw / zoom;
      const cropH = ih / zoom;
      const centerX = iw * (0.5 - panX);
      const centerY = ih * (0.5 - panY);
      const sx = Math.max(0, Math.min(iw - cropW, centerX - cropW / 2));
      const sy = Math.max(0, Math.min(ih - cropH, centerY - cropH / 2));

      const outW = Math.min(1280, Math.max(720, Math.round(iw)));
      const outH = Math.round((outW * cropH) / cropW);
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(imageDataUrl);
        return;
      }
      ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, outW, outH);
      resolve(canvas.toDataURL('image/webp', 0.84));
    };
    img.onerror = () => resolve(imageDataUrl);
    img.src = imageDataUrl;
  });
}
