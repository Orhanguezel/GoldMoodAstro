# AGENTS.md — Codex için GoldMoodAstro Görev Listesi

Bu dosya Codex'in okuyup çalıştığı talimat dosyasıdır.

## Web + mobil birlikte denetim kuralı (2026-10-03)

Kullanıcı veya danışman hesabı, dashboard, randevu, hizmet, ödeme, kredi,
müsaitlik, mesaj, bildirim ve tema/i18n denetimlerinde `frontend/` ve Expo
`mobile/app/` birlikte incelenir. Aynı verinin iki yüzeydeki API kaynağı,
durum/rol kuralları, hata ve boş durumları, para birimi ve dil karşılaştırılır.
Mobil, web sekmelerinin kopyası olarak tasarlanmaz; 320/390 px gezinme ve
gerçek cihaz kabulü ayrıca değerlendirilir. Kod/build, canlı web ve mobil cihaz
kabulü ayrı kanıt olarak raporlanır. Başlangıç karşılaştırması:
[`reports/web-mobil-dashboard-hesap-denetimi-2026-10-03.md`](reports/web-mobil-dashboard-hesap-denetimi-2026-10-03.md).

> **🔴 AKTİF GÖREV PAKETİ (2026-08-29):** SEO düzeltme & iyileştirme paketi —
> [`doc/plans/seo-duzeltme-paketi-2026-08-29.md`](doc/plans/seo-duzeltme-paketi-2026-08-29.md).
> Uyum sayfaları öksüz (iç link yok, hub 404) + varyant URL kopyaları +
> hesaplayıcı içerik derinliği. Görev sırası bağlayıcı: **önce S1-T1**
> (varyant 308, redirect mantığı `proxy.ts`'e), sonra T2-T6. Claude Code
> review + canlı kabul yapar (S1-T7); GSC panel adımları kullanıcıda (S1-T8).

## ⛔ İÇERİK ÜRETİM KURALI — MOTORU KULLAN (kullanıcı talimatı, 2026-08-09)

**Sosyal medya içeriği / post üretirken astrolojik ve fal iddialarını ELLE YAZMA.**
Sitenin kendi motorlarından hesapla:

- Gezegen/ay fazı/lunasyon → `packages/shared-backend/modules/astrology/daySky.ts`
  (`getDaySky`, `houseMapByRising` — Swiss Ephemeris)
- Rüya sembolü → `dream_symbols` · Kahve falı → `coffee_symbols` · Tarot → `tarot_cards`
- Numeroloji → `backend/src/modules/numerology/logic.ts` (`calculateLifePath`)

Olgu motordan gelir, üslup editöryeldir. Plan yazmadan önce:
`bun run scripts/sky-report.ts <baslangic> <bitis> --houses`

**Neden:** 11 ve 26 Ağustos postlarında burçlar elemente göre gruplanmıştı; gerçek ev
hesabına göre altı iddiadan yalnız biri doğruydu. 25 Ağustos'ta metin "sonsuzluk döngüsü"
derken görsel yüzüktü (sözlükte Yüzük = evlilik/nişan/sözleşme).

Bu kural üretim script'lerinde **kod seviyesinde zorlanıyor** — burç adı geçen ama hesaba
bağlı olmayan içerikte üretim durur (`assertClaimsAreDerived`). Guard'ı devre dışı bırakma;
gerçekten editöryel bir istisnaysa `editorial: true` yazıp gerekçesini yorumda belirt.

Detay: [reports/GoldMoodAstro-Icerik-Metodolojisi-ve-Rakip-Analizi.md](reports/GoldMoodAstro-Icerik-Metodolojisi-ve-Rakip-Analizi.md)


## ÖDEME SAĞLAYICI KURALI — STRIPE + PAYPAL (kullanıcı talimatı, 2026-08-16)

**Ödeme sağlayıcısı Stripe'tır (kart) ve PayPal'dır. Iyzico KULLANILMAZ.**
Iyzico başvurusu reddedildi; gateway satırı `is_active = 0`, kod yolu ölü.

- Yeni ödeme akışı = `POST /orders/:id/checkout/stripe` (Stripe Checkout).
  `init-iyzico` çağrısı yazma, yeni yerde kullanma.
- PayPal ayrı entegrasyon DEĞİL: Stripe Checkout içinde bir ödeme yöntemi.
  `createCheckoutSession()` uygun para biriminde `payment_method_types`e
  `paypal` ekler; hesapta etkin değilse kart-only'ye düşer.
  **PayPal TRY'de sunulamaz** — EUR/USD/GBP gibi bir para birimi gerekir.
- Ödemenin tamamlanması TEK yerden: `orders/complete.service.ts` →
  `completePaidOrder()` (randevu / kredi / abonelik bağlamlarını o çözer).
- Secret'lar YALNIZ env'de: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`.
  DB'ye veya panele ödeme anahtarı yazılmaz (admin sayfası salt durum gösterir).

## ⛔ YASAKLI İÇERİK KONULARI (kullanıcı talimatı, 2026-08-16)

**Bu konularda HİÇBİR içerik üretilmez** — blog, sosyal post, günlük burç metni,
LLM prompt'u, reklam metni, chat-bot cevabı, hiçbir yüzeyde. Sebep: Stripe hesabı,
Meta/Google reklam hesapları ve Alman hukuku (HWG) bu kategorilerde hesap kapatır;
AGB/mesafeli sözleşmedeki "sunulmaz" listesiyle de birebir aynıdır.

| Kategori | Örnek yasak ifadeler |
|---|---|
| Büyü/ritüel hizmeti | büyü, bağlama, muska, vefk, hüddam, celp, cin çıkarma |
| Kumar/şans tahmini | bahis, iddaa, banko kupon, loto/piyango numarası |
| Sağlık vaadi | teşhis, tedavi eder, şifa garantisi, hastalığı iyileştirir |
| Finans vaadi | borsa/kripto tahmini, al-sat sinyali, "zengin olacaksınız" |
| Garanti/kesin sonuç | "kesin sonuç", "%100 tutar", "sevgiliyi geri getirme" |
| Ölüm tahmini | ölüm tarihi/zamanı, "ne zaman ölecek" |
| Korku dili | lanet, beddua, "başınıza felaket gelecek" |
| Hukuk tavsiyesi | hukuki danışmanlık, "davayı kazanırsınız" |

**Uygulama (koda bağlı, dokümana güvenilmiyor):**
- Kanonik liste + `findRiskyTopics()`: `packages/shared-backend/modules/_shared/contentModeration.ts`
- Sosyal panel süzgeci (FB/IG uyumluluk denetimi) R0 kuralı olarak tarar —
  `[editorial]` işareti bile bypass ETMEZ; fail = yayınlama.
- `checkContent()` review/reading/mesaj moderasyonunda aynı listeyi kullanır
  (LLM çıktılarında warn seviyesi de katıdır).
- Yeni yasak kalıp ekleme yeri contentModeration.ts'tir; grep/elle liste kopyalama.

İzinli çerçeve (AGB diliyle): kişisel farkındalık, kişisel gelişim, kişisel
değerlendirme, eğlence. "Sağlığınıza dikkat edin" gibi genel iyi-dilek serbest;
teşhis/tedavi/garanti diline kayan her şey yasak.

## Aktif Telegram Büyüme Görevi (2026-08-04)

- Strateji: [`TELEGRAM-BUYUME-STRATEJISI.md`](./TELEGRAM-BUYUME-STRATEJISI.md)
- Uygulama checklist'i: [`TELEGRAM-BUYUME-CHECKLIST.md`](./TELEGRAM-BUYUME-CHECKLIST.md)
- Sonraki oturumlarda checklist kaldığı yerden sürdürülür; tamamlanan maddelere tarih ve kısa sonuç eklenir.
- Public Telegram grubuna sağlık/deploy uyarısı gönderilmez; yalnız sosyal içerik ve topluluk paylaşımları gönderilir.
- Bot token'ı veya başka secret hiçbir Markdown/Git dosyasına yazılmaz.

---

## 🔴 AKTIF GOREV — Sosyal medya & site gorselleri uretimi

**Brief:** [`CODEX-GORSEL-URETIM-BRIEF.md`](./doc/briefs/CODEX-GORSEL-URETIM-BRIEF.md)

Kahve fali, ruya tabiri, numeroloji, sinastri ve yildizname konulari icin **hic gorsel yok**;
sosyal medya otomasyonu bu konulara alakasiz burc resmi koyuyordu (kahve fali -> yengec).

- **Faz A (oncelikli):** 5 hero gorsel — bunlar bitmeden sosyal medya motoru genisletilemiyor
- Faz B: numeroloji 1-9, kahve falı 50 sembol, ruya 101 sembol
- Stil mevcut `backend/uploads/zodiac/*.png` setinden cikarildi; yeni gorseller onlarla
  ayni aileden gorunmeli
- ⚠️ **Gorselin icine YAZI KOYMA** — mevcut zodyak setindeki gomulu Ingilizce baslik
  sosyal medya sablonundaki Turkce baslikla ust uste biniyor
- ⚠️ Uretim sonrasi **gozle bak** — placeholder/kesik gorseller daha once fark edilmeden
  yayinlandi (bkz. `doc/raporlar/EKSIK-GORSELLER.md`)

**Kapsam disi:** tarot kartlarinin yeniden uretimi (kullanici kendisi yapiyor).

---

## Canli Erisim Notu

Canli server `goldmoodastro` SSH kisa yolundadir. Key ile sifresiz erisim: `ssh goldmoodastro`.

---

## Proje Özeti

**GoldMoodAstro** — danışman & kullanıcı eşleştirme platformu.  
Kullanıcı danışman seçiyor → randevu alıyor → ödeme yapıyor → uygulama içi sesli görüşme yapıyor.  
Odak: astroloji / mood danışmanlığı.

**Platformlar:** Flutter (iOS + Android) + Web Admin Panel  
**Backend:** Fastify 5, Drizzle ORM, MySQL, Bun  
**Yeni entegrasyonlar:** LiveKit (sesli/görüntülü görüşme), Firebase FCM (push), Stripe + PayPal (ödeme)

---

## Repo Yapısı

```
goldmoodastro/                        ← monorepo root (bun workspaces)
├── packages/
│   ├── shared-backend/               ← @goldmood/shared-backend (24 paylaşılan modül)
│   ├── shared-ui/                    ← @goldmood/shared-ui (admin panel UI bileşenleri)
│   ├── shared-types/                 ← @goldmood/shared-types
│   ├── shared-config/                ← @goldmood/shared-config
│   └── core/                         ← @goldmood/core
├── backend/                          ← Fastify API (port 8094)
│   └── src/
│       ├── modules/                  ← PROJE-ÖZEL modüller (consultants, agora, firebase)
│       ├── routes/
│       │   ├── shared.ts             ← shared-backend route kayıtları
│       │   └── goldmood.ts           ← proje-özel route kayıtları (BURAYA EKLE)
│       └── db/sql/                   ← SQL seed dosyaları (TAMAMEN YENİDEN YAZILACAK)
├── admin_panel/                      ← Next.js 16 admin (port 3094) ✅ TAMAMLANDI
├── mobile/                           ← Expo SDK 54, Flutter yapısı ✅ SCAFFOLD TAMAM
└── frontend/                         ← Next.js 16 web frontend (port 3095) ✅ FAZ 5 TAMAMLANDI
```

---

## Teknoloji Kuralları

- **Runtime:** Bun (npm/yarn kullanma)
- **Dil:** TypeScript strict mode
- **DB:** MySQL — `ALTER TABLE` YASAK, şema değişikliği = seed dosyasını düzenle + `bun run db:seed`
- **ORM:** Drizzle ORM (drizzle-orm/mysql-core)
- **Validation:** Zod
- **Backend framework:** Fastify 5
- **Admin panel:** Next.js 16, Tailwind v4, React Query, Zustand, Radix UI

---

## Modül Yazma Kuralı (Pattern)

Her modül `backend/src/modules/<isim>/` altında şu dosyaları içerir:

```
schema.ts       ← Drizzle ORM tablo tanımları
router.ts       ← Public Fastify route kaydı
admin.routes.ts ← Admin Fastify route kaydı
controller.ts   ← Route handler'lar
repository.ts   ← DB sorguları
validation.ts   ← Zod şemaları
index.ts        ← Barrel export
```

Örnekler için: `packages/shared-backend/modules/auth/` veya `packages/shared-backend/modules/bookings/`

---

## Veritabanı ID Kuralı

Mevcut shared-backend modülleri `CHAR(36)` UUID kullanıyor.  
Yeni modüllerde aynı pattern'i kullan:
```typescript
id: char("id", { length: 36 }).primaryKey().notNull()
```

---

## GÖREV LİSTESİ — ÖNCELİK SIRALI

---

## 🔥 EN GÜNCEL — FAZ 35–41 DEVİR KUYRUĞU (2026-05-16, Claude orkestrasyon)

> Tam detay + checkbox: [`doc/mvp-checklist.md`](doc/mvp-checklist.md) FAZ 35–41.
> Tüm Claude kontrat/karar dokümanları **HAZIR** — Codex bu kontratlara birebir
> uyar, mimari karar tekrar sorgulanmaz. **Sırayla yap (bağımlılık var).**
> FAZ 36 (e-Arşiv) GATE'li — şimdilik DOKUNMA.
>
> ⚠️ **2026-05-16 DENETİM UYARISI** ([`doc/raporlar/faz35-41-kontrat-denetim-2026-05-16.md`](doc/raporlar/faz35-41-kontrat-denetim-2026-05-16.md)):
> Önceki turda **#1 T41-1 ATLANDI**, doğrudan üst katmanlara geçildi → mobile
> client-side workaround yazıldı (premium politikası client'ta tekrarlandı) ve
> **web reklam gating'i hiç çalışmıyor** (premium web kullanıcısı hâlâ reklam
> görüyor — müşteri gereksinimi yarı karşılandı). **Bu yüzden sıralama ZORUNLU:
> T41-1 bitmeden T41-2/T41-3'e BAŞKA EKLEME yapma.** T41-1 gelince mobile
> `usePremium` fallback'i backend'e DELEGE et (politikayı client'tan kaldır).

### ✅ TAMAMLANDI & COMMIT'LENDİ (Claude doğrulama 2026-05-16, 6 commit)
T41-1, T41-2, T41-3(web gating), T41-4(upsell seed), T40-0(EXIF+targetMaxKB+
PhotoCaptureInput), T37-5(AvatarUpload bağlı), T38-0(guard lint+CI), T38-1
(PageContainer bileşeni — migrasyon %62), T38-3(fallback hizası), T38-5(ogTheme),
T35-2(presets.json), FAZ39 web video UI, FAZ42 mobil ekran iskeletleri.
Doğrulama: backend+frontend typecheck ✅, FAZ41 test 4/4 ✅, theme guard 137/137 ✅.
Bunlara **DOKUNMA** — yalnız aşağıdaki kalan/revize işleri yap.

### 🔴 KALAN / REVİZE KUYRUK (öncelik sıralı)

| # | Görev | Kontrat (uy) | Sahip | Not |
|---|-------|--------------|-------|-----|
| 1 | ✅ **T39-5 BACKEND DONE** (Claude 2026-05-16, commit `28f0fe9`) — 'both' tüm backend'den kaldırıldı (enum/zod/drizzle/booking/livekit/syncFlags), typecheck ✅. ⚠️ `db:seed` ENUM için kullanıcı onayıyla çalıştırılmalı. **DOKUNMA** | FAZ39 T39-5 | — | tamam |
| 2 | ✅ **T39-5 UI DONE** (Claude+Codex 2026-05-16, commit `8329ab0`) — MediaTypeRadio (Sesli/Görüntülü, 'both' yok), mediaSlug suffix, ProfilePanel video checkbox kaldırıldı, booking medya tipi hizmetten (toggle yalnız hizmetsiz fallback), ConsultantDetail rozet, admin hizmet listesi. frontend typecheck ✅. **DOKUNMA** | FAZ39 T39-5 | — | tamam |
| 3a | 🟢 **T42-4 §v2-FINAL** (mobil) — `i18n.ts` 513 satır inline **SİL** → backend `siteSettings ui_*` fetch (TR+EN); offline = `gen:i18n-snapshot` otomatik snapshot + runtime cache; `UI_FALLBACK_EN` generated; ölü `i18n/request.ts`+`messages/` cleanup; CI `check:i18n` | [`i18n-single-source-contract.md`](doc/contracts/i18n-single-source-contract.md) **§v2-FINAL** | Codex/Cursor | Cursor mobilde aktif |
| 3b | 🔴 **T42-4 §v2-SCOPE-EXT** (kullanıcı: "EN çalışmıyor") — envanter ✅ ÇIKTI: **178 dosya / 1723 yüksek bulgu** (P1=409/32 dosya). Gömülü TR → `ui_*` (TR+EN seed, `useUi`/`uiDb`). Araç: `bun run i18n:scan` (rapor) / `i18n:guard` (artış fail, baseline commit'li). **P1 önce:** ConsultantDashboard(86)/BecomeConsultant(40)/ServicesPanel(34)/ConsultantDetail(27)/Availability(22)/Reviews(21)/auth. ⚠️ `checkout/[orderId]` Almanca kalıntı da temizle. Bu olmadan EN KIRIK | i18n contract **§v2-SCOPE-EXT** | Codex/Cursor (frontend) | büyük; FAZ33 ile tek ui_* sözlüğü; Claude envanter+guard verdi |
| 4 | ✅ **T38-1 migrasyon FİİLEN TAMAM** (Claude doğrulama 2026-05-16) — 62/68 page.tsx + delegatör client bileşenleri (DailyPageClient/PricingPageClient/HomeContent) `<PageContainer>` kullanıyor; kalan 6 = redirect/app-shell/full-bleed (by-design, hedef değil). Ek iş YOK | theme-arch §1 | — | kapandı |
| 5 | ✅ **T38-4 runbook DONE** (Cursor) + 🟢 **R3/T38-3 KARAR** (kullanıcı 2026-05-16): tema DİNAMİK, admin `siteSettings design_tokens` seçer — kod marka rengine karar VERMEZ ("gold mu amethyst mi" geçersiz; canlı amethyst = admin seçimi). `defaults.ts`/`UI_FALLBACK_EN` = seed'den `gen:theme-snapshot` ile **otomatik üretilen** ayna (elle renk YOK; i18n #3 ile aynı no-hardcode prensibi). Kalan: Codex `gen:theme-snapshot` + seed↔defaults drift CI + globals.css fallback hizası | theme-arch §3 (güncel) | Codex | i18n #3 ile aynı desen |
| 6 | **T35-1 (kalan)** 8 stem topla + `licenses.md` + assets | relax §1 | Codex/küratör | — |
| 7 | **FAZ42** T42-2 customPages seed (legal/about/faq) + T42-0 backend parite teyit + T42-5 admin yönetim teyit | FAZ42 | Codex | mobil ekran iskeleti var, içerik/bağlama eksik |
| 8 | **T39-4** E2E video + web↔mobil çapraz test | FAZ39 T39-4 | Antigravity | — |
| 9 | **FAZ41 mobil** `usePremium` fallback'ini T41-1 backend'e DELEGE (politikayı client'tan kaldır) | faz41 | Codex | T41-1 bitti — şimdi yapılabilir |

**Kuyruk sırası kuralı:** #1→#2 (T39-5 zincir) önce; #3 (i18n v2) büyük, kullanıcı
onayı sonrası; gerisi paralel olabilir.

**Kural:** Her görev bittiğinde `doc/mvp-checklist.md`'deki ilgili kutuyu `[x]`
yap + kısa not. Kontratta "kabul kriterleri" varsa hepsi geçmeli. Mimari soru
çıkarsa Claude'a sor — kontratı kendi başına değiştirme.

---

### ✅ FAZA 0: Temizlik — TAMAMLANDI

#### T0-1: `frontend/` dizinini sil — ✅ DONE
#### T0-2: `_shared/` temizlendi — ✅ DONE
#### T0-3: SQL seeds (001→150, 22 dosya) — ✅ DONE (Claude Code yazdı)
#### T0-4: `.env.example` — ✅ DONE
#### T0-5: Swagger (`app.ts`) — ✅ DONE
#### T0-6: `consultants/`, `agora/`, `firebase/` modülleri — ✅ DONE (Codex yazdı)

---

### 🔴 FAZ 1: Kalan Backend (Tamamlanması Gereken)

#### T1-X: `_shared/` içindeki silinen modül dosyalarını temizle
Dosya: `packages/shared-backend/modules/_shared/`  
Şu dosyaları SİL (artık karşılıklı modülleri yok):
- `brand.ts`, `custompage.ts`, `faqs.ts`, `footer.ts`, `pricing.ts`
- `projects.ts`, `resume.ts`, `services.ts`, `skill.ts`

Bu dosyaların `_shared/index.ts` içindeki export'larını da kaldır.

#### T0-3: SQL seed dosyalarını komple sil ve goldmoodastro için yeniden yaz
Mevcut `backend/src/db/sql/` — 87 dosyanın tamamı konigsmassage-a özel.  
**Tümünü sil**, aşağıdaki listeye göre yeniden yaz:

```
001_auth_schema.sql          ← users tablosu (rol: user/consultant/admin)
002_auth_seed.sql            ← Admin hesabı seed
003_user_roles.sql           ← Rol tanımları
010_site_settings.sql        ← App config (Agora app ID, FCM config alanları)
020_audit_schema.sql         ← Audit log
030_consultants_schema.sql   ← consultants tablosu (aşağıda tanım var)
031_consultants_seed.sql     ← Test danışman verileri
040_availability_schema.sql  ← Danışman çalışma saatleri
041_availability_seed.sql    ← Test slot verileri
050_bookings_schema.sql      ← Randevu tablosu (booking_id → consultant_id eklenir)
051_bookings_seed.sql        ← Test randevu
060_orders_schema.sql        ← Ödeme sistemi (payment_gateways, orders, payments)
061_orders_seed.sql          ← gateway kayıtları (iyzico pasif; 061b Stripe aktif)
070_voice_sessions_schema.sql← Agora sesli görüşme kayıtları (YENİ TABLO)
080_wallet_schema.sql        ← Danışman kazanç takibi
090_chat_schema.sql          ← Mesajlaşma
100_notifications_schema.sql ← Bildirimler
110_support_schema.sql       ← Destek talepleri
120_review_schema.sql        ← Danışman değerlendirmeleri
130_announcements_schema.sql ← Sistem duyuruları
140_storage_schema.sql       ← Dosya depolama
150_email_templates.sql      ← Email şablonları (booking_confirmed, booking_reminder, etc.)
```

#### T0-4: `backend/.env` dosyasını goldmoodastro için güncelle
`.env.example` oluştur:
```env
PORT=8094
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=goldmoodastro

JWT_SECRET=
COOKIE_SECRET=

STORAGE_DRIVER=local

SMTP_HOST=
SMTP_PORT=465
SMTP_USER=
SMTP_PASS=
MAIL_FROM=

GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

AGORA_APP_ID=
AGORA_APP_CERTIFICATE=

FIREBASE_PROJECT_ID=
FIREBASE_CLIENT_EMAIL=
FIREBASE_PRIVATE_KEY=

STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
STRIPE_NOTIFY_EMAIL=

FRONTEND_URL=http://localhost:3000
CORS_ORIGIN=http://localhost:3000,http://localhost:3001
PUBLIC_URL=http://localhost:8094
```

---

### 🔴 FAZ 1: Backend Core Modüller (Hafta 1)

#### T1-1: `consultants` modülü — `backend/src/modules/consultants/`

**Schema (`schema.ts`):**
```sql
CREATE TABLE consultants (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL UNIQUE,     -- FK → users.id
  bio TEXT,
  expertise JSON,                        -- ["astrology","tarot","numerology"]
  languages JSON,                        -- ["tr","en"]
  session_price DECIMAL(10,2) NOT NULL,
  session_duration INT NOT NULL DEFAULT 30,  -- dakika
  currency CHAR(3) DEFAULT 'TRY',
  approval_status ENUM('pending','approved','rejected') DEFAULT 'pending',
  rejection_reason TEXT,
  is_available TINYINT DEFAULT 1,
  rating_avg DECIMAL(3,2) DEFAULT 0.00,
  rating_count INT DEFAULT 0,
  total_sessions INT DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
```

**Public routes (`/api/v1/consultants`):**
- `GET /` — Liste (filtre: expertise, minPrice, maxPrice, minRating)
- `GET /:id` — Profil detayı + availability
- `GET /:id/slots` — Müsait slotlar (tarih parametreli)

**Admin routes (`/api/v1/admin/consultants`):**
- `GET /` — Tüm danışmanlar (filtre: approval_status)
- `PATCH /:id/approve` — Onayla
- `PATCH /:id/reject` — Reddet (rejection_reason body'de)
- `GET /:id` — Detay

**Consultant registration** `POST /api/v1/auth/consultant-register` olarak auth modülüne eklenebilir veya ayrı endpoint: `POST /api/v1/consultants/register`

Route'u `backend/src/routes/goldmood.ts` içine kaydet.

#### T1-2: `agora` modülü — `backend/src/modules/agora/`

**Amaç:** Sadece randevu saatinde, sadece o iki kullanıcıya Agora token üretmek.

**Bağımlılık ekle:** `bun add agora-token` (backend/package.json'a)

**Schema:** `voice_sessions` tablosu
```sql
CREATE TABLE voice_sessions (
  id CHAR(36) PRIMARY KEY,
  booking_id CHAR(36) NOT NULL UNIQUE,  -- FK → bookings.id
  channel_name VARCHAR(255) NOT NULL,
  token_user TEXT,
  token_consultant TEXT,
  status ENUM('pending','active','ended','missed') DEFAULT 'pending',
  started_at DATETIME,
  ended_at DATETIME,
  duration_seconds INT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
);
```

**Routes (`/api/v1/agora`):**
- `POST /token` — Auth gerekli. booking_id alır, randevu saatini kontrol eder (±15dk), token üretir.
  - Yanıt: `{ channel_name, token, app_id, uid }`
- `POST /session/end` — Görüşmeyi sonlandırır, süreyi kaydeder.

**Kural:** Token süresi = `session_duration + 30` dakika (buffer).  
**Güvenlik:** Sadece o booking'e ait kullanıcı/danışman token alabilir.

#### T1-3: `firebase` modülü — `backend/src/modules/firebase/`

**Amaç:** Firebase Admin SDK ile FCM push bildirimi göndermek.

**Bağımlılık ekle:** `bun add firebase-admin`

**Servis (`service.ts`):**
```typescript
export async function sendPushNotification(params: {
  token: string;      // FCM device token
  title: string;
  body: string;
  data?: Record<string, string>;
}): Promise<void>
```

**Routes (`/api/v1/push`):**
- `POST /register-token` — Auth gerekli. Kullanıcının FCM token'ını kaydet (users tablosuna `fcm_token` kolonu eklenmeli — SQL seed'de ekle).

**Cron jobs** (ayrı bir `backend/src/cron/` dizinine):
- `booking-reminders.ts` — Her 5 dakikada çalışır, yaklaşan randevular için push gönderir:
  - 24 saat öncesi: "Yarın randevunuz var"
  - 2 saat öncesi: "2 saat sonra randevunuz var"
  - 15 dakika öncesi: "Görüşmeniz 15 dakika sonra başlıyor"

---

### 🟡 FAZ 2: Admin Panel (Hafta 2–3)

#### T2-1: `admin_panel/` scaffold
Konigsmassage `admin_panel/`'ini baz al ama goldmoodastro için:

```bash
# Referans: /home/orhan/Documents/Projeler/vps-guezel/konigsmassage/admin_panel/
# Kopyala ve uyarla (bun workspaces'e admin_panel olarak ekli)
```

**package.json adı:** `goldmoodastro-admin`  
**Port:** 3094  
**NEXT_PUBLIC_API_URL:** `http://localhost:8094/api`

#### T2-2: Admin panel sayfaları

Aşağıdaki sırayla oluştur:

```
src/app/(main)/admin/(admin)/
  dashboard/          ← KPI kartları (kullanıcılar, randevular, gelir, aktif görüşmeler)
  consultants/        ← Liste + onay/red işlemi
  consultants/[id]/   ← Danışman detayı
  users/              ← Kullanıcı listesi
  bookings/           ← Randevu listesi (filtre: status, tarih, danışman)
  bookings/[id]/      ← Randevu detayı
  orders/             ← Ödeme listesi
  reviews/            ← Değerlendirme moderasyonu
  support/            ← Destek talepleri
  announcements/      ← Duyuru yönetimi
  notifications/      ← Bildirim gönder
  settings/           ← Site ayarları (LiveKit, analytics vb. — ödeme anahtarı YOK, env'de)
  email-templates/    ← Email şablonları
```

#### T2-3: Admin panel API entegrasyonu
- `src/integrations/baseApi.ts` — RTK Query veya React Query base kurulumu
- `src/integrations/endpoints/` — Her modül için endpoint tanımları

---

### 🟡 FAZ 3: Flutter Mobile (Hafta 3–4)

#### T3-1: Flutter proje iskeleti — `mobile/`
```bash
cd goldmoodastro/
flutter create mobile --org com.goldmoodastro --platforms ios,android
```

**Bağımlılıklar (`pubspec.yaml`):**
```yaml
dependencies:
  flutter_riverpod: ^2.x    # State management
  dio: ^5.x                 # HTTP client
  agora_rtc_engine: ^6.x    # Sesli görüşme
  firebase_core: ^3.x
  firebase_messaging: ^15.x # FCM push
  flutter_local_notifications: ^17.x
  go_router: ^13.x          # Navigation
  shared_preferences: ^2.x
  flutter_secure_storage: ^9.x
  cached_network_image: ^3.x
  intl: ^0.19.x
```

#### T3-2: Flutter klasör yapısı
```
mobile/lib/
  core/
    api/            ← Dio http client (base URL, interceptors, auth refresh)
    router/         ← GoRouter tanımları
    theme/          ← App theme, colors, typography
  features/
    auth/           ← Login, register, Google sign-in
    consultants/    ← Liste, profil, filtre
    booking/        ← Slot seçimi, onay
    payment/        ← Stripe Checkout WebView akışı
    call/           ← Agora sesli görüşme ekranı
    chat/           ← Mesajlaşma
    profile/        ← Kullanıcı profili
    appointments/   ← Randevu geçmişi
    notifications/  ← Bildirim listesi
```

#### T3-3: Flutter ekranlar (öncelik sırası)

1. `SplashScreen` → token kontrolü → yönlendirme
2. `LoginScreen` / `RegisterScreen` / `ConsultantRegisterScreen`
3. `HomeScreen` — danışman listesi + arama
4. `ConsultantProfileScreen` — profil + slot takvimi
5. `BookingScreen` — slot seçimi + özet
6. `PaymentScreen` — Stripe Checkout WebView
7. `AppointmentsScreen` — randevularım (upcoming + past)
8. `CallScreen` — Agora sesli görüşme
9. `ChatScreen` — mesajlaşma
10. `ProfileScreen` — kullanıcı profili + settings

---

### 🟢 FAZ 4: Deploy (Hafta 4)

#### T4-1: GitHub Actions CI/CD
Dosya: `.github/workflows/main.yml`  
Tetikleyici: push to `main`

```yaml
jobs:
  backend:
    - bun install + bun run build
    - rsync → VPS /var/www/goldmoodastro/backend
    - ssh: pm2 reload goldmoodastro-backend

  admin-panel:
    - bun install + bun run build
    - rsync → VPS /var/www/goldmoodastro/admin_panel
    - ssh: pm2 reload goldmoodastro-admin
```

#### T4-2: Nginx config
```nginx
# backend API
location /api/ {
  proxy_pass http://localhost:8094;
}
# admin panel
location / {
  proxy_pass http://localhost:3094;
}
```

#### T4-3: PM2 config
```javascript
// ecosystem.config.cjs
module.exports = {
  apps: [
    { name: 'goldmoodastro-backend', script: 'dist/index.js', cwd: '/var/www/goldmoodastro/backend' },
    { name: 'goldmoodastro-admin', script: 'node_modules/.bin/next', args: 'start -p 3094', cwd: '/var/www/goldmoodastro/admin_panel' },
  ]
}
```

---

## Önemli Notlar Codex İçin

1. **Import path:** Shared paketi `@goldmood/shared-backend` — `@vps/` kullanma
2. **Alias:** Backend içinde `@/` → `./src/` (bunfig.toml tanımlı)
3. **Yeni route kayıt yeri:** `backend/src/routes/goldmood.ts` içine ekle, oradan `registerGoldmoodPublic` / `registerGoldmoodAdmin` fonksiyonlarına
4. **SQL seed format:** Dosya adı `NNN_açıklama.sql`, örnek `030_consultants_schema.sql`
5. **Cron:** Bun'ın native `Bun.cron` API'si veya `node-cron` — hangisini seçersen `backend/src/cron/` altında ayrı dosyalar
6. **Test danışman:** seed'lerde 2-3 test danışman oluştur (approved status ile)

---

## FAZ 5 — Frontend Web (Codex Görevleri)

> Kaynak: `frontend/` (konigsmassage baz, GoldMoodAstro rebrand)  
> Görev sırası: T5-1 → T5-2 → T5-3 → ... → T5-11  
> Detay: `doc/mvp-checklist.md` — FAZ 5 bölümü

### T5-1: Backend — Design Token Seed

**Dosya:** `backend/src/db/sql/010_site_settings_seed.sql`

`design_tokens` key'ini ekle:
```sql
INSERT INTO site_settings (id, `key`, value, `group`, label, description, is_public, created_at, updated_at)
VALUES (
  UUID(),
  'design_tokens',
  '{"version":"1","colors":{"brand_primary":"#7B5EA7","brand_primary_dark":"#5C4480","brand_primary_light":"#9B7EC8","brand_secondary":"#D4AF37","brand_secondary_dim":"#B8962E","brand_secondary_light":"#F0CF6B","brand_accent":"#5A4E87","bg_base":"#0D0B1E","bg_deep":"#1A1630","bg_surface":"#241E3D","bg_surface_high":"#2E2850","text_primary":"#F0E6FF","text_secondary":"#C9B8E8","text_muted":"#7A6DA0","text_muted_soft":"#4D4570","border":"rgba(201,184,232,0.14)","border_soft":"rgba(201,184,232,0.07)","success":"#4CAF6E","warning":"#F0A030","error":"#E55B4D","info":"#5B9BD5"},"typography":{"font_display":"Fraunces, serif","font_sans":"InterTight, system-ui, sans-serif","font_mono":"JetBrains Mono, monospace","base_size":"16px"},"radius":{"xs":"4px","sm":"8px","md":"12px","lg":"16px","xl":"24px","pill":"9999px"},"shadows":{"soft":"0 2px 20px rgba(0,0,0,0.3)","card":"0 4px 24px rgba(0,0,0,0.4)","glow_primary":"0 0 30px rgba(123,94,167,0.3)","glow_gold":"0 0 30px rgba(212,175,55,0.2)"},"branding":{"app_name":"GoldMoodAstro","tagline":"Ruhsal danışmanlık platformu","tagline_en":"Your spiritual guidance platform","logo_url":"","favicon_url":"","theme_color":"#7B5EA7","og_image_url":""}}',
  'design',
  'Design Tokens',
  'Frontend ve mobile için marka renkleri, tipografi ve tasarım token değerleri',
  1,
  NOW(),
  NOW()
) ON DUPLICATE KEY UPDATE updated_at = NOW();
```

`site_settings` public GET endpoint'ini doğrula — `is_public = 1` olan key'ler auth gerektirmemeli.

---

### T5-2: Frontend — ThemeProvider

**Yeni dosyalar:**

`frontend/src/lib/tokens/types.ts`:
```typescript
export interface DesignTokenColors {
  brand_primary: string; brand_primary_dark: string; brand_primary_light: string;
  brand_secondary: string; brand_secondary_dim: string; brand_secondary_light: string;
  brand_accent: string;
  bg_base: string; bg_deep: string; bg_surface: string; bg_surface_high: string;
  text_primary: string; text_secondary: string; text_muted: string; text_muted_soft: string;
  border: string; border_soft: string;
  success: string; warning: string; error: string; info: string;
}
export interface DesignTokenTypography {
  font_display: string; font_sans: string; font_mono: string; base_size: string;
}
export interface DesignTokenRadius {
  xs: string; sm: string; md: string; lg: string; xl: string; pill: string;
}
export interface DesignTokenShadows {
  soft: string; card: string; glow_primary: string; glow_gold: string;
}
export interface DesignTokenBranding {
  app_name: string; tagline: string; tagline_en: string;
  logo_url: string; favicon_url: string; theme_color: string; og_image_url: string;
}
export interface DesignTokens {
  version: string;
  colors: DesignTokenColors;
  typography: DesignTokenTypography;
  radius: DesignTokenRadius;
  shadows: DesignTokenShadows;
  branding: DesignTokenBranding;
}
```

`frontend/src/lib/tokens/defaults.ts` — yukarıdaki JSON değerlerini TypeScript nesne olarak yaz.

`frontend/src/lib/tokens/tokensToCSS.ts`:
```typescript
import type { DesignTokens } from './types';

export function tokensToCSS(t: DesignTokens): string {
  const c = t.colors; const r = t.radius; const s = t.shadows;
  return `:root {
    --gm-primary:${c.brand_primary};--gm-primary-dark:${c.brand_primary_dark};
    --gm-primary-light:${c.brand_primary_light};--gm-gold:${c.brand_secondary};
    --gm-gold-dim:${c.brand_secondary_dim};--gm-gold-light:${c.brand_secondary_light};
    --gm-accent:${c.brand_accent};--gm-bg:${c.bg_base};--gm-bg-deep:${c.bg_deep};
    --gm-surface:${c.bg_surface};--gm-surface-high:${c.bg_surface_high};
    --gm-text:${c.text_primary};--gm-text-dim:${c.text_secondary};
    --gm-muted:${c.text_muted};--gm-muted-soft:${c.text_muted_soft};
    --gm-border:${c.border};--gm-border-soft:${c.border_soft};
    --gm-success:${c.success};--gm-warning:${c.warning};
    --gm-error:${c.error};--gm-info:${c.info};
    --gm-radius-xs:${r.xs};--gm-radius-sm:${r.sm};--gm-radius-md:${r.md};
    --gm-radius-lg:${r.lg};--gm-radius-xl:${r.xl};--gm-radius-pill:${r.pill};
    --gm-shadow-soft:${s.soft};--gm-shadow-card:${s.card};
    --gm-shadow-glow:${s.glow_primary};--gm-shadow-gold:${s.glow_gold};
  }`;
}
```

`frontend/src/lib/tokens/fetchTokens.server.ts` (server-only):
```typescript
import 'server-only';
import type { DesignTokens } from './types';
import { DEFAULT_TOKENS } from './defaults';

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8094/api').replace(/\/$/, '');

export async function fetchDesignTokens(): Promise<DesignTokens> {
  try {
    const res = await fetch(`${API_BASE}/site_settings/design_tokens`, {
      next: { revalidate: 300 },
    });
    if (!res.ok) return DEFAULT_TOKENS;
    const data = await res.json();
    const value = typeof data.value === 'string' ? JSON.parse(data.value) : data.value;
    if (!value?.colors?.brand_primary) return DEFAULT_TOKENS;
    return { ...DEFAULT_TOKENS, ...value };
  } catch {
    return DEFAULT_TOKENS;
  }
}
```

`frontend/src/components/ThemeProvider.tsx` (server component):
```tsx
import { fetchDesignTokens } from '@/lib/tokens/fetchTokens.server';
import { tokensToCSS } from '@/lib/tokens/tokensToCSS';

export async function ThemeProvider({ children }: { children: React.ReactNode }) {
  const tokens = await fetchDesignTokens();
  const css = tokensToCSS(tokens);
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: css }} />
      {children}
    </>
  );
}
```

`frontend/src/app/[locale]/layout.tsx`'de `<ThemeProvider>` wrap et.

---

### T5-3: Frontend — Sayfaları Temizle

Silecek dizinler:
- `frontend/src/app/[locale]/gutschein/`
- `frontend/src/app/[locale]/services/`
- `frontend/src/app/[locale]/appointment/`
- `frontend/src/components/containers/gutschein/`
- `frontend/src/components/containers/services/`
- `frontend/src/components/containers/appointment/`

`next.config.js`'e redirect ekle (var olan `redirects()` fonksiyonuna):
```js
{ source: '/:locale/gutschein', destination: '/:locale', permanent: true },
{ source: '/:locale/services', destination: '/:locale/consultants', permanent: true },
{ source: '/:locale/appointment', destination: '/:locale/consultants', permanent: true },
```

`HomeIntroSection.tsx` içindeki hardcoded masaj metinlerini 3-step danışmanlık akışıyla değiştir:
- Step 1: "Danışman Seç" — uzmanlık ve puana göre incele
- Step 2: "Randevu Al" — müsait slot seç, güvenli ödeme yap
- Step 3: "Görüşmeyi Başlat" — uygulama içi sesli seans

---

### T5-4: Frontend — Consultant Sayfaları

**RTK endpoint:** `frontend/src/integrations/rtk/public/consultants.public.endpoints.ts`
```typescript
import { baseApi } from '../baseApi';
import type { Consultant, ConsultantSlot } from '@/types/common';

const consultantsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    listConsultants: build.query<Consultant[], { expertise?: string; minPrice?: number; maxPrice?: number; minRating?: number }>({
      query: (params) => ({ url: '/consultants', params }),
    }),
    getConsultant: build.query<Consultant, string>({
      query: (id) => `/consultants/${id}`,
    }),
    getConsultantSlots: build.query<ConsultantSlot[], { id: string; date: string }>({
      query: ({ id, date }) => `/consultants/${id}/slots?date=${date}`,
    }),
  }),
});
export const { useListConsultantsQuery, useGetConsultantQuery, useGetConsultantSlotsQuery } = consultantsApi;
```

**Backend response envelope:** Tüm consultant endpoint'leri `{ data: T }` ile sarmalanmış döner.  
RTK base query transformer veya her endpoint'te `transformResponse: (r) => r.data` kullan.

**Sayfalar:**
- `frontend/src/app/[locale]/consultants/page.tsx` — SSR metadata + `<Suspense>` + `<ConsultantList>` + `<ConsultantFilters>`
- `frontend/src/app/[locale]/consultants/[id]/page.tsx` — danışman detay + slot seçici
- Slot seçince URL query params ile `/[locale]/booking` sayfasına git

**Type tanımları:** `frontend/src/types/common.ts`'e Consultant ve ConsultantSlot ekle.

---

### T5-5: Frontend — Auth

`frontend/src/integrations/rtk/public/auth.endpoints.ts`:
- `loginMutation`: `POST /auth/login` → response: `{ access_token, user }`
- `registerMutation`: `POST /auth/signup` → body'e `rules_accepted: true` ekle
- `logoutMutation`: `POST /auth/logout`
- `getMeQuery`: `GET /auth/me`

Token store: `frontend/src/integrations/rtk/token.ts` — `access_token` field adını kullan.

Login form başarılı → `router.push('/tr')` yönlendir.  
Register form: KVKK checkbox zorunlu, `rules_accepted: true` gönder.

---

### T5-6: Frontend — Randevu & Ödeme

`frontend/src/app/[locale]/booking/page.tsx` — URL params oku:
```
?consultantId=&resourceId=&slotId=&date=&time=&price=&duration=&name=
```

Ödeme akışı:
1. `POST /bookings` → booking.id al
2. `POST /orders` `{ booking_id, payment_gateway_slug: 'stripe' }` → order.order_id al
3. `POST /orders/:id/checkout/stripe` → checkout_url al
4. `window.location.href = checkout_url`

`frontend/src/app/[locale]/booking/payment/page.tsx`:
- `?status=success&token=...` → başarı mesajı + `/[locale]/profile/bookings`'a link
- `?status=failure` → hata + "Tekrar Dene"

---

### T5-7: Frontend — Anasayfa

`frontend/src/app/[locale]/page.tsx` kompozisyonu:
1. `<HeroSection>` — site_settings'den hero başlık/CTA
2. `<ExpertiseSection>` — 6 uzmanlık kategorisi (astroloji, tarot, numeroloji, mood, kariyer, ilişki)
3. `<FeaturedConsultants>` — `GET /consultants?limit=6` en yüksek ratingli
4. `<HowItWorksSection>` — 3 adım
5. `<TestimonialsSection>` — `GET /reviews?is_approved=1&limit=6`
6. `<CtaBanner>` — danışman ol CTA

---

### T5-8: Admin — Design Token Editörü

`admin_panel/src/app/(main)/admin/(admin)/site-settings/tabs/design-tokens-tab.tsx`:

- Renk grupları için `<input type="color">` + hex `<Input>` çifti
- Token değişince `localTokens` state güncelle
- "Kaydet" → `PUT /site_settings` `{ key: 'design_tokens', value: JSON.stringify(localTokens) }`
- "Sıfırla" → hardcoded default değerlere dön
- Canlı önizleme: mini consultant card bileşeni (mock data, inline style ile token değerleri)

Tab'ı `tabs/index.ts`'e ekle: `{ key: 'design-tokens', label: 'Tema Tasarımı', component: DesignTokensTab }`  
Admin sidebar'a "Tema Tasarımı" link ekle.

---

### T5-9: Frontend — Blog, Hakkında, İletişim

- `blog/page.tsx`, `blog/[slug]/page.tsx` — RTK blog endpoints
- `about/page.tsx` — site_settings'den content key
- `contact/page.tsx` — mail POST endpoint
- `faqs/page.tsx` — RTK faqs endpoint
- Almanca hardcoded metinleri kaldır

---

### T5-10: Frontend — SEO & Manifest

- `src/seo/serverMetadata.ts` → `design_tokens.branding.app_name` / `og_image_url` kullan
- `src/app/manifest.ts` → `theme_color: design_tokens.branding.theme_color`
- `robots.ts`, `sitemap.ts` → goldmoodastro.com domain
- `public/favicon/` → amethyst renkli SVG favicon

---

### T5-11: Frontend — CI/CD

`.github/workflows/frontend.yml`:
```yaml
name: Frontend Deploy
on:
  push:
    branches: [main]
    paths: ['frontend/**']
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: oven-sh/setup-bun@v1
      - run: cd frontend && bun install && bun run build
      - name: Deploy
        run: rsync -az --delete frontend/.next/ ${{ secrets.VPS_USER }}@${{ secrets.VPS_HOST }}:/var/www/goldmoodastro/frontend/.next/
      - name: Reload PM2
        run: ssh ${{ secrets.VPS_USER }}@${{ secrets.VPS_HOST }} "pm2 reload goldmoodastro-frontend"
```

---

## T-SVCTPL: Hizmet Şablonları & Kategoriler — BACKEND (Codex)

> Mimari + kontratlar: `doc/service-templates-plan.md` (Claude yazdı, ÖNCE OKU).
> Şema + seed Claude tarafından yazıldı — Drizzle schema BUNLARLA BİREBİR uyumlu olmalı:
> - `backend/src/db/sql/032a_service_categories_schema.sql`
> - `backend/src/db/sql/032b_service_templates_schema.sql`
> - `backend/src/db/sql/032_consultant_services_schema.sql` (yeni `template_id`,`category_slug` + `uniq_consultant_template`)

### T-SVCTPL-1 — `serviceCategories` modülü (shared-backend)
`packages/shared-backend/modules/serviceCategories/`: `schema.ts` (Drizzle, 032a ile birebir),
`repository.ts`, `validation.ts` (zod), `controller.ts`, `router.ts`, `index.ts`.
- Public: `GET /service-categories` (is_active=1, sort_order) — auth yok.
- Admin: `GET/POST/PATCH/DELETE /service-categories[/:id]` (requireAuth+requireAdmin).
  DELETE: bağlı `service_templates` varsa `409 {error:{message:'category_has_templates'}}`.
- Route kayıt: public → `registerSharedPublic` benzeri (shared.ts `api`), admin → admin api.

### T-SVCTPL-2 — `serviceTemplates` modülü (shared-backend)
`packages/shared-backend/modules/serviceTemplates/` aynı dosya seti (schema 032b ile birebir).
- Admin: `GET/POST/PATCH/DELETE /service-templates[/:id]`, `GET ?category_slug=` filtre.
- slug benzersizliği (category_slug, slug). is_free=0 ise price>0 zorunlu (consultantServices
  `validatePaidServicePrice` ile aynı kural — reuse et).

### T-SVCTPL-3 — `consultantServices` genişletme
- Drizzle `consultantServices` schema'ya `template_id` (char36 null), `category_slug` (varchar64 null).
- `GET /me/consultant/service-templates` (requireConsultant): danışmanın `consultants.expertise`
  ∩ aktif kategorilerdeki aktif `service_templates`; her satıra `adopted` (bu danışmanın
  consultant_services'inde aynı template_id var mı) + `adopted_service_id`.
- `POST /me/consultant/services/from-template/:templateId` (requireConsultant):
  yeni consultant_services satırı (yeni id, consultant_id=me, template_id=şablon,
  alanlar şablondan kopya, category_slug=şablonun kategorisi). **Idempotent**:
  (consultant_id, template_id) zaten varsa onu döndür (UNIQUE guard hatası → mevcut kaydı getir).
- slug çakışması: aynı slug danışmanda varsa `slug-2` gibi suffix üret.
- Mevcut `/me/consultant/services` GET/POST/PATCH/DELETE/reorder AYNEN korunur; GET
  yanıtına template_id/category_slug eklenir.

### T-SVCTPL-4 — Route kayıt + typecheck
- `backend/src/routes/shared.ts`: serviceCategories/serviceTemplates public+admin+self register.
- `cd backend && bun run typecheck` temiz. ALTER YASAK — şema dosyaları yeterli.
- Yanıt zarfı her uçta `{ data: ... }`.

---

## T-CONSULTANT-PANEL-ROADMAP — Danisman Paneli (2026-05-20)

Detay + is bolumu: `doc/consultant-panel-roadmap-2026-05-20.md`
9 bolum (C1-C9): platforms/sosyal medya/avatar TR, hizmet i18n, **service boost**
(yeni tablo + Iyzipay), banka hesap kolonlari, aylik gelir chart, hesap
hareketleri pagination, **profile views analytics** (yeni tablo + tracking),
**danisanlarim** liste endpoint'i, **profil completion score** endpoint'i.
Codex isleri: backend moduller + sema dosyalari (Claude yazar, sen Drizzle
schema uydur). Antigravity ayri brief'lerden UI yapar.

---

## T-SEO-KALITE-PUANLAMA — SEO & AdSense Kalite Puanlama Sistemi (2026-07-02)

**Görev listesi + kesin spec:** [`SEO-KALITE-PUANLAMA-CEKLIST-2026-07-02.md`](SEO-KALITE-PUANLAMA-CEKLIST-2026-07-02.md)

Claude (mimar) hazırladı, **Codex uygular**. İndexlenen tüm sayfa içerikleri
(blog + statik/hukuk + danışman profili + astroloji landing) için SEO+AdSense
kalite puanı (0-100) + admin panel derecelendirme. Referans mimari: hal-fiyatlari
`data_quality` sistemi (skor kolonu + cron calculator + admin liste rozeti/detay
breakdown + GSC + seo_index).

Task ID'leri **SEO-T1 … SEO-T24**, sıralı. Her görevin dosya yolu + spec + kabul
kriteri çeklistte. Sıra: T1-T10 (backend) → T11-T15 (admin UI) → T16-T18 (içerik
boşlukları) → T19-T23 (GSC/AdSense P2) → T24 (deploy). ALTER YASAK; prod additive
ALTER FAZ 8'de. RTK `{data}` unwrap zorunlu. Belirsizlikte Claude'a sor.

---

## T-ODEME-ABONELIK-DENETIM — Ödeme & Abonelik Düzeltmeleri (2026-07-02)

**Görev listesi + kesin spec:** [`ODEME-ABONELIK-DENETIM-CEKLIST-2026-07-02.md`](ODEME-ABONELIK-DENETIM-CEKLIST-2026-07-02.md)

Claude + Fable 5 (3 paralel derin denetim) hazırladı, **Codex uygular**. Iyzipay
entegrasyonu + kredi/cüzdan ledger + abonelik yaşam döngüsü + IAP güvenlik/bütünlük
düzeltmeleri. Task ID'leri **PAY-T0 … PAY-T29**.

⚠️ GELİR + GÜVENLİK sistemi. Kritik bulgular "ödeme yapmadan ürün/kredi/abonelik alma"
+ "çift harcama" + "ücretsiz premium" exploit'leri. Sıra: FAZ 0 (acil prod açığı) →
FAZ 1 (callback güvenliği) → FAZ 2 (kredi/cüzdan atomiklik) → FAZ 3 (entitlement) →
FAZ 4-7 (yaşam döngüsü/iade/IAP/mutabakat) → FAZ 8 (deploy+migration). ALTER YASAK;
prod additive index FAZ 8. Kanıtlı doğru pattern: consultantSelf:1836 çekim akışı.
PAY-T21 (recurring) mimari karar → Claude'a sor. Belirsizlikte Claude'a sor.

---

## T-ADMIN-I18N-BANNER — Admin Dil Desteği & Banner Görselleri (2026-07-02)

**Görev listesi:** [`ADMIN-I18N-BANNER-CEKLIST-2026-07-02.md`](ADMIN-I18N-BANNER-CEKLIST-2026-07-02.md)

Kullanıcı geri bildirimi: admin blog + banners dil destekli içerik göstermeli; dil seçimi
tek ortak dosyadan (ZATEN VAR: `src/i18n/LocaleProvider.tsx` + `AdminLocaleSelect`/`useAdminLocales`);
banner görselleri kırık (`/banners/*.svg` admin domaininde 404). Task ID'leri **AI18N-T1…T4**.
T1 (banner görsel, storefront origin resolve) bağımsız/hızlı; T2 (blog seçici) SEO kolonu
işinden SONRA (aynı dosya çakışması); T3/T4 (banner i18n, banner_i18n kanonik). Yeni locale
dosyası OLUŞTURMA — mevcut ortak kaynakları kullan.

---

## T-BLOG-ICERIK-KALITE — Blog İçerik Kalite Yükseltme + Görsel (2026-07-02)

**Görev listesi:** [`BLOG-ICERIK-KALITE-CEKLIST-2026-07-02.md`](BLOG-ICERIK-KALITE-CEKLIST-2026-07-02.md)

24 blog yazısı (8 konu × tr/en/de) zaten çok dilli ama ince (~80 kelime, skor 41-47).
Amaç: içerik derinliği + meta + başlık + iç link + yazıya özel AI görselleri ile skoru
≥50 (mümkünse ≥75) yap — **seoQuality calculator'a DOKUNMADAN** (skoru gerçek içerik
iyileştirerek yükselt). Task ID'leri **BLOG-T1…T8**. AI içerik endpoint (`/admin/ai/content`)
zaten canlıda; yeni: AI görsel endpoint (gpt-image → storage) + toplu uplift script + recalc.
Native-dil (çeviri değil), yayın/slug koru, deploy çakışmasına dikkat.

---

## T-LANDING-SEO-MODUL — Landing + Statik/Hukuki İçerik Yönetimi + Modül-içi SEO (2026-07-02)

**Görev listesi:** [`LANDING-SEO-MODUL-CEKLIST-2026-07-02.md`](LANDING-SEO-MODUL-CEKLIST-2026-07-02.md)

Landing sayfaları (statik `seo-landing-content.ts` → DB `custom_pages` module_key='landing')
+ mevcut statik/hukuki sayfalar (about/kvkk/privacy/terms/faq… zaten custom_pages) blog gibi
admin'den AI + çok dilli düzenlenebilsin. SEO kalitesi HER modülde inline (SeoQualityPanel
ortaklaştır); /admin/seo-quality → genel bakış rolüne insin. Task ID **LSM-T1…T10**.
Blog editörü → genel `ContentModuleClient` (moduleKeys props). seoQuality landing skorlaması
hardcoded şablondan (repository.ts LANDINGS/landingHtml) DB gerçek içeriğine geçsin.
**Kurallar:** calculator formülü DEĞİŞMEZ; landing route sabit (slug read-only); hukuki metinde
AI hüküm UYDURMAZ (yalnız biçim/açıklık); statik fallback korunur.

---

## KURAL: İş bitince COMMIT + PUSH zorunlu (2026-07-03)

"Canlıya aldım" ≠ bitti. Prod deploy `git reset --hard origin/...` yapar:
- **Tracked** dosyadaki uncommitted değişiklik → deploy'da SİLİNİR
- **Untracked** yeni dosya kalır ama tracked bağımlılıkları reset'lenir → BUILD FAIL
  (örn. 2026-07-03: subscription form untracked + tip dosyası reset → 'name_de
  does not exist' → ADMIN BUILD FAIL, pipeline kilitlendi)

Bugün bu desenden çıkan olaylar: contacts sayfası silindi, /me/customer/threads
500 (mesajlar 'kayboldu'), chat banner İngilizce kaldı, banner_i18n fix'i az
kalsın silindi, admin build fail. HER görev sonunda: typecheck → commit → push.
Deploy YALNIZ git-deploy üzerinden; prod'a rsync/worktree kopyalama YASAK.

---

## T-FAVORI-PRESENCE-MEDYA — Favoriler + Çevrimiçi Bildirimi + Ücretli Kayıtlı Medya Mesajı (2026-07-03)

**Görev listesi:** [`FAVORI-PRESENCE-MEDYA-CEKLIST-2026-07-03.md`](FAVORI-PRESENCE-MEDYA-CEKLIST-2026-07-03.md)

Üç faz, sırayla: **FAV** (favorile + profilde favori sayısı) → **PRES** (heartbeat presence
+ favori danışman çevrimiçi olunca push bildirim, 6 saatte 1 spam koruması) →
**VMSG** (ücretli KAYITLI sesli/görüntülü soru: MediaRecorder kayıt → kredi ödemesi →
danışman kayıtlı yanıt → hakediş; 72 saat SLA aşımında otomatik iade).
Task ID: FAV-T1..4, PRES-T1..3, VMSG-T1..6, FIN-T1..2.
**Dikkat:** VMSG-T1 (özel bucket + auth'lu file endpoint) yapılmadan VMSG-T2'ye başlama —
medya dosyaları publicServe ile HERKESE açılır. ALTER yasak (yeni tablolar CREATE IF NOT
EXISTS). Her görev sonunda typecheck → COMMIT → PUSH.

---

## T-ESNEK-RANDEVU — Aralık (Interval) Bazlı Slot Sistemi (2026-07-03)

**Görev listesi:** [`ESNEK-RANDEVU-INTERVAL-CEKLIST-2026-07-03.md`](ESNEK-RANDEVU-INTERVAL-CEKLIST-2026-07-03.md)

Sabit 30dk grid yerine süreye duyarlı aralık modeli: hizmet süresi (45/60/90dk) kadar
[start, start+süre) kilitlenir; danışan günü TIMELINE (çizgi) olarak görür, 15dk adımlı
başlangıç seçer. Availability dinamik hesaplanır (mesai − randevular − molalar);
resource_slots grid'i yeni akışta kullanılmaz (INT-T8'e kadar eski endpoint yaşar).
Task ID: INT-T1..T9. **INT-T3 (FOR UPDATE çakışma kilidi) pazarlıksız** — yoksa çifte
rezervasyon olur. Sıra: T1→T2→T3 backend, sonra T5→T6 frontend, T4/T7 paralel, T8 en son.

## Derleme çıktıları ve disk kullanımı

VPS’de önceki yayın ve panel dizinlerinde 8 ek Next klasörü yaklaşık 1,80 GiB kaplıyor. Ön yüz ve panelde geri dönüş dosyalarını etkin sürüm ve yayın kaydıyla eşleştir.

Bu çalışma alanı için envanter ve ölçüm bilgileri üst dizindeki `DERLEME-VE-DISK.md` dosyasındadır.
