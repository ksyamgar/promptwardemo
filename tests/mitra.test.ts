import { describe, expect, it } from 'vitest';
import {
  MITRA_INTERACTION_PRESETS,
  MITRA_MAX_EYE_OFFSET_PX,
  MITRA_MAX_TILT_DEG,
  clampUnit,
  computeMitraTilt,
  getNextReactionIndex,
} from '../src/components/mascot/mitraPhysics';

describe('Mitra interactive physics & presets', () => {
  it('clamps normalized pointer coordinates and handles non-finite inputs safely', () => {
    expect(clampUnit(2.5)).toBe(1);
    expect(clampUnit(-3.1)).toBe(-1);
    expect(clampUnit(0.4)).toBe(0.4);
    expect(clampUnit(Number.NaN)).toBe(0);
    expect(clampUnit(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('bounds CSS-3D tilt degrees and eye offsets within configured limits', () => {
    const rightDown = computeMitraTilt(5, 5, false);
    expect(rightDown.tiltY).toBe(MITRA_MAX_TILT_DEG);
    expect(rightDown.tiltX).toBe(-MITRA_MAX_TILT_DEG);
    expect(rightDown.eyeX).toBe(MITRA_MAX_EYE_OFFSET_PX);
    expect(rightDown.eyeY).toBeCloseTo(MITRA_MAX_EYE_OFFSET_PX * 0.7, 2);

    const leftUp = computeMitraTilt(-5, -5, false);
    expect(leftUp.tiltY).toBe(-MITRA_MAX_TILT_DEG);
    expect(leftUp.tiltX).toBe(MITRA_MAX_TILT_DEG);
    expect(leftUp.eyeX).toBe(-MITRA_MAX_EYE_OFFSET_PX);
  });

  it('zeros tilt and eye tracking cleanly when reduced motion is enabled', () => {
    expect(computeMitraTilt(0.9, -0.8, true)).toEqual({
      tiltX: 0,
      tiltY: 0,
      eyeX: 0,
      eyeY: 0,
    });
  });

  it('cycles interactive mood presets deterministically and wraps around', () => {
    const total = MITRA_INTERACTION_PRESETS.length;
    expect(total).toBe(4);
    expect(MITRA_INTERACTION_PRESETS.map((p) => p.mood)).toEqual([
      'celebrating',
      'thinking',
      'privacy_shield',
      'honest_alert',
    ]);
    expect(getNextReactionIndex(0, total)).toBe(1);
    expect(getNextReactionIndex(3, total)).toBe(0);
    expect(getNextReactionIndex(-1, total)).toBe(0);
    expect(getNextReactionIndex(2, 0)).toBe(0);
  });
});
