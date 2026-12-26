#!/usr/bin/env bash
# install/sp-install.sh
# SiliconPanel
# Created by MD MAINUL HASAN on 24/12/2026.
# Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.
#
# Powered by Silicon Empire: https://siliconempire.co.uk/
# Privacy Policy: https://siliconempire.co.uk/privacy%20policy/
# Support: https://siliconempire.co.uk/support/
# Commitment: Strict zero-data-collection / no telemetry.
#
# Supported OS: Ubuntu 22.04 LTS, Ubuntu 24.04 LTS, Debian 11, Debian 12 (64-bit)
# Hardware Target: Ultra-Low-Resource VPS (1 vCPU, 512MB–1GB RAM) & Standard VPS
#
# Installs:
#   - Smart swapfile (auto-enabled on <= 2GB RAM hosts)
#   - Node.js 22 LTS + Silicon Panel Vue/Express daemon (unprivileged user)
#   - /usr/local/siliconpanel/{bin,func,install} + sp-* wrapper symlinks
#   - Least-privilege /etc/sudoers.d/siliconpanel (validated via visudo -cf)
#   - Hardened TLS Nginx reverse proxy + low-RAM Nginx worker/buffer tuning
#   - PHP-FPM (pm = ondemand) so idle websites use 0MB PHP worker RAM
#   - MariaDB (512MB / 1GB ACID-safe tuning with performance_schema = OFF)
#   - Optional modular services: Mail (Exim4/Dovecot), Roundcube, BIND9, ClamAV,
#     SpamAssassin, Firewall + Fail2Ban
#   - Systemd OOMScoreAdjust drop-ins for SSH, Nginx, MariaDB, Fail2Ban & Panel
# ==============================================================================
set -euo pipefail
umask 027

SP_VERSION="1.0.0"
SP_APP_DIR="/opt/siliconpanel"
SP_ROOT="/usr/local/siliconpanel"
SP_ETC="/etc/siliconpanel"
SP_LOG_DIR="/var/log/siliconpanel"
SP_BACKUP_DIR="/var/backups/siliconpanel"
SP_INSTALL_LOG="/var/log/siliconpanel-install.log"
SP_USER="siliconpanel"
SP_DEFAULT_REPO="https://github.com/sheikhx43-spec/SiliconPanel.git"

# Defaults (auto-tuned after RAM detection)
PROFILE="auto"
PANEL_PORT="8443"
HOSTNAME_FQDN="$(hostname -f 2>/dev/null || hostname)"
ADMIN_EMAIL=""
ADMIN_PASSWORD=""
INSTALL_NGINX="yes"
PHP_VERSION="8.3"
INSTALL_MARIADB="yes"
INSTALL_MAIL="auto"
INSTALL_ROUNDCUBE="auto"
INSTALL_NAMED="auto"
INSTALL_CLAMAV="no"
INSTALL_SPAMASSASSIN="no"
INSTALL_FIREWALL="yes"
INSTALL_SWAP="yes"
SOURCE_LOCATION=""
FORCE_INSTALL="no"
DRY_RUN="no"

log()  { printf '[siliconpanel] %s\n' "$*"; }
warn() { printf '[siliconpanel][WARN] %s\n' "$*" >&2; }
die()  { printf '[siliconpanel][ERROR] %s\n' "$*" >&2; exit 1; }

usage() {
	cat <<'EOF'
Silicon Panel Production Installer v1.0 (Silicon Empire Ltd · GPLv3)

Usage:
  sudo bash sp-install.sh [OPTIONS]

Core Options:
  --profile <auto|lowram|standard>  Resource profile (default: auto; <=1536MB RAM -> lowram)
  --port <1024-65535>               HTTPS panel proxy port (default: 8443)
  --hostname <fqdn>                 Server FQDN (default: system hostname)
  --email <admin@domain>            Primary admin email address
  --password <secret>               Optional initial admin password (else claim in UI)
  --source <local_dir|git_url>      Install from local checkout or Git repository URL

Modular Service Flags (yes/no):
  --nginx <yes|no>                  Install tuned Nginx + TLS panel proxy (default: yes)
  --php <8.3|8.2|8.1|no>            Install PHP-FPM with pm=ondemand (default: 8.3)
  --mariadb <yes|no>                Install low-RAM ACID-safe MariaDB (default: yes)
  --mail <yes|no>                   Install Exim4 + Dovecot mail stack (lowram: no, standard: yes)
  --roundcube <yes|no>              Install live Roundcube webmail (default: matches --mail)
  --named <yes|no>                  Install local BIND9 DNS server (lowram: no, standard: yes)
  --clamav <yes|no>                 Install ClamAV antivirus (~600MB+ RAM, default: no)
  --spamassassin <yes|no>           Install SpamAssassin (~150MB+ RAM, default: no)
  --firewall <yes|no>               Install UFW/iptables + lean Fail2Ban (default: yes)
  --swap <yes|no>                   Auto-provision swapfile on <=2GB RAM hosts (default: yes)

Control Flags:
  --force                           Proceed even if services or existing install are present
  --dry-run                         Validate host/flags and print plan without modifying OS
  -h, --help                        Show this help message

Examples:
  # Ultra-low-RAM 512MB–1GB VPS (Nginx + PHP-FPM ondemand + MariaDB + Firewall + Swap)
  sudo bash sp-install.sh --profile lowram --hostname panel.example.com --email admin@example.com

  # Full hosting stack with real Exim4/Dovecot + Roundcube + BIND9
  sudo bash sp-install.sh --profile standard --mail yes --roundcube yes --named yes
EOF
}

