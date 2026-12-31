import { publishDue } from '@/modules/blogEditor/service';

let running = false;

async function run() {
  if (running) return;
  running = true;
  try {
    const { published, returned } = await publishDue();
    if (published.length) console.log(`[blog-publish] ${published.length} yazı yayında: ${published.join(', ')}`);
    if (returned.length) console.warn(`[blog-publish] onayı geçersiz ya da eksik, taslağa döndü: ${returned.join(', ')}`);
  } catch (error) {
    console.error('[blog-publish] hata:', error);
  } finally {
    running = false;
  }
}

export function registerBlogPublishCron() {
  setTimeout(() => void run(), 20_000);
  setInterval(() => void run(), 60_000);
  console.log('[cron] blog-publish registered (every 1m)');
}
