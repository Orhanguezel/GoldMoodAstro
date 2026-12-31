import { describe, expect, test } from 'bun:test';
import { belongsToConsultantBlog } from './blogOwnership';

describe('belongsToConsultantBlog', () => {
  test('accepts only the author stored on the post', () => {
    expect(belongsToConsultantBlog({ module_key: 'blog', author_consultant_id: 'a' }, 'a')).toBe(true);
    expect(belongsToConsultantBlog({ module_key: 'blog', author_consultant_id: 'b' }, 'a')).toBe(false);
    expect(belongsToConsultantBlog({ module_key: 'about', author_consultant_id: 'a' }, 'a')).toBe(false);
  });

  test('does not grant ownership through tags', () => {
    const row = { module_key: 'blog', author_consultant_id: null, tags: 'author_consultant:a' };
    expect(belongsToConsultantBlog(row, 'a')).toBe(false);
  });
});