validate_bool() {
	case "$2" in
		yes|no) ;;
		*) die "Invalid value '$2' for $1 (expected yes or no)." ;;
	esac
}

parse_args() {
	while [[ $# -gt 0 ]]; do
		case "$1" in
			--profile)       PROFILE="${2:-}"; shift 2 ;;
			--port)          PANEL_PORT="${2:-}"; shift 2 ;;
			--hostname)      HOSTNAME_FQDN="${2:-}"; shift 2 ;;
			--email)         ADMIN_EMAIL="${2:-}"; shift 2 ;;
			--password)      ADMIN_PASSWORD="${2:-}"; shift 2 ;;
			--nginx)         INSTALL_NGINX="${2:-}"; validate_bool --nginx "$INSTALL_NGINX"; shift 2 ;;
			--php)           PHP_VERSION="${2:-}"; shift 2 ;;
			--mariadb)       INSTALL_MARIADB="${2:-}"; validate_bool --mariadb "$INSTALL_MARIADB"; shift 2 ;;
			--mail)          INSTALL_MAIL="${2:-}"; validate_bool --mail "$INSTALL_MAIL"; shift 2 ;;
			--roundcube)     INSTALL_ROUNDCUBE="${2:-}"; validate_bool --roundcube "$INSTALL_ROUNDCUBE"; shift 2 ;;
			--named)         INSTALL_NAMED="${2:-}"; validate_bool --named "$INSTALL_NAMED"; shift 2 ;;
			--clamav)        INSTALL_CLAMAV="${2:-}"; validate_bool --clamav "$INSTALL_CLAMAV"; shift 2 ;;
			--spamassassin)  INSTALL_SPAMASSASSIN="${2:-}"; validate_bool --spamassassin "$INSTALL_SPAMASSASSIN"; shift 2 ;;
			--firewall)      INSTALL_FIREWALL="${2:-}"; validate_bool --firewall "$INSTALL_FIREWALL"; shift 2 ;;
			--swap)          INSTALL_SWAP="${2:-}"; validate_bool --swap "$INSTALL_SWAP"; shift 2 ;;
			--source)        SOURCE_LOCATION="${2:-}"; shift 2 ;;
			--force)         FORCE_INSTALL="yes"; shift ;;
			--dry-run)       DRY_RUN="yes"; shift ;;
			-h|--help)       usage; exit 0 ;;
			*)               die "Unknown option: $1 (run with --help for usage)" ;;
		esac
	done

	if [[ ! "$PANEL_PORT" =~ ^[0-9]+$ ]] || (( PANEL_PORT < 1024 || PANEL_PORT > 65535 )); then
		die "Invalid --port '$PANEL_PORT' (must be 1024..65535)."
	fi
	if [[ "$PROFILE" != "auto" && "$PROFILE" != "lowram" && "$PROFILE" != "standard" ]]; then
		die "Invalid --profile '$PROFILE' (expected auto, lowram, or standard)."
	fi
	if [[ "$PHP_VERSION" != "no" && ! "$PHP_VERSION" =~ ^8\.[1-4]$ ]]; then
		die "Unsupported --php '$PHP_VERSION' (supported: 8.1, 8.2, 8.3, 8.4, or no)."
	fi
}

