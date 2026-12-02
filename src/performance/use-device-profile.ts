import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import { readDeviceHints, resolveVisualQuality } from './device-profile';

export function useDeviceProfile() {
  const preference = useLiveQuery(() => db.device_preferences.get('this-device'));
  const [hints] = useState(readDeviceHints);
  const quality = resolveVisualQuality(preference?.visualQuality ?? 'auto', hints);
  useEffect(() => {
    document.documentElement.dataset.visualQuality = quality;
    const visibility = () => { document.documentElement.dataset.appHidden = String(document.hidden); };
    visibility();
    document.addEventListener('visibilitychange', visibility);
    return () => document.removeEventListener('visibilitychange', visibility);
  }, [quality]);
  return quality;
}
