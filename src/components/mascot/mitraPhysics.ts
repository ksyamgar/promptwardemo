import type { MitraMood } from '../../types/records';

export const MITRA_MAX_TILT_DEG = 14;
export const MITRA_MAX_EYE_OFFSET_PX = 3.2;

export interface MitraTiltResult {
  tiltX: number;
  tiltY: number;
  eyeX: number;
  eyeY: number;
}

export function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value > 1) return 1;
  if (value < -1) return -1;
  return value;
}

/**
 * Maps normalized pointer offsets in [-1, 1] to bounded CSS-3D tilt degrees
 * and eye-tracking pixel offsets. Returns neutral zero values when reduced
 * motion is enabled.
 */
export function computeMitraTilt(
  normX: number,
  normY: number,
  reduceMotion: boolean
): MitraTiltResult {
  if (reduceMotion) {
    return { tiltX: 0, tiltY: 0, eyeX: 0, eyeY: 0 };
  }

  const x = clampUnit(normX);
  const y = clampUnit(normY);

  return {
    tiltX: Math.round(-y * MITRA_MAX_TILT_DEG * 100) / 100,
    tiltY: Math.round(x * MITRA_MAX_TILT_DEG * 100) / 100,
    eyeX: Math.round(x * MITRA_MAX_EYE_OFFSET_PX * 100) / 100,
    eyeY: Math.round(y * MITRA_MAX_EYE_OFFSET_PX * 0.7 * 100) / 100,
  };
}

export function getNextReactionIndex(currentIndex: number, total: number): number {
  if (total <= 0) return 0;
  const safeCurrent = Number.isFinite(currentIndex) ? Math.floor(currentIndex) : 0;
  return ((safeCurrent + 1) % total + total) % total;
}

export interface MitraReactionPreset {
  id: 'hi' | 'how' | 'privacy' | 'challenge';
  chipLabel: string;
  mood: MitraMood;
  callout: string;
}

export const MITRA_INTERACTION_PRESETS: readonly MitraReactionPreset[] = [
  {
    id: 'hi',
    chipLabel: 'Say Hi 👋',
    mood: 'celebrating',
    callout:
      "Namaste! I'm Mitra, Darpan's honest reflection companion. Move your cursor around — I follow along, never fake insights, and always show your proof.",
  },
  {
    id: 'how',
    chipLabel: 'How It Works',
    mood: 'thinking',
    callout:
      'Four real steps: 1) Parse .csv, .ics, .txt, .md, .json or text PDFs locally, 2) Compute exact stats & lock private rows, 3) Run Google Gemini with strict record-ID checks, 4) Q&A, Challenge AI, Plan & Export.',
  },
  {
    id: 'privacy',
    chipLabel: 'Privacy Shield',
    mood: 'privacy_shield',
    callout:
      'Mark any row or entire file private — it is stripped on both client and server BEFORE Gemini is called and excluded from your shareable year story.',
  },
  {
    id: 'challenge',
    chipLabel: 'Challenge AI',
    mood: 'honest_alert',
    callout:
      "Disagree with an insight? Click Challenge Conclusion and push back with context. Gemini re-evaluates your actual records and marks it revised, nuanced, or maintained.",
  },
];
