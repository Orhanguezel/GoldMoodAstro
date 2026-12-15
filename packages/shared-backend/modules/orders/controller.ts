// src/modules/orders/controller.ts
import type { RouteHandler } from "fastify";
import { randomUUID } from "crypto";
import { db } from '../../db/client';
import { orders, userAddresses, paymentGateways, payments } from "./schema";
import { bookings } from "../bookings/schema";
import { and, eq, desc, like, or, sql, type SQL } from "drizzle-orm";
import {
  IyzicoService,
  isPaymentMockEnabled,
  resolveIyzicoConfigFromGateway,
  resolveIyzicoLocale,
  verifyIyzicoCallback,
} from "./iyzico.service";
import { addressCreateSchema, orderCreateSchema } from "./validation";
import { DEFAULT_LOCALE } from '../../core/i18n';
import { users } from "../auth/schema";
import { clawbackCredits, getPackageById } from "../credits/repository";
import { hasAnalyticsConsent, sendCapiEvent } from '../marketing/meta-capi';
import { createCheckoutSession, isStripeConfigured, paypalSupportsCurrency, refundPaymentIntent, StripeNotConfiguredError } from "./stripe.service";
import { applyRefundToLedger } from "./refund.service";
import { convertFromBase, resolveCheckoutCurrency } from "../_shared/currency";
import { startPaymentCheckout } from './checkout.service';
import { isShopierReady } from './payment-routing';
import { createShopierRefund, getShopierRefund } from './shopier-client';

/** JWT payload'dan user bilgilerini normalize et.
 * Fastify-jwt sub → userId olarak map eder; id alanı payload'da olmayabilir.
 */
function getUser(req: { user?: unknown }) {
  const u = req.user as Record<string, unknown> | undefined;
  const id = (u?.id ?? u?.sub ?? "") as string;
  const email = (u?.email ?? "") as string;
  const full_name = (u?.full_name ?? u?.name ?? null) as string | null;
  const phone = (u?.phone ?? null) as string | null;
  return { id, email, full_name, phone };
}

/** Yardımcı: istekten locale çıkar (query > req.locale > DEFAULT_LOCALE) */
function resolveLocale(req: { query?: unknown; locale?: string }): string {
  const fromQuery = ((req.query as Record<string, string> | undefined)?.locale ?? "").trim().toLowerCase();
  if (fromQuery) return fromQuery;
  const fromReq = (req.locale ?? "").trim().toLowerCase();
  if (fromReq) return fromReq;
  return (DEFAULT_LOCALE || "tr").toLowerCase();
}

function resolveApiBase() {
  return (
    process.env.BACKEND_URL ||
    process.env.PUBLIC_URL ||
    (process.env.PUBLIC_HOST ? `https://${process.env.PUBLIC_HOST}` : "http://localhost:8094")
  ).replace(/\/$/, "");
}

function requestIp(req: Parameters<RouteHandler>[0]) {
  return String(req.ip || req.headers['x-forwarded-for'] || '127.0.0.1').split(',')[0].trim() || '127.0.0.1';
}

function isIyzicoSuccess(result: Record<string, unknown>) {
  return String(result.status || '').trim().toLowerCase() === 'success';
}

function requireIyzicoBuyerField(value: unknown, message: string) {
  const cleaned = String(value ?? '').trim();
  if (!cleaned) {
    const err = new Error(message);
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  return cleaned;
}

function requireIdentityNumber(value: unknown) {
  const cleaned = requireIyzicoBuyerField(value, 'billing_identity_number_required');
  if (!/^\d{10,11}$/.test(cleaned)) {
    const err = new Error('billing_identity_number_invalid');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  return cleaned;
}

function logErrorMessage(err: unknown) {
  return err instanceof Error ? err.message : String(err || "unknown_error");
}

/** List Payment Gateways */
export const listGateways: RouteHandler = async (req, reply) => {
  const rows = await db.select().from(paymentGateways).where(eq(paymentGateways.is_active, 1));
  return reply.send(rows.map(r => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    is_test_mode: !!r.is_test_mode,
  })));
};

/**
 * GET /admin/payments/provider-status
 * Ödeme sağlayıcısının GERÇEK durumu — admin panelinde "acaba açık mı" sorusuna
 * tek yerden cevap. Secret'lar env'de tutulduğu için panelde ANAHTAR ALANI YOK;
 * burada yalnız "tanımlı mı" bilgisi döner (değer asla dönmez).
 */
