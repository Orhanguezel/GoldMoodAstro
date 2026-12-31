import { describe, expect, test } from 'bun:test';
import { reviewSource, reviewSourceText } from '../src/lib/reviewSource';

describe('yorum kaynağı', () => {
  test('taşınan yorumun alan adını verir', () => {
    expect(reviewSource('https://msastro.co/advisor/home#comment-57827')).toBe('msastro.co');
    expect(reviewSourceText('https://www.advicemy.com/x', 'de')).toBe('Quelle: advicemy.com');
  });
  test('kendi yorumumuzda, boş ya da güvensiz adreste kaynak yazmaz', () => {
    for (const href of [null, '', 'javascript:alert(1)', 'https://', 'https://goldmoodastro.com/tr', 'https://www.goldmoodastro.com/x']) {
      expect(reviewSource(href)).toBeNull();
    }
  });
});