detect_host() {
	ARCH="$(uname -m)"
	if [[ "$ARCH" != "x86_64" && "$ARCH" != "aarch64" && "$ARCH" != "arm64" ]]; then
		die "Unsupported CPU architecture '$ARCH' (64-bit x86_64 or aarch64 required)."
	fi

	if [[ ! -r /etc/os-release ]]; then
		die "Cannot read /etc/os-release to verify OS."
	fi
	# shellcheck source=/dev/null
	source /etc/os-release
	OS_ID="${ID:-unknown}"
	OS_VER="${VERSION_ID:-unknown}"

	case "${OS_ID}:${OS_VER}" in
		ubuntu:22.04|ubuntu:24.04|debian:11|debian:12) ;;
		*)
			if [[ "$FORCE_INSTALL" != "yes" ]]; then
				die "Unsupported OS '${OS_ID} ${OS_VER}'. Supported: Ubuntu 22.04/24.04 LTS, Debian 11/12. Pass --force to override."
			fi
			warn "Proceeding on unverified OS '${OS_ID} ${OS_VER}' due to --force."
			;;
	esac

	MEM_KB="$(awk '/MemTotal:/ {print $2}' /proc/meminfo 2>/dev/null || echo 1048576)"
	MEM_MB=$(( MEM_KB / 1024 ))

	if [[ "$PROFILE" == "auto" ]]; then
		if (( MEM_MB <= 1536 )); then
			PROFILE="lowram"
		else
			PROFILE="standard"
		fi
	fi

	if [[ "$INSTALL_MAIL" == "auto" ]]; then
		[[ "$PROFILE" == "lowram" ]] && INSTALL_MAIL="no" || INSTALL_MAIL="yes"
	fi
	if [[ "$INSTALL_ROUNDCUBE" == "auto" ]]; then
		INSTALL_ROUNDCUBE="$INSTALL_MAIL"
	fi
	if [[ "$INSTALL_NAMED" == "auto" ]]; then
		[[ "$PROFILE" == "lowram" ]] && INSTALL_NAMED="no" || INSTALL_NAMED="yes"
	fi

	if [[ "$INSTALL_CLAMAV" == "yes" ]] && (( MEM_MB < 2048 )); then
		warn "ClamAV enabled on ${MEM_MB}MB RAM host; ClamAV typically requires >= 2GB RAM."
	fi
	if [[ "$INSTALL_SPAMASSASSIN" == "yes" ]] && (( MEM_MB < 1536 )); then
		warn "SpamAssassin enabled on ${MEM_MB}MB RAM host; expect elevated memory pressure."
	fi

	# Auto-detect local repo checkout if --source not provided
	if [[ -z "$SOURCE_LOCATION" ]]; then
		SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
		CANDIDATE_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
		if [[ -f "${CANDIDATE_ROOT}/server.ts" && -d "${CANDIDATE_ROOT}/bin" && -d "${CANDIDATE_ROOT}/install/common" ]]; then
			SOURCE_LOCATION="$CANDIDATE_ROOT"
		else
			SOURCE_LOCATION="$SP_DEFAULT_REPO"
		fi
	fi
}

print_plan() {
	cat <<EOF
======================================================================
 Silicon Panel v${SP_VERSION} — Provisioning Plan
======================================================================
 OS / Arch        : ${OS_ID} ${OS_VER} (${ARCH})
 Host RAM         : ${MEM_MB} MB
 Selected Profile : ${PROFILE}
 Hostname / Port  : https://${HOSTNAME_FQDN}:${PANEL_PORT}
 Source           : ${SOURCE_LOCATION}
----------------------------------------------------------------------
 Nginx + TLS Proxy: ${INSTALL_NGINX}
 PHP-FPM ondemand : ${PHP_VERSION}
 MariaDB (ACID)   : ${INSTALL_MARIADB}
 Mail (Exim/Dove) : ${INSTALL_MAIL}
 Live Roundcube   : ${INSTALL_ROUNDCUBE}
 BIND9 DNS        : ${INSTALL_NAMED}
 ClamAV           : ${INSTALL_CLAMAV}
 SpamAssassin     : ${INSTALL_SPAMASSASSIN}
 Firewall+F2B     : ${INSTALL_FIREWALL}
 Smart Swapfile   : ${INSTALL_SWAP}
======================================================================
EOF
}

install_base_packages() {
	log "Updating APT index and installing core system dependencies..."
	export DEBIAN_FRONTEND=noninteractive
	apt-get update -qq
	apt-get install -y -qq --no-install-recommends \
		ca-certificates curl gnupg git openssl sudo rsync jq sqlite3 \
		cron logrotate lsb-release apt-transport-https acl unzip tar
}

