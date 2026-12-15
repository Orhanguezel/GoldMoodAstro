# Türkiye Shopier, yurt dışı Stripe: ödeme denetimi (2026-10-14)

## Kullanıcı kararı

- Türkiye kaynaklı IP adresi: Shopier.
- Diğer veya konumu belirlenemeyen IP adresleri: mevcut Stripe Checkout.
- Quebab Shopier hesabının satıcısının GoldMoodAstro fatura satıcısıyla aynı kişi/şirket olduğu kullanıcı tarafından doğrulandı. Canlı tahsilat, API anahtarı ve webhook kurulumu doğrulanana kadar kapalıdır.

## Mevcut durum

- Paketjet `backend/src/modules/purchases/shopier.ts` her işlem için tek kullanımlık, vitrin dışı dijital ürün açıyor. `shopier.service.ts` ödemeyi imzalı webhook sonrasında Shopier sipariş API'sinden tekrar okuyarak ürün, tutar, TRY ve `paid` durumuyla doğruluyor; aynı kontrolü kullanıcı isteğiyle de yapabiliyor.
- GoldMoodAstro randevu (`orders/:id/checkout/stripe`), kredi (`credits/purchase`) ve abonelik (`subscriptions/start`) için ayrı Stripe başlangıçları kullanıyor. Üçü de ödeme sonrası `completePaidOrder()` üzerinden tamamlanmalı.
- GoldMoodAstro sipariş defteri TRY; Almanca/İngilizce sayfada Stripe ödeme tutarı EUR'a çevrilebiliyor. IP kuralı ile dil/para birimi kuralı ayrı. Türkiye IP'sinde Shopier checkout tutarı TRY olmalı; ödeme öncesi gösterilen EUR ile fark açıkça gösterilmeli.
- Mobil danışmanlık ödemesi Stripe WebView; mağaza sürümünde dijital kredi/abonelik IAP. Mağaza dijital satışları Shopier'e taşınmamalı.
- `backend/src/app.ts` `trustProxy: true`; Nginx `X-Real-IP $remote_addr` ve `X-Forwarded-For $proxy_add_x_forwarded_for` gönderiyor. İstemcinin kendi eklediği X-Forwarded-For değerine güvenilerek ödeme yönlendirmesi yapılmamalı. Yalnız güvenilir yerel proxy'den gelen `X-Real-IP` veya kısıtlı proxy güven ayarı kullanılmalı. Bilinmeyen IP Stripe'a düşmeli.
- Fatura satıcısı `site_settings.company_brand` üzerinden okunuyor; kodun varsayılanı Alman satıcı ve §19 UStG notu. Shopier dükkanındaki kayıtlı satıcı farklıysa satış/fatura kimliği ve tahsilat mutabakatı çözülmeli.

## Uygulama sözleşmesi

1. Sunucuda güvenilir istemci IP'sini çöz ve GeoIP sonucuna göre sağlayıcıyı seç. İstemcinin gönderdiği sağlayıcı, locale veya para birimi bu kararı değiştiremesin. Konumu belirsiz IP için Stripe kullan.
2. Randevu, web kredi ve web abonelik başlangıçlarını ortak seçim servisine bağla; mobil mağaza IAP yollarını koru. Siparişin seçilen sağlayıcısı ve tahsilat para birimi kalıcı kayda girsin.
3. Shopier için env'den PAT, webhook imza anahtarları ve kare HTTPS ürün görseli kullan; yapılandırma eksikse Shopier devreye girmesin. Mevcut Stripe işlemlerini işlem ortasında başka sağlayıcıya taşıma.
4. Shopier ürününü siparişe tekil bağla. İmzalı webhook yalnız tetikleyici olsun; `GET /orders/:id` ile `paid`, ürün kimliği, adet, TRY tutarı ve sipariş eşleşmesi doğrulanmadan `completePaidOrder()` çağrılmasın. Tekrar teslimatlar idempotent olsun.
5. İptal/iade bildirimlerini sağlayıcıdan doğrula ve mevcut `applyRefundToLedger()` akışına bağla. Ödeme dönüş sayfası tek başına başarı kanıtı sayılmasın; durum ve yeniden kontrol imkanı sunulsun.
6. Web ve mobil ödeme UI'sında seçilen sağlayıcı ve kesin tahsilat para birimini sunucudan göster. Shopier ödeme sayfasından otomatik geri dönüş garanti edilmediği için bekleyen ödeme durumu açıkça gösterilsin.

## Açık doğrulamalar

- Shopier hesaplarının girişinin, kayıtlı satıcının, banka hesabının ve PAT yetkilerinin doğrulanması. Paylaşılan giriş şifresi API PAT değildir.
- Quebab hesabı tercih edildi. GoldMoodAstro posta adresinin etkinliği doğrulanamadı.
- Shopier'in bu satıcı hesabında GoldMoodAstro hizmetlerini kabul ettiği, ürün görselinin ve imzalı webhook'un gerçek hesapta çalıştığı.
- Test ödeme, tekrar webhook, eksik webhook için kullanıcı kontrolü, yanlış tutar/ürün, iade, TR IP / yabancı IP / VPN-belirsiz IP, web 320/390 px ve gerçek mobil cihaz kabulü.

## 14 Ekim uygulama durumu

- Sunucuda güvenilir `X-Real-IP` ve GeoIP ile Türkiye için Shopier, diğer adresler için Stripe seçimi; sipariş başına sağlayıcı ve kesin tahsilat tutarı sabitleme eklendi.
- Randevu, web kredi ve web abonelik checkout'ları ortak sunucu seçimine bağlandı. Mobil mağaza kredisi/aboneliği IAP olarak kalır.
- Tek kullanımlık Shopier ürünü, imzalı webhook, sağlayıcı API'sinden kesin ödeme doğrulaması, kullanıcı kontrolü, 10 dakikalık mutabakat ve tam iade doğrulaması eklendi. Ödeme sonrası hak tanıma mevcut `completePaidOrder()` üzerinden olur.
- Web ve mobil danışmanlık ödemesi bekleyen durum ekranı/akışı Shopier için eklendi. Shopier aboneliği tek dönemliktir; mevcut veritabanı enum'u nedeniyle abonelik sağlayıcısı `manual` olarak kaydolur, gerçek tahsilat sağlayıcısı `payments.gateway_id=shopier` satırında saklanır.
- Backend, web, mobil ve admin TypeScript kontrolleri ve 11 hedefli test geçti. Veritabanı seed'i, canlı deploy, Shopier gerçek hesap bağlantısı, ödeme/iade ve gerçek cihaz kabulü yapılmadı.
- Shopier giriş sayfası otomasyon ortamında Cloudflare 403 döndüğü için verilen hesap parolasıyla PAT üretilemedi. Parola dosyalara yazılmadı. `SHOPIER_ENABLED=0` varsayılanı korunuyor.

**Canlıya alma bağımlılığı:** Quebab hesabından ürün/sipariş/iade/webhook yetkili PAT ve webhook imza token'ları elde edilip sunucu env'ine güvenli biçimde kurulmalı; webhook abonelikleri ve gerçek düşük tutarlı ödeme/iade doğrulanmalı. Ardından `SHOPIER_ENABLED=1` açılır.
