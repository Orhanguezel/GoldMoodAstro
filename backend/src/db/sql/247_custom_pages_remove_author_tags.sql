-- Yazarı author_consultant_id kolonunda olan yazılarda, etiketlere yazılmış iç yazar kodunu kaldırır.
UPDATE custom_pages_i18n i
JOIN custom_pages p ON p.id = i.custom_page_id
SET i.tags = NULLIF(TRIM(BOTH ',' FROM REGEXP_REPLACE(i.tags, '[[:space:]]*[,;]?[[:space:]]*author_consultant:[0-9a-fA-F-]{36}', '')), '')
WHERE p.module_key = 'blog' AND p.author_consultant_id IS NOT NULL AND i.tags LIKE '%author_consultant:%';

-- Kod kalkınca etiketsiz kalan yazının okura görünen etiketleri.
UPDATE custom_pages_i18n
SET tags = 'astrolojik danışmanlık,doğum haritası,danışman seçimi,seans hazırlığı,kişisel farkındalık'
WHERE custom_page_id = 'a7033344-fb53-42ff-8c9a-596925cee2ae' AND locale = 'tr' AND tags IS NULL;
