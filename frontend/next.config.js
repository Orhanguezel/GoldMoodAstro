/** @type {import('next').NextConfig} */

// ✅ Bundle Analyzer (ANALYZE=true için)
const withBundleAnalyzer = require('@next/bundle-analyzer')({
  enabled: process.env.ANALYZE === 'true',
});


const nextConfig = {
  // bkz. admin_panel/next.config.mjs — deploy geçici dizine build edip takas eder,
  // böylece çalışan uygulamanın .next'i hiçbir an eksik kalmaz.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  turbopack: {},
  reactStrictMode: true,
  trailingSlash: false,
  compress: true,

  // ✅ Performance optimizations
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production' ? { exclude: ['error', 'warn'] } : false,
  },

  // ✅ Experimental optimizations
  experimental: {
    optimizePackageImports: [
      '@radix-ui/react-icons',
      '@radix-ui/react-dropdown-menu',
      '@radix-ui/react-dialog',
      '@radix-ui/react-popover',
      '@radix-ui/react-select',
      'lucide-react',
      'date-fns',
    ],
  },

  // ✅ Webpack config
  webpack: (config, { isServer }) => {
    return config;
  },

  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'res.cloudinary.com', pathname: '/**' },
      { protocol: 'https', hostname: 'images.unsplash.com', pathname: '/**' },
      { protocol: 'https', hostname: 'picsum.photos', pathname: '/**' },

      { protocol: 'http', hostname: 'localhost', pathname: '/**' },
      { protocol: 'http', hostname: '127.0.0.1', pathname: '/**' },

      { protocol: 'https', hostname: 'goldmoodastro.com', pathname: '/**' },
      { protocol: 'https', hostname: 'www.goldmoodastro.com', pathname: '/**' },
      { protocol: 'https', hostname: 'cdn.goldmoodastro.com', pathname: '/**' },
    ],
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 31536000,
    // Blog/landing kapakları SVG (kendi ürettiğimiz, güvenli). Next Image optimizer
    // SVG'yi varsayılan 400 ile bloklar → blog görselleri görünmüyordu. İzin ver +
    // tarayıcıda script çalıştırmayı CSP ile engelle (güvenlik).
    dangerouslyAllowSVG: true,
    contentDispositionType: 'attachment',
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },

  // Backend uploads klasörünü frontend domain'i üzerinden serve et.
  // Dev: localhost:3000/uploads/x.png → localhost:8094/uploads/x.png
  // Prod'da Nginx aynı yönlendirmeyi /uploads location bloğuyla yapar.
  async rewrites() {
    // Strip trailing /api/v1 or /api so we hit backend's static /uploads handler directly.
    const apiBase = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8094/api').replace(/\/+$/, '');
    const backendUrl = apiBase.replace(/\/api(\/v\d+)?\/?$/, '');
    const rewrites = [
      // /about artık gerçek route'a sahip (app/[locale]/about) — rewrite KALDIRILDI.
      // /hakkimizda → kanonik /about'a yönlendir (eski alias).
      { source: '/:locale/hakkimizda', destination: '/:locale/about' },
      { source: '/:locale/how-it-works', destination: '/:locale?section=hybrid_model' },
      { source: '/:locale/nasil-calisir', destination: '/:locale?section=hybrid_model' },
      { source: '/:locale/referanslar', destination: '/:locale?section=testimonials' },
      { source: '/:locale/testimonials', destination: '/:locale?section=testimonials' },
      { source: '/:locale/yorumlar', destination: '/:locale?section=testimonials' },
      { source: '/:locale/featured', destination: '/:locale?section=consultants_featured' },
      { source: '/:locale/popular', destination: '/:locale?section=consultants_popular' },
      { source: '/:locale/trust', destination: '/:locale?section=trust' },
      { source: '/:locale/privacy', destination: '/:locale?section=trust' },
      { source: '/uploads/:path*', destination: `${backendUrl}/uploads/:path*` },
    ];

    // Local dev can point server-side reads at the live API, but browser-side
    // requests must stay same-origin to avoid live CORS blocking localhost.
    if (process.env.NODE_ENV !== 'production' && /^https?:\/\//i.test(apiBase)) {
      rewrites.unshift({ source: '/api/:path*', destination: `${apiBase}/:path*` });
    }

    return rewrites;
  },

  async headers() {
    // Tema/içerik DB'den geliyor (design_tokens, ui_*, brand.*) → agresif cache
    // değişiklikleri saatlerce gizliyordu. max-age=0: tarayıcı her zaman
    // revalidate eder (hard-refresh gerekmez). s-maxage=60: kısa CDN/proxy
    // cache (perf korunur, değişiklik ~1dk içinde yansır).
    const staticContentCache = [
      {
        key: 'Cache-Control',
        value: 'public, max-age=0, s-maxage=60, stale-while-revalidate=120',
      },
    ];

    return [
      {
        source: '/:locale(tr|en|de)',
        headers: staticContentCache,
      },
      {
        source: '/:locale(tr|en|de)/:page(about|blog|burclar|sinastri|tarot|numeroloji|yildizname|birth-chart|buyuk-uclu|big-three|burcunu-ogren|yukselen-burc-hesaplayici|unluler-ve-burclari|faqs|editorial-policy|contact|pricing|gizlilik|kvkk|kullanim-sartlari|cerez-politikasi|privacy-policy|privacy-notice|terms|cookie-policy|legal-notice)',
        headers: staticContentCache,
      },
      // 2026-07-20: blog/:path* ve burclar/:path* KALDIRILDI.
      // Bu blanket kural detay rotalarina da uygulaniyordu ve 404 yanitlarini
      // da 'public, s-maxage=60' ile isaretliyordu — yani hata yanitlari da
      // paylasimli onbellege alinabilir hale geliyordu. Detay sayfalari artik
      // kendi onbellek semantigini kullaniyor: dinamik sayfa/404 -> no-store,
      // ISR sayfasi (ornegin burclar/[sign], revalidate=86400) -> kendi
      // s-maxage'i. Onbellek karari sayfanin kendisine ait olmali.
      //
      // Not: su an sunucuda paylasimli onbellek YOK (nginx'te proxy_cache zonu
      // tanimli degil, CDN de yok), yani bu satirlar pratikte etkisizdi. CDN
      // eklendiginde gercek soruna donusecekti; simdiden dogru birakiliyor.
    ];
  },

  async rewrites() {
    return [
      { source: '/:key([0-9a-f]{32}).txt', destination: '/api/indexnow-key/:key' },
    ];
  },

  async redirects() {
    return [
      // www → non-www
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'www.goldmoodastro.com' }],
        destination: 'https://goldmoodastro.com/:path*',
        permanent: true,
      },
      // ─── /index.html kanonikleştirme (2026-07-31 GSC index kirliliği) ─────────
      // Eski SPA kalıntısı /index.html Next'te [locale]="index.html" olarak render
      // olup kendine canonical veriyor ve /index.html/about, /index.html/pricing gibi
      // ONLARCA çöp alt-URL üretmişti (Search Console'da tüm site ikinci kez indexli).
      // Nokta içerdiği için proxy.ts matcher'ı bu path'i atlıyor; burada 301 ile
      // temiz adrese taşınıyor. Google birleştirip çöp URL'leri düşürür.
      // Silinen konigsmassage sayfaları → goldmoodastro karşılıkları
      { source: '/:locale/gutschein', destination: '/:locale', permanent: true },
      { source: '/:locale/services', destination: '/:locale/consultants', permanent: true },
      { source: '/:locale/appointment', destination: '/:locale/consultants', permanent: true },
      // Locale-aware public slugs are normalized and internally rewritten by proxy.ts.
      // /:locale/consultant → /:locale/me/consultant (danışman paneli) proxy.ts'de
      // yapılır. Eski konigsmassage kuralı yanlışlıkla public /consultants listesine
      // yönlendirip paneli "kaçırıyordu" — kaldırıldı.
    ];
  },
};

module.exports = withBundleAnalyzer(nextConfig);