install_nodejs_22() {
	local need_node="yes"
	if command -v node >/dev/null 2>&1; then
		local major
		major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
		if (( major >= 22 )); then
			need_node="no"
			log "Node.js $(node -v) already satisfies >= 22 LTS requirement."
		fi
	fi
	if [[ "$need_node" == "yes" ]]; then
		log "Installing Node.js 22 LTS..."
		mkdir -p /etc/apt/keyrings
		rm -f /etc/apt/sources.list.d/*nodesource* /etc/apt/keyrings/nodesource.gpg
		curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key \
			| gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg
		chmod a+r /etc/apt/keyrings/nodesource.gpg
		echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_22.x nodistro main" \
			> /etc/apt/sources.list.d/nodesource.list
		apt-get update -qq
		apt-get install -y -qq nodejs
	fi
}

setup_user_and_dirs() {
	log "Creating unprivileged service account '${SP_USER}' and directory hierarchy..."
	if ! id -u "$SP_USER" >/dev/null 2>&1; then
		useradd --system --home-dir "$SP_APP_DIR" --shell /usr/sbin/nologin --user-group "$SP_USER"
	fi
	mkdir -p "$SP_APP_DIR" "$SP_APP_DIR/data" \
		"$SP_ROOT"/{bin,func,install,ssl,conf,data/users,data/packages,data/firewall,data/ips,log,web} \
		"$SP_ETC" "$SP_LOG_DIR" "$SP_BACKUP_DIR/releases" \
		/home/admin/{web,mail,tmp,conf}
	touch "${SP_LOG_DIR}/panel.log"
	chown -R "${SP_USER}:${SP_USER}" "$SP_APP_DIR" "$SP_LOG_DIR" /home/admin
	chmod 0755 "$SP_ROOT" "${SP_ROOT}/bin" "${SP_ROOT}/func" "${SP_ROOT}/install" \
		/home/admin /home/admin/web /home/admin/mail /home/admin/tmp /home/admin/conf
	chmod 0750 "$SP_ETC" "$SP_APP_DIR/data" "$SP_LOG_DIR"
	chmod 0640 "${SP_LOG_DIR}/panel.log"
}

deploy_application() {
	log "Deploying Silicon Panel application from ${SOURCE_LOCATION}..."
	if [[ -d "$SOURCE_LOCATION" ]]; then
		rsync -a --delete \
			--exclude='.git' --exclude='node_modules' --exclude='data' \
			--exclude='.playwright-cli' --exclude='docs/.vitepress/dist' \
			"${SOURCE_LOCATION}/" "${SP_APP_DIR}/"
	else
		local tmp_clone
		tmp_clone="$(mktemp -d)"
		git clone --depth 1 "$SOURCE_LOCATION" "$tmp_clone"
		rsync -a --delete --exclude='.git' "${tmp_clone}/" "${SP_APP_DIR}/"
		rm -rf "$tmp_clone"
	fi

	mkdir -p "${SP_APP_DIR}/data"
	log "Installing Node.js dependencies and compiling Silicon Panel UI..."
	(
		cd "$SP_APP_DIR"
		if [[ -f package-lock.json ]]; then
			npm ci --no-audit --no-fund
		else
			npm install --no-audit --no-fund
		fi
		npm run build
		npm prune --omit=dev --no-audit --no-fund
	)
	chown -R "${SP_USER}:${SP_USER}" "$SP_APP_DIR"

	log "Installing provisioning scripts into ${SP_ROOT} and generating sp-* CLI wrappers..."
	rsync -a --delete "${SP_APP_DIR}/bin/" "${SP_ROOT}/bin/"
	rsync -a --delete "${SP_APP_DIR}/func/" "${SP_ROOT}/func/"
	rsync -a --delete "${SP_APP_DIR}/install/" "${SP_ROOT}/install/"
	chmod 0755 "$SP_ROOT" "${SP_ROOT}/bin" "${SP_ROOT}/func" "${SP_ROOT}/install"
	chmod 0755 "${SP_ROOT}/bin/"* "${SP_ROOT}/install/"*.sh 2>/dev/null || true

	# Create sp-* symlinks for every v-* script (preserving native sp-* scripts such as sp-update-sys)
	for script in "${SP_ROOT}/bin/"v-*; do
		[[ -f "$script" ]] || continue
		local base sp_name
		base="$(basename "$script")"
		sp_name="sp-${base#v-}"
		if [[ ! -f "${SP_ROOT}/bin/${sp_name}" || -L "${SP_ROOT}/bin/${sp_name}" ]]; then
			ln -sf "$base" "${SP_ROOT}/bin/${sp_name}"
		fi
	done

	# Expose sp-health-check and sp-upgrade on /usr/local/sbin
	ln -sf "${SP_ROOT}/install/sp-health-check.sh" /usr/local/sbin/sp-health-check
	ln -sf "${SP_ROOT}/install/sp-upgrade.sh" /usr/local/sbin/sp-upgrade
}

configure_swap_if_enabled() {
	if [[ "$INSTALL_SWAP" == "yes" ]]; then
		log "Running smart swapfile provisioning..."
		bash "${SP_ROOT}/install/common/low-ram/setup-swap.sh"
	else
		log "Swap provisioning skipped (--swap no)."
	fi
}

write_panel_configs_and_sudoers() {
	log "Writing /etc/siliconpanel/siliconpanel.conf and hardened panel.env..."
	cp "${SP_ROOT}/install/common/siliconpanel.conf" "${SP_ETC}/siliconpanel.conf"
	sed -i "s/^BACKEND_PORT=.*/BACKEND_PORT='${PANEL_PORT}'/" "${SP_ETC}/siliconpanel.conf"
	[[ "$INSTALL_NAMED" == "no" ]] && sed -i "s/^DNS_SYSTEM=.*/DNS_SYSTEM=''/" "${SP_ETC}/siliconpanel.conf"
	[[ "$INSTALL_MAIL" == "no" ]] && sed -i "s/^MAIL_SYSTEM=.*/MAIL_SYSTEM=''/" "${SP_ETC}/siliconpanel.conf"
	[[ "$INSTALL_MAIL" == "no" ]] && sed -i "s/^IMAP_SYSTEM=.*/IMAP_SYSTEM=''/" "${SP_ETC}/siliconpanel.conf"
	[[ "$INSTALL_CLAMAV" == "yes" ]] && sed -i "s/^ANTIVIRUS_SYSTEM=.*/ANTIVIRUS_SYSTEM='clamav-daemon'/" "${SP_ETC}/siliconpanel.conf"
	[[ "$INSTALL_SPAMASSASSIN" == "yes" ]] && sed -i "s/^ANTISPAM_SYSTEM=.*/ANTISPAM_SYSTEM='spamassassin'/" "${SP_ETC}/siliconpanel.conf"
	chmod 0644 "${SP_ETC}/siliconpanel.conf"

	local env_file="${SP_ETC}/panel.env"
	if [[ ! -f "$env_file" ]] || [[ "$FORCE_INSTALL" == "yes" ]]; then
		local session_secret webmail_mode rc_url
		session_secret="$(openssl rand -hex 32)"
		if [[ "$INSTALL_MAIL" == "yes" && "$INSTALL_ROUNDCUBE" == "yes" ]]; then
			webmail_mode="roundcube-live"
			rc_url="https://${HOSTNAME_FQDN}/webmail-roundcube/"
		elif [[ "$INSTALL_MAIL" == "yes" ]]; then
			webmail_mode="imap-smtp-live"
			rc_url=""
		else
			webmail_mode="disabled"
			rc_url=""
		fi

		{
			printf '# Silicon Panel Runtime Environment (chmod 0600)\n'
			printf 'NODE_ENV=production\n'
			printf 'HOST=127.0.0.1\n'
			printf 'PORT=3000\n'
			printf 'SILICON_SESSION_SECRET=%s\n' "$session_secret"
			printf 'SILICON_COOKIE_SAMESITE=strict\n'
			printf 'SILICON_ENABLE_HOST_CLI=true\n'
			printf 'SILICON_DEMO_MODE=false\n'
			printf 'SILICON_HOST_BIN_DIR=%s/bin\n' "$SP_ROOT"
			printf 'SILICON_PANEL_BIN=%s/bin\n' "$SP_ROOT"
			printf 'SILICON_WEBMAIL_MODE=%s\n' "$webmail_mode"
			if [[ "$INSTALL_MAIL" == "yes" ]]; then
				printf 'SILICON_IMAP_HOST=127.0.0.1\n'
				printf 'SILICON_IMAP_PORT=993\n'
				printf 'SILICON_IMAP_TLS=true\n'
				printf 'SILICON_SMTP_HOST=127.0.0.1\n'
				printf 'SILICON_SMTP_PORT=465\n'
				printf 'SILICON_SMTP_TLS=true\n'
			fi
			if [[ -n "$rc_url" ]]; then
				printf 'SILICON_ROUNDCUBE_URL=%s\n' "$rc_url"
			fi
			if [[ -n "$ADMIN_PASSWORD" ]]; then
				printf 'SILICON_ADMIN_PASSWORD=%s\n' "$ADMIN_PASSWORD"
			fi
		} > "$env_file"
		chown "${SP_USER}:${SP_USER}" "$env_file"
		chmod 0600 "$env_file"
	fi

	log "Installing least-privilege sudoers policy and validating with visudo..."
	local tmp_sudoers
	tmp_sudoers="$(mktemp)"
	cp "${SP_ROOT}/install/common/security/siliconpanel.sudoers" "$tmp_sudoers"
	chmod 0440 "$tmp_sudoers"
	visudo -cf "$tmp_sudoers" >/dev/null || die "visudo validation failed for siliconpanel.sudoers!"
	mv "$tmp_sudoers" /etc/sudoers.d/siliconpanel
	chown root:root /etc/sudoers.d/siliconpanel
	chmod 0440 /etc/sudoers.d/siliconpanel

	cat > "${SP_ETC}/version.json" <<EOF
{
  "version": "${SP_VERSION}",
  "profile": "${PROFILE}",
  "port": ${PANEL_PORT},
  "hostname": "${HOSTNAME_FQDN}",
  "installedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "modules": {
    "nginx": "${INSTALL_NGINX}",
    "php": "${PHP_VERSION}",
    "mariadb": "${INSTALL_MARIADB}",
    "mail": "${INSTALL_MAIL}",
    "roundcube": "${INSTALL_ROUNDCUBE}",
    "named": "${INSTALL_NAMED}",
    "clamav": "${INSTALL_CLAMAV}",
    "spamassassin": "${INSTALL_SPAMASSASSIN}",
    "firewall": "${INSTALL_FIREWALL}"
  }
}
EOF
	chmod 0644 "${SP_ETC}/version.json"
}

