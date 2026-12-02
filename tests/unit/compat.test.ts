import { describe, expect, it } from 'vitest';
import { installCompatibility } from '../../src/compat/platform';

describe('older browser platform fallbacks', () => {
  it('provides secure RFC 4122 UUIDs without randomUUID', () => {
    const target = { crypto: { getRandomValues: (bytes: Uint8Array) => crypto.getRandomValues(bytes) } };
    installCompatibility(target as unknown as typeof globalThis);
    const randomUUID = (target.crypto as unknown as Crypto).randomUUID.bind(target.crypto);
    expect(randomUUID()).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
    expect(randomUUID()).not.toBe(randomUUID());
  });
  it('does not replace a native implementation', () => {
    const native = () => 'native';
    const target = { crypto: { randomUUID: native } };
    installCompatibility(target as unknown as typeof globalThis);
    expect(target.crypto.randomUUID).toBe(native);
  });
});
