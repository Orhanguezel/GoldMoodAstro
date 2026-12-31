/** `{ad}` yer tutucularını doldurur; değeri olmayan yer tutucu ekrana çıkmasın diye silinir. */
export function fillTemplate(text: string, vars?: Record<string, string>): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (_, name: string) => vars[name] ?? '').replace(/ {2,}/g, ' ').trim();
}