export const getPaymentProviderStatusAdmin: RouteHandler = async (_req, reply) => {
  const gateways = await db.select().from(paymentGateways);
  const [{ currency } = { currency: 'TRY' }] = await db
    .select({ currency: orders.currency })
    .from(orders)
    .orderBy(desc(orders.created_at))
    .limit(1);

  const defaultCurrency = String(currency || 'TRY').toUpperCase();
  return reply.send({
    data: {
      active_provider: isShopierReady() && isStripeConfigured() ? 'hybrid' : isStripeConfigured() ? 'stripe' : isShopierReady() ? 'shopier' : null,
      stripe: {
        secret_key_configured: isStripeConfigured(),
        webhook_secret_configured: Boolean(String(process.env.STRIPE_WEBHOOK_SECRET || '').trim()),
        webhook_url: `${(process.env.PUBLIC_URL || '').replace(/\/$/, '')}/api/webhooks/stripe`,
        notify_email: process.env.STRIPE_NOTIFY_EMAIL || 'goldmoodastro@gmail.com',
      },
      paypal: {
        // PayPal ayrı entegrasyon değil: Stripe Checkout içinde bir ödeme yöntemi.
        via: 'stripe_checkout',
        currency_eligible: paypalSupportsCurrency(defaultCurrency),
        current_currency: defaultCurrency,
        note: paypalSupportsCurrency(defaultCurrency)
          ? 'Stripe panelinde PayPal etkinse ödeme sayfasında görünür.'
          : `PayPal ${defaultCurrency} para biriminde sunulamaz; EUR/USD/GBP gibi bir para birimi gerekir.`,
      },
      shopier: {
        enabled: isShopierReady(),
        pat_configured: Boolean(process.env.SHOPIER_PAT?.trim()),
        webhook_token_configured: Boolean(process.env.SHOPIER_WEBHOOK_TOKEN?.trim()),
        product_image_url: process.env.SHOPIER_PRODUCT_IMAGE_URL || null,
        webhook_url: `${(process.env.PUBLIC_URL || '').replace(/\/$/, '')}/api/webhooks/shopier`,
        target_country: 'TR',
      },
      gateways: gateways.map((g) => ({
        id: g.id,
        name: g.name,
        slug: g.slug,
        is_active: g.slug === 'shopier' ? isShopierReady() : !!g.is_active,
      })),
    },
  });
};

/** Create Address */
export const createAddress: RouteHandler = async (req, reply) => {
  const user = getUser(req);

  const parsed = addressCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    return reply.code(400).send({ error: "validation_error", issues: parsed.error.issues });
  }
  const body = parsed.data;
  const id = randomUUID();

  // If set to default, unset others
  if (body.is_default) {
    await db.update(userAddresses).set({ is_default: 0 }).where(eq(userAddresses.user_id, user.id));
  }

  await db.insert(userAddresses).values({
    id,
    user_id: user.id,
    title: body.title,
    full_name: body.full_name,
    phone: body.phone,
    email: body.email ?? null,
    identity_number: body.identity_number ?? null,
    address_line: body.address_line,
    city: body.city,
    district: body.district,
    postal_code: body.postal_code ?? null,
    is_default: body.is_default ? 1 : 0,
  });

  return reply.send({ success: true, id });
};

/** List Addresses */
export const listAddresses: RouteHandler = async (req, reply) => {
  const user = getUser(req);
  const rows = await db.select().from(userAddresses).where(eq(userAddresses.user_id, user.id)).orderBy(desc(userAddresses.is_default));
  return reply.send(rows);
};

