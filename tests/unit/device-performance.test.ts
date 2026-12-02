import { describe, expect, it } from 'vitest';
import { resolveVisualQuality, saveVisualQuality } from '../../src/performance/device-profile';
import { db } from '../../src/db/database';

describe('device visual quality', () => {
  it('conserves resources when hints are missing, constrained, or saving data', () => {
    for (const hints of [{}, { memory: 4, cores: 8 }, { memory: 8, cores: 4 }, { memory: 8, cores: 8, saveData: true }]) {
      expect(resolveVisualQuality('auto', hints)).toBe('light');
    }
    expect(resolveVisualQuality('auto', { memory: 8, cores: 8 })).toBe('full');
  });
  it('lets the reader explicitly choose visual richness independently of hints', () => {
    expect(resolveVisualQuality('full', {})).toBe('full');
    expect(resolveVisualQuality('light', { memory: 8, cores: 8 })).toBe('light');
  });
  it('persists a device-local preference without generating sync writes', async () => {
    await saveVisualQuality('full');
    expect((await db.device_preferences.get('this-device'))?.visualQuality).toBe('full');
    expect(await db.sync_outbox.count()).toBe(0);
  });
});
