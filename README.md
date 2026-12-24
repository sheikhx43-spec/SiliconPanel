<!--
  README.md
  SiliconPanel
  Created by MD MAINUL HASAN on 24/12/2026.
  Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.
-->

<p align="center">
	<a href="https://siliconpanel.com/">
		<img src="docs/public/logo.png" alt="Silicon Panel Logo" width="120" height="120" />
	</a>
</p>

<h1 align="center"><a href="https://siliconpanel.com/">SILICON PANEL</a></h1>

<h2 align="center">Lightweight, Ultra-Low-Resource Multi-OS Web Hosting Control Panel</h2>

<p align="center">
	<strong>Version:</strong> 1.0.0 |
	<strong>Author:</strong> MD MAINUL HASAN |
	<strong>License:</strong> <a href="./LICENSE">GNU GPLv3</a> |
	<a href="./NOTICE.md">Attribution &amp; Trademark Notice</a>
</p>

<p align="center">
	<a href="https://siliconpanel.com/">SiliconPanel.com</a> |
	<a href="https://siliconempire.co.uk/">Powered by Silicon Empire</a> |
	<a href="https://siliconempire.co.uk/privacy%20policy/">Privacy Policy</a> |
	<a href="https://siliconempire.co.uk/support/">Support</a>
</p>

---

## Overview

**Silicon Panel** (`siliconpanel.com`) is a lightweight, open-source, multi-OS web hosting control panel built under **Silicon Empire Ltd** and authored by **MD MAINUL HASAN**. Designed to run smoothly and securely on compact **512MB–1GB RAM VPS instances** (1 vCPU) as well as larger dedicated servers, Silicon Panel pairs a fast **Node.js + Vue** control center with battle-tested Linux provisioning scripts under `/usr/local/siliconpanel/bin`.

## Strict Zero-Data-Collection Commitment

Silicon Panel is engineered with a **strict zero-data-collection and no-telemetry architecture**:
- **No analytics, tracking pixels, usage metrics, or phone-home beacons** are ever sent from your server or browser to Silicon Empire Ltd or any third party.
- All server state, credentials, audit logs, and live OS metrics stay **100% local on your host**.
- Review our full Privacy Policy at [https://siliconempire.co.uk/privacy%20policy/](https://siliconempire.co.uk/privacy%20policy/).

## Quick Production Install (Ubuntu 22.04/24.04 LTS & Debian 11/12)

```bash
wget https://raw.githubusercontent.com/sheikhx43-spec/SiliconPanel/main/install/sp-install.sh
sudo bash sp-install.sh --profile lowram --hostname panel.yourdomain.com --email admin@yourdomain.com
sudo sp-health-check
```

- **Atomic Upgrades & Rollback:** `sudo sp-upgrade` (or `sudo sp-upgrade --rollback`)
- **Automated VM Verification:** `sudo sp-health-check --json`

## Ultra-Low-Resource Architecture (512MB–1GB RAM Target)

- **Lean Web & PHP Stack:** Tuned **Nginx** (`install/common/low-ram/nginx-lowram.conf`) with native **HTTP/3 QUIC** toggles, **ECDSA P-384** Let's Encrypt certificates, and **PHP-FPM `pm = ondemand`** pools (`install/common/low-ram/php-fpm-ondemand.tpl`) with per-user **OPcache isolation** (`99-hestia-opcache-isolation.ini`) so idle websites consume **0 MB** of PHP worker RAM.
- **Tuned MariaDB Profiles:** Dedicated `512MB` (`mariadb-512m.cnf`) and `1GB` (`mariadb-1g.cnf`) profiles with `performance_schema = OFF`, lean InnoDB buffer pools (`64M` / `128M`), and full ACID durability (`innodb_flush_log_at_trx_commit = 1`).
- **Dual-Stack IPv6 & Modular Services:** Full IPv6 firewall, DNS, and web provisioning alongside modular opt-in **Exim4 + Dovecot 2.4** mail (with DNSBL management and queue inspection), **BIND9 DNS**, **ClamAV**, and **SpamAssassin**.
- **OOM Protection & Smart Swap:** Automatic swapfile provisioning for `≤ 2GB RAM` servers (`install/common/low-ram/setup-swap.sh`), `systemd` `OOMScoreAdjust` + memory caps (`install/common/systemd/oom/`), and `--max-old-space-size=128` for the Node.js control plane.

## Production Security & Provisioning

- **Real Linux Host CLI Bridge + Atomic SQLite Rollback:** Every panel mutation executes allowlisted `/usr/local/siliconpanel/bin/sp-*` scripts via `execFile` (`shell: false`) inside serialized SQLite transactions—automatically rolling back database state and disk artifacts if any host command fails.
- **Hardened Provisioning Scripts:** Symlink-safe `user_exec`/`setpriv` execution, STDIN bcrypt/Argon2id mail hashing, `umask 117` secret config protection, HTML notification sanitization, SHA-512 verified non-root WP-CLI, and strict redirect/domain validation.
- **Multi-Tenant RBAC & Least Privilege:** Strict tenant isolation across domains, databases, mail, and home directories (with symlink-escape blocking in the File Manager), unprivileged `siliconpanel` daemon user, and `visudo -cf`-validated `/etc/sudoers.d/siliconpanel` allowlist.
- **Hardened Auth & Sessions:** `scrypt` password hashing, `HttpOnly` + `Secure` + `SameSite=Strict` cookies on standalone deployments, CSRF verification, sliding-window rate-limiting with progressive lockout, **RFC 6238 TOTP 2FA** with one-time recovery codes, scoped REST API keys, and lean **Fail2Ban** jails.
- **Real IMAP/SMTP & Roundcube Webmail:** Native zero-dependency IMAP4rev1/SMTP transport with server-side in-memory credential isolation plus live Roundcube integration.

## License, Upstream Attribution & Trademarks

- **Open-Source License (GNU GPLv3):** Source code is licensed under GNU GPLv3 ([`LICENSE`](./LICENSE)).
- **Upstream Attribution:** Linux provisioning scripts in `bin/`, `func/`, and `install/` derive from **Hestia Control Panel** and **Vesta Control Panel** (GPLv3). All original upstream copyright notices are preserved with GPLv3 Section 5 modification headers. See [`NOTICE.md`](./NOTICE.md).
- **Trademarks (GPLv3 Section 7(e)):** **"Silicon Panel"**, **"Silicon Empire"**, **"Silicon Empire Ltd"**, `siliconpanel.com`, and the Silicon Panel logo are trademarks of **Silicon Empire Ltd**.

---

<p align="center">
	Powered by <a href="https://siliconempire.co.uk/">Silicon Empire</a> ·
	<a href="https://siliconempire.co.uk/privacy%20policy/">Privacy Policy</a> ·
	<a href="https://siliconempire.co.uk/support/">Support</a> ·
	Zero Data Collection / No Telemetry
</p>