install_nginx_and_tls() {
	[[ "$INSTALL_NGINX" == "yes" ]] || return 0
	log "Installing and tuning low-RAM Nginx + TLS reverse proxy on port ${PANEL_PORT}..."
	apt-get install -y -qq --no-install-recommends nginx

	# Bootstrap self-signed TLS cert (replaceable with Let's Encrypt via sp-add-letsencrypt-host)
	if [[ ! -f "${SP_ROOT}/ssl/certificate.crt" ]]; then
		openssl req -x509 -nodes -days 3650 -newkey rsa:2048 \
			-keyout "${SP_ROOT}/ssl/certificate.key" \
			-out "${SP_ROOT}/ssl/certificate.crt" \
			-subj "/CN=${HOSTNAME_FQDN}/O=Silicon Empire Ltd/OU=Silicon Panel" >/dev/null 2>&1
		chmod 0600 "${SP_ROOT}/ssl/certificate.key"
		chmod 0644 "${SP_ROOT}/ssl/certificate.crt"
	fi

	cp "${SP_ROOT}/install/common/low-ram/nginx-lowram.conf" /etc/nginx/nginx.conf
	cp "${SP_ROOT}/install/common/nginx/siliconpanel-proxy.conf" /etc/nginx/conf.d/siliconpanel-proxy.conf
	sed -i "s/8443/${PANEL_PORT}/g" /etc/nginx/conf.d/siliconpanel-proxy.conf
	rm -f /etc/nginx/sites-enabled/default

	nginx -t || die "Nginx configuration validation failed!"
	systemctl enable --now nginx
	systemctl reload nginx
}

