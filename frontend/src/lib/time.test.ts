import { describe, expect, it } from 'vitest';
import { mockBlocks } from '../api/mock';
import { daySummary, effectiveSeconds } from './blocks';
import { formatHM, parseHM } from './time';

describe('formatHM', () => {
  it.each([
    [3900, '1:05'],
    [1200, '0:20'],
    [0, '0:00'],
    [29, '0:00'],
    [30, '0:01'],
    [36000, '10:00'],
  ])('%i s → %s', (seconds, text) => {
    expect(formatHM(seconds)).toBe(text);
  });
});

describe('parseHM', () => {
  it.each([
    ['1:05', 3900],
    [' 0:20 ', 1200],
    ['10:00', 36000],
  ])('"%s" → %i s', (text, seconds) => {
    expect(parseHM(text)).toBe(seconds);
  });

  it.each(['', '1', '1:5', '1:60', 'a:bc', '0:00', '-1:00'])('"%s" no es válido', (text) => {
    expect(parseHM(text)).toBeNull();
  });
});

describe('resumen del día', () => {
  it('suma el tiempo ajustado en lugar del medido', () => {
    const adjusted = mockBlocks('2026-12-03').find((b) => b.adjusted_seconds !== null);
    expect(adjusted && effectiveSeconds(adjusted)).toBe(2400);
  });

  it('cuenta los "Sin clasificar" y no suma los descartados', () => {
    const blocks = mockBlocks('2026-12-03');
    const before = daySummary(blocks);
    expect(before.unclassified).toBe(2);

    blocks[0].status = 'DISCARDED';
    const after = daySummary(blocks);
    expect(after.totalSeconds).toBe(before.totalSeconds - effectiveSeconds(blocks[0]));
  });
});
