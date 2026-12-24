/**
 * Extracts a vivid primary hex color from a player's avatarColor CSS gradient.
 */
export function extractPlayerColor(avatarColor?: string): string {
  if (!avatarColor) return '#FBBF24';
  const match = avatarColor.match(/#[0-9a-fA-F]{6}/);
  return match ? match[0] : '#FBBF24';
}

export interface UniformArrowGeometry {
  shaftPath: string;
  headPath: string;
  strokeWidth: number;
}

/**
 * Builds a clean, constant-thickness round-cap vector arrow (Figma / Apple Markup style).
 * Zero taper, zero double-outline seam, crisp at any length or zoom level.
 */
export function buildUniformArrow(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  scale = 1
): UniformArrowGeometry | null {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 12) return null;

  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;

  const s = 1 / Math.sqrt(Math.max(1, scale));
  const strokeWidth = Number((4.5 * s).toFixed(2));
  const headLen = Math.min(len * 0.36, 17 * s);
  const headSpread = Math.min(len * 0.25, 11.5 * s);

  const bx = x2 - ux * headLen;
  const by = y2 - uy * headLen;
  const wingLx = bx + px * headSpread;
  const wingLy = by + py * headSpread;
  const wingRx = bx - px * headSpread;
  const wingRy = by - py * headSpread;

  const f = (n: number) => n.toFixed(1);
  return {
    shaftPath: `M ${f(x1)} ${f(y1)} L ${f(x2)} ${f(y2)}`,
    headPath: `M ${f(wingLx)} ${f(wingLy)} L ${f(x2)} ${f(y2)} L ${f(wingRx)} ${f(wingRy)}`,
    strokeWidth
  };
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
