#!/usr/bin/env bash
# =============================================================================
# Sunucu adımı: işçi bilgisayarda derlenmiş çıktıyı devreye alır. deploy/deploy.sh çağırır, elle çalıştırılmaz.
#   ssh <sunucu> 'bash -s -- <commit>' < scripts/vps-deploy.sh
# Beklenen hazır çıktılar: backend/dist-yeni, admin_panel/.next-build, frontend/.next-build ve temiz kurulmuş paketler (.paketler)
# Sunucuda derleme yapılmaz. Sağlık denetimi düşerse önceki kod ve önceki çıktılar geri konur.
# =============================================================================
export LC_ALL=C
set -euo pipefail
ROOT=/var/www/goldmoodastro
SHA="${1:?commit gerekli}"
[[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "HATA: gecersiz commit"; exit 2; }
cd "$ROOT"

# Iki yayin ayni anda ayni dizinleri degistirmesin (2026-08-17: panel build'siz kalip 502 verdi).
exec 9>/var/lock/goldmoodastro-deploy.lock
flock -w 300 9 || { echo "HATA: baska bir yayin suruyor"; exit 1; }

# Next calisirken bu uretilmis dosyalari yeniden yazabiliyor; kanonik halleri repodadir.
for f in admin_panel/next-env.d.ts admin_panel/tsconfig.json frontend/next-env.d.ts frontend/tsconfig.json bun.lock; do
  git ls-files --error-unmatch "$f" >/dev/null 2>&1 && git checkout -q -- "$f" || true
done
# Baska her elle degisiklik yayini durdurur: habersiz silmek kirik yayindan kotudur.
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "HATA: sunucuda commit'lenmemis degisiklik var:"; git status --short --untracked-files=no; exit 1
fi

[ -d .paketler/yeni/node_modules ] && [ -n "$(ls -A backend/dist-yeni)" ] && [ -s admin_panel/.next-build/BUILD_ID ] && [ -s frontend/.next-build/BUILD_ID ] \
  || { echo "HATA: hazir cikti eksik, calisan surum degismedi"; exit 1; }

bash .paketler/tasi.sh dene backend dist-yeni

PREV="$(git rev-parse HEAD)"
echo "Onceki surum: $PREV"
git fetch -q origin main
git merge --ff-only "$SHA"

swapped=()
swap() { # dizin yeni etkin onceki
  rm -rf "${1:?}/$4"
  if [ -d "$1/$3" ]; then mv "$1/$3" "$1/$4"; fi
  mv "$1/$2" "$1/$3"
  swapped+=("$1 $3 $4")
}
reload() { pm2 reload "$1" >/dev/null || pm2 start "$ROOT/$2/ecosystem.config.cjs" --only "$1"; }

# backend /api/health, site /tr, panel koku (307 login yonlendirmesi saglikli sayilir)
health_ok() {
  for _ in $(seq 1 10); do
    if curl -fsS -o /dev/null --max-time 10 http://127.0.0.1:8094/api/health \
      && curl -fsS -o /dev/null --max-time 10 http://127.0.0.1:3095/tr \
      && curl -s -o /dev/null --max-time 10 -w '%{http_code}' http://127.0.0.1:3094 | grep -qE '^(200|30[1278])$'; then return 0; fi
    sleep 3
  done
  return 1
}

rollback() {
  trap - ERR
  echo "HATA: yayin tamamlanamadi, onceki surume donuluyor ($PREV)"
  for s in "${swapped[@]}"; do
    read -r dir live prev <<<"$s"
    if [ -d "$dir/$prev" ]; then rm -rf "${dir:?}/$live"; mv "$dir/$prev" "$dir/$live"; fi
  done
  bash .paketler/tasi.sh geri && bash .paketler/tasi.sh temizle || echo "HATA: önceki paketler geri konamadı"
  # Ortak kaynak (packages/) paketlerle taşınır; Git en son döner ki eski içeriği geri yazsın.
  git reset -q --hard "$PREV"
  reload goldmoodastro-backend backend; reload goldmoodastro-admin admin_panel; reload goldmoodastro-frontend frontend
  exit 1
}
trap rollback ERR

bash .paketler/tasi.sh gec
broken="$(find admin_panel/.next-build frontend/.next-build -xtype l -print -quit)"
[ -z "$broken" ] || { echo "Ciktida kurulu olmayan pakete baglanti var: $broken"; false; }

swap backend dist-yeni dist dist-prev
reload goldmoodastro-backend backend
for pair in "admin_panel goldmoodastro-admin" "frontend goldmoodastro-frontend"; do
  read -r d process <<<"$pair"
  # Acik sekmeler ve onbellekteki eski HTML bir onceki surumun parcalarini ister (2026-08-18).
  if [ -d "$d/.next/static/chunks" ]; then
    mkdir -p "$d/.next-build/static/chunks"
    rsync -a --ignore-existing "$d/.next/static/chunks/" "$d/.next-build/static/chunks/"
  fi
  # Degisim ile yeniden baslatma bitisik olmali: eski surec yeni dizinde olmayan parcalari ister.
  swap "$d" .next-build .next .next-prev
  reload "$process" "$d"
done
health_ok
trap - ERR
pm2 save >/dev/null
# Yalniz canli surum kalir; eskiye o commit yeniden yayinlanarak donulur (K-007).
for s in "${swapped[@]}"; do
  read -r dir _ prev <<<"$s"
  rm -rf -- "${dir:?}/${prev:?}"
done
bash .paketler/tasi.sh temizle
echo "Yayin tamam: $(git rev-parse --short HEAD)"
pm2 list | grep goldmood || true
