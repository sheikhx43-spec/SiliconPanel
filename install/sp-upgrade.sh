#!/usr/bin/env bash
# install/sp-upgrade.sh
# SiliconPanel
# Created by MD MAINUL HASAN on 17/12/2026.
# Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.
#
# Atomic Upgrade & Rollback Manager for Silicon Panel (v1.0)
# Powered by Silicon Empire (https://siliconempire.co.uk/) · Zero data collection.
#
# Creates a timestamped backup snapshot of /opt/siliconpanel,
# /usr/local/siliconpanel/{bin,func,install}, SQLite state, and version.json
# before applying an update. Automatically rolls back if build, sudoers
# validation, service restart, or sp-health-check fails.
# ==============================================================================
set -euo pipefail
umask 027

SP_APP_DIR="/opt/siliconpanel"
SP_ROOT="/usr/local/siliconpanel"
SP_ETC="/etc/siliconpanel"
SP_RELEASES_DIR="/var/backups/siliconpanel/releases"
SP_USER="siliconpanel"
SP_DEFAULT_REPO="https://github.com/sheikhx43-spec/SiliconPanel.git"

SOURCE_LOCATION="$SP_DEFAULT_REPO"
GIT_BRANCH="main"
DO_ROLLBACK="no"
ROLLBACK_TARGET=""
LIST_BACKUPS="no"
DRY_RUN="no"
ACTIVE_SNAPSHOT=""
UPGRADE_IN_PROGRESS="no"

log()  { printf '[sp-upgrade] %s\n' "$*"; }
warn() { printf '[sp-upgrade][WARN] %s\n' "$*" >&2; }
die()  { printf '[sp-upgrade][ERROR] %s\n' "$*" >&2; exit 1; }

usage() {
	cat <<'EOF'
Silicon Panel Upgrade & Atomic Rollback Tool

Usage:
  sudo sp-upgrade [OPTIONS]

Options:
  --source <local_dir|git_url>   Upgrade source (default: official SiliconPanel Git repo)
  --branch <branch|tag>          Git branch or release tag (default: main)
  --rollback [release_id]        Roll back to latest (or named) release snapshot
  --list-backups                 List available release snapshots
  --dry-run                      Preview upgrade or rollback steps without modifying host
  -h, --help                     Show this help message
EOF
}

parse_args() {
	while [[ $# -gt 0 ]]; do
		case "$1" in
			--source)       SOURCE_LOCATION="${2:-}"; shift 2 ;;
			--branch)       GIT_BRANCH="${2:-}"; shift 2 ;;
			--rollback)
				DO_ROLLBACK="yes"
				if [[ $# -gt 1 && "${2:-}" != --* ]]; then
					ROLLBACK_TARGET="$2"
					shift 2
				else
					shift
				fi
				;;
			--list-backups) LIST_BACKUPS="yes"; shift ;;
			--dry-run)      DRY_RUN="yes"; shift ;;
			-h|--help)      usage; exit 0 ;;
			*)              die "Unknown option: $1" ;;
		esac
	done
}

restore_snapshot() {
	local snap_dir="$1"
	[[ -d "$snap_dir" ]] || die "Snapshot directory not found: $snap_dir"
	log "Restoring Silicon Panel from snapshot $(basename "$snap_dir")..."

	systemctl stop siliconpanel.service 2>/dev/null || true

	if [[ -d "${snap_dir}/app" ]]; then
		rsync -a --delete --exclude='data' "${snap_dir}/app/" "${SP_APP_DIR}/"
	fi
	if [[ -f "${snap_dir}/silicon-panel.sqlite" ]]; then
		mkdir -p "${SP_APP_DIR}/data"
		cp -a "${snap_dir}/silicon-panel.sqlite" "${SP_APP_DIR}/data/silicon-panel.sqlite"
	fi
	if [[ -d "${snap_dir}/scripts/bin" ]]; then
		rsync -a --delete "${snap_dir}/scripts/bin/" "${SP_ROOT}/bin/"
		rsync -a --delete "${snap_dir}/scripts/func/" "${SP_ROOT}/func/"
		rsync -a --delete "${snap_dir}/scripts/install/" "${SP_ROOT}/install/"
	fi
	if [[ -f "${snap_dir}/version.json" ]]; then
		cp -a "${snap_dir}/version.json" "${SP_ETC}/version.json"
	fi
	if [[ -f "${snap_dir}/siliconpanel.sudoers" ]]; then
		visudo -cf "${snap_dir}/siliconpanel.sudoers" >/dev/null 2>&1 && \
			install -m 0440 -o root -g root "${snap_dir}/siliconpanel.sudoers" /etc/sudoers.d/siliconpanel
	fi

	chown -R "${SP_USER}:${SP_USER}" "$SP_APP_DIR"
	systemctl daemon-reload
	systemctl start siliconpanel.service
	log "Rollback to $(basename "$snap_dir") complete."
}

