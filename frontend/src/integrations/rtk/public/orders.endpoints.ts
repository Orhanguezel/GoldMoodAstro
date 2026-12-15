import { baseApi } from '@/integrations/rtk/baseApi';
import type {
  OrderView,
  OrderDetailView,
  PaymentGatewayPublic,
} from '@/integrations/shared';

const BASE = '/orders';

export const ordersPublicApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    listMyOrders: build.query<OrderView[], void>({
      query: () => ({ url: BASE, method: 'GET' }),
      providesTags: ['Profile'],
    }),

    getMyOrder: build.query<OrderDetailView, { id: string }>({
      query: ({ id }) => ({ url: `${BASE}/${encodeURIComponent(id)}`, method: 'GET' }),
      providesTags: ['Profile'],
    }),

    listPaymentGateways: build.query<PaymentGatewayPublic[], void>({
      query: () => ({ url: `${BASE}/gateways`, method: 'GET' }),
    }),

    createForBooking: build.mutation<
      { success: boolean; order_id: string; order_number: string },
      { booking_id: string; payment_gateway_slug: string }
    >({
      query: (body) => ({ url: BASE, method: 'POST', body }),
    }),

    // Stripe Checkout (aktif ödeme sağlayıcısı) — ödeme onayı webhook'ta tamamlanır.
    initStripeCheckout: build.mutation<
      { success: boolean; checkout_url: string; session_id: string; provider: 'stripe' | 'shopier'; amount: number; currency: string; order_id: string },
      { orderId: string; locale?: string }
    >({
      query: ({ orderId, locale }) => ({
        url: `${BASE}/${encodeURIComponent(orderId)}/checkout/stripe`,
        method: 'POST',
        params: locale ? { locale } : undefined,
      }),
    }),

    getCheckoutStatus: build.query<{
      order_id: string;
      payment_status: string;
      provider: 'stripe' | 'shopier' | null;
      checkout_url: string | null;
      amount: number | null;
      currency: string | null;
      shopier_state: string | null;
    }, string>({
      query: (orderId) => ({ url: `${BASE}/${encodeURIComponent(orderId)}/checkout`, method: 'GET' }),
    }),

    checkShopierCheckout: build.mutation<{ state: string }, string>({
      query: (orderId) => ({ url: `${BASE}/${encodeURIComponent(orderId)}/shopier/check`, method: 'POST' }),
    }),
  }),
  overrideExisting: false,
});

export const {
  useListMyOrdersQuery,
  useGetMyOrderQuery,
  useListPaymentGatewaysQuery,
  useCreateForBookingMutation,
  useInitStripeCheckoutMutation,
  useGetCheckoutStatusQuery,
  useCheckShopierCheckoutMutation,
} = ordersPublicApi;
