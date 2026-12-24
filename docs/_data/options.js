// docs/_data/options.js
// SiliconPanel
// Created by MD MAINUL HASAN on 17/12/2026.
// Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.

export const options = [
	{
		flag: 'profile',
		label: 'Resource Profile',
		description: 'Auto-tuned for 512MB–1GB VPS (lowram) or full stack (standard)',
		type: 'select',
		default: 'lowram',
		options: [
			{ label: 'Ultra-Low-RAM (512MB–1GB VPS)', value: 'lowram' },
			{ label: 'Standard VPS (2GB+ RAM)', value: 'standard' },
			{ label: 'Auto-Detect by Host RAM', value: 'auto' },
		],
	},
	{
		flag: 'port',
		label: 'HTTPS Panel Port',
		description: 'TLS Nginx reverse proxy port for Silicon Panel',
		type: 'text',
		default: '8443',
	},
	{
		flag: 'hostname',
		label: 'Hostname (FQDN)',
		description: 'Set the server FQDN (e.g. panel.example.com)',
		type: 'text',
		default: '',
	},
	{
		flag: 'email',
		label: 'Admin Email',
		description: 'Primary administrator email address',
		type: 'text',
		default: '',
	},
	{
		flag: 'password',
		label: 'Initial Admin Password',
		description: 'Optional initial password (leave disabled to claim on first login)',
		type: 'text',
		default: '',
	},
	{
		flag: 'nginx',
		label: 'Nginx + TLS Proxy',
		description: 'Low-RAM Nginx web server and HTTPS reverse proxy for Silicon Panel',
		default: 'yes',
	},
	{
		flag: 'php',
		label: 'PHP-FPM (pm=ondemand)',
		description: 'Zero-idle-RAM PHP-FPM runtime for hosted websites',
		type: 'select',
		default: '8.3',
		options: [
			{ label: 'PHP 8.3 (Recommended)', value: '8.3' },
			{ label: 'PHP 8.2', value: '8.2' },
			{ label: 'PHP 8.1', value: '8.1' },
			{ label: 'None (Skip PHP)', value: 'no' },
		],
	},
	{
		flag: 'mariadb',
		label: 'MariaDB (ACID Low-RAM)',
		description: 'Tuned MariaDB server with performance_schema=OFF for 512MB–1GB RAM',
		default: 'yes',
	},
	{
		flag: 'firewall',
		label: 'Firewall + Lean Fail2Ban',
		description: 'UFW/iptables rules and low-memory Fail2Ban brute-force protection',
		default: 'yes',
	},
	{
		flag: 'swap',
		label: 'Smart Swapfile',
		description: 'Auto-provision safe swapfile and swappiness=20 on <= 2GB RAM VPS',
		default: 'yes',
	},
	{
		flag: 'mail',
		label: 'Mail Stack (Exim4 + Dovecot)',
		description: 'Opt-in SMTP/IMAP mail server (disabled by default on 512MB–1GB VPS)',
		default: 'no',
	},
	{
		flag: 'roundcube',
		label: 'Live Roundcube Webmail',
		description: 'Deploy native Roundcube webmail connected to local Dovecot/Exim4',
		default: 'no',
	},
	{
		flag: 'named',
		label: 'Local BIND9 DNS',
		description: 'Opt-in authoritative DNS server (leave off if using Cloudflare/external DNS)',
		default: 'no',
	},
	{
		flag: 'clamav',
		label: 'ClamAV Antivirus',
		description: 'Opt-in mail virus scanner (requires >= 2GB RAM)',
		default: 'no',
	},
	{
		flag: 'spamassassin',
		label: 'SpamAssassin Filter',
		description: 'Opt-in spam filtering daemon (requires >= 1.5GB RAM)',
		default: 'no',
	},
	{
		flag: 'force',
		label: 'Force Installation',
		description: 'Override clean-OS and existing-service safety checks',
		default: 'no',
	},
];