on_upgrade_error() {
	local exit_code=$?
	if [[ "$UPGRADE_IN_PROGRESS" == "yes" && -n "$ACTIVE_SNAPSHOT" && -d "$ACTIVE_SNAPSHOT" ]]; then
		warn "Upgrade failed (exit ${exit_code}) — triggering automatic atomic rollback!"
		UPGRADE_IN_PROGRESS="no"
		restore_snapshot "$ACTIVE_SNAPSHOT" || warn "Rollback encountered errors; inspect manually."
	fi
	exit "$exit_code"
}

create_snapshot() {
	local stamp snap_dir
	stamp="$(date -u +%Y%m%dT%H%M%SZ)"
	snap_dir="${SP_RELEASES_DIR}/${stamp}"
	mkdir -p "${snap_dir}/app" "${snap_dir}/scripts"

	log "Creating pre-upgrade snapshot at ${snap_dir}..."
	rsync -a --exclude='data' "${SP_APP_DIR}/" "${snap_dir}/app/"
	if [[ -f "${SP_APP_DIR}/data/silicon-panel.sqlite" ]]; then
		if command -v sqlite3 >/dev/null 2>&1; then
			sqlite3 "${SP_APP_DIR}/data/silicon-panel.sqlite" ".backup '${snap_dir}/silicon-panel.sqlite'"
		else
			cp -a "${SP_APP_DIR}/data/silicon-panel.sqlite" "${snap_dir}/silicon-panel.sqlite"
		fi
	fi
	rsync -a "${SP_ROOT}/bin" "${SP_ROOT}/func" "${SP_ROOT}/install" "${snap_dir}/scripts/"
	[[ -f "${SP_ETC}/version.json" ]] && cp -a "${SP_ETC}/version.json" "${snap_dir}/version.json"
	[[ -f /etc/sudoers.d/siliconpanel ]] && cp -a /etc/sudoers.d/siliconpanel "${snap_dir}/siliconpanel.sudoers"

	ACTIVE_SNAPSHOT="$snap_dir"
	log "Snapshot ready: ${stamp}"
}

prune_old_snapshots() {
	# Retain latest 5 release snapshots to keep low-RAM/low-disk VPS storage lean
	if [[ -d "$SP_RELEASES_DIR" ]]; then
		local count=0
		while IFS= read -r dir; do
			count=$(( count + 1 ))
			if (( count > 5 )); then
				rm -rf "$dir"
			fi
		done < <(find "$SP_RELEASES_DIR" -mindepth 1 -maxdepth 1 -type d | sort -r)
	fi
}

