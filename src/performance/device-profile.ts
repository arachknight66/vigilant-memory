import { db } from '../db/database';

export type VisualQuality = 'auto' | 'full' | 'light';
export interface DeviceHints { memory?: number; cores?: number; saveData?: boolean }

export function readDeviceHints(): DeviceHints {
  if (typeof navigator === 'undefined') return {};
  const device = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return { memory: device.deviceMemory, cores: device.hardwareConcurrency, saveData: device.connection?.saveData };
}

export function resolveVisualQuality(preference: VisualQuality, hints: DeviceHints): 'full' | 'light' {
  if (preference !== 'auto') return preference;
  return hints.memory && hints.memory > 4 && hints.cores && hints.cores > 4 && !hints.saveData ? 'full' : 'light';
}

export async function saveVisualQuality(visualQuality: VisualQuality): Promise<void> {
  await db.device_preferences.put({ id: 'this-device', visualQuality });
}
