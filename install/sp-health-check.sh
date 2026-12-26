#!/usr/bin/env bash
# install/sp-health-check.sh
# SiliconPanel
# Created by MD MAINUL HASAN on 17/12/2026.
# Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.
#
# Automated Production VM Verification Suite for Silicon Panel (v1.0)
# Powered by Silicon Empire (https://siliconempire.co.uk/) · Zero data collection.
#
# End-to-end verification for Ubuntu 22.04/24.04 LTS & Debian 11/12 deployments:
#   1. Supported OS & 64-bit architecture
#   2. Smart swap & swappiness on <= 2GB RAM VPS
#   3. Live RAM / RSS resource budget audit (512MB–1GB target)
#   4. Systemd services & OOMScoreAdjust survival drop-ins
#   5. Non-root daemon isolation, 0600 panel.env secret strength, visudo check
#   6. Host CLI bridge (/usr/local/siliconpanel/bin/sp-*) executability
#   7. Live HTTP/TLS probes (/api/health, /api/auth/status)
# ==============================================================================
set -euo pipefail

SP_ROOT="/usr/local/siliconpanel"
SP_ETC="/etc/siliconpanel"
PANEL_PORT="8443"
LOCAL_PORT="3000"
QUICK_MODE="no"
JSON_MODE="no"

PASS_COUNT=0
WARN_COUNT=0
FAIL_COUNT=0
RESULTS_JSON=()

usage() {
	cat <<'EOF'
Silicon Panel Automated VM Health & Security Verification Suite

Usage:
  sudo sp-health-check [OPTIONS]

Options:
  --quick            Run essential post-install checks (skip optional proxy check if nginx off)
  --port <port>      HTTPS reverse proxy port to probe (default: 8443)
  --local-port <p>   Local Node.js backend port (default: 3000)
  --json             Output machine-readable JSON report
  -h, --help         Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
	case "$1" in
		--quick)      QUICK_MODE="yes"; shift ;;
		--port)       PANEL_PORT="${2:-8443}"; shift 2 ;;
		--local-port) LOCAL_PORT="${2:-3000}"; shift 2 ;;
		--json)       JSON_MODE="yes"; shift ;;
		-h|--help)    usage; exit 0 ;;
		*)            printf 'Unknown option: %s\n' "$1" >&2; exit 2 ;;
	esac
done

json_escape() {
	printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g'
}

record() {
	local status="$1" name="$2" detail="$3"
	case "$status" in
		PASS) PASS_COUNT=$(( PASS_COUNT + 1 )) ;;
		WARN) WARN_COUNT=$(( WARN_COUNT + 1 )) ;;
		FAIL) FAIL_COUNT=$(( FAIL_COUNT + 1 )) ;;
	esac
	RESULTS_JSON+=("{\"status\":\"${status}\",\"check\":\"$(json_escape "$name")\",\"detail\":\"$(json_escape "$detail")\"}")
	if [[ "$JSON_MODE" == "no" ]]; then
		printf '[%-4s] %-32s %s\n' "$status" "$name" "$detail"
	fi
}

check_os_and_arch() {
	local arch os_id="unknown" os_ver="unknown"
	arch="$(uname -m)"
	if [[ -r /etc/os-release ]]; then
		# shellcheck source=/dev/null
		source /etc/os-release
		os_id="${ID:-unknown}"
		os_ver="${VERSION_ID:-unknown}"
	fi
	case "${os_id}:${os_ver}:${arch}" in
		ubuntu:22.04:x86_64|ubuntu:24.04:x86_64|debian:11:x86_64|debian:12:x86_64|\
		ubuntu:22.04:aarch64|ubuntu:24.04:aarch64|debian:11:aarch64|debian:12:aarch64)
			record PASS "OS & Architecture" "${os_id} ${os_ver} (${arch})" ;;
		*)
			record WARN "OS & Architecture" "Non-standard host: ${os_id} ${os_ver} (${arch})" ;;
	esac
}

