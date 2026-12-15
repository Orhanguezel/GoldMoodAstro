import { readFileSync } from "node:fs";
import { Readable } from "node:stream";
import { spawnSync } from "node:child_process";
import { createDecipheriv } from "node:crypto";
import { google } from "googleapis";
import sharp from "sharp";

const tenantKey = "goldmoodastro";
const expectedChannelId = "UCMcTE1zFmFJUUAc4_kTfvjQ";
const apply = process.argv.includes("--apply");
const setWatermark = process.argv.includes("--watermark");
const bannerPath = process.env.GOLDMOOD_YOUTUBE_BANNER || "";
const watermarkPath = process.env.GOLDMOOD_YOUTUBE_WATERMARK || "";

const description = "GoldMood Astro'ya hoş geldiniz. Bu kanalda astroloji, doğum haritası, burçlar, yükselen burç, sinastri, gezegen döngüleri, tarot ve numeroloji üzerine anlaşılır videolar bulacaksınız. Kişisel harita yorumları ve uzman danışmanlarla canlı görüşmeler için https://goldmoodastro.com/tr adresini ziyaret edin.";
const keywords = "GoldMoodAstro astroloji tarot numeroloji burçlar doğum haritası yükselen burç sinastri gezegen döngüleri kahve falı rüya tabiri";
const localizations = {
  en: {
    title: "GoldMood Astro",
    description: "Welcome to GoldMood Astro. Explore astrology, birth charts, zodiac signs, rising signs, planetary cycles, synastry, tarot and numerology through clear, thoughtful videos. For personal chart insights and live sessions with expert consultants, visit https://goldmoodastro.com/en.",
  },
  de: {
    title: "GoldMood Astro",
    description: "Willkommen bei GoldMood Astro. Hier findest du verständliche Videos über Astrologie, Geburtshoroskope, Sternzeichen, Aszendenten, Planetentransite, Synastrie, Tarot und Numerologie. Für persönliche Deutungen und Live-Gespräche mit erfahrenen Beraterinnen und Beratern besuche https://goldmoodastro.com/de.",
  },
};

// The VPS runs only a short SELECT. Tokens are decrypted in this local process;
// neither token nor encryption key is printed or written to a file.
function credentials() {
  const sql = `SELECT a.account_id,a.is_active,a.refresh_token,c.client_id,c.client_secret_encrypted,c.redirect_uri FROM platform_accounts a JOIN tenant_oauth_clients c ON c.tenant_key=a.tenant_key AND c.platform='youtube' AND c.is_active=1 WHERE a.tenant_key='goldmoodastro' AND a.platform='youtube' LIMIT 1`;
  const quote = (value: string) => "'" + value.replaceAll("'", "'\\''") + "'";
  const remote = "cd /var/www/tanitio/backend && set -a && . ./.env 2>/dev/null && set +a && " +
    "printf '%s\\n' \"$TENANT_SECRETS_MASTER_KEY\" && " +
    'MYSQL_PWD="$DB_PASSWORD" mysql -N -B -h"${DB_HOST:-127.0.0.1}" -u"$DB_USER" "$DB_NAME" -e ' + quote(sql);
  const result = spawnSync("ssh", ["-o", "BatchMode=yes", "-o", "ConnectTimeout=15", "cebel", remote], {
    encoding: "utf8", timeout: 20000, maxBuffer: 1024 * 1024,
  });
  if (result.status !== 0) throw new Error("Canlı bağlantı bilgileri okunamadı.");
  const [masterKey, row] = result.stdout.trimEnd().split("\n");
  const [channelId, isActive, encryptedRefresh, clientId, encryptedClientSecret, redirectUri] = (row || "").split("\t");
  if (!/^[a-f0-9]{64}$/i.test(masterKey || "") || channelId !== expectedChannelId || isActive !== "1" || !encryptedRefresh || !encryptedClientSecret || !clientId || !redirectUri)
    throw new Error("Etkin ve doğru GoldMood Astro bağlantısı bulunamadı.");
  function decrypt(payload: string) {
    const [version, iv, tag, encrypted] = payload.split(":");
    if (version !== "v1" || !iv || !tag || !encrypted) throw new Error("Şifreli bağlantı bilgisi geçersiz.");
    const decipher = createDecipheriv("aes-256-gcm", Buffer.from(masterKey, "hex"), Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(encrypted, "base64")), decipher.final()]).toString("utf8");
  }
  return { refreshToken: decrypt(encryptedRefresh), clientId, clientSecret: decrypt(encryptedClientSecret), redirectUri };
}

