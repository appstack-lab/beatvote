import { describe, expect, it } from 'vitest';
import { fromHostDevice } from './hostDevice';

describe('fromHostDevice', () => {
  it('accepts direct requests from this device and rejects the Wi-Fi', () => {
    expect(fromHostDevice('127.0.0.1', undefined)).toBe(true);
    expect(fromHostDevice('::1', undefined)).toBe(true);
    expect(fromHostDevice('::ffff:127.0.0.1', undefined)).toBe(true);
    expect(fromHostDevice('192.168.1.23', undefined)).toBe(false);
    expect(fromHostDevice('192.168.1.23', '127.0.0.1')).toBe(false);
  });

  it('behind the local proxy, goes by the address the proxy added last', () => {
    expect(fromHostDevice('127.0.0.1', '127.0.0.1')).toBe(true);
    expect(fromHostDevice('127.0.0.1', '::ffff:192.168.1.23')).toBe(false);
    // A guest sending a fake header: the proxy still appends the real address.
    expect(fromHostDevice('127.0.0.1', '127.0.0.1, 192.168.1.23')).toBe(false);
    expect(fromHostDevice('127.0.0.1', ['127.0.0.1', '192.168.1.23'])).toBe(false);
  });
});