main() {
	parse_args "$@"

	if [[ "$LIST_BACKUPS" == "yes" ]]; then
		if [[ ! -d "$SP_RELEASES_DIR" ]]; then
			log "No release snapshots found in ${SP_RELEASES_DIR}."
			exit 0
		fi
		find "$SP_RELEASES_DIR" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | sort -r
		exit 0
	fi

	if [[ "$DRY_RUN" == "yes" ]]; then
		if [[ "$DO_ROLLBACK" == "yes" ]]; then
			log "[DRY-RUN] Would roll back Silicon Panel to: ${ROLLBACK_TARGET:-latest snapshot in ${SP_RELEASES_DIR}}"
		else
			log "[DRY-RUN] Would snapshot ${SP_APP_DIR} + SQLite DB, pull ${SOURCE_LOCATION} (${GIT_BRANCH}), rebuild, validate sudoers, restart siliconpanel.service, and verify via sp-health-check."
		fi
		exit 0
	fi

	if [[ "$(id -u)" -ne 0 ]]; then
		die "sp-upgrade must be run as root."
	fi

	if [[ "$DO_ROLLBACK" == "yes" ]]; then
		local target="$ROLLBACK_TARGET"
		if [[ -z "$target" ]]; then
			target="$(find "$SP_RELEASES_DIR" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' 2>/dev/null | sort -r | head -n1)"
		fi
		[[ -n "$target" ]] || die "No release snapshot available to roll back."
		restore_snapshot "${SP_RELEASES_DIR}/${target}"
		bash "${SP_ROOT}/install/sp-health-check.sh" --quick || warn "Post-rollback health check reported warnings."
		exit 0
	fi

	[[ -d "$SP_APP_DIR" ]] || die "Silicon Panel is not installed at ${SP_APP_DIR}. Run sp-install.sh first."

	trap on_upgrade_error ERR
	create_snapshot
	UPGRADE_IN_PROGRESS="yes"

	local stage_dir
	stage_dir="$(mktemp -d)"
	if [[ -d "$SOURCE_LOCATION" ]]; then
		rsync -a --exclude='.git' --exclude='node_modules' --exclude='data' "${SOURCE_LOCATION}/" "${stage_dir}/"
	else
		git clone --depth 1 --branch "$GIT_BRANCH" "$SOURCE_LOCATION" "$stage_dir"
	fi

	# Validate new sudoers policy BEFORE modifying the live system
	if [[ -f "${stage_dir}/install/common/security/siliconpanel.sudoers" ]]; then
		visudo -cf "${stage_dir}/install/common/security/siliconpanel.sudoers" >/dev/null
	fi

	log "Applying staged release to ${SP_APP_DIR}..."
	rsync -a --delete --exclude='data' "${stage_dir}/" "${SP_APP_DIR}/"
	rm -rf "$stage_dir"

	(
		cd "$SP_APP_DIR"
		npm ci --no-audit --no-fund
		npm run build
		npm prune --omit=dev --no-audit --no-fund
	)
	chown -R "${SP_USER}:${SP_USER}" "$SP_APP_DIR"

	log "Updating ${SP_ROOT}/{bin,func,install} and sp-* symlinks..."
	rsync -a --delete "${SP_APP_DIR}/bin/" "${SP_ROOT}/bin/"
	rsync -a --delete "${SP_APP_DIR}/func/" "${SP_ROOT}/func/"
	rsync -a --delete "${SP_APP_DIR}/install/" "${SP_ROOT}/install/"
	chmod 0755 "${SP_ROOT}/bin/"* "${SP_ROOT}/install/"*.sh 2>/dev/null || true

	for script in "${SP_ROOT}/bin/"v-*; do
		[[ -f "$script" ]] || continue
		local base sp_name
		base="$(basename "$script")"
		sp_name="sp-${base#v-}"
		ln -sf "$base" "${SP_ROOT}/bin/${sp_name}"
	done

	install -m 0440 -o root -g root "${SP_ROOT}/install/common/security/siliconpanel.sudoers" /etc/sudoers.d/siliconpanel
	cp "${SP_ROOT}/install/common/systemd/siliconpanel.service" /etc/systemd/system/siliconpanel.service

	systemctl daemon-reload
	systemctl restart siliconpanel.service
	sleep 2

	log "Verifying upgraded Silicon Panel instance..."
	bash "${SP_ROOT}/install/sp-health-check.sh" --quick

	UPGRADE_IN_PROGRESS="no"
	prune_old_snapshots
	log "Upgrade completed and verified cleanly. Snapshot retained at ${ACTIVE_SNAPSHOT}."
}

main "$@"
