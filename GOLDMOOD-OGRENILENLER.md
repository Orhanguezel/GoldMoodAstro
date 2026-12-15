# GoldMoodAstro — Öğrenilenler

Her madde kanıtıyla yazılır. Doğrulanmamış varsayım kural olarak eklenmez.

## 2026-12-15 — Ana dizin kurtarma birleştirmesi (görev: ana dizin kurtarma dalını main ile birleştir)

- **Ana dizin `main` değildi.** `/home/orhan/Documents/Projeler/goldmoodastro`, `codex/mobile-core-2026-10-03`
  dalında (`4946a53`) 279 commitsiz değişiklikle duruyordu. Anlık görüntü `kurtarma/ana-dizin-20261215`
  (`674ac5b`) olarak origin'e alındı. Kanıt: `git worktree list`, `git show --stat 674ac5b`.
- **Snapshot'ı main ile karşılaştırma yöntemi.** Her dosya için üç blob karşılaştırılır: snapshot (`674ac5b`),
  `origin/main` ve snapshot'ın tabanı (`4946a53`) ile ortak ata (`38e5b55`). Snapshot = main ise iş main'dedir;
  main tabanla aynıysa iş yalnız snapshot'tadır; ikisi de farklıysa 3-yollu birleştirme ve elle inceleme gerekir.
  Bu turda 283 dosyanın 216'sı main'de birebir vardı; 46 yalnız snapshot'ta, 21 iki tarafta farklıydı.
  `4946a53` ile main'deki `1f5d64b` aynı yamadır (`git range-diff` "=").
- **Shopier entegrasyonu main'de yok, yalnız `kurtarma/ana-dizin-20261215` dalında.** 2026-10-14 tarihli
  TR IP → Shopier / diğer → Stripe yönlendirmesi (backend `modules/shopier`, `orders/payment-routing.ts`,
  `orders/shopier-*.ts`, `242_shopier_checkouts.sql`, web/mobil bekleyen ödeme ekranları) hiç commitlenmemişti;
  `SHOPIER_ENABLED=0` varsayılanı ve canlı hesap doğrulaması yapılmadan bırakılmıştı. CLAUDE.md'deki
  "Stripe + PayPal" kuralıyla çeliştiği için bu birleştirmeye alınmadı. Karar: ödeme sorumlusu/Orhan.
  Kaynak: `reports/shopier-tr-stripe-yurtdisi-denetimi-2026-10-14.md` (kurtarma dalında).
- **Kardeş repoya göreli import yapılmaz.** Snapshot'taki `scripts/prepare-august-2026-week1-extra-drafts.ts`
  `../../tanitio/backend/...` yolundan import ediyordu; bu repo tek başına derlenemez hâle gelir. Alınmadı.