/** Create Order */
export const createOrder: RouteHandler = async (req, reply) => {
  const user = getUser(req);

  const parsed = orderCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    return reply.code(400).send({ error: "validation_error", issues: parsed.error.issues });
  }
  const body = parsed.data;

  // 1. Resolve Gateway
  const [gateway] = await db.select().from(paymentGateways)
    .where(and(eq(paymentGateways.slug, body.payment_gateway_slug), eq(paymentGateways.is_active, 1)))
    .limit(1);

  if (!gateway) return reply.code(400).send({ error: "Invalid payment gateway" });

  const [booking] = await db.select().from(bookings).where(eq(bookings.id, body.booking_id)).limit(1);
  if (!booking || booking.user_id !== user.id) {
    return reply.code(404).send({ error: "Booking not found" });
  }

  const orderId = randomUUID();
  const orderNumber = `ORD-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const totalAmount = Number(booking.session_price || "0");

  await db.insert(orders).values({
    id: orderId,
    user_id: user.id,
    booking_id: booking.id,
    order_number: orderNumber,
    status: "pending",
    total_amount: totalAmount.toFixed(2),
    currency: "TRY",
    billing_address_id: body.billing_address_id ?? null,
    payment_gateway_id: gateway.id,
    payment_status: "unpaid",
    notes: body.notes ?? null,
  });

  return reply.send({ success: true, order_id: orderId, order_number: orderNumber });
};

/** Initialize Iyzico Session */
/**
 * POST /orders/:id/checkout/stripe — Stripe Checkout oturumu üretir.
 *
 * Sipariş bağlamından bağımsızdır (randevu veya kredi): tutar/para birimi
 * order'dan okunur, eşleşme `client_reference_id = order.id` ile kurulur.
 * Ödemenin tamamlanması webhook'ta olur (buradaki redirect yalnız kullanıcı
 * deneyimi; "success_url'e düştü" ödemeyi onaylamaz).
 */
export const initStripeCheckout: RouteHandler<{ Params: { id: string } }> = async (req, reply) => {
  const user = getUser(req);
  const orderId = req.params.id;
  const requestLocale = resolveLocale(req);

  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order || order.user_id !== user.id) return reply.code(404).send({ error: { message: "order_not_found" } });
  if (order.payment_status === 'paid') {
    return reply.code(409).send({ error: { message: "order_already_paid" } });
  }
  if (!isStripeConfigured() && !isShopierReady()) {
    return reply.code(503).send({ error: { message: "stripe_not_configured" } });
  }

  const siteUrl = process.env.FRONTEND_URL || process.env.PUBLIC_URL || 'http://localhost:3000';
  const isCredits = String(order.notes || '').includes('credits_purchase');
  const successUrl = isCredits
    ? `${siteUrl}/${requestLocale}/me/credits?status=success&order_id=${orderId}`
    : `${siteUrl}/${requestLocale}/booking/payment?status=success&order_id=${orderId}`;
  const cancelUrl = isCredits
    ? `${siteUrl}/${requestLocale}/me/credits?status=cancelled&order_id=${orderId}`
    : `${siteUrl}/${requestLocale}/booking/payment?status=cancelled&order_id=${orderId}`;

  // Ürün adı Stripe ödeme sayfasında ve kart ekstresi açıklamasında görünür.
  let productName = isCredits ? 'GoldMood Astrology — Kredi paketi' : 'GoldMood Astrology — Danışmanlık randevusu';
  if (order.booking_id) {
    try {
      const [b] = await db
        .select({ date: bookings.appointment_date, time: bookings.appointment_time })
        .from(bookings)
        .where(eq(bookings.id, order.booking_id))
        .limit(1);
      if (b?.date) productName = `Danışmanlık randevusu — ${b.date}${b.time ? ` ${b.time}` : ''}`;
    } catch { /* ürün adı kozmetik; hata akışı durdurmasın */ }
  }

  // Sipariş defterde TRY kalır; /de ve /en ziyaretçisinde ödeme sayfası EUR
  // açılır (PayPal TRY'de sunulamıyor). Stripe'ın tahsil ettiği tutar webhook'ta
  // payments satırına kendi para birimiyle yazılır.
  try {
    const session = await startPaymentCheckout(req, {
      orderId: order.id,
      orderNumber: order.order_number,
      baseAmount: Number(order.total_amount),
      title: productName,
      customerEmail: user.email || null,
      successUrl,
      cancelUrl,
      locale: requestLocale,
      metadata: { context: isCredits ? 'credits_purchase' : 'booking' },
    });
    return reply.send({ success: true, checkout_url: session.url, session_id: session.id, provider: session.provider, amount: session.amount, currency: session.currency, order_id: order.id });
  } catch (err) {
    if (err instanceof StripeNotConfiguredError) {
      return reply.code(503).send({ error: { message: "stripe_not_configured" } });
    }
    req.log.error(`stripe_checkout_failed: ${logErrorMessage(err)}`);
    return reply.code(502).send({ error: { message: "stripe_checkout_failed" } });
  }
};

/** Authenticated return page: provider state comes from the order ledger. */
export const getCheckoutStatus: RouteHandler<{ Params: { id: string } }> = async (req, reply) => {
  const user = getUser(req);
  const [order] = await db.select({ id: orders.id, user_id: orders.user_id, payment_status: orders.payment_status })
    .from(orders).where(eq(orders.id, req.params.id)).limit(1);
  if (!order || order.user_id !== user.id) return reply.code(404).send({ error: { message: 'order_not_found' } });
  const result = await db.execute(sql`
    SELECT r.provider, r.checkout_url, r.amount, r.currency, s.state AS shopier_state
    FROM order_checkout_routes r LEFT JOIN shopier_checkout_sessions s ON s.order_id = r.order_id
    WHERE r.order_id = ${order.id} LIMIT 1
  `);
  const route = (((result as any)?.[0] ?? result ?? []) as Record<string, unknown>[])[0];
  return reply.send({
    order_id: order.id,
    payment_status: order.payment_status,
    provider: route?.provider ?? null,
    checkout_url: route?.checkout_url ?? null,
    amount: route?.amount == null ? null : Number(route.amount),
    currency: route?.currency ?? null,
    shopier_state: route?.shopier_state ?? null,
  });
};

export const initIyzico: RouteHandler<{ Params: { id: string } }> = async (req, reply) => {
  const user = getUser(req);
  const orderId = req.params.id;

  // Locale: istek dilinden çözümle
  const requestLocale = resolveLocale(req);
  const iyzicoLocale = resolveIyzicoLocale(requestLocale);

  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order || order.user_id !== user.id) return reply.code(404).send({ error: "Order not found" });

  // PAYMENT_MOCK_MODE — Iyzipay'i bypass et, ödeme başarılı say (test için).
  // Prod'da MUTLAKA "false" olmalı.
  if (isPaymentMockEnabled()) {
    const [iyzicoGw] = await db.select().from(paymentGateways).where(eq(paymentGateways.slug, 'iyzico')).limit(1);
    const txId = `mock_${Date.now()}`;

    await db.update(orders).set({
      payment_status: 'paid',
      status: 'processing',
      transaction_id: txId,
    }).where(eq(orders.id, orderId));

    if (iyzicoGw) {
      await db.insert(payments).values({
        id: randomUUID(),
        order_id: orderId,
        gateway_id: iyzicoGw.id,
        amount: order.total_amount,
        currency: order.currency,
        status: 'success',
        transaction_id: txId,
        raw_response: JSON.stringify({ mock: true, note: 'PAYMENT_MOCK_MODE=true' }),
      });
    }

    // Bağlı booking varsa onaylı'ya çek
    if (order.booking_id) {
      await db.update(bookings).set({
        status: 'confirmed',
      } as any).where(eq(bookings.id, order.booking_id));
    }

    const siteUrl = process.env.FRONTEND_URL || process.env.PUBLIC_URL || 'http://localhost:3000';
    // Mock akış da gerçek ödeme akışıyla aynı onay sayfasına düşer (tutarlılık).
    const checkoutUrl = order.booking_id
      ? `${siteUrl}/${requestLocale}/booking/payment?status=success&order_id=${orderId}`
      : `${siteUrl}/${requestLocale}/dashboard?tab=bookings&booking=success&order_id=${orderId}`;
    return reply.send({ success: true, mock: true, checkout_url: checkoutUrl });
  }

  const [gateway] = await db.select().from(paymentGateways).where(eq(paymentGateways.slug, "iyzico")).limit(1);
  if (!gateway) return reply.code(400).send({ error: "Iyzico gateway not configured" });

  const iyzico = new IyzicoService(resolveIyzicoConfigFromGateway(gateway));

  const [address] = await db.select().from(userAddresses)
    .where(eq(userAddresses.id, order.billing_address_id || ""))
    .limit(1);
  if (!address) return reply.code(400).send({ error: { message: "billing_address_required" } });

  let buyerPhone: string;
  let buyerIdentity: string;
  let buyerAddress: string;
  let buyerCity: string;
  let buyerPostalCode: string;
  try {
    buyerPhone = requireIyzicoBuyerField(address.phone || user.phone, 'billing_phone_required');
    buyerIdentity = requireIdentityNumber(address.identity_number);
    buyerAddress = requireIyzicoBuyerField(address.address_line, 'billing_address_required');
    buyerCity = requireIyzicoBuyerField(address.city, 'billing_city_required');
    buyerPostalCode = requireIyzicoBuyerField(address.postal_code, 'billing_postal_code_required');
  } catch (error) {
    const statusCode = Number((error as Error & { statusCode?: number })?.statusCode ?? 400);
    return reply.code(statusCode).send({ error: { message: error instanceof Error ? error.message : 'billing_kyc_required' } });
  }

  const conversationId = `conv_${order.order_number}`;
  const amount = order.total_amount;
  const siteUrl = process.env.FRONTEND_URL || process.env.PUBLIC_URL || "http://localhost:3000";

  try {
    const result = await iyzico.initializeCheckoutForm({
      locale: iyzicoLocale,
      conversationId,
      price: amount,
      paidPrice: amount,
      currency: order.currency,
      basketId: order.order_number,
      callbackUrl: `${resolveApiBase()}/api/orders/iyzico/callback?order_id=${orderId}&locale=${encodeURIComponent(requestLocale)}`,
      buyer: {
        id: user.id,
        name: user.full_name?.split(" ")[0] || "Danışan",
        surname: user.full_name?.split(" ").slice(1).join(" ") || ".",
        gsmNumber: buyerPhone,
        email: user.email,
        identityNumber: buyerIdentity,
        lastLoginDate: new Date().toISOString().slice(0, 19).replace("T", " "),
        registrationDate: new Date().toISOString().slice(0, 19).replace("T", " "),
        registrationAddress: buyerAddress,
        ip: req.ip,
        city: buyerCity,
        country: "Turkey",
        zipCode: buyerPostalCode,
      },
      shippingAddress: {
        contactName: address.full_name || user.full_name || "Danışan",
        city: buyerCity,
        country: "Turkey",
        address: buyerAddress,
        zipCode: buyerPostalCode,
      },
      billingAddress: {
        contactName: address.full_name || user.full_name || "Danışan",
        city: buyerCity,
        country: "Turkey",
        address: buyerAddress,
        zipCode: buyerPostalCode,
      },
      basketItems: [{
        id: orderId,
        name: `Randevu #${order.order_number}`,
        category1: "Consultation",
        itemType: "VIRTUAL" as const,
        price: amount,
      }],
    });

    if (result["status"] === "success") {
      return reply.send({
        success: true,
        checkout_url: result["paymentPageUrl"],
        token: result["token"],
      });
    } else {
      return reply.code(400).send({ error: result["errorMessage"] });
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Iyzico error";
    return reply.code(500).send({ error: msg });
  }
};

