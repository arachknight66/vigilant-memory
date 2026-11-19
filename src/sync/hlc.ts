/**
 * Hybrid Logical Clock (HLC) specification (docs/SYNC_PROTOCOL.md §2).
 * Formats: {physicalMs_15DigitsZeroPadded}:{counter_4DigitsHex}:{deviceId}
 * Example: "001795020000123:0000:a81bc81b-dead-4e5d-abff-90865d1e13b1"
 */

export interface HLC {
  physicalMs: number;
  counter: number;
  deviceId: string;
}

export function serializeHlc(hlc: HLC): string {
  const phys = Math.floor(hlc.physicalMs).toString().padStart(15, '0');
  const count = (hlc.counter & 0xffff).toString(16).padStart(4, '0').toLowerCase();
  return `${phys}:${count}:${hlc.deviceId}`;
}

export function parseHlc(hlcString: string): HLC {
  const parts = hlcString.split(':');
  if (parts.length < 3) {
    return {
      physicalMs: 0,
      counter: 0,
      deviceId: 'unknown',
    };
  }
  const physicalMs = parseInt(parts[0], 10) || 0;
  const counter = parseInt(parts[1], 16) || 0;
  const deviceId = parts.slice(2).join(':');
  return { physicalMs, counter, deviceId };
}

export function compareHlc(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export class HybridLogicalClock {
  private lastPhysicalMs: number = 0;
  private counter: number = 0;
  public readonly deviceId: string;

  constructor(deviceId: string) {
    this.deviceId = deviceId;
  }

  /**
   * Generates a new monotonically increasing HLC timestamp for a local mutation.
   */
  public now(wallClockMs: number = Date.now()): string {
    if (wallClockMs > this.lastPhysicalMs) {
      this.lastPhysicalMs = wallClockMs;
      this.counter = 0;
    } else {
      this.counter += 1;
    }

    return serializeHlc({
      physicalMs: this.lastPhysicalMs,
      counter: this.counter,
      deviceId: this.deviceId,
    });
  }

  /**
   * Updates local clock upon receiving a remote HLC timestamp.
   */
  public receive(remoteHlcString: string, wallClockMs: number = Date.now()): string {
    const remote = parseHlc(remoteHlcString);

    if (wallClockMs > this.lastPhysicalMs && wallClockMs > remote.physicalMs) {
      this.lastPhysicalMs = wallClockMs;
      this.counter = 0;
    } else if (this.lastPhysicalMs === remote.physicalMs) {
      this.counter = Math.max(this.counter, remote.counter) + 1;
    } else if (this.lastPhysicalMs > remote.physicalMs) {
      this.counter += 1;
    } else {
      // remote.physicalMs > this.lastPhysicalMs && remote.physicalMs >= wallClockMs
      this.lastPhysicalMs = remote.physicalMs;
      this.counter = remote.counter + 1;
    }

    return serializeHlc({
      physicalMs: this.lastPhysicalMs,
      counter: this.counter,
      deviceId: this.deviceId,
    });
  }
}

let defaultClockInstance: HybridLogicalClock | null = null;

export function getLocalDeviceId(): string {
  if (typeof window === 'undefined' || !window.localStorage) {
    return '00000000-0000-0000-0000-000000000000';
  }
  let deviceId = localStorage.getItem('vigilant_device_id');
  if (!deviceId) {
    deviceId = crypto.randomUUID();
    localStorage.setItem('vigilant_device_id', deviceId);
  }
  return deviceId;
}

export function getDefaultHlc(): HybridLogicalClock {
  if (!defaultClockInstance) {
    defaultClockInstance = new HybridLogicalClock(getLocalDeviceId());
  }
  return defaultClockInstance;
}
