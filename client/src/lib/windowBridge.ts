/**
 * Keeps references to the Google Maps popup/tab we opened and the Document PiP window
 * across phase transitions (hunting -> voting) so we can automatically return players
 * back to the main GoGeoGuys tab when the timer runs out or everyone finishes.
 */

let mapsTabRef: Window | null = null;
let pipWinRef: Window | null = null;
let pipMountEl: HTMLElement | null = null;

export function openGoogleMapsTab(center?: { lat: number; lng: number; zoom: number }): void {
  const lat = center?.lat ?? 25.0;
  const lng = center?.lng ?? 15.0;
  const zoom = center?.zoom ?? 3;
  const url = `https://www.google.com/maps/@${lat},${lng},${zoom}z`;
  try {
    if (mapsTabRef && !mapsTabRef.closed) {
      mapsTabRef.location.href = url;
      mapsTabRef.focus();
      return;
    }
    mapsTabRef = window.open(url, 'gogeoguys_google_maps');
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export function closeOpenedMapsTab(): boolean {
  try {
    if (mapsTabRef && !mapsTabRef.closed) {
      mapsTabRef.close();
      mapsTabRef = null;
      return true;
    }
  } catch {
    // Browser blocked close
  }
  mapsTabRef = null;
  return false;
}

export function setPipWindow(win: Window | null, mount: HTMLElement | null): void {
  pipWinRef = win;
  pipMountEl = mount;
}

export function getPipWindow(): { win: Window | null; mount: HTMLElement | null } {
  if (pipWinRef && pipWinRef.closed) {
    pipWinRef = null;
    pipMountEl = null;
  }
  return { win: pipWinRef, mount: pipMountEl };
}

export function closePipWindow(): void {
  try {
    if (pipWinRef && !pipWinRef.closed) {
      pipWinRef.close();
    }
  } catch {
    // ignore
  }
  pipWinRef = null;
  pipMountEl = null;
}

export function playCountdownBeep(isGo = false): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = isGo ? 880 : 520;
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(isGo ? 0.15 : 0.09, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (isGo ? 0.35 : 0.14));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (isGo ? 0.38 : 0.16));
  } catch {
    // audio blocked
  }
}

export function playChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99]; // C5 - E5 - G5 pleasant triad
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.11;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.38);
    });
  } catch {
    // audio blocked
  }
}