check_ram_and_swap() {
	local mem_mb swap_mb avail_mb swappiness
	mem_mb="$(awk '/MemTotal:/ {printf "%d", $2/1024}' /proc/meminfo 2>/dev/null || echo 0)"
	avail_mb="$(awk '/MemAvailable:/ {printf "%d", $2/1024}' /proc/meminfo 2>/dev/null || echo 0)"
	swap_mb="$(awk '/SwapTotal:/ {printf "%d", $2/1024}' /proc/meminfo 2>/dev/null || echo 0)"
	swappiness="$(cat /proc/sys/vm/swappiness 2>/dev/null || echo 'n/a')"

	if (( mem_mb <= 2048 )); then
		if (( swap_mb >= 512 )); then
			record PASS "Smart Swap (<=2GB VPS)" "${swap_mb}MB swap active (swappiness=${swappiness})"
		else
			record WARN "Smart Swap (<=2GB VPS)" "Only ${swap_mb}MB swap on ${mem_mb}MB RAM host; run setup-swap.sh"
		fi
	else
		record PASS "Host Memory" "${mem_mb}MB total, ${avail_mb}MB available, ${swap_mb}MB swap"
	fi

	# Measure live RSS of core Silicon Panel stack processes
	local rss_kb=0 proc_rss
	for proc in node nginx mariadbd mysqld php-fpm; do
		proc_rss="$(ps -eo comm=,rss= 2>/dev/null | awk -v p="$proc" '$1 ~ p {sum += $2} END {print sum+0}')"
		rss_kb=$(( rss_kb + proc_rss ))
	done
	local rss_mb=$(( rss_kb / 1024 ))
	if (( rss_mb <= 450 )); then
		record PASS "Stack RSS Budget" "${rss_mb}MB total RSS across panel/nginx/mariadb/php-fpm (target <=450MB)"
	else
		record WARN "Stack RSS Budget" "${rss_mb}MB total RSS exceeds 450MB low-RAM target"
	fi
}

check_security_and_privileges() {
	# 1. panel.env permissions & SILICON_SESSION_SECRET length
	local env_file="${SP_ETC}/panel.env"
	if [[ -f "$env_file" ]]; then
		local perms secret_len
		perms="$(stat -c '%a' "$env_file" 2>/dev/null || echo '000')"
		secret_len="$(awk -F= '/^SILICON_SESSION_SECRET=/{print length($2)}' "$env_file" 2>/dev/null || echo 0)"
		if [[ "$perms" == "600" || "$perms" == "400" ]] && (( secret_len >= 32 )); then
			record PASS "Session Secret & Env Mode" "panel.env mode ${perms}, secret length ${secret_len} chars"
		else
			record FAIL "Session Secret & Env Mode" "panel.env mode=${perms}, secret_len=${secret_len} (need 600 & >=32)"
		fi
	else
		record FAIL "Session Secret & Env Mode" "${env_file} is missing"
	fi

	# 2. Least-privilege sudoers validation
	if [[ -f /etc/sudoers.d/siliconpanel ]]; then
		if visudo -cf /etc/sudoers.d/siliconpanel >/dev/null 2>&1; then
			record PASS "Sudoers Policy" "/etc/sudoers.d/siliconpanel passed visudo -cf"
		else
			record FAIL "Sudoers Policy" "/etc/sudoers.d/siliconpanel failed visudo -cf"
		fi
	else
		record FAIL "Sudoers Policy" "/etc/sudoers.d/siliconpanel not found"
	fi

	# 3. Non-root daemon verification
	if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet siliconpanel.service; then
		local pid run_user
		pid="$(systemctl show -p MainPID --value siliconpanel.service 2>/dev/null || echo 0)"
		run_user="$(ps -o user= -p "$pid" 2>/dev/null | tr -d ' ' || echo 'unknown')"
		if [[ "$run_user" == "siliconpanel" ]]; then
			record PASS "Daemon Isolation" "siliconpanel.service active as non-root user '${run_user}' (PID ${pid})"
		else
			record FAIL "Daemon Isolation" "siliconpanel.service running as '${run_user}' (expected 'siliconpanel')"
		fi
	else
		record FAIL "Daemon Isolation" "siliconpanel.service is not active"
	fi
}