let exitCode = 0;
try {
  const credential = credentials();
  const auth = new google.auth.OAuth2(credential.clientId, credential.clientSecret, credential.redirectUri);
  auth.setCredentials({ refresh_token: credential.refreshToken });
  const youtube = google.youtube({ version: "v3", auth });
  const read = async () => {
    const response = await youtube.channels.list({ mine: true, part: ["snippet", "brandingSettings", "localizations", "statistics"] });
    const channel = response.data.items?.find((item) => item.id === expectedChannelId);
    if (!channel) throw new Error("Google jetonu beklenen kanalı yönetmiyor.");
    return channel;
  };
  let channel = await read();
  const current = channel.brandingSettings?.channel ?? {};
  const currentImage = channel.brandingSettings?.image;
  const desired = {
    ...current,
    title: current.title || channel.snippet?.title || "GoldMood Astro",
    description,
    keywords,
    country: current.country || "DE",
    defaultLanguage: "tr",
  };
  const needBranding = current.description !== description || current.keywords !== keywords || current.defaultLanguage !== "tr";
  const needBanner = !currentImage?.bannerExternalUrl;
  const before = { id: channel.id, title: channel.snippet?.title, country: current.country || "", defaultLanguage: current.defaultLanguage || "", description: current.description || "", keywords: current.keywords || "", bannerUrl: currentImage?.bannerExternalUrl || null, videoCount: channel.statistics?.videoCount || "0", localizations: channel.localizations || {} };
  console.log(JSON.stringify({ phase: "before", channel: before, needBranding, needBanner, apply }));
  if (!apply) {
    for (const language of ["en", "de"]) {
      const localized = await youtube.channels.list({ id: [expectedChannelId], part: ["snippet", "localizations"], hl: language });
      const item = localized.data.items?.[0];
      console.log(JSON.stringify({ phase: "localized-read", language, localized: item?.snippet?.localized || null, localizations: item?.localizations || {} }));
    }
  }
  if (apply) {
    let bannerUrl = currentImage?.bannerExternalUrl;
    if (needBanner) {
      if (!bannerPath) throw new Error("GOLDMOOD_YOUTUBE_BANNER dosya yolu gerekli.");
      const bytes = readFileSync(bannerPath);
      const meta = await sharp(bytes).metadata();
      if (bytes.length > 6 * 1024 * 1024 || meta.width !== 2560 || meta.height !== 1440) throw new Error("Banner boyutu veya çözünürlüğü geçersiz.");
      const uploaded = await youtube.channelBanners.insert({ media: { mimeType: "image/png", body: Readable.from(bytes) } });
      if (!uploaded.data.url) throw new Error("YouTube banner yükleme adresi dönmedi.");
      bannerUrl = uploaded.data.url;
      console.log(JSON.stringify({ phase: "banner-uploaded", hasUrl: true }));
    }
    if (needBranding || needBanner) {
      await youtube.channels.update({ part: ["brandingSettings"], requestBody: {
        id: expectedChannelId,
        brandingSettings: { channel: desired, ...(bannerUrl ? { image: { bannerExternalUrl: bannerUrl } } : {}) },
      } });
      console.log(JSON.stringify({ phase: "branding-updated", country: desired.country, defaultLanguage: desired.defaultLanguage }));
    }
    channel = await read();
    const nextLocalizations = Object.fromEntries(Object.entries(channel.localizations || {}).map(([key, value]) => [key, { title: value.title || "", description: value.description || "" }]));
    const normalizedKey = (key: string) => key === "en" ? "en_US" : key === "de" ? "de_DE" : key;
    const needsLocalization = Object.entries(localizations).some(([key, value]) => JSON.stringify(nextLocalizations[normalizedKey(key)]) !== JSON.stringify(value));
    if (needsLocalization) {
      Object.assign(nextLocalizations, localizations);
      await youtube.channels.update({ part: ["localizations"], requestBody: { id: expectedChannelId, localizations: nextLocalizations } });
      console.log(JSON.stringify({ phase: "localizations-updated", languages: Object.keys(localizations) }));
    }
    channel = await read();
    const after = { id: channel.id, title: channel.snippet?.title, country: channel.brandingSettings?.channel?.country || "", defaultLanguage: channel.brandingSettings?.channel?.defaultLanguage || "", description: channel.brandingSettings?.channel?.description || "", keywords: channel.brandingSettings?.channel?.keywords || "", bannerUrl: channel.brandingSettings?.image?.bannerExternalUrl || null, localizations: channel.localizations || {} };
    console.log(JSON.stringify({ phase: "after", channel: after }));
    if (after.id !== expectedChannelId || after.description !== description || after.defaultLanguage !== "tr" || !after.bannerUrl || !Object.hasOwn(after.localizations, "en_US") || !Object.hasOwn(after.localizations, "de_DE")) throw new Error("Son doğrulama başarısız.");
    if (setWatermark) {
      if (!watermarkPath) throw new Error("GOLDMOOD_YOUTUBE_WATERMARK dosya yolu gerekli.");
      const bytes = readFileSync(watermarkPath);
      const meta = await sharp(bytes).metadata();
      if (meta.width !== 150 || meta.height !== 150 || bytes.length > 1024 * 1024) throw new Error("Filigran boyutu veya çözünürlüğü geçersiz.");
      const watermarkResult = await youtube.watermarks.set({
        channelId: expectedChannelId,
        requestBody: { timing: { type: "offsetFromStart", offsetMs: "0" } },
        media: { mimeType: "image/png", body: Readable.from(bytes) },
      });
      console.log(JSON.stringify({ phase: "watermark-set", status: watermarkResult.status, channelId: expectedChannelId }));
    }
  }
} catch (error) {
  exitCode = 1;
  console.error(JSON.stringify({ phase: "error", message: (error as Error).message }));
} finally {
  process.exit(exitCode);
}
