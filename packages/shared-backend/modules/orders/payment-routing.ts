import { isIP } from 'node:net';
import geoip from 'geoip-lite';
import type { FastifyRequest } from 'fastify';

export type CheckoutProvider = 'shopier' | 'stripe';

function isLocalProxy(address: string): boolean {
  return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address);
}

/** The nginx X-Real-IP header is trusted only when the socket itself is local. */
export function checkoutClientIp(socketAddress: string | undefined, realIp: unknown): string | null {
  const peer = String(socketAddress || '').replace(/^::ffff:/, '');
  if (!isIP(peer)) return null;
  if (!isLocalProxy(String(socketAddress)) && !isLocalProxy(peer)) return peer;
  if (typeof realIp !== 'string' || !isIP(realIp)) return null;
  return realIp;
}

export function isShopierReady(): boolean {
  return process.env.SHOPIER_ENABLED === '1'
    && Boolean(process.env.SHOPIER_PAT?.trim())
    && Boolean(process.env.SHOPIER_WEBHOOK_TOKEN?.trim())
    && /^https:\/\//.test(process.env.SHOPIER_PRODUCT_IMAGE_URL || '');
}

export function checkoutProviderForCountry(country: string | null, shopierReady: boolean): CheckoutProvider {
  return country === 'TR' && shopierReady ? 'shopier' : 'stripe';
}

export function selectCheckoutProvider(req: FastifyRequest): CheckoutProvider {
  const ip = checkoutClientIp(req.raw.socket.remoteAddress, req.headers['x-real-ip']);
  const country = ip ? geoip.lookup(ip)?.country ?? null : null;
  return checkoutProviderForCountry(country, isShopierReady());
}