/** Iyzico Callback */
export const iyzicoCallback: RouteHandler = async (req, reply) => {
  const { order_id } = req.query as { order_id: string };
  const { token } = req.body as { token: string };
  const locale = resolveLocale(req);

  const siteUrl = process.env.FRONTEND_URL || process.env.PUBLIC_URL || "http://localhost:3000";

  // Order'ı önceden çek: booking siparişi mi e-ticaret mi olduğunu bilmemiz gerekiyor.
  const [order] = await db.select().from(orders).where(eq(orders.id, order_id)).limit(1);
  const isBooking = !!order?.booking_id;

  // Tutarlı yönlendirme yardımcısı: booking → /[locale]/booking/payment, diğer → e-ticaret rotaları.
  const landing = (status: "success" | "failed") =>
    isBooking
      ? `${siteUrl}/${locale}/booking/payment?status=${status}&order_id=${order_id}&booking_id=${encodeURIComponent(String(order?.booking_id ?? ''))}&value=${encodeURIComponent(String(order?.total_amount ?? ''))}`
      : status === "success"
        ? `${siteUrl}/${locale}/siparis/basarili?order_id=${order_id}`
        : `${siteUrl}/${locale}/sepet?payment=failed&order_id=${order_id}`;

  const [gateway] = await db.select().from(paymentGateways).where(eq(paymentGateways.slug, "iyzico")).limit(1);
  const iyzico = new IyzicoService(resolveIyzicoConfigFromGateway(gateway));

  try {
    if (!order) return reply.redirect(landing("failed"));
    if (order.payment_status === "paid") return reply.redirect(landing("success"));

    const verified = await verifyIyzicoCallback({
      iyzico,
      token,
      expectedAmountMinor: Math.round(Number(order.total_amount) * 100),
      expectedCurrency: order.currency || "TRY",
      expectedBasketId: order.order_number,
      expectedConversationId: `conv_${order.order_number}`,
    });

    await db.transaction(async (tx) => {
      const updateResult = await tx.execute(sql`
        UPDATE orders
        SET payment_status = 'paid',
            status = 'processing',
            transaction_id = ${verified.paymentId},
            updated_at = NOW(3)
        WHERE id = ${order_id} AND payment_status <> 'paid'
      `);
      const affected = Number((updateResult as any)?.[0]?.affectedRows ?? (updateResult as any)?.affectedRows ?? 0);
      if (affected < 1) return;

      try {
        await tx.insert(payments).values({
          id: randomUUID(),
          order_id,
          gateway_id: gateway?.id || "",
          amount: (verified.paidPriceMinor / 100).toFixed(2),
          currency: verified.currency,
          status: "success",
          transaction_id: verified.paymentId,
          raw_response: JSON.stringify(verified.raw),
        });
      } catch (err: any) {
        if (!String(err?.message || '').includes('Duplicate')) throw err;
      }

      if (order.booking_id) {
        await tx.update(bookings).set({ status: 'confirmed' } as any).where(eq(bookings.id, order.booking_id));
      }
    });

    const [buyer] = await db.select({
      id: users.id,
      email: users.email,
      phone: users.phone,
      fullName: users.full_name,
    }).from(users).where(eq(users.id, order.user_id)).limit(1);
    const nameParts = String(buyer?.fullName ?? '').trim().split(/\s+/).filter(Boolean);
    await sendCapiEvent({
      eventName: 'Purchase',
      eventId: `purchase_${order_id}`,
      consentGranted: hasAnalyticsConsent(req),
      eventSourceUrl: landing('success'),
      userData: {
        email: buyer?.email,
        phone: buyer?.phone,
        firstName: nameParts[0],
        lastName: nameParts.length > 1 ? nameParts.at(-1) : null,
        externalId: buyer?.id,
        clientIpAddress: requestIp(req),
        clientUserAgent: String(req.headers['user-agent'] ?? ''),
        fbp: req.cookies?._fbp,
        fbc: req.cookies?._fbc,
      },
      customData: {
        value: verified.paidPriceMinor / 100,
        currency: verified.currency,
        order_id,
      },
    });

    return reply.redirect(landing("success"));
  } catch {
    return reply.redirect(landing("failed"));
  }
};

