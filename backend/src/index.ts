// src/index.ts
import { createApp } from './app';
import { env } from '@/core/env';
import { registerBookingReminderCron } from '@/cron/booking-reminders';
import { registerBookingSlaCron } from '@/cron/booking-sla';
import { registerDailyReadingsCron } from '@/cron/daily-readings';
import { registerHoroscopeCron } from '@/cron/horoscope-job';
import { registerReviewFollowupCron } from '@/cron/review-followup';
import { registerAccountDeletionCron } from '@/cron/account-deletion';
import { registerContactInboxCron } from '@/cron/contact-inbox-poll';
import { registerRequestNowTimeoutCron } from '@/cron/request-now-timeout';
import { registerSessionAutoCloseCron } from '@/cron/session-auto-close';
import { registerConsultantAnalyticsCron } from '@/cron/consultant-analytics';
import { registerConsultantEarningsCron } from '@/cron/consultant-earnings';
import { registerBookingAutoCompleteCron } from '@/cron/booking-auto-complete';
import { registerConsultantWithdrawalCron } from '@/cron/consultant-withdrawals';
import { registerSubscriptionExpireCron } from '@/cron/subscription-expire';
import { registerOrderCleanupCron } from '@/cron/order-cleanup';
import { registerPaymentReconciliationCron } from '@/cron/payment-reconciliation';
import { registerShopierReconciliationCron } from '@/cron/shopier-reconciliation';
import { registerFavoriteOnlineNotifyCron } from '@/cron/favorite-online-notify';
import { registerMediaMessageSlaCron } from '@/cron/media-message-sla';
import { registerSlotGeneratorCron } from '@/cron/slot-generator';
import { registerSeoQualityRecalcCron } from '@/jobs/seo-quality-recalc.job';
import { registerPushSender } from '@goldmood/shared-backend/modules/notifications';
import { assertPaymentMockSafe } from '@goldmood/shared-backend/modules/orders/iyzico.service';
import { sendPushNotification } from '@/modules/firebase/service';
import { registerLlmUsageReporter } from '@goldmood/shared-backend/modules/llm/provider';
import { recordLlmUsage } from '@/modules/aiBilling/service';

// shared-backend modülleri firebase-admin'i import edemediği için
// startup'ta concrete sender'ı register ediyoruz.
registerPushSender(async (params) => {
  await sendPushNotification(params);
});

registerLlmUsageReporter(recordLlmUsage);

async function main() {
  assertPaymentMockSafe();
  if (process.env.NODE_ENV === 'production' && process.env.DISABLE_AUTH === '1') {
    throw new Error('DISABLE_AUTH cannot be enabled in production');
  }
  const app: any = await createApp();

  // Bind to 0.0.0.0 to allow network access (phone etc.)
  const host = (process.env.HOST ?? '0.0.0.0') as string;

  await app.listen({ port: env.PORT, host });

  if (process.env.DISABLE_CRON !== '1') {
    registerBookingReminderCron();
    registerBookingSlaCron();
    registerDailyReadingsCron();
    registerHoroscopeCron();
    // Sosyal medya cron'ları KALDIRILDI (2026-08-20 kararı): yayın + planlama
    // artık Tanitio goldmoodastro tenantında yapılır;
    // bu backend yalnız /api/ext içerik kaynağıdır. Manuel yayın için admin
    // panel + publisher modülü durur.
    registerReviewFollowupCron();
    registerAccountDeletionCron();
    registerContactInboxCron();
    registerRequestNowTimeoutCron();
    registerSessionAutoCloseCron();
    registerConsultantAnalyticsCron();
    registerConsultantEarningsCron();
    registerBookingAutoCompleteCron();
    registerConsultantWithdrawalCron();
    registerSubscriptionExpireCron();
    registerOrderCleanupCron();
    registerPaymentReconciliationCron();
    registerShopierReconciliationCron();
    registerFavoriteOnlineNotifyCron();
    registerMediaMessageSlaCron();
    registerSlotGeneratorCron();
    registerSeoQualityRecalcCron();
  }

  console.log(`API listening ${host}:${env.PORT}`);
}

main().catch((e) => {
  console.error('Server failed', e);
  process.exit(1);
});
