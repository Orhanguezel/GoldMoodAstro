import { expect, test } from 'bun:test';
import { actions, coverType, draftTarget, publicationGaps, revision, safeHtml, scheduleProblem, tagsWithCategory, unpackHtml, utcIso, utcSql, type BlogPage, type BlogText } from './rules';

const text = (over: Partial<BlogText> = {}): BlogText => ({
  locale: 'tr', title: 'Doğum haritası nedir?', slug: 'dogum-haritasi-nedir', content: JSON.stringify({ html: '<p>Kısa yanıt.</p>' }),
  summary: null, featured_image_alt: null, meta_title: null, meta_description: 'Açıklama', tags: null, ...over,
});
const page = (over: Partial<BlogPage> = {}): BlogPage => ({
  id: 'p', is_published: 0, featured_image: '/uploads/a.webp', created_at: '2026-12-31 00:00:00.000', texts: [text()], ...over,
});
const now = Date.parse('2026-12-31T00:00:00Z');

test('yazı biçimleri geçer, betik ve tehlikeli adres geçmez', () => {
  expect(safeHtml('<h2 id="a">Soru?</h2><p>Metin <a href="/tr/numeroloji" title="x">bağ</a><br/></p><table><tr><th scope="col">A</th></tr></table>')).toBe(true);
  expect(safeHtml('<p>5 &lt; 6 ve 7 > 3</p>')).toBe(true);
  for (const bad of ['<script>x</script>', '<p onclick="x">a</p>', '<a href="javascript:alert(1)">a</a>', '<a href="//kotu.example">a</a>',
    '<img src="http://a.example/x.png">', '<style>p{}</style>', '<iframe src="https://a.example"></iframe>', '<!-- x --><p>a</p>', '<p style="color:red">a</p>', '<p', "<a href='/x'>a</a>"]) {
    expect(safeHtml(bad), bad).toBe(false);
  }
});

test('onay okunan sürüme bağlıdır, dil sırası sonucu değiştirmez', () => {
  const en = text({ locale: 'en', slug: 'birth-chart' });
  expect(revision(page({ texts: [text(), en] }))).toBe(revision(page({ texts: [en, text()] })));
  for (const changed of [page({ featured_image: '/uploads/b.webp' }), page({ texts: [text({ title: 'Başka' })] }),
    page({ texts: [text({ content: '{"html":"<p>Yeni</p>"}' })] }), page({ texts: [text(), en] })]) {
    expect(revision(changed)).not.toBe(revision(page()));
  }
});

test('eksik ya da yasaklı konulu yazı yayına giremez', () => {
  expect(publicationGaps(page())).toEqual([]);
  expect(publicationGaps(page({ featured_image: null, texts: [text({ content: '{"html":"<p> </p>"}', meta_description: null })] })).sort())
    .toEqual(['kapak_eksik', 'meta_aciklama', 'metin_eksik']);
  expect(publicationGaps(page({ texts: [text({ content: '{"html":"<p>Sevgiliyi geri getiren muska.</p>"}' })] }))).toEqual(['yasakli_konu']);
});

test('zamanlama güncel onay, eksiksiz metin ve ileri bir saat ister', () => {
  const soon = new Date(now + 3_600_000);
  const approved = { approval_hash: revision(page()), publish_at: null };
  expect(scheduleProblem(page(), approved, soon, now)).toBeNull();
  expect(scheduleProblem(page(), null, soon, now)).toBe('onay_gerekli');
  expect(scheduleProblem(page({ texts: [text({ title: 'Değişti' })] }), approved, soon, now)).toBe('onay_gerekli');
  for (const time of [now, now - 1, now + 91 * 86_400_000]) expect(scheduleProblem(page(), approved, new Date(time), now)).toBe('gecersiz_yayin_zamani');
  const bare = page({ featured_image: null });
  expect(scheduleProblem(bare, { approval_hash: revision(bare), publish_at: null }, soon, now)).toBe('kalite_kapisi');
});

test('saat, etiket, kapak ve metin biçimleri', () => {
  expect(utcIso('2026-06-20 16:46:52.109')).toBe('2026-06-20T16:46:52.109Z');
  expect(utcSql(new Date('2027-01-05T07:00:00Z'))).toBe('2027-01-05 07:00:00.000');
  expect(tagsWithCategory('tarot,ay', 'Numeroloji')).toBe('Numeroloji,tarot,ay');
  expect(tagsWithCategory('tarot,ay')).toBe('tarot,ay');
  expect(unpackHtml('{"html": "<p>a</p>"}')).toBe('<p>a</p>');
  expect(unpackHtml('<p>a</p>')).toBe('<p>a</p>');
  expect(coverType(Buffer.concat([Buffer.from('RIFF0000WEBP'), Buffer.alloc(40)]))).toBe('webp');
  expect(coverType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
});

test('onay dört denetimin hepsini ve bilinen alanları ister', () => {
  const checks = { topicComplete: true, whoHowWhy: true, sourceVerified: true, humanReview: true };
  const base = { slug: 'yazi-adi', contentHash: 'a'.repeat(64) };
  expect(actions.review.safeParse({ ...base, checks }).success).toBe(true);
  expect(actions.review.safeParse({ ...base, checks: { ...checks, humanReview: false } }).success).toBe(false);
  expect(actions.draft.safeParse({ slug: 'Yazı Adı', title: 'Başlık', html: '<p>metin metin</p>' }).success).toBe(false);
});

test('çeviri aynı yazıya, istenen dilde yazılır', () => {
  const tr = text();
  const en = text({ locale: 'en', slug: 'birth-chart' });
  const original = { page: page({ texts: [tr, en] }), text: tr };
  const single = { page: page(), text: tr };
  expect(draftTarget({ locale: 'en', translationOf: tr.slug }, null, single)).toEqual({ pageId: 'p', locale: 'en', old: null });
  expect(draftTarget({ locale: 'en', translationOf: tr.slug }, { page: original.page, text: en }, original)).toEqual({ pageId: 'p', locale: 'en', old: en });
  expect(draftTarget({ locale: 'en', translationOf: 'yok-yazi' }, null, null)).toEqual({ error: 'yazi_bulunamadi', status: 404 });
  for (const locale of [undefined, 'tr']) expect(draftTarget({ locale, translationOf: tr.slug }, null, single)).toEqual({ error: 'gecersiz_istek', status: 422 });
  const other = { page: page({ id: 'q', texts: [en] }), text: en };
  expect(draftTarget({ locale: 'en', translationOf: tr.slug }, other, single)).toEqual({ error: 'kisa_ad_kullaniliyor', status: 409 });
});

test('çevirisi olmayan taslak kısa adıyla bulunur ya da yeni açılır', () => {
  expect(draftTarget({}, null, null)).toEqual({ pageId: null, locale: 'tr', old: null });
  expect(draftTarget({ locale: 'de' }, null, null)).toEqual({ pageId: null, locale: 'de', old: null });
  const found = { page: page(), text: text() };
  expect(draftTarget({}, found, null)).toEqual({ pageId: 'p', locale: 'tr', old: found.text });
  expect(draftTarget({ locale: 'en' }, found, null)).toEqual({ error: 'kisa_ad_kullaniliyor', status: 409 });
});