/** List Orders */
export const listOrders: RouteHandler = async (req, reply) => {
  const user = getUser(req);
  const rows = await db.select().from(orders).where(eq(orders.user_id, user.id)).orderBy(desc(orders.created_at));
  return reply.send(rows);
};

/** Get Order Detail */
export const getOrderDetail: RouteHandler<{ Params: { id: string } }> = async (req, reply) => {
  const user = getUser(req);
  const [order] = await db.select().from(orders).where(eq(orders.id, req.params.id)).limit(1);
  if (!order || order.user_id !== user.id) return reply.code(404).send({ error: "Order not found" });

  return reply.send(order);
};

const ORDER_STATUSES = new Set(["pending", "processing", "completed", "cancelled", "refunded", "paid"]);
const PAYMENT_STATUSES = new Set(["unpaid", "paid", "failed", "refunded"]);

function toPositiveInt(v: unknown, fallback: number, max: number) {
  const n = Number(v ?? fallback);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(Math.trunc(n), 1), max);
}

function trimParam(v: unknown) {
  return String(v ?? "").trim();
}

function normalizeOrderStatus(v: unknown) {
  const s = trimParam(v);
  return ORDER_STATUSES.has(s) ? s : "";
}

function normalizePaymentStatus(v: unknown) {
  const s = trimParam(v);
  return PAYMENT_STATUSES.has(s) ? s : "";
}

function adminOrderSelect() {
  return {
    id: orders.id,
    order_number: orders.order_number,
    status: orders.status,
    payment_status: orders.payment_status,
    total_amount: orders.total_amount,
    currency: orders.currency,
    transaction_id: orders.transaction_id,
    user_id: orders.user_id,
    user_email: users.email,
    user_name: users.full_name,
    order_notes: orders.notes,
    booking_id: orders.booking_id,
    created_at: orders.created_at,
    updated_at: orders.updated_at,
  };
}

function buildAdminOrderWhere(query: Record<string, unknown>) {
  const where: SQL[] = [];
  const status = normalizeOrderStatus(query.status);
  const paymentStatus = normalizePaymentStatus(query.payment_status);
  const q = trimParam(query.q);

  if (status) where.push(eq(orders.status, status));
  if (paymentStatus) where.push(eq(orders.payment_status, paymentStatus));
  if (q) {
    const qLike = `%${q}%`;
    where.push(
      or(
        like(orders.order_number, qLike),
        like(orders.transaction_id, qLike),
        like(users.email, qLike),
        like(users.full_name, qLike),
      ) as SQL,
    );
  }

  return where;
}

