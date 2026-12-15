import { describe, expect, it } from 'bun:test';
import { checkoutClientIp, checkoutProviderForCountry } from './payment-routing';

describe('payment routing', () => {
  it('sends only known Turkish addresses to an enabled Shopier account', () => {
    expect(checkoutProviderForCountry('TR', true)).toBe('shopier');
    expect(checkoutProviderForCountry('TR', false)).toBe('stripe');
    expect(checkoutProviderForCountry('DE', true)).toBe('stripe');
    expect(checkoutProviderForCountry(null, true)).toBe('stripe');
  });

  it('accepts nginx real IP only from a local proxy', () => {
    expect(checkoutClientIp('127.0.0.1', '88.255.1.1')).toBe('88.255.1.1');
    expect(checkoutClientIp('::ffff:127.0.0.1', '88.255.1.1')).toBe('88.255.1.1');
    expect(checkoutClientIp('8.8.8.8', '88.255.1.1')).toBe('8.8.8.8');
    expect(checkoutClientIp('127.0.0.1', 'invalid, 88.255.1.1')).toBeNull();
  });
});
