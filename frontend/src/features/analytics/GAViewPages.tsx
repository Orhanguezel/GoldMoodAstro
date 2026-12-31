// =============================================================
// FILE: src/features/analytics/GAViewPages.tsx
// goldmoodastro – Page view tracking (Pages Router) respecting consent
// - If GTM present: push a custom dataLayer event (no dependency on window.gtag)
// - If only GA4 gtag present: send gtag('event','page_view', ...)
// =============================================================
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useAnalyticsSettings } from './useAnalyticsSettings';

declare global {
  interface Window {
    dataLayer?: any[];
    gtag?: (...args: any[]) => void;
    fbq?: (...args: any[]) => void;
    __analyticsConsentGranted?: boolean;
    __gaConfigured?: boolean;
  }
}

function isValidGtmId(v: unknown) {
  const s = String(v ?? '').trim();
  return !!s && s.startsWith('GTM-');
}

function isValidGa4Id(v: unknown) {
  const s = String(v ?? '').trim();
  return !!s && s.startsWith('G-');
}

function isValidFbPixelId(v: unknown) {
  const s = String(v ?? '').trim();
  return !!s && /^\d+$/.test(s);
}

export default function GAViewPages() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { locale, ga4Id, gtmId, facebookPixelId } = useAnalyticsSettings();

  const hasGtm = useMemo(() => isValidGtmId(gtmId), [gtmId]);
  const hasGa = useMemo(() => isValidGa4Id(ga4Id), [ga4Id]);
  const hasFbPixel = useMemo(() => isValidFbPixelId(facebookPixelId), [facebookPixelId]);

  const hasAnyAnalytics = hasGtm || hasGa || hasFbPixel;

  const lastAbsUrlRef = useRef<string>('');

  // İzin ya da GA4 sonradan hazır olursa o anki sayfa da sayılır.
  const [readyTick, setReadyTick] = useState(0);
  useEffect(() => {
    const bump = () => setReadyTick((n) => n + 1);
    window.addEventListener('goldmoodastro:analytics-consent', bump);
    window.addEventListener('goldmoodastro:ga-ready', bump);
    return () => {
      window.removeEventListener('goldmoodastro:analytics-consent', bump);
      window.removeEventListener('goldmoodastro:ga-ready', bump);
    };
  }, []);

  useEffect(() => {
    if (!hasAnyAnalytics) return;
    
    // Simulate current URL
    const nextUrl = searchParams.toString() ? `${pathname}?${searchParams.toString()}` : pathname;

    const send = (url: string) => {
      try {
        if (typeof window === 'undefined') return;
        if (window.__analyticsConsentGranted !== true) return;
        if (hasGa && !hasGtm && !window.__gaConfigured) return;

        const path = (url || '/').split(/[?#]/)[0] || '/';
        const abs = window.location.origin + path;

        if (lastAbsUrlRef.current === abs) return;
        lastAbsUrlRef.current = abs;

        const payload = {
          page_title: document.title,
          page_location: abs,
          page_path: path,
          language: locale,
        };

        // 1) GTM path: push custom event (recommended)
        if (hasGtm) {
          window.dataLayer = window.dataLayer || [];
          window.dataLayer.push({
            event: 'goldmoodastro_page_view',
            ...payload,
          });
        }
        
        // 2) GA4 direct
        else if (hasGa && typeof window.gtag === 'function') {
           window.gtag('event', 'page_view', payload);
        }

        // 3) Facebook Pixel
        if (hasFbPixel && typeof window.fbq === 'function') {
          window.fbq('track', 'PageView');
        }
      } catch (e) {
          // ignore
      }
    };
    
    send(nextUrl);

    // No routeChangeComplete in App Router. The effect itself runs on change.
  }, [pathname, searchParams, hasAnyAnalytics, hasGtm, hasGa, hasFbPixel, locale, readyTick]);

  return null;
}
