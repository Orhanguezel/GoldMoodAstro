'use client';

import { useEffect } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import PageContainer from '@/components/common/PageContainer';
import { useAuthStore } from '@/features/auth/auth.store';
import { useUiSection } from '@/i18n';
import { useCheckShopierCheckoutMutation, useGetCheckoutStatusQuery } from '@/integrations/rtk/public/orders.endpoints';

function safeShopierUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && (url.hostname === 'shopier.com' || url.hostname === 'www.shopier.com') ? url.href : null;
  } catch {
    return null;
  }
}

export default function PendingPaymentPage() {
  const locale = String(useParams()?.locale || 'tr');
  const orderId = useSearchParams().get('order_id') || '';
  const router = useRouter();
  const { isAuthenticated, isReady } = useAuthStore();
  const { ui } = useUiSection('ui_account');
  const { data, isFetching, isError, refetch } = useGetCheckoutStatusQuery(orderId, { skip: !orderId || !isAuthenticated, pollingInterval: 5_000 });
  const [check, { isLoading: checking }] = useCheckShopierCheckoutMutation();

  useEffect(() => {
    if (isReady && !isAuthenticated) router.replace(`/${locale}/login?next=${encodeURIComponent(`/${locale}/payment/pending?order_id=${orderId}`)}`);
  }, [isReady, isAuthenticated, locale, orderId, router]);

  useEffect(() => {
    if (!orderId || data?.provider !== 'shopier' || data.payment_status !== 'unpaid') return;
    const timer = setInterval(() => {
      check(orderId).then(() => refetch()).catch(() => undefined);
    }, 30_000);
    return () => clearInterval(timer);
  }, [check, data?.payment_status, data?.provider, orderId, refetch]);

  const checkoutUrl = safeShopierUrl(data?.checkout_url);
  const paid = data?.payment_status === 'paid';
  const review = data?.shopier_state === 'review';
  const unavailable = !orderId || isError || data?.payment_status === 'failed' || data?.payment_status === 'refunded';
  return (
    <PageContainer width="narrow" verticalPadding="large">
      <section className="rounded-3xl border border-(--gm-border) bg-(--gm-surface) p-6 sm:p-10 text-(--gm-text)">
        <h1 className="text-2xl font-semibold">{paid ? ui('ui_payment_shopier_paid', 'Payment confirmed') : review ? ui('ui_payment_shopier_review', 'Payment under review') : unavailable ? ui('ui_payment_shopier_unavailable', 'Payment unavailable') : ui('ui_payment_shopier_pending', 'Payment pending')}</h1>
        <p className="mt-3 text-(--gm-text-dim)">
          {paid
            ? ui('ui_payment_shopier_paid_detail', 'Your purchase is now in your account.')
            : review
              ? ui('ui_payment_shopier_review_detail', 'The provider reported a payment that needs manual review. Please contact support and do not pay again.')
              : unavailable
                ? ui('ui_payment_shopier_unavailable_detail', 'This checkout is no longer available. Please check your account before trying again.')
                : ui('ui_payment_shopier_pending_detail', 'Open the secure Shopier checkout in a new tab. This page will show the confirmed result after Shopier reports the payment.')}
        </p>
        {data?.amount != null && data.currency && !paid && (
          <p className="mt-5 text-lg font-semibold">{Number(data.amount).toFixed(2)} {data.currency}</p>
        )}
        <div className="mt-7 flex flex-wrap gap-3">
          {!paid && !review && !unavailable && checkoutUrl && (
            <a href={checkoutUrl} target="_blank" rel="noopener noreferrer" className="rounded-full bg-(--gm-gold) px-6 py-3 font-semibold text-(--gm-bg)">
              {ui('ui_payment_shopier_open', 'Open Shopier checkout')}
            </a>
          )}
          {!paid && !unavailable && orderId && (
            <button type="button" disabled={checking || isFetching} onClick={async () => { await check(orderId); await refetch(); }} className="rounded-full border border-(--gm-border) px-6 py-3 disabled:opacity-50">
              {ui('ui_payment_shopier_check', 'Check payment')}
            </button>
          )}
          <Link href={`/${locale}/dashboard`} className="rounded-full border border-(--gm-border) px-6 py-3">
            {ui('ui_payment_shopier_account', 'Go to account')}
          </Link>
        </div>
        {!paid && data?.payment_status === 'refunded' && <p className="mt-5 text-(--gm-error)">{ui('ui_payment_shopier_refunded', 'This payment was refunded.')}</p>}
      </section>
    </PageContainer>
  );
}
