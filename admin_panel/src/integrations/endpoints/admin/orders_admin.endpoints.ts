// =============================================================
// FILE: src/integrations/endpoints/admin/orders_admin.endpoints.ts
// Admin Orders + Payment Gateways RTK Query
// =============================================================

import { baseApi } from '@/integrations/baseApi';
import type {
  OrdersListResp,
  OrdersListQuery,
  OrderAdminDetailView,
  OrderUpdateBody,
  PaymentGatewayView,
  PaymentGatewayCreateBody,
  PaymentGatewayUpdateBody,
} from '@/integrations/shared';
import {
  normalizeOrdersListResp,
  normalizeOrderAdminDetail,
  normalizePaymentGateway,
  toOrdersListQuery,
} from '@/integrations/shared';

export interface StripeEventRow {
  id: string;
  type: string;
  created_at: string;
  processed_at: string | null;
  amount: number | null;
  currency: string | null;
  customer_email: string | null;
  customer_name: string | null;
  order_id: string | null;
  payment_status: string | null;
}

export interface InvoiceRow {
  id: string;
  invoice_number: string;
  order_id: string | null;
  customer_name: string;
  customer_email: string | null;
  description: string;
  amount: string;
  currency: string;
  pdf_path: string | null;
  issued_at: string;
  emailed_at: string | null;
}

export interface PaymentProviderStatus {
  active_provider: 'stripe' | 'shopier' | 'hybrid' | null;
  stripe: {
    secret_key_configured: boolean;
    webhook_secret_configured: boolean;
    webhook_url: string;
    notify_email: string;
  };
  paypal: {
    via: string;
    currency_eligible: boolean;
    current_currency: string;
    note: string;
  };
  shopier: {
    enabled: boolean;
    pat_configured: boolean;
    webhook_token_configured: boolean;
    product_image_url: string | null;
    webhook_url: string;
    target_country: string;
  };
  gateways: Array<{ id: string; name: string; slug: string; is_active: boolean }>;
}

const BASE = '/admin/orders';
const GW_BASE = '/admin/payment-gateways';

export const ordersAdminApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    listOrdersAdmin: b.query<OrdersListResp, OrdersListQuery | void>({
      query: (params) => ({
        url: BASE,
        method: 'GET',
        params: params ? toOrdersListQuery(params) : undefined,
      }),
      transformResponse: (res: unknown) => normalizeOrdersListResp(res),
      providesTags: (result) =>
        result?.data?.length
          ? [
              ...result.data.map((o) => ({ type: 'Order' as const, id: o.id })),
              { type: 'Orders' as const, id: 'LIST' },
            ]
          : [{ type: 'Orders' as const, id: 'LIST' }],
    }),

    getOrderAdmin: b.query<OrderAdminDetailView, { id: string }>({
      query: ({ id }) => ({ url: `${BASE}/${encodeURIComponent(id)}`, method: 'GET' }),
      transformResponse: (res: unknown) => normalizeOrderAdminDetail(res),
      providesTags: (_r, _e, arg) => [{ type: 'Order' as const, id: arg.id }],
    }),

    updateOrderAdmin: b.mutation<{ success: boolean }, { id: string; body: OrderUpdateBody }>({
      query: ({ id, body }) => ({
        url: `${BASE}/${encodeURIComponent(id)}`,
        method: 'PATCH',
        body,
      }),
      transformResponse: (res: unknown) => ({ success: (res as any)?.success === true || true }),
      invalidatesTags: (_r, _e, arg) => [
        { type: 'Order' as const, id: arg.id },
        { type: 'Orders' as const, id: 'LIST' },
      ],
    }),

    refundOrderAdmin: b.mutation<{ success: boolean }, { id: string; body?: { reason?: string } }>({
      query: ({ id, body }) => ({
        url: `${BASE}/${encodeURIComponent(id)}/refund`,
        method: 'POST',
        body: body ?? {},
      }),
      invalidatesTags: (_r, _e, arg) => [
        { type: 'Order' as const, id: arg.id },
        { type: 'Orders' as const, id: 'LIST' },
      ],
    }),

    // Ödeme sağlayıcısı durumu (env tabanlı; secret DÖNMEZ)
    getPaymentProviderStatusAdmin: b.query<PaymentProviderStatus, void>({
      query: () => ({ url: '/admin/payments/provider-status', method: 'GET' }),
      transformResponse: (res: any) => (res?.data ?? res) as PaymentProviderStatus,
      providesTags: [{ type: 'Payments' as const, id: 'PROVIDER_STATUS' }],
    }),

    // Stripe webhook kayıtları — tutar/müşteri/sipariş ayrıştırılmış
    listStripeEventsAdmin: b.query<
      { data: StripeEventRow[]; total: number; page: number; limit: number },
      { page?: number; limit?: number; type?: string } | void
    >({
      query: (params) => ({ url: '/admin/payments/stripe-events', method: 'GET', params: params ?? undefined }),
      providesTags: [{ type: 'Payments' as const, id: 'STRIPE_EVENTS' }],
    }),

    // Faturalar
    listInvoicesAdmin: b.query<
      { data: InvoiceRow[]; total: number; page: number; limit: number; totals: { amount: number } },
      { page?: number; limit?: number; q?: string } | void
    >({
      query: (params) => ({ url: '/admin/invoices', method: 'GET', params: params ?? undefined }),
      providesTags: [{ type: 'Payments' as const, id: 'INVOICES' }],
    }),

    resendInvoiceAdmin: b.mutation<{ success: boolean }, string>({
      query: (id) => ({ url: `/admin/invoices/${encodeURIComponent(id)}/resend`, method: 'POST' }),
      invalidatesTags: [{ type: 'Payments' as const, id: 'INVOICES' }],
    }),

    // Payment Gateways
    listPaymentGatewaysAdmin: b.query<PaymentGatewayView[], void>({
      query: () => ({ url: GW_BASE, method: 'GET' }),
      transformResponse: (res: unknown) => {
        const arr = Array.isArray(res) ? res : [];
        return arr.map(normalizePaymentGateway);
      },
      providesTags: [{ type: 'Payments' as const, id: 'GATEWAYS' }],
    }),

    createPaymentGatewayAdmin: b.mutation<{ success: boolean; id: string }, PaymentGatewayCreateBody>({
      query: (body) => ({ url: GW_BASE, method: 'POST', body }),
      invalidatesTags: [{ type: 'Payments' as const, id: 'GATEWAYS' }],
    }),

    updatePaymentGatewayAdmin: b.mutation<
      { success: boolean },
      { id: string; body: PaymentGatewayUpdateBody }
    >({
      query: ({ id, body }) => ({
        url: `${GW_BASE}/${encodeURIComponent(id)}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: [{ type: 'Payments' as const, id: 'GATEWAYS' }],
    }),
  }),
  overrideExisting: true,
});

export const {
  useListOrdersAdminQuery,
  useGetOrderAdminQuery,
  useUpdateOrderAdminMutation,
  useRefundOrderAdminMutation,
  useGetPaymentProviderStatusAdminQuery,
  useListStripeEventsAdminQuery,
  useListInvoicesAdminQuery,
  useResendInvoiceAdminMutation,
  useListPaymentGatewaysAdminQuery,
  useCreatePaymentGatewayAdminMutation,
  useUpdatePaymentGatewayAdminMutation,
} = ordersAdminApi;
