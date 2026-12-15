import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'bun:test';
import { verifyShopierOrder, verifyShopierSignature } from './shopier-client';

describe('Shopier payment proof', () => {
  const paid = {
    id: 'order-1', paymentStatus: 'paid', currency: 'TRY', totals: { total: '25.00' },
    lineItems: [{ productId: 'product-1', quantity: 1, total: '25.00' }],
  };
  it('requires paid status, exact single product, amount and currency', () => {
    expect(verifyShopierOrder(paid, 'product-1', 25)).toBe(true);
    expect(verifyShopierOrder({ ...paid, paymentStatus: 'pending' }, 'product-1', 25)).toBe(false);
    expect(verifyShopierOrder({ ...paid, currency: 'EUR' }, 'product-1', 25)).toBe(false);
    expect(verifyShopierOrder({ ...paid, totals: { total: '24.99' } }, 'product-1', 25)).toBe(false);
    expect(verifyShopierOrder({ ...paid, lineItems: [{ productId: 'wrong', total: '25.00' }] }, 'product-1', 25)).toBe(false);
  });
  it('rejects changed webhook bodies', () => {
    const signature = createHmac('sha256', 'test-token').update('{}').digest('hex');
    expect(verifyShopierSignature(Buffer.from('{}'), signature, 'test-token')).toBe(true);
    expect(verifyShopierSignature(Buffer.from('{ }'), signature, 'test-token')).toBe(false);
  });
});
