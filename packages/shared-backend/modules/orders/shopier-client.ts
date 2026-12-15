import { createHmac, timingSafeEqual } from 'node:crypto';

const API = 'https://api.shopier.com/v1';

export class ShopierApiError extends Error {
  constructor(public status: number) {
    super(`shopier_http_${status}`);
  }
}

async function call<T>(method: string, path: string, body?: unknown, fetcher: typeof fetch = fetch): Promise<T> {
  const pat = process.env.SHOPIER_PAT?.trim();
  if (!pat) throw new ShopierApiError(503);
  const response = await fetcher(`${API}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${pat}`,
      accept: 'application/json',
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new ShopierApiError(response.status);
  return response.json() as Promise<T>;
}

export type ShopierOrder = {
  id: string;
  paymentStatus?: string;
  currency?: string;
  totals?: { total?: string | number };
  lineItems?: { productId?: string | number; quantity?: number; total?: string | number }[];
};

export type ShopierRefund = {
  id: string;
  orderId?: string;
  status?: string;
  currency?: string;
  total?: string | number;
  type?: string;
};

async function shopierMediaReady(mediaUrl: string, fetcher: typeof fetch): Promise<boolean> {
  let large: URL;
  try { large = new URL(mediaUrl); } catch { return false; }
  if (large.protocol !== 'https:'
    || !['cdn.shopier.app', 'dmih5ui1qqea9.cloudfront.net'].includes(large.hostname)
    || !/^\/pictures_large\/[^/]+$/.test(large.pathname)) return false;
  const small = new URL(large);
  small.pathname = large.pathname.replace('/pictures_large/', '/pictures_small/');
  for (let attempt = 0; attempt < 16; attempt++) {
    const check = async (url: URL) => {
      try {
        const response = await fetcher(url, { method: 'HEAD', signal: AbortSignal.timeout(3_000) });
        return response.ok;
      } catch { return false; }
    };
    const [bigReady, smallReady] = await Promise.all([check(large), check(small)]);
    if (bigReady && smallReady) return true;
    if (attempt < 15) await new Promise((resolve) => setTimeout(resolve, 800));
  }
  return false;
}

export async function createShopierProduct(input: { title: string; description: string; amount: number }, fetcher: typeof fetch = fetch) {
  const image = process.env.SHOPIER_PRODUCT_IMAGE_URL || '';
  if (!/^https:\/\//.test(image) || !Number.isFinite(input.amount) || input.amount <= 0) throw new ShopierApiError(503);
  const product = await call<{ id?: string | number; url?: string; media?: { url?: string }[] }>('POST', '/products', {
    title: input.title.slice(0, 120),
    description: input.description.slice(0, 500),
    type: 'digital',
    media: [{ type: 'image', url: image, placement: 1 }],
    priceData: { currency: 'TRY', price: input.amount.toFixed(2) },
    stockQuantity: 1,
    shippingPayer: 'sellerPays',
    customListing: true,
  }, fetcher);
  const id = String(product.id || '');
  const url = String(product.url || '');
  if (!id || !/^https:\/\/(www\.)?shopier\.com\//.test(url)) throw new ShopierApiError(502);
  if (!product.media?.[0]?.url || !(await shopierMediaReady(product.media[0].url, fetcher))) {
    await deleteShopierProduct(id, fetcher).catch(() => undefined);
    throw new ShopierApiError(502);
  }
  return { id, url };
}

export async function deleteShopierProduct(productId: string, fetcher: typeof fetch = fetch) {
  try {
    await call('DELETE', `/products/${encodeURIComponent(productId)}`, undefined, fetcher);
  } catch (error) {
    if (!(error instanceof ShopierApiError && error.status === 404)) throw error;
  }
}

export const getShopierOrder = (orderId: string) =>
  call<ShopierOrder>('GET', `/orders/${encodeURIComponent(orderId)}`);

export const findShopierOrdersForProduct = (productId: string) =>
  call<ShopierOrder[]>('GET', `/orders?productId=${encodeURIComponent(productId)}&limit=10`);

export const getShopierRefund = (refundId: string) =>
  call<ShopierRefund>('GET', `/refunds/${encodeURIComponent(refundId)}`);

export async function createShopierRefund(orderId: string, amount: number, note: string) {
  const refund = await call<ShopierRefund>('POST', '/refunds', {
    orderId,
    amount: amount.toFixed(2),
    note: note.slice(0, 250),
  });
  if (!refund?.id) throw new ShopierApiError(502);
  return { ...refund, id: String(refund.id) };
}

export function verifyShopierOrder(order: ShopierOrder, productId: string, amount: number): boolean {
  const cents = (value: unknown) => Math.round(Number(value) * 100);
  const items = order.lineItems || [];
  const expected = Math.round(amount * 100);
  return order.paymentStatus === 'paid'
    && order.currency === 'TRY'
    && items.length === 1
    && String(items[0]?.productId) === productId
    && Number(items[0]?.quantity ?? 1) === 1
    && cents(items[0]?.total) === expected
    && cents(order.totals?.total) === expected;
}

export function verifyShopierSignature(raw: Buffer, signature: string | undefined, tokenList: string): boolean {
  if (!signature || !tokenList) return false;
  const provided = Buffer.from(signature.trim());
  return tokenList.split(',').map((token) => token.trim()).filter(Boolean).some((token) => {
    const digest = createHmac('sha256', token).update(raw).digest();
    return [digest.toString('hex'), digest.toString('base64')].some((candidate) => {
      const expected = Buffer.from(candidate);
      return provided.length === expected.length && timingSafeEqual(provided, expected);
    });
  });
}
