// docs/_data/features.js
// SiliconPanel
// Created by MD MAINUL HASAN on 17/12/2026.
// Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.

/** @typedef {{ text: string, linkLabel?: string, linkHref?: string, items?: { text: string }[] }} FeatureListItem */

/** @type {FeatureListItem[]} */
export const users = [
	{ text: 'Support for SFTP and SSH chroot jails' },
	{ text: 'Mandatory-capable RFC 6238 TOTP Two-Factor Authentication for the Control Panel' },
	{ text: 'Per-user SSH keys and strict multi-tenant RBAC isolation' },
];

/** @type {FeatureListItem[]} */
export const webDomains = [
	{ text: 'Low-RAM Nginx with FastCGI cache and hardened TLS reverse proxy' },
	{ text: 'PHP-FPM pm=ondemand pools (zero idle PHP worker RAM on 512MB–1GB VPS)' },
	{ text: 'Per-domain Let’s Encrypt / Certbot TLS certificates' },
	{ text: 'Multi-IP support for Web, Mail, and DNS' },
	{ text: 'Support for PHP 8.1 through 8.4 with PHP 8.3 default' },
	{
		text: 'One-Click Install Apps (via CLI or Control Panel)',
		items: [
			{ text: 'WordPress' },
			{ text: 'DokuWiki' },
			{ text: 'Drupal' },
			{ text: 'Grav' },
			{ text: 'Laravel' },
			{ text: 'MediaWiki' },
			{ text: 'Nextcloud' },
			{ text: 'OpenCart' },
			{ text: 'PrestaShop' },
			{ text: 'Symfony' },
			{ text: 'Joomla' },
		],
	},
];

/** @type {FeatureListItem[]} */
export const mail = [
	{
		text: 'Opt-in Exim4 + Dovecot stack with per-domain TLS certificates and DKIM/SPF/DMARC',
	},
	{ text: 'SMTP relay setup for Exim4 when port 25 is restricted' },
	{ text: 'Per-mailbox storage quotas, aliases, forwarding, and auto-replies' },
	{ text: 'Live native IMAP4rev1/SMTP webmail bridge and optional Roundcube deployment' },
	{ text: 'Opt-in ClamAV and SpamAssassin for higher-RAM VPS nodes' },
];

/** @type {FeatureListItem[]} */
export const dns = [
	{ text: 'Opt-in local BIND9 authoritative DNS server (skip when using external DNS)' },
	{ text: 'Easy DNS cluster synchronization and DNSSEC support' },
	{ text: 'Full A, AAAA, CNAME, MX, TXT, SRV, and NS record management' },
];

/** @type {FeatureListItem[]} */
export const databases = [
	{ text: 'MariaDB 10.11+ with ACID-safe 512MB and 1GB low-RAM tuning profiles' },
	{ text: 'Zero-overhead performance_schema=OFF defaults for compact VPS hosts' },
	{ text: 'Optional MySQL 8 and PostgreSQL support' },
];

/** @type {FeatureListItem[]} */
export const serverAdmin = [
	{
		text: 'Automated backups to local disk, SFTP, FTP, and Rclone with 50+',
		linkLabel: 'cloud storage providers',
		linkHref: 'https://rclone.org/overview/',
	},
	{
		text: 'Strict zero-data-collection architecture: Silicon Panel collects no telemetry, analytics, or phone-home beacons.',
	},
];