/** ADMIN: GET /admin/orders */
export const listOrdersAdmin: RouteHandler = async (req, reply) => {
  try {
    const query = ((req as any).query ?? {}) as Record<string, unknown>;
    const page = toPositiveInt(query.page, 1, 100000);
    const limit = toPositiveInt(query.limit, 20, 200);
    const offset = (page - 1) * limit;
    const where = buildAdminOrderWhere(query);
    const predicate = where.length ? and(...where) : undefined;

    const rowsQuery = db
      .select(adminOrderSelect())
      .from(orders)
      .leftJoin(users, eq(users.id, orders.user_id))
      .orderBy(desc(orders.created_at))
      .limit(limit)
      .offset(offset);

    // Sayım + parasal toplam AYNI filtreyle: liste "12 sipariş" derken toplam
    // tutarı başka bir kümeden göstermek finans ekranında en kolay yanılma yolu.
    // paid_amount ayrı: sepetteki tutar ile GERÇEKTEN tahsil edilen ayrışmalı.
    const countQuery = db
      .select({
        total: sql<number>`COUNT(*)`,
        sum_amount: sql<string>`COALESCE(SUM(${orders.total_amount}), 0)`,
        sum_paid: sql<string>`COALESCE(SUM(CASE WHEN ${orders.payment_status} = 'paid' THEN ${orders.total_amount} ELSE 0 END), 0)`,
        paid_count: sql<number>`SUM(CASE WHEN ${orders.payment_status} = 'paid' THEN 1 ELSE 0 END)`,
      })
      .from(orders)
      .leftJoin(users, eq(users.id, orders.user_id));

    const [rows, countRows] = await Promise.all([
      predicate ? rowsQuery.where(predicate) : rowsQuery,
      predicate ? countQuery.where(predicate) : countQuery,
    ]);

    const agg = (countRows[0] ?? {}) as any;
    return reply.send({
      data: rows,
      page,
      limit,
      total: Number(agg.total ?? rows.length),
      totals: {
        amount: Number(agg.sum_amount ?? 0),
        paid_amount: Number(agg.sum_paid ?? 0),
        paid_count: Number(agg.paid_count ?? 0),
        currency: (rows[0] as any)?.currency ?? null,
      },
    });
  } catch (err) {
    req.log.error(`orders_list_failed: ${logErrorMessage(err)}`);
    return reply.code(500).send({ error: { message: "orders_list_failed" } });
  }
};

/**
 * ADMIN: GET /admin/payments/stripe-events
 * Stripe webhook kayıtları — tutar/müşteri/sipariş alanları AYRIŞTIRILMIŞ olarak.
 *
 * Neden: ödemeler bugüne kadar yalnız Stripe panelinde görünüyordu; admin
 * "para geldi mi" sorusunu siteden yanıtlayamıyordu. Ham payload'ı olduğu gibi
 * göndermiyoruz (içinde gereksiz PII var) — listede işe yarayan alanlar çıkarılır.
 */
export const listStripeEventsAdmin: RouteHandler = async (req, reply) => {
  try {
    const query = ((req as any).query ?? {}) as Record<string, unknown>;
    const limit = toPositiveInt(query.limit, 50, 200);
    const page = toPositiveInt(query.page, 1, 10000);
    const offset = (page - 1) * limit;
    const typeFilter = String(query.type ?? '').trim();

    const rowsResult = await db.execute(sql`
      SELECT id, type, payload, processed_at, created_at
      FROM stripe_events
      ${typeFilter ? sql`WHERE type = ${typeFilter}` : sql``}
      ORDER BY created_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `);
    const rows = ((rowsResult as any)?.[0] ?? rowsResult ?? []) as any[];

    const countResult = await db.execute(sql`
      SELECT COUNT(*) AS total FROM stripe_events
      ${typeFilter ? sql`WHERE type = ${typeFilter}` : sql``}
    `);
    const total = Number((((countResult as any)?.[0] ?? countResult ?? [])[0] as any)?.total ?? rows.length);

    const data = rows.map((row) => {
      let obj: any = {};
      try {
        const parsed = JSON.parse(String(row.payload || '{}'));
        obj = parsed?.data?.object ?? {};
      } catch {
        obj = {};
      }
      const minor = obj.amount_total ?? obj.amount ?? obj.amount_captured ?? null;
      return {
        id: row.id,
        type: row.type,
        created_at: row.created_at,
        processed_at: row.processed_at,
        amount: minor != null ? Number(minor) / 100 : null,
        currency: obj.currency ? String(obj.currency).toUpperCase() : null,
        customer_email: obj.customer_details?.email ?? obj.receipt_email ?? obj.billing_details?.email ?? null,
        customer_name: obj.customer_details?.name ?? obj.billing_details?.name ?? null,
        order_id: obj.client_reference_id ?? obj.metadata?.order_id ?? null,
        payment_status: obj.payment_status ?? obj.status ?? null,
      };
    });

    return reply.send({ data, page, limit, total });
  } catch (err) {
    req.log.error(`stripe_events_list_failed: ${logErrorMessage(err)}`);
    return reply.code(500).send({ error: { message: 'stripe_events_list_failed' } });
  }
};

