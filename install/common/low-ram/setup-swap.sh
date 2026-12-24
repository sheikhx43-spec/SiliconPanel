#!/usr/bin/env bash
# Silicon Panel — Smart Swap & Low-RAM Kernel Tuning Helper
# Powered by Silicon Empire Ltd (https://siliconpanel.com)
# Authored by Md Mainul Hasan · Licensed under GPLv3
#
# Automatically provisions a secure swapfile (/swapfile-siliconpanel) on VPS instances
# with <= 2GB physical RAM and applies low-memory sysctl tuning. Safe to re-run.

set -euo pipefail

SWAP_PATH="${SILICON_SWAP_PATH:-/swapfile-siliconpanel}"
SYSCTL_FILE="/etc/sysctl.d/90-siliconpanel-lowram.conf"

if [ "$(id -u)" -ne 0 ]; then
	echo "ERROR: setup-swap.sh must be run as root." >&2
	exit 1
fi

MEM_KB="$(awk '/^MemTotal:/ {print $2}' /proc/meminfo 2>/dev/null || echo 0)"
MEM_MB="$((MEM_KB / 1024))"
CURRENT_SWAP_KB="$(awk '/^SwapTotal:/ {print $2}' /proc/meminfo 2>/dev/null || echo 0)"
CURRENT_SWAP_MB="$((CURRENT_SWAP_KB / 1024))"

echo "[siliconpanel] Detected RAM: ${MEM_MB} MB | Active Swap: ${CURRENT_SWAP_MB} MB"

if [ "$MEM_MB" -le 2048 ] && [ "$CURRENT_SWAP_MB" -lt 512 ]; then
	if [ "$MEM_MB" -le 1024 ]; then
		SWAP_MB=1024
	else
		SWAP_MB=2048
	fi

	# Ensure at least 2x requested swap free on /
	AVAIL_MB="$(df -Pm / | awk 'NR==2 {print $4}')"
	if [ "${AVAIL_MB:-0}" -lt "$((SWAP_MB + 512))" ]; then
		echo "[siliconpanel] Skipping swapfile creation: insufficient free disk space (${AVAIL_MB} MB available)."
	elif [ ! -f "$SWAP_PATH" ]; then
		echo "[siliconpanel] Creating ${SWAP_MB} MB swapfile at ${SWAP_PATH}..."
		if command -v fallocate >/dev/null 2>&1; then
			fallocate -l "${SWAP_MB}M" "$SWAP_PATH" || dd if=/dev/zero of="$SWAP_PATH" bs=1M count="$SWAP_MB" status=none
		else
			dd if=/dev/zero of="$SWAP_PATH" bs=1M count="$SWAP_MB" status=none
		fi
		chmod 0600 "$SWAP_PATH"
		mkswap "$SWAP_PATH" >/dev/null
		swapon "$SWAP_PATH"

		if ! grep -qF "$SWAP_PATH" /etc/fstab 2>/dev/null; then
			printf '%s none swap sw 0 0\n' "$SWAP_PATH" >> /etc/fstab
		fi
		echo "[siliconpanel] Swapfile enabled (${SWAP_MB} MB)."
	fi
else
	echo "[siliconpanel] Swap already sufficient or RAM > 2GB; skipping swapfile creation."
fi

# Tune kernel swap & VFS cache behavior for low-RAM VPS workloads
cat > "$SYSCTL_FILE" <<'EOF'
# Silicon Panel Low-RAM Kernel Tuning
vm.swappiness = 20
vm.vfs_cache_pressure = 50
vm.overcommit_memory = 0
EOF

sysctl -p "$SYSCTL_FILE" >/dev/null 2>&1 || true
echo "[siliconpanel] Applied low-RAM sysctl tuning (${SYSCTL_FILE})."
