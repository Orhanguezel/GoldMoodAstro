-- Update only the public page copy covered by the December SEO review.

UPDATE site_settings
SET value = JSON_SET(value,
    '$.consultants.title', 'Onaylı Astroloji ve Tarot Danışmanları',
    '$.consultants.description', 'Astroloji, doğum haritası ve tarot danışmanlarını keşfedin. Profil, danışan yorumu, seans süresi, ücret ve müsaitliği karşılaştırın.',
    '$.pricing.title', 'Abonelik ve Seans Fiyatları',
    '$.pricing.description', 'Aylık ve yıllık abonelikleri karşılaştırın. Sesli ve görüntülü danışmanlık seansı için süre ve güncel ücreti danışman profilinde görün.',
    '$.contact.title', 'İletişim · Randevu ve Ödeme Desteği',
    '$.contact.description', 'GoldMoodAstro’da randevu, ödeme ve hesap desteği için iletişim formuna, şirket bilgilerine ve sık sorulan sorulara ulaşın.'
)
WHERE `key` = 'seo_pages' AND locale = 'tr' AND JSON_VALID(value);

UPDATE site_settings
SET value = JSON_SET(value,
    '$.consultants.title', 'Verified Astrology and Tarot Consultants',
    '$.consultants.description', 'Explore astrologers and tarot consultants. Compare profiles, client reviews, session duration, prices and availability.',
    '$.pricing.title', 'Subscription and Session Pricing',
    '$.pricing.description', 'Compare monthly and annual subscriptions. See the current duration and price for each voice or video session on the consultant’s profile.',
    '$.contact.title', 'Contact · Booking and Payment Support',
    '$.contact.description', 'Use the contact form for GoldMoodAstro booking, payment and account questions. Find company details and frequently asked questions.'
)
WHERE `key` = 'seo_pages' AND locale = 'en' AND JSON_VALID(value);

UPDATE site_settings
SET value = JSON_SET(value,
    '$.consultants.title', 'Verifizierte Astrologie- und Tarotberatung',
    '$.consultants.description', 'Astrologische Beratung und Tarot entdecken. Vergleichen Sie Profile, Bewertungen, Preise, Sitzungsdauer und Verfügbarkeit.',
    '$.pricing.title', 'Abo- und Sitzungspreise',
    '$.pricing.description', 'Vergleichen Sie Monats- und Jahresabos. Dauer und aktuelle Preise für Sprach- und Videositzungen stehen im Profil der beratenden Person.',
    '$.contact.title', 'Kontakt · Hilfe bei Buchung und Zahlung',
    '$.contact.description', 'Bei Fragen zu Buchung, Zahlung oder Konto nutzen Sie das Kontaktformular. Hier finden Sie auch Unternehmensangaben und häufige Fragen.'
)
WHERE `key` = 'seo_pages' AND locale = 'de' AND JSON_VALID(value);

INSERT INTO site_settings (id, `key`, locale, value) VALUES
('96a544e8-e9fd-57d1-8826-2c3b86d8024d', 'ui_about_chart_example_title', '*', '{"label":{"tr":"Doğum haritası örneği · Şehir değişince ne olur?","en":"Birth chart example · What changes with the city?","de":"Horoskopbeispiel · Was ändert sich mit der Stadt?"}}'),
('d1e62b1f-b622-51bd-a368-65ff39d03136', 'ui_about_chart_example_text', '*', '{"label":{"tr":"GoldMoodAstro ile 1 Aralık 2026 saat 12.00 için iki örnek hesap yaptık. Ankara’da yükselen 10,16° Kova, İstanbul’da 4,35° Kova çıktı. Saat ve burç aynı kalırken yükselenin derecesi şehirle değişti.","en":"We calculated two sample charts in GoldMoodAstro for December 1, 2026, at noon Türkiye time. The ascendant was 10.16° Aquarius in Ankara and 4.35° Aquarius in Istanbul. The time and sign stayed the same while the degree changed with the city.","de":"Für den 1. Dezember 2026 um 12 Uhr türkischer Zeit haben wir mit GoldMoodAstro zwei Beispiele berechnet. In Ankara lag der Aszendent bei 10,16° Wassermann, in Istanbul bei 4,35° Wassermann. Uhrzeit und Zeichen blieben gleich, der Grad änderte sich mit der Stadt."}}'),
('8c4c9695-fda0-5d08-b3e0-cb0101687b18', 'ui_about_chart_example_link', '*', '{"label":{"tr":"Doğum haritası hesaplayıcısı","en":"Birth chart calculator","de":"Geburtshoroskop berechnen"}}')
ON DUPLICATE KEY UPDATE value = site_settings.value;
