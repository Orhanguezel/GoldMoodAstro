// =============================================================
// FILE: src/app/(main)/admin/(admin)/site-settings/page.tsx
// FINAL — Admin Site Settings Page (App Router)
// =============================================================

import AdminSiteSettingsClient from './_components/admin-site_settings-client';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const { tab } = await searchParams;
  return <AdminSiteSettingsClient key={tab === 'ai_billing' ? 'ai_billing' : 'settings'} openAiBilling={tab === 'ai_billing'} />;
}
