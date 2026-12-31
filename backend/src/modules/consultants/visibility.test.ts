import { describe, expect, test } from 'bun:test';
import { isPubliclyVisible } from './repository';

describe('danışman görünürlüğü', () => {
  test('yalnız onaylı ve pasif olmayan profil açılır', () => {
    expect(isPubliclyVisible({ approval_status: 'approved', is_hidden: 0 })).toBe(true);
    expect(isPubliclyVisible({ approval_status: 'approved', is_hidden: null })).toBe(true);
    expect(isPubliclyVisible({ approval_status: 'approved', is_hidden: 1 })).toBe(false);
    expect(isPubliclyVisible({ approval_status: 'pending', is_hidden: 0 })).toBe(false);
  });
});
