#!/usr/bin/env bash
set -euo pipefail

SKIP_CHECKS=false
COMMIT_MSG=""

for arg in "$@"; do
  case "$arg" in
    --skip-checks)
      SKIP_CHECKS=true
      ;;
    *)
      if [[ -z "$COMMIT_MSG" ]]; then
        COMMIT_MSG="$arg"
      fi
      ;;
  esac
done

if ! command -v git >/dev/null 2>&1; then
  echo "Error: git belum terpasang di perangkat ini."
  exit 1
fi

if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "Error: Folder ini belum terhubung ke repositori Git."
  echo "Jalankan 'git init', tambahkan remote origin GitHub Anda, lalu ulangi perintah ini."
  exit 1
fi

BRANCH="$(git branch --show-current)"
if [[ -z "$BRANCH" ]]; then
  BRANCH="main"
fi

if ! git remote get-url origin >/dev/null 2>&1; then
  echo "Error: Remote 'origin' GitHub belum diatur."
  echo "Contoh: git remote add origin https://github.com/USERNAME/REPO.git"
  exit 1
fi

if [[ -z "$(git status --porcelain)" ]]; then
  echo "Tidak ada perubahan file baru untuk di-push ke GitHub."
  exit 0
fi

if [[ "$SKIP_CHECKS" == false ]]; then
  echo "[1/4] Memeriksa tipe TypeScript..."
  npm run lint

  echo "[2/4] Memeriksa aturan keamanan Firestore..."
  npm run lint:rules

  echo "[3/4] Menjalankan build produksi..."
  npm run build
else
  echo "Melewati pengecekan lint dan build (--skip-checks aktif)."
fi

git add -A

# Guard against accidentally staging real .env files
STAGED_SECRETS="$(git diff --cached --name-only | grep -E '(^|/)\.env($|\.)' | grep -vE '(^|/)\.env\.example$' || true)"
if [[ -n "$STAGED_SECRETS" ]]; then
  echo "Error: Terdeteksi file rahasia .env yang ikut ter-stage:"
  echo "$STAGED_SECRETS"
  echo "Proses dibatalkan demi keamanan. Pastikan file tersebut ada di .gitignore."
  git reset --quiet
  exit 1
fi

if [[ -z "$COMMIT_MSG" ]]; then
  COMMIT_MSG="chore: auto-sync $(date '+%Y-%m-%d %H:%M:%S')"
fi

echo "[4/4] Commit & push ke GitHub (branch: $BRANCH)..."
git commit -m "$COMMIT_MSG"
git push -u origin "$BRANCH"

echo "Selesai! Perubahan berhasil di-push ke GitHub."