check_cli_bridge_and_oom() {
	local missing=0
	for cmd in sp-add-web-domain sp-add-database sp-add-dns-record sp-add-mail-account sp-add-firewall-rule sp-restart-service sp-update-sys; do
		if [[ ! -x "${SP_ROOT}/bin/${cmd}" ]]; then
			missing=$(( missing + 1 ))
		fi
	done
	if (( missing == 0 )); then
		record PASS "Host CLI Bridge" "Core sp-* wrappers executable in ${SP_ROOT}/bin"
	else
		record FAIL "Host CLI Bridge" "${missing} core sp-* wrappers missing or non-executable in ${SP_ROOT}/bin"
	fi

	if command -v systemctl >/dev/null 2>&1; then
		local oom_score
		oom_score="$(systemctl show -p OOMScoreAdjust --value siliconpanel.service 2>/dev/null || echo '0')"
		if [[ "$oom_score" == "-500" ]]; then
			record PASS "Systemd OOM Protection" "siliconpanel.service OOMScoreAdjust=${oom_score}"
		else
			record WARN "Systemd OOM Protection" "siliconpanel.service OOMScoreAdjust=${oom_score} (expected -500)"
		fi
	fi
}

check_http_endpoints() {
	if ! command -v curl >/dev/null 2>&1; then
		record WARN "HTTP Health Probe" "curl not installed"
		return
	fi

	local health_body auth_code
	health_body="$(curl -fsS --max-time 5 "http://127.0.0.1:${LOCAL_PORT}/api/health" 2>/dev/null || echo '')"
	if printf '%s' "$health_body" | grep -q '"ok":true'; then
		record PASS "Local API /api/health" "http://127.0.0.1:${LOCAL_PORT}/api/health responded ok:true"
	else
		record FAIL "Local API /api/health" "Backend on 127.0.0.1:${LOCAL_PORT} did not return ok:true"
	fi

	auth_code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "http://127.0.0.1:${LOCAL_PORT}/api/auth/status" 2>/dev/null || echo '000')"
	if [[ "$auth_code" == "200" ]]; then
		record PASS "Local API /api/auth/status" "HTTP 200"
	else
		record FAIL "Local API /api/auth/status" "Unexpected HTTP ${auth_code}"
	fi

	if [[ "$QUICK_MODE" == "no" ]] || systemctl is-active --quiet nginx 2>/dev/null; then
		local tls_code
		tls_code="$(curl -sk -o /dev/null -w '%{http_code}' --max-time 5 "https://127.0.0.1:${PANEL_PORT}/api/health" 2>/dev/null || echo '000')"
		if [[ "$tls_code" == "200" ]]; then
			record PASS "HTTPS TLS Proxy" "https://127.0.0.1:${PANEL_PORT}/api/health returned HTTP 200"
		else
			record WARN "HTTPS TLS Proxy" "https://127.0.0.1:${PANEL_PORT}/api/health returned HTTP ${tls_code}"
		fi
	fi
}

main() {
	if [[ "$JSON_MODE" == "no" ]]; then
		printf '=== Silicon Panel VM Health & Security Verification ===\n'
	fi

	check_os_and_arch
	check_ram_and_swap
	check_security_and_privileges
	check_cli_bridge_and_oom
	check_http_endpoints

	if [[ "$JSON_MODE" == "yes" ]]; then
		local joined
		joined="$(IFS=,; printf '%s' "${RESULTS_JSON[*]}")"
		printf '{"ok":%s,"passed":%d,"warnings":%d,"failed":%d,"checks":[%s]}\n' \
			"$( (( FAIL_COUNT == 0 )) && echo true || echo false )" \
			"$PASS_COUNT" "$WARN_COUNT" "$FAIL_COUNT" "$joined"
	else
		printf '%s\n' '-------------------------------------------------------'
		printf 'Summary: %d passed, %d warnings, %d failed\n' "$PASS_COUNT" "$WARN_COUNT" "$FAIL_COUNT"
	fi

	(( FAIL_COUNT == 0 ))
}

main
