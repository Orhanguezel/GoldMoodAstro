#!/usr/bin/env bun
import { fetchTarotCards, generateTelegramDrafts } from "../backend/src/modules/ext/telegram-drafts";

const [week, imageFlag, moonImage, ...extra] = process.argv.slice(2);
if (!week || (imageFlag && (imageFlag !== "--moon-image" || !moonImage)) || extra.length) {
  throw new Error("Kullanım: bun run scripts/telegram-drafts.ts YYYY-MM-DD [--moon-image https://…]");
}

const drafts = await generateTelegramDrafts(week, fetchTarotCards, moonImage);
console.log(JSON.stringify(drafts, null, 2));