/** ADMIN: GET /admin/orders/:id */
export const getOrderAdmin: RouteHandler<{ Params: { id: string } }> = async (req, reply) => {
  try {
    const id = trimParam(req.params.id);
    if (id.length !== 36) return reply.code(400).send({ error: { message: "invalid_id" } });

    const [order] = await db
      .select(adminOrderSelect())
      .from(orders)
      .leftJoin(users, eq(users.id, orders.user_id))
      .where(eq(orders.id, id))
      .limit(1);

    if (!order) return reply.code(404).send({ error: { message: "not_found" } });

    const paymentRows = await db
      .select()
      .from(payments)
      .where(eq(payments.order_id, id))
      .orderBy(desc(payments.created_at));

    return reply.send({
      ...order,
      items: [],
      payments: paymentRows,
    });
  } catch (err) {
    req.log.error(`order_get_failed: ${logErrorMessage(err)}`);
    return reply.code(500).send({ error: { message: "order_get_failed" } });
  }
};

/** ADMIN: PATCH /admin/orders/:id */
export const updateOrderAdmin: RouteHandler<{ Params: { id: string } }> = async (req, reply) => {
  try {
    const id = trimParam(req.params.id);
    if (id.length !== 36) return reply.code(400).send({ error: { message: "invalid_id" } });

    const body = ((req as any).body ?? {}) as Record<string, unknown>;
    const patch: Record<string, unknown> = { updated_at: new Date() };
    const status = normalizeOrderStatus(body.status);
    const paymentStatus = normalizePaymentStatus(body.payment_status);

    if (body.status !== undefined) {
      if (!status) return reply.code(400).send({ error: { message: "invalid_status" } });
      patch.status = status;
    }
    if (body.payment_status !== undefined) {
      if (!paymentStatus) return reply.code(400).send({ error: { message: "invalid_payment_status" } });
      patch.payment_status = paymentStatus;
    }
    if (body.admin_note !== undefined) {
      const note = trimParam(body.admin_note);
      patch.notes = note || null;
    }

    if (Object.keys(patch).length <= 1) {
      return reply.code(400).send({ error: { message: "no_changes" } });
    }

    await db.update(orders).set(patch as any).where(eq(orders.id, id));
    return reply.send({ success: true });
  } catch (err) {
    req.log.error(`order_update_failed: ${logErrorMessage(err)}`);
    return reply.code(500).send({ error: { message: "order_update_failed" } });
  }
};

/** ADMIN: POST /admin/orders/:id/refund */
export const refundOrderAdmin: RouteHandler<{ Params: { id: string } }> = async (req, reply) => {
  try {
    const id = trimParam(req.params.id);
    if (id.length !== 36) return reply.code(400).send({ error: { message: "invalid_id" } });

    const body = ((req as any).body ?? {}) as Record<string, unknown>;
    const reason = trimParam(body.reason);

    const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!order) return reply.code(404).send({ error: { message: "order_not_found" } });
    if (order.payment_status === "refunded") return reply.send({ success: true, idempotent: true });
    if (order.payment_status !== "paid") return reply.code(409).send({ error: { message: "order_not_paid" } });

    const [payment] = await db
      .select()
      .from(payments)
      .where(and(eq(payments.order_id, id), eq(payments.status, "success")))
      .orderBy(desc(payments.created_at))
      .limit(1);
    if (!payment?.transaction_id) return reply.code(409).send({ error: { message: "payment_transaction_missing" } });

    const [gateway] = await db.select().from(paymentGateways).where(eq(paymentGateways.id, payment.gateway_id)).limit(1);
    if (!gateway) return reply.code(400).send({ error: { message: "payment_gateway_not_found" } });

    // İade SAĞLAYICIYA GÖRE yapılır. Stripe ödemesini iyzico'ya iade etmeye
    // çalışmak sessizce başarısız olur ve sipariş "iade edildi" görünürken
    // müşterinin parası iade EDİLMEMİŞ olur (2026-08-17 öncesi tek yol iyzico'ydu).
    let refundResult: Record<string, unknown>;
    if (gateway.slug === 'shopier') {
      const inserted = await db.execute(sql`
        INSERT IGNORE INTO shopier_refund_requests (order_id, state) VALUES (${id}, 'requesting')
      `);
      const affected = Number((inserted as any)?.[0]?.affectedRows ?? (inserted as any)?.affectedRows ?? 0);
      try {
        let refund;
        if (affected === 1) {
          refund = await createShopierRefund(payment.transaction_id, Number(payment.amount), reason || 'customer_refund');
          await db.execute(sql`
            UPDATE shopier_refund_requests SET refund_id = ${String(refund.id)}, state = ${String(refund.status || 'pending')}
            WHERE order_id = ${id}
          `);
        } else {
          const existing = await db.execute(sql`SELECT refund_id FROM shopier_refund_requests WHERE order_id = ${id} LIMIT 1`);
          const refundId = String(((existing as any)?.[0] ?? existing)?.[0]?.refund_id || '');
          if (!refundId) return reply.code(202).send({ success: true, state: 'requires_manual_provider_check' });
          refund = await getShopierRefund(refundId);
        }
        const confirmed = refund.status === 'succeeded' ? refund : await getShopierRefund(String(refund.id));
        if (confirmed.status === 'failed') {
          return reply.code(409).send({ error: { message: 'shopier_refund_requires_review' } });
        }
        if (confirmed.status !== 'succeeded') {
          return reply.code(202).send({ success: true, state: 'pending_provider_confirmation', refund_id: refund.id });
        }
        if ((confirmed.orderId && String(confirmed.orderId) !== String(payment.transaction_id))
          || confirmed.currency !== 'TRY' || confirmed.type !== 'full'
          || Math.round(Number(confirmed.total) * 100) !== Math.round(Number(payment.amount) * 100)) {
          return reply.code(409).send({ error: { message: 'shopier_refund_requires_review' } });
        }
        refundResult = confirmed as Record<string, unknown>;
      } catch (err) {
        // A timeout may occur after Shopier accepted the refund. Keep the
        // request marker so a retry cannot create a second provider refund.
        req.log.error({ err, orderId: id }, 'shopier_refund_failed');
        return reply.code(502).send({ error: { message: 'shopier_refund_failed' } });
      }
    } else if (gateway.slug === 'stripe') {
      try {
        const minor = Math.round(Number(payment.amount) * 100);
        const stripeRefund = await refundPaymentIntent(
          payment.transaction_id,
          Number.isFinite(minor) && minor > 0 ? minor : undefined,
        );
        refundResult = stripeRefund as Record<string, unknown>;
        const status = String((stripeRefund as any)?.status || '');
        if (status && !['succeeded', 'pending'].includes(status)) {
          return reply.code(502).send({ error: { message: `stripe_refund_${status}` }, gateway_response: stripeRefund });
        }
      } catch (err) {
        req.log.error(`stripe_refund_failed: ${logErrorMessage(err)}`);
        return reply.code(502).send({ error: { message: 'stripe_refund_failed' } });
      }
    } else {
      const iyzico = new IyzicoService(resolveIyzicoConfigFromGateway(gateway));
      const conversationId = `refund_${order.order_number}`;
      const iyzicoResult = await iyzico.refundPaymentV2({
        locale: resolveIyzicoLocale(resolveLocale(req)),
        conversationId,
        paymentId: payment.transaction_id,
        price: String(payment.amount),
        currency: payment.currency || order.currency || 'TRY',
        ip: requestIp(req),
      });

      if (!isIyzicoSuccess(iyzicoResult)) {
        return reply.code(502).send({
          error: { message: String(iyzicoResult.errorMessage || 'iyzico_refund_failed') },
          gateway_response: iyzicoResult,
        });
      }
      refundResult = iyzicoResult as Record<string, unknown>;
    }

    // Defter tarafı ortak serviste: aynı geri sarma Stripe'ın charge.refunded
    // webhook'undan da çalışıyor (iade Stripe panelinden yapılırsa site haberdar olsun).
    const ledger = await applyRefundToLedger({
      orderId: id,
      reason: reason || null,
      providerRefund: refundResult,
      log: req.log as any,
    });
    if (ledger.status === 'not_found') return reply.code(404).send({ error: { message: 'order_not_found' } });

    return reply.send({ success: true });
  } catch (err) {
    req.log.error(`order_refund_failed: ${logErrorMessage(err)}`);
    return reply.code(500).send({ error: { message: "order_refund_failed" } });
  }
};

