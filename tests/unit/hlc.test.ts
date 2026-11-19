import { describe, expect, it } from 'vitest';
import { compareHlc, HybridLogicalClock, parseHlc, serializeHlc } from '../../src/sync/hlc';

describe('Hybrid Logical Clock (HLC)', () => {
  it('generates formatted string matching specification', () => {
    const clock = new HybridLogicalClock('test-device-1');
    const hlc = clock.now(1700000000123);

    expect(hlc).toMatch(/^\d{15}:[0-9a-f]{4}:test-device-1$/);
    const parsed = parseHlc(hlc);
    expect(parsed.physicalMs).toBe(1700000000123);
    expect(parsed.counter).toBe(0);
    expect(parsed.deviceId).toBe('test-device-1');
  });

  it('increments counter when wall clock moves backward or is identical', () => {
    const clock = new HybridLogicalClock('dev-a');
    const hlc1 = clock.now(1000);
    const hlc2 = clock.now(1000);
    const hlc3 = clock.now(900); // clock skew backward

    const p1 = parseHlc(hlc1);
    const p2 = parseHlc(hlc2);
    const p3 = parseHlc(hlc3);

    expect(p1.counter).toBe(0);
    expect(p2.counter).toBe(1);
    expect(p3.counter).toBe(2);
    expect(p3.physicalMs).toBe(1000);

    expect(compareHlc(hlc1, hlc2)).toBe(-1);
    expect(compareHlc(hlc2, hlc3)).toBe(-1);
  });

  it('resets counter when wall clock advances past physicalMs', () => {
    const clock = new HybridLogicalClock('dev-a');
    clock.now(1000);
    clock.now(1000); // counter = 1
    const hlc3 = clock.now(1050);

    const p3 = parseHlc(hlc3);
    expect(p3.physicalMs).toBe(1050);
    expect(p3.counter).toBe(0);
  });

  it('advances clock upon receiving future remote HLC', () => {
    const clock = new HybridLogicalClock('local-dev');
    const remoteHlc = serializeHlc({
      physicalMs: 2000,
      counter: 4,
      deviceId: 'remote-dev',
    });

    const updated = clock.receive(remoteHlc, 1500);
    const p = parseHlc(updated);

    expect(p.physicalMs).toBe(2000);
    expect(p.counter).toBe(5);
    expect(p.deviceId).toBe('local-dev');

    // Next local event should be strictly greater
    const nextLocal = clock.now(1500);
    expect(compareHlc(updated, nextLocal)).toBe(-1);
  });

  it('maintains strict total ordering via standard lexicographical string comparison', () => {
    const clockA = new HybridLogicalClock('dev-a');
    const clockB = new HybridLogicalClock('dev-b');

    const stamps: string[] = [];
    stamps.push(clockA.now(1000));
    stamps.push(clockB.receive(stamps[0], 1000));
    stamps.push(clockB.now(1000));
    stamps.push(clockA.receive(stamps[2], 1001));

    for (let i = 0; i < stamps.length - 1; i++) {
      expect(stamps[i] < stamps[i + 1]).toBe(true);
      expect(compareHlc(stamps[i], stamps[i + 1])).toBe(-1);
    }
  });
});
