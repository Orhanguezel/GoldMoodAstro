import type { FastifyInstance } from 'fastify';
import { registerStripeWebhook } from '@/modules/stripe/webhook';
import { registerShopierWebhook, registerShopierCustomerRoutes } from '@/modules/shopier/webhook';
import { registerBirthCharts } from '@/modules/birthCharts/router';
import { registerConsultants } from '@/modules/consultants/router';
import { registerConsultantsAdmin } from '@/modules/consultants/admin.routes';
import { registerFirebasePush } from '@/modules/firebase/router';
import { registerLiveKitAdmin } from '@/modules/livekit/admin.routes';
import { registerLiveKit } from '@/modules/livekit/router';
import { registerGeocodeRoutes } from '@/modules/geocode/router';
import { registerReadings } from '@/modules/readings/router';
import { registerHoroscopeAdminRoutes, registerHoroscopeRoutes } from '@/modules/horoscopes/router';
import { registerTarotRoutes } from '@/modules/tarot/router';
import { registerCoffeeRoutes } from '@/modules/coffee/router';
import { registerDreamsRoutes } from '@/modules/dreams/router';
import { registerNumerologyRoutes } from '@/modules/numerology/router';
import { registerYildiznameRoutes } from '@/modules/yildizname/router';
import { registerSynastryRoutes } from '@/modules/synastry/router';
import { registerHistoryRoutes } from '@/modules/history/router';
import { registerServiceBoosts, registerServiceBoostsAdmin } from '@/modules/serviceBoosts/router';
import { registerCommissionChangeAdmin } from '@/modules/commissionChange/admin.routes';
import { registerAiBillingAdmin } from '@/modules/aiBilling/admin.routes';
import { registerConsultantTimeBlocks } from '@/modules/consultantTimeBlocks/router';
import { registerStubs } from './stubs';

import { registerFirebaseAdmin } from '@/modules/firebase/admin.routes';
// Ekosistem pazarlama/analitik modulleri (Faz 1: GA4 + Search Console) — de-tenant, admin-only
// Tanitio modulleri (Faz 3: FB/IG/X + gonderiler + sablonlar) — de-tenant, admin-only
import { platformsRoutes } from '@/social/modules/platforms/routes';
import { postsRoutes } from '@/social/modules/posts/routes';
import { templatesRoutes } from '@/social/modules/templates/routes';

// Project-specific modules
// Project-specific modules

export async function registerGoldmoodPublic(api: FastifyInstance) {
  // Stripe webhook — kendi encapsulated kapsamında (ham gövde parser'ı yalnız
  // bu rotayı etkilesin diye api.register ile).
  await api.register(registerStripeWebhook);
  await api.register(registerShopierWebhook);
  await api.register(registerShopierCustomerRoutes);
  await registerConsultants(api);
  await registerBirthCharts(api);
  await registerLiveKit(api);
  await registerFirebasePush(api);
  await registerReadings(api);
  await api.register(registerGeocodeRoutes, { prefix: '/geocode' });
  await api.register(registerHoroscopeRoutes, { prefix: '/horoscopes' });
  // tarot/coffee/dreams/numerology routers already declare paths with their prefix
  // (e.g. fastify.post('/tarot/draw')) — mount without extra prefix.
  await api.register(registerTarotRoutes);
  await api.register(registerCoffeeRoutes);
  await api.register(registerDreamsRoutes);
  await api.register(registerNumerologyRoutes);
  await api.register(registerYildiznameRoutes, { prefix: '/yildizname' });
  await api.register(registerSynastryRoutes);
  await api.register(registerHistoryRoutes, { prefix: '/me' });
  await api.register(registerServiceBoosts);
  await api.register(registerConsultantTimeBlocks);
  await api.register(registerStubs);
}

export async function registerGoldmoodAdmin(adminApi: FastifyInstance) {
  await adminApi.register(registerConsultantsAdmin);
  await adminApi.register(registerFirebaseAdmin);
  await adminApi.register(registerLiveKitAdmin);
  await adminApi.register(registerServiceBoostsAdmin);
  await adminApi.register(registerCommissionChangeAdmin);
  await adminApi.register(registerAiBillingAdmin);
  await adminApi.register(registerHoroscopeAdminRoutes);
  // GA4/Search Console/Google Ads analitiği Tanitio’ya DEVREDİLDİ
  // (goldmood sade tutuluyor). marketingRoutes kaldırıldı — bkz. [[ext_api_ecosystem_hybrid]].
  // /api/admin/social/{platforms,posts,templates}/* — FB/IG/X hesaplar, gonderiler, sablonlar
  await adminApi.register(platformsRoutes, { prefix: '/social/platforms' });
  await adminApi.register(postsRoutes, { prefix: '/social/posts' });
  await adminApi.register(templatesRoutes, { prefix: '/social/templates' });
}