/** ADMIN: GET /admin/payment-gateways */
export const listPaymentGatewaysAdmin: RouteHandler = async (_req, reply) => {
  const rows = await db.select().from(paymentGateways).orderBy(desc(paymentGateways.created_at));
  return reply.send(rows);
};

/** ADMIN: POST /admin/payment-gateways */
export const createPaymentGatewayAdmin: RouteHandler = async (req, reply) => {
  try {
    const body = ((req as any).body ?? {}) as Record<string, unknown>;
    const name = trimParam(body.name);
    const slug = trimParam(body.slug);
    if (!name || !slug) return reply.code(400).send({ error: { message: "name_and_slug_required" } });

    const id = randomUUID();
    await db.insert(paymentGateways).values({
      id,
      name,
      slug,
      is_active: Number(body.is_active ?? 1) ? 1 : 0,
      is_test_mode: Number(body.is_test_mode ?? 1) ? 1 : 0,
      config: body.config == null ? null : JSON.stringify(body.config),
    } as any);

    return reply.code(201).send({ success: true, id });
  } catch (err) {
    req.log.error(`payment_gateway_create_failed: ${logErrorMessage(err)}`);
    return reply.code(500).send({ error: { message: "payment_gateway_create_failed" } });
  }
};

/** ADMIN: PATCH /admin/payment-gateways/:id */
export const updatePaymentGatewayAdmin: RouteHandler<{ Params: { id: string } }> = async (req, reply) => {
  try {
    const id = trimParam(req.params.id);
    if (id.length !== 36) return reply.code(400).send({ error: { message: "invalid_id" } });

    const body = ((req as any).body ?? {}) as Record<string, unknown>;
    const patch: Record<string, unknown> = { updated_at: new Date() };
    if (body.name !== undefined) patch.name = trimParam(body.name);
    if (body.is_active !== undefined) patch.is_active = Number(body.is_active) ? 1 : 0;
    if (body.is_test_mode !== undefined) patch.is_test_mode = Number(body.is_test_mode) ? 1 : 0;
    if (body.config !== undefined) patch.config = body.config == null ? null : JSON.stringify(body.config);

    await db.update(paymentGateways).set(patch as any).where(eq(paymentGateways.id, id));
    return reply.send({ success: true });
  } catch (err) {
    req.log.error(`payment_gateway_update_failed: ${logErrorMessage(err)}`);
    return reply.code(500).send({ error: { message: "payment_gateway_update_failed" } });
  }
};
