#!/usr/bin/env bash
# GoldMoodAstro yayını. Derleme seçili işçi bilgisayarlarda yapılır (lola-site-derle), sunucu yalnız hazır çıktıyı devreye alır.
#   ./deploy/deploy.sh                 derler ve yayınlar (sunucunun yayın kilidi gerekir)
#   ./deploy/deploy.sh --yalniz-derle  derler, sunucuya hiçbir şey göndermez
# Şema ve içerik seed'i yayının parçası değildir, tam seed panelde girilen veriyi ezer.
export LC_ALL=C.UTF-8
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REMOTE=/var/www/goldmoodastro
case "${1:-}" in
  "") ;;
  --yalniz-derle) export YALNIZ_DERLE=1 ;;
  *) echo "Bilinmeyen seçenek: $1" >&2; exit 2 ;;
esac
CRED="$ROOT/.secrets/credentials.env"
[[ -f "$CRED" ]] || { echo "$CRED bulunamadı" >&2; exit 1; }
# shellcheck disable=SC1090
source "$CRED"
TARGET="${VPS_USER:?}@${VPS_HOST:?}"
cd "$ROOT"

# Yalnız temiz ve GitHub ile aynı origin/main yayınlanır (K-004).
git fetch -q origin main
SHA="$(git rev-parse HEAD)"
[[ "$SHA" == "$(git rev-parse origin/main)" && -z "$(git status --porcelain --untracked-files=no)" ]] ||
  { echo "Yalnız temiz ve GitHub ile aynı main yayınlanır" >&2; exit 1; }
[[ "${YALNIZ_DERLE:-0}" == 1 ]] || "$ROOT/../calisma-plani/yayin-kapisi" "${LOLA_ARAC:?LOLA_ARAC gerekli}" "$TARGET" >/dev/null

build() { lola-site-derle "$TARGET" "$REMOTE" "$SHA" "$@"; }
# Adı ".." içeren parçayı Next 404 verir, derleme sonrası düzeltilir (scripts/fix-dotdot-chunks.sh).
next='bun run build && bash ../scripts/fix-dotdot-chunks.sh . .next'
jobs=()
build backend/dist dist-yeni -- 'bun run build' & jobs+=($!)
# Paneldeki yerel adres yalnız tarayıcı testinin ayarıdır, derleme okumaz.
build admin_panel/.next .next-build --kapali 3094 -- "$next" & jobs+=($!)
build frontend/.next .next-build -- "$next" & jobs+=($!)
failed=0; for j in "${jobs[@]}"; do wait "$j" || failed=1; done
[[ "$failed" == 0 ]] || { echo "Derleme başarısız, çalışan sürüm değişmedi" >&2; exit 1; }
[[ "${YALNIZ_DERLE:-0}" != 1 ]] || { echo "Yalnız derlendi, sunucu değişmedi"; exit 0; }
lola-paketler "$TARGET" "$REMOTE" "$SHA"
ssh -o BatchMode=yes -o ServerAliveInterval=30 "$TARGET" "bash -s -- '$SHA'" < "$ROOT/scripts/vps-deploy.sh"