install_php_ondemand() {
	[[ "$PHP_VERSION" != "no" ]] || return 0
	log "Installing PHP ${PHP_VERSION} FPM with pm = ondemand (0MB idle worker RAM)..."
	apt-get install -y -qq --no-install-recommends \
		"php${PHP_VERSION}-fpm" "php${PHP_VERSION}-cli" "php${PHP_VERSION}-mysql" \
		"php${PHP_VERSION}-xml" "php${PHP_VERSION}-mbstring" "php${PHP_VERSION}-curl" \
		"php${PHP_VERSION}-zip" "php${PHP_VERSION}-intl" 2>/dev/null || {
		warn "Exact PHP ${PHP_VERSION} packages unavailable in default repo; installing distro php-fpm."
		apt-get install -y -qq --no-install-recommends php-fpm php-cli php-mysql php-xml php-mbstring php-curl php-zip
	}

	# Apply pm = ondemand tuning and per-user OPcache isolation to PHP-FPM
	for pool in /etc/php/*/fpm/pool.d/www.conf; do
		[[ -f "$pool" ]] || continue
		sed -i 's/^pm = .*/pm = ondemand/' "$pool"
		grep -q '^pm.process_idle_timeout' "$pool" \
			&& sed -i 's/^pm.process_idle_timeout.*/pm.process_idle_timeout = 10s/' "$pool" \
			|| printf '\npm.process_idle_timeout = 10s\n' >> "$pool"
		sed -i 's/^pm.max_children.*/pm.max_children = 4/' "$pool"
	done

	if [[ -f "${SP_ROOT}/install/deb/php-fpm/99-hestia-opcache-isolation.ini" ]]; then
		for conf_d in /etc/php/*/fpm/conf.d; do
			[[ -d "$conf_d" ]] || continue
			cp "${SP_ROOT}/install/deb/php-fpm/99-hestia-opcache-isolation.ini" \
				"${conf_d}/99-siliconpanel-opcache-isolation.ini"
		done
	fi

	for svc in /lib/systemd/system/php*-fpm.service; do
		[[ -f "$svc" ]] || continue
		local unit
		unit="$(basename "$svc")"
		systemctl enable --now "$unit" || true
	done
}

install_mariadb_tuned() {
	[[ "$INSTALL_MARIADB" == "yes" ]] || return 0
	log "Installing MariaDB with ACID-safe low-RAM tuning..."
	apt-get install -y -qq --no-install-recommends mariadb-server mariadb-client

	local cnf_src="${SP_ROOT}/install/common/low-ram/mariadb-1g.cnf"
	if (( MEM_MB <= 768 )); then
		cnf_src="${SP_ROOT}/install/common/low-ram/mariadb-512m.cnf"
	fi
	mkdir -p /etc/mysql/mariadb.conf.d
	cp "$cnf_src" /etc/mysql/mariadb.conf.d/99-siliconpanel-lowram.cnf
	systemctl enable --now mariadb
	systemctl restart mariadb
}

install_optional_modules() {
	if [[ "$INSTALL_MAIL" == "yes" ]]; then
		log "Installing modular Mail stack (Exim4 + Dovecot IMAP/POP3)..."
		apt-get install -y -qq --no-install-recommends exim4-daemon-heavy dovecot-imapd dovecot-pop3d
		if command -v dovecot >/dev/null 2>&1 && [[ -d "${SP_ROOT}/install/common/dovecot/2.4" ]]; then
			local dovecot_ver
			dovecot_ver="$(dovecot --version 2>/dev/null | awk '{print $1}')"
			if [[ "$dovecot_ver" == 2.4* ]]; then
				log "Detected Dovecot ${dovecot_ver}; staging Dovecot 2.4 compatible templates..."
				mkdir -p /etc/dovecot/conf.d
				cp -rn "${SP_ROOT}/install/common/dovecot/2.4/conf.d/"* /etc/dovecot/conf.d/ 2>/dev/null || true
			fi
		fi
		systemctl enable --now exim4 dovecot || true
	fi

	if [[ "$INSTALL_ROUNDCUBE" == "yes" ]]; then
		log "Installing live Roundcube Webmail package..."
		apt-get install -y -qq --no-install-recommends roundcube roundcube-core roundcube-sqlite3 || \
			warn "Roundcube package install skipped; IMAP/SMTP live bridge remains available."
	fi

	if [[ "$INSTALL_NAMED" == "yes" ]]; then
		log "Installing local BIND9 DNS server..."
		apt-get install -y -qq --no-install-recommends bind9 bind9utils
		systemctl enable --now bind9 named 2>/dev/null || true
	fi

	if [[ "$INSTALL_CLAMAV" == "yes" ]]; then
		log "Installing ClamAV antivirus daemon..."
		apt-get install -y -qq --no-install-recommends clamav clamav-daemon
		systemctl enable --now clamav-daemon || true
	fi

	if [[ "$INSTALL_SPAMASSASSIN" == "yes" ]]; then
		log "Installing SpamAssassin..."
		apt-get install -y -qq --no-install-recommends spamassassin spamd 2>/dev/null || \
			apt-get install -y -qq --no-install-recommends spamassassin
		systemctl enable --now spamd spamassassin 2>/dev/null || true
	fi

	if [[ "$INSTALL_FIREWALL" == "yes" ]]; then
		log "Installing Dual-Stack Firewall (iptables/ip6tables/UFW) and lean Fail2Ban..."
		apt-get install -y -qq --no-install-recommends ufw iptables fail2ban
		cp "${SP_ROOT}/install/common/low-ram/fail2ban-jail.local" /etc/fail2ban/jail.local
		cp "${SP_ROOT}/install/common/low-ram/fail2ban-siliconpanel.conf" /etc/fail2ban/filter.d/siliconpanel-auth.conf
		if [[ -f "${SP_ROOT}/install/deb/fail2ban/filter.d/dovecot-hestia.conf" ]]; then
			cp "${SP_ROOT}/install/deb/fail2ban/filter.d/dovecot-hestia.conf" /etc/fail2ban/filter.d/dovecot-hestia.conf
		fi
		if [[ -f "${SP_ROOT}/install/common/firewall/rules6.conf" && ! -f "${SP_ROOT}/data/firewall/rules6.conf" ]]; then
			cp "${SP_ROOT}/install/common/firewall/rules6.conf" "${SP_ROOT}/data/firewall/rules6.conf"
			chmod 0660 "${SP_ROOT}/data/firewall/rules6.conf"
		fi
		ufw allow 22/tcp >/dev/null 2>&1 || true
		ufw allow 80/tcp >/dev/null 2>&1 || true
		ufw allow 443/tcp >/dev/null 2>&1 || true
		ufw allow 443/udp >/dev/null 2>&1 || true
		ufw allow "${PANEL_PORT}/tcp" >/dev/null 2>&1 || true
		if [[ "$INSTALL_MAIL" == "yes" ]]; then
			ufw allow 25,465,587,993/tcp >/dev/null 2>&1 || true
		fi
		if [[ "$INSTALL_NAMED" == "yes" ]]; then
			ufw allow 53/tcp >/dev/null 2>&1 || true
			ufw allow 53/udp >/dev/null 2>&1 || true
		fi
		ufw --force enable >/dev/null 2>&1 || true
		# Ensure Fail2Ban logpath exists before enabling siliconpanel-auth jail
		mkdir -p "$SP_LOG_DIR"
		touch "${SP_LOG_DIR}/panel.log"
		chown -R "${SP_USER}:${SP_USER}" "$SP_LOG_DIR"
		chmod 0750 "$SP_LOG_DIR"
		chmod 0640 "${SP_LOG_DIR}/panel.log"
		systemctl enable --now fail2ban || true
	fi
}

install_systemd_and_oom_protection() {
	log "Applying systemd OOMScoreAdjust drop-ins and starting siliconpanel.service..."
	local oom_dir="${SP_ROOT}/install/common/systemd/oom"

	mkdir -p /etc/systemd/system/ssh.service.d /etc/systemd/system/sshd.service.d
	cp "${oom_dir}/sshd-oom.conf" /etc/systemd/system/ssh.service.d/99-siliconpanel-oom.conf
	cp "${oom_dir}/sshd-oom.conf" /etc/systemd/system/sshd.service.d/99-siliconpanel-oom.conf

	if [[ "$INSTALL_NGINX" == "yes" ]]; then
		mkdir -p /etc/systemd/system/nginx.service.d
		cp "${oom_dir}/nginx-oom.conf" /etc/systemd/system/nginx.service.d/99-siliconpanel-oom.conf
	fi
	if [[ "$INSTALL_MARIADB" == "yes" ]]; then
		mkdir -p /etc/systemd/system/mariadb.service.d
		cp "${oom_dir}/mariadb-oom.conf" /etc/systemd/system/mariadb.service.d/99-siliconpanel-oom.conf
	fi
	if [[ "$INSTALL_FIREWALL" == "yes" ]]; then
		mkdir -p /etc/systemd/system/fail2ban.service.d
		cp "${oom_dir}/fail2ban-oom.conf" /etc/systemd/system/fail2ban.service.d/99-siliconpanel-oom.conf
	fi

	cp "${SP_ROOT}/install/common/systemd/siliconpanel.service" /etc/systemd/system/siliconpanel.service
	systemctl daemon-reload
	systemctl enable --now siliconpanel.service
	sleep 2
}

main() {
	parse_args "$@"
	detect_host
	print_plan

	if [[ "$DRY_RUN" == "yes" ]]; then
		log "Dry-run validation succeeded. No changes were written to the host."
		exit 0
	fi

	if [[ "$(id -u)" -ne 0 ]]; then
		die "Silicon Panel installer must be executed as root (use sudo bash sp-install.sh)."
	fi

	exec > >(tee -a "$SP_INSTALL_LOG") 2>&1

	install_base_packages
	install_nodejs_22
	setup_user_and_dirs
	deploy_application
	configure_swap_if_enabled
	write_panel_configs_and_sudoers
	install_nginx_and_tls
	install_php_ondemand
	install_mariadb_tuned
	install_optional_modules
	install_systemd_and_oom_protection

	log "Running post-install health verification..."
	bash "${SP_ROOT}/install/sp-health-check.sh" --quick --port "$PANEL_PORT" || \
		warn "Health check reported warnings; inspect with: sp-health-check"

	cat <<EOF

======================================================================
 Silicon Panel v${SP_VERSION} installed successfully!
======================================================================
 Panel URL       : https://${HOSTNAME_FQDN}:${PANEL_PORT}
 Admin Claim     : Open the Panel URL to claim the root admin password
                   (or sign in with the password set via --password)
 Health Check    : sudo sp-health-check
 Safe Upgrade    : sudo sp-upgrade
 Install Log     : ${SP_INSTALL_LOG}
----------------------------------------------------------------------
 Powered by      : Silicon Empire (https://siliconempire.co.uk/)
 Privacy Policy  : https://siliconempire.co.uk/privacy%20policy/
 Support         : https://siliconempire.co.uk/support/
 Privacy Notice  : Strict zero-data-collection (no telemetry or phone-home)
======================================================================
EOF
}

main "$@"
