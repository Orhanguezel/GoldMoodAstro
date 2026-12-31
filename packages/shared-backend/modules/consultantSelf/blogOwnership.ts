// Blog yazısının sahibi yalnız author_consultant_id kolonundan okunur; etiketler okura görünen veridir.
export function belongsToConsultantBlog(
  row: { module_key?: string | null; author_consultant_id?: string | null },
  consultantId: string,
): boolean {
  return row.module_key === 'blog' && Boolean(consultantId) && row.author_consultant_id === consultantId;
}
