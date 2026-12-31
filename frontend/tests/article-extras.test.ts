/// <reference types="bun-types" />
import { describe, expect, test } from 'bun:test';
import { articleQuestions, followingPosts } from '../src/lib/blog/articleExtras';

describe('articleQuestions', () => {
  test('soru başlığını ve altındaki yanıtı düz metin olarak alır', () => {
    const html = '<h2 id="a">Bölüm nedir?</h2><p>Bölüm.</p><h3>Şart&nbsp;mı?</h3>\n<p>Hayır, <a href="/tr">şart</a> değil &ldquo;her zaman&rdquo; &amp; &#39;hep&#39;.</p>';
    expect(articleQuestions(html)).toEqual([{ question: 'Şart mı?', answer: "Hayır, şart değil “her zaman” & 'hep'." }]);
  });
  test('soru olmayan başlığı ve yanıtsız soruyu almaz', () => {
    expect(articleQuestions('<h3>Adımlar</h3><p>Metin</p><h3>Boş mu?</h3><ul><li>x</li></ul>')).toEqual([]);
  });
});

describe('followingPosts', () => {
  const posts = Array.from({ length: 10 }, (_, n) => ({ slug: `p${n}` }));
  test('sondan başa döner, yazının kendisini göstermez', () => {
    expect(followingPosts(posts, 'p8').map((post) => post.slug)).toEqual(['p9', 'p0', 'p1', 'p2', 'p3']);
  });
  test('her yazıya eşit sayıda bağlantı gider', () => {
    const links = posts.flatMap((post) => followingPosts(posts, post.slug).map((item) => item.slug));
    for (const post of posts) expect(links.filter((slug) => slug === post.slug)).toHaveLength(5);
  });
  test('kısa listede yineleme yapmaz, listede olmayan yazıda en yenileri verir', () => {
    expect(followingPosts(posts.slice(0, 3), 'p1').map((post) => post.slug)).toEqual(['p2', 'p0']);
    expect(followingPosts([{ slug: null }, ...posts], 'yok')).toEqual(posts.slice(0, 5));
  });
});
