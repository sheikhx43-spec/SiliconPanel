#!/usr/bin/env bash
# scripts/pack-release.sh
# SiliconPanel
# Created by MD MAINUL HASAN on 24/12/2026.
# Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.
#
# Builds clean, source-only, GitHub-ready release archives (.tar.gz + .zip)
# with SHA256 checksums and file manifest, strictly excluding dependencies,
# runtime databases, caches, logs, secrets, and build artifacts.
#
# Powered by Silicon Empire: https://siliconempire.co.uk/
# Privacy Policy:            https://siliconempire.co.uk/privacy%20policy/
# Support:                   https://siliconempire.co.uk/support/
# Commitment:                Zero data collection / zero telemetry.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="$(node -p "require('${ROOT_DIR}/package.json').version")"
OUT_DIR="${ROOT_DIR}/release"
STAGE_NAME="silicon-panel-v${VERSION}"
STAGE_DIR="$(mktemp -d)"
trap 'rm -rf "${STAGE_DIR}"' EXIT

mkdir -p "${OUT_DIR}"
mkdir -p "${STAGE_DIR}/${STAGE_NAME}"

# Copy strictly source-only files (zero node_modules, zero runtime DBs, zero secrets/certs, zero caches)
tar -C "${ROOT_DIR}" \
  --exclude='.git' \
  --exclude='.ai*' \
  --exclude='.playwright-cli' \
  --exclude='node_modules' \
  --exclude='data' \
  --exclude='release' \
  --exclude='dist' \
  --exclude='build' \
  --exclude='out' \
  --exclude='coverage' \
  --exclude='Screenshot_*.png' \
  --exclude='Silicon_panel_dashboard_*.png' \
  --exclude='debug-*.png' \
  --exclude='docs/.vitepress/dist' \
  --exclude='docs/.vitepress/cache' \
  --exclude='.env' \
  --exclude='.env.local' \
  --exclude='.env.production' \
  --exclude='panel.env' \
  --exclude='*.pem' \
  --exclude='*.key' \
  --exclude='*.crt' \
  --exclude='*.p12' \
  --exclude='*.db' \
  --exclude='*.db-wal' \
  --exclude='*.db-shm' \
  --exclude='*.sqlite' \
  --exclude='*.sqlite3' \
  --exclude='*.spb.gz' \
  --exclude='*.log' \
  --exclude='*.tar.gz' \
  --exclude='*.zip' \
  -cf - . | tar -C "${STAGE_DIR}/${STAGE_NAME}" -xf -

TAR_FILE="${OUT_DIR}/${STAGE_NAME}-source.tar.gz"
ZIP_FILE="${OUT_DIR}/${STAGE_NAME}-source.zip"
MANIFEST_FILE="${OUT_DIR}/${STAGE_NAME}-manifest.txt"
SUMS_FILE="${OUT_DIR}/SHA256SUMS.txt"

rm -f "${TAR_FILE}" "${ZIP_FILE}" "${MANIFEST_FILE}" "${SUMS_FILE}"

# Create deterministic gzipped tarball
tar -C "${STAGE_DIR}" -czf "${TAR_FILE}" "${STAGE_NAME}"

# Create zip archive using zip if available, otherwise python3 zipfile
if command -v zip >/dev/null 2>&1; then
  (cd "${STAGE_DIR}" && zip -qr "${ZIP_FILE}" "${STAGE_NAME}")
elif command -v python3 >/dev/null 2>&1; then
  python3 - "${STAGE_DIR}" "${STAGE_NAME}" "${ZIP_FILE}" <<'PY'
import os, sys, zipfile
stage_dir, stage_name, zip_path = sys.argv[1], sys.argv[2], sys.argv[3]
base = os.path.join(stage_dir, stage_name)
with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
    for root, dirs, files in os.walk(base):
        dirs.sort()
        files.sort()
        for f in files:
            full = os.path.join(root, f)
            rel = os.path.relpath(full, stage_dir)
            zf.write(full, rel)
PY
else
  echo "Warning: neither zip nor python3 available; skipping .zip archive" >&2
fi

# Generate sorted file manifest with sizes
(
  cd "${STAGE_DIR}/${STAGE_NAME}"
  find . -type f | sed 's|^\./||' | sort | while IFS= read -r rel; do
    size="$(stat -c%s "${rel}" 2>/dev/null || wc -c < "${rel}")"
    printf '%10s  %s\n' "${size}" "${rel}"
  done
) > "${MANIFEST_FILE}"

# Generate SHA256 checksums
(
  cd "${OUT_DIR}"
  sha256sum "$(basename "${TAR_FILE}")" $([ -f "${ZIP_FILE}" ] && basename "${ZIP_FILE}") "$(basename "${MANIFEST_FILE}")" > "${SUMS_FILE}"
)

FILE_COUNT="$(wc -l < "${MANIFEST_FILE}" | tr -d ' ')"
LARGEST_LINE="$(awk 'NR==1 || ($1+0) > max { max = $1+0; line = $0 } END { print line }' "${MANIFEST_FILE}")"

echo "Silicon Panel v${VERSION} release bundle packaged cleanly:"
echo "  Tarball:  ${TAR_FILE} ($(du -h "${TAR_FILE}" | cut -f1))"
if [ -f "${ZIP_FILE}" ]; then
  echo "  Zip:      ${ZIP_FILE} ($(du -h "${ZIP_FILE}" | cut -f1))"
fi
echo "  Manifest: ${MANIFEST_FILE} (${FILE_COUNT} source files)"
echo "  Largest:  ${LARGEST_LINE}"
echo "  SHA256:"
cat "${SUMS_FILE}"
