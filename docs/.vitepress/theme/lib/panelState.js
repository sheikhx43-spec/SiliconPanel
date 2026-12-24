// docs/.vitepress/theme/lib/panelState.js
// SiliconPanel
// Created by MD MAINUL HASAN on 17/12/2026.
// Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.

export const THEME_STORAGE_KEY = 'silicon-panel-theme';
export const AUTH_STORAGE_KEY = 'silicon-panel-session';
export const SILICON_LOGO_URL = '/logo.png';
export const HOME_DIRECTORY = '/home/admin';

export function resolveTheme(savedTheme) {
	return savedTheme === 'light' ? 'light' : 'dark';
}

export function validateLoginCredentials({ username, password, requireTotp = false, totp = '' }) {
	const cleanUser = String(username || '').trim();
	const rawPass = String(password || '');
	if (!cleanUser) {
		return { ok: false, error: 'Username is required.' };
	}
	if (!/^[a-zA-Z0-9._@-]+$/.test(cleanUser)) {
		return { ok: false, error: 'Username contains unsupported characters.' };
	}
	if (rawPass.length < 4) {
		return { ok: false, error: 'Password must be at least 4 characters.' };
	}
	if (requireTotp) {
		const cleanCode = String(totp || '').trim();
		if (!/^\d{6}$/.test(cleanCode)) {
			return { ok: false, error: 'Enter a valid 6-digit 2FA verification code.' };
		}
	}
	return {
		ok: true,
		session: {
			username: cleanUser,
			displayName: cleanUser.toLowerCase() === 'admin' ? 'Root Admin' : cleanUser,
			role: cleanUser.toLowerCase() === 'admin' ? 'Administrator' : 'Operator',
			loggedInAt: new Date().toISOString(),
		},
	};
}

export function buildRoundcubeLoginUrl(email = '', domain = '') {
	const cleanEmail = String(email || '').trim().toLowerCase();
	const derivedDomain =
		String(domain || '').trim().toLowerCase() ||
		(cleanEmail.includes('@') ? cleanEmail.split('@')[1] : 'siliconpanel.com');
	const params = new URLSearchParams();
	if (cleanEmail) params.set('email', cleanEmail);
	if (derivedDomain) params.set('domain', derivedDomain);
	const qs = params.toString();
	return qs ? `/webmail?${qs}` : '/webmail';
}

export function validateWebmailCredentials({ email, password }) {
	const cleanEmail = String(email || '').trim().toLowerCase();
	const rawPass = String(password || '');
	if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
		return { ok: false, error: 'Enter a valid email address (e.g. demos@siliconpanel.com).' };
	}
	if (rawPass.length < 4) {
		return { ok: false, error: 'Password must be at least 4 characters.' };
	}
	const domain = cleanEmail.split('@')[1];
	return {
		ok: true,
		account: {
			email: cleanEmail,
			domain,
			imapHost: `mail.${domain}`,
			loggedInAt: new Date().toISOString(),
		},
	};
}

export function createInitialPanelState() {
	return {
		host: 'node-01.siliconempire.vps',
		os: 'Ubuntu 24.04 (x86_64)',
		panelVersion: 'v1.10.10',
		loadAverage: '0.10 / 0.05 / 0.01',
		uptime: '4 days',
		panelUrl: 'https://panel.siliconpanel.com:8443',
		diskTotalGb: 50,
		baseDiskUsedGb: 10.7,
		bandwidthUsedGb: 30,
		bandwidthTotalGb: 200,
		visitorsToday: 452,
		cpuUsagePct: 18,
		memoryUsedGb: 1.2,
		memoryTotalGb: 4.0,
		currentDir: HOME_DIRECTORY,
		serverSettings: {
			panelPort: 8443,
			timezone: 'UTC',
			language: 'en',
			releaseBranch: 'stable',
			phpCli: '8.3',
			phpVersions: ['8.2', '8.3', '8.4'],
			webmail: 'Roundcube',
			dbAlias: 'phpmyadmin',
			pmaSso: true,
			smtpRelayEnabled: false,
			smtpRelayHost: 'smtp.siliconempire.io:587',
			clamavEnabled: true,
			spamassassinEnabled: true,
			dnsClusterEnabled: false,
			dnsClusterHost: 'ns2.siliconempire.io',
			backupCompression: 'zstd',
			backupRetention: 3,
			remoteBackupType: 'sftp',
			remoteBackupHost: 'backup-01.siliconempire.io',
			sshJail: true,
			sftpJail: true,
			systemQuota: true,
			cgroupsEnabled: false,
			webTerminalEnabled: true,
			webTerminalPort: 8085,
			fileManagerEnabled: true,
			autoUpdates: true,
			apiEnabled: true,
			apiAllowedIps: '127.0.0.1, 198.51.100.24',
			demoMode: false,
		},
		domains: [
			{
				id: 'dom-1',
				domain: 'siliconpanel.com',
				ip: '198.51.100.24',
				phpVersion: '8.3',
				ssl: true,
				status: 'active',
				diskGb: 0.9,
				visitorsToday: 268,
				bandwidthGb: 16.4,
				subdomains: ['panel.siliconpanel.com', 'docs.siliconpanel.com'],
			},
			{
				id: 'dom-2',
				domain: 'siliconempire.io',
				ip: '198.51.100.24',
				phpVersion: '8.3',
				ssl: true,
				status: 'active',
				diskGb: 0.6,
				visitorsToday: 124,
				bandwidthGb: 9.8,
				subdomains: ['api.siliconempire.io'],
			},
			{
				id: 'dom-3',
				domain: 'demos.siliconpanel.com',
				ip: '198.51.100.24',
				phpVersion: '8.2',
				ssl: true,
				status: 'active',
				diskGb: 0.3,
				visitorsToday: 60,
				bandwidthGb: 3.8,
				subdomains: [],
			},
		],
		databases: [
			{ id: 'db-1', name: 'admin_silicon_core', user: 'admin_core', host: 'localhost', sizeMb: 142, engine: 'MariaDB 10.11' },
			{ id: 'db-2', name: 'admin_empire_crm', user: 'admin_crm', host: 'localhost', sizeMb: 88, engine: 'MariaDB 10.11' },
			{ id: 'db-3', name: 'admin_wp_portal', user: 'admin_wp', host: 'localhost', sizeMb: 64, engine: 'MariaDB 10.11' },
			{ id: 'db-4', name: 'admin_analytics', user: 'admin_metrics', host: 'localhost', sizeMb: 51, engine: 'MariaDB 10.11' },
			{ id: 'db-5', name: 'admin_mail_store', user: 'admin_mail', host: 'localhost', sizeMb: 29, engine: 'MariaDB 10.11' },
		],
		mailDomains: [
			{
				id: 'mdom-1',
				domain: 'siliconpanel.com',
				antiVirus: true,
				spamFilter: true,
				dkim: true,
				ssl: true,
				webmail: 'Roundcube',
				catchAll: '',
				rateLimit: 200,
				status: 'active',
			},
			{
				id: 'mdom-2',
				domain: 'siliconempire.io',
				antiVirus: true,
				spamFilter: true,
				dkim: true,
				ssl: true,
				webmail: 'Roundcube',
				catchAll: 'admin@siliconempire.io',
				rateLimit: 500,
				status: 'active',
			},
			{
				id: 'mdom-3',
				domain: 'demos.siliconpanel.com',
				antiVirus: true,
				spamFilter: true,
				dkim: false,
				ssl: false,
				webmail: 'Roundcube',
				catchAll: '',
				rateLimit: 100,
				status: 'active',
			},
		],
		mailAccounts: [
			{
				id: 'mail-1',
				email: 'demos@siliconpanel.com',
				domain: 'siliconpanel.com',
				quotaMb: 2048,
				unlimitedQuota: false,
				usedMb: 184,
				rateLimit: 200,
				status: 'active',
				unreadCount: 4,
				aliases: ['hello@siliconpanel.com'],
				forwardTo: [],
				doNotStoreForwarded: false,
				autoReply: {
					enabled: false,
					subject: '',
					message: '',
				},
				messages: [
					{ id: 'msg-101', from: 'billing@siliconempire.io', subject: 'Invoice #SP-4821 Paid', snippet: 'Your monthly dedicated node renewal has cleared.', time: '14m ago', unread: true },
					{ id: 'msg-102', from: 'alerts@node-01.siliconempire.vps', subject: 'SSL Certificate Renewed', snippet: 'Let’s Encrypt TLS certificate for siliconpanel.com renewed cleanly.', time: '1h ago', unread: true },
					{ id: 'msg-103', from: 'ops@siliconempire.io', subject: 'Backup Verification Passed', snippet: 'Snapshot admin.2026-11-17_09-00.tar.zst checksum OK.', time: '3h ago', unread: true },
					{ id: 'msg-104', from: 'support@siliconpanel.com', subject: 'Welcome to Silicon Panel Mail', snippet: 'DKIM, SPF, and Dovecot TLS are configured for this mailbox.', time: '1d ago', unread: true },
				],
			},
			{
				id: 'mail-2',
				email: 'admin@siliconempire.io',
				domain: 'siliconempire.io',
				quotaMb: 5120,
				unlimitedQuota: false,
				usedMb: 640,
				rateLimit: 500,
				status: 'active',
				unreadCount: 12,
				aliases: ['root@siliconempire.io', 'ops@siliconempire.io'],
				forwardTo: ['demos@siliconpanel.com'],
				doNotStoreForwarded: false,
				autoReply: {
					enabled: true,
					subject: 'Silicon Empire Support Received',
					message: 'Thank you for contacting Silicon Empire Ltd. Our operations desk will respond within 2 hours.',
				},
				messages: [
					{ id: 'msg-201', from: 'security@siliconempire.io', subject: 'Fail2Ban Daily Summary', snippet: '14 SSH probes mitigated on node-01.siliconempire.vps.', time: '22m ago', unread: true },
					{ id: 'msg-202', from: 'deploy@siliconempire.io', subject: 'Release v1.10.10 Live', snippet: 'All health checks green across production web workers.', time: '2h ago', unread: true },
					{ id: 'msg-203', from: 'dns@siliconempire.io', subject: 'DNSSEC Zone Signed', snippet: 'DS record published for siliconempire.io.', time: '5h ago', unread: true },
				],
			},
			{
				id: 'mail-3',
				email: 'noreply@siliconpanel.com',
				domain: 'siliconpanel.com',
				quotaMb: 0,
				unlimitedQuota: true,
				usedMb: 42,
				rateLimit: 300,
				status: 'active',
				unreadCount: 2,
				aliases: [],
				forwardTo: ['demos@siliconpanel.com'],
				doNotStoreForwarded: false,
				autoReply: {
					enabled: false,
					subject: '',
					message: '',
				},
				messages: [
					{ id: 'msg-301', from: 'mailer-daemon@node-01.siliconempire.vps', subject: 'Daily SMTP Queue Digest', snippet: '0 bounced messages, 184 delivered via TLS 1.3.', time: '45m ago', unread: true },
					{ id: 'msg-302', from: 'cron@node-01.siliconempire.vps', subject: 'Cron Queue Completed', snippet: 'All scheduled maintenance queues finished with exit code 0.', time: '4h ago', unread: true },
				],
			},
		],
		files: [
			{
				id: 'home-1',
				path: '/home/admin',
				name: 'web',
				type: 'dir',
				permissions: '0751',
				size: '4.0 KB',
				modified: '2h ago',
				content: '',
			},
			{
				id: 'home-2',
				path: '/home/admin',
				name: 'mail',
				type: 'dir',
				permissions: '0750',
				size: '4.0 KB',
				modified: '5h ago',
				content: '',
			},
			{
				id: 'home-3',
				path: '/home/admin',
				name: 'conf',
				type: 'dir',
				permissions: '0750',
				size: '4.0 KB',
				modified: '1d ago',
				content: '',
			},
			{
				id: 'home-4',
				path: '/home/admin',
				name: 'tmp',
				type: 'dir',
				permissions: '0755',
				size: '4.0 KB',
				modified: '1d ago',
				content: '',
			},
			{
				id: 'home-5',
				path: '/home/admin',
				name: '.bashrc',
				type: 'file',
				permissions: '0644',
				size: '3.7 KB',
				modified: '4d ago',
				content: '# Silicon Panel admin shell profile\nexport PATH="$HOME/bin:$PATH"\n',
			},
			{
				id: 'home-6',
				path: '/home/admin',
				name: '.profile',
				type: 'file',
				permissions: '0644',
				size: '807 B',
				modified: '4d ago',
				content: '# ~/.profile: executed by login shells\numask 022\n',
			},
			{
				id: 'web-1',
				path: '/home/admin/web',
				name: 'siliconpanel.com',
				type: 'dir',
				permissions: '0751',
				size: '4.0 KB',
				modified: '2h ago',
				content: '',
			},
			{
				id: 'web-2',
				path: '/home/admin/web',
				name: 'siliconempire.io',
				type: 'dir',
				permissions: '0751',
				size: '4.0 KB',
				modified: '1d ago',
				content: '',
			},
			{
				id: 'sp-1',
				path: '/home/admin/web/siliconpanel.com',
				name: 'public_html',
				type: 'dir',
				permissions: '0751',
				size: '4.0 KB',
				modified: '2h ago',
				content: '',
			},
			{
				id: 'file-1',
				path: '/home/admin/web/siliconpanel.com/public_html',
				name: 'index.html',
				type: 'file',
				permissions: '0644',
				size: '4.2 KB',
				modified: '2h ago',
				content: '<!doctype html>\n<html lang="en">\n  <head><title>Silicon Panel</title></head>\n  <body><h1>Powered by Silicon Empire Ltd</h1></body>\n</html>',
			},
			{
				id: 'file-2',
				path: '/home/admin/web/siliconpanel.com/public_html',
				name: 'robots.txt',
				type: 'file',
				permissions: '0644',
				size: '128 B',
				modified: '1d ago',
				content: 'User-agent: *\nAllow: /',
			},
			{
				id: 'file-3',
				path: '/home/admin/web/siliconpanel.com/public_html',
				name: 'assets',
				type: 'dir',
				permissions: '0755',
				size: '4.0 KB',
				modified: '2d ago',
				content: '',
			},
			{
				id: 'file-4',
				path: '/home/admin/web/siliconpanel.com/public_html',
				name: '.htaccess',
				type: 'file',
				permissions: '0644',
				size: '612 B',
				modified: '3d ago',
				content: 'RewriteEngine On\nRewriteCond %{HTTPS} off\nRewriteRule ^(.*)$ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]',
			},
		],
		ftpAccounts: [
			{ id: 'ftp-1', username: 'admin_web', domain: 'siliconpanel.com', path: '/home/admin/web/siliconpanel.com/public_html' },
			{ id: 'ftp-2', username: 'empire_deploy', domain: 'siliconempire.io', path: '/home/admin/web/siliconempire.io/public_html' },
		],
		dnsRecords: [
			{ id: 'dns-1', domain: 'siliconpanel.com', record: '@', type: 'A', value: '198.51.100.24', ttl: 14400 },
			{ id: 'dns-2', domain: 'siliconpanel.com', record: 'www', type: 'CNAME', value: 'siliconpanel.com.', ttl: 14400 },
			{ id: 'dns-3', domain: 'siliconpanel.com', record: 'mail', type: 'A', value: '198.51.100.24', ttl: 14400 },
			{ id: 'dns-4', domain: 'siliconpanel.com', record: '@', type: 'MX', value: 'mail.siliconpanel.com.', ttl: 14400 },
		],
		redirects: [
			{ id: 'red-1', source: 'http://siliconpanel.com', target: 'https://siliconpanel.com', code: '301' },
		],
		backups: [
			{ id: 'bkp-1', filename: 'admin.2026-11-17_09-00.tar.zst', size: '1.84 GB', createdAt: '2h ago', type: 'Full Snapshot' },
		],
		users: [
			{ id: 'usr-1', username: 'admin', email: 'admin@siliconempire.io', role: 'Administrator', pkg: 'default', status: 'active' },
			{ id: 'usr-2', username: 'mainul', email: 'mainul@siliconpanel.com', role: 'Administrator', pkg: 'empire-pro', status: 'active' },
			{ id: 'usr-3', username: 'deploy', email: 'deploy@siliconempire.io', role: 'User', pkg: 'standard', status: 'active' },
		],
		cronJobs: [
			{
				id: 'cron-1',
				schedule: '0 2 * * *',
				command: 'sudo /usr/local/siliconpanel/bin/v-backup-users',
				label: 'Nightly User Backups',
				status: 'active',
			},
			{
				id: 'cron-2',
				schedule: '*/15 * * * *',
				command: 'sudo /usr/local/siliconpanel/bin/v-update-sys-queue letsencrypt',
				label: 'SSL Renewal Queue',
				status: 'active',
			},
			{
				id: 'cron-3',
				schedule: '0 4 * * 0',
				command: 'sudo /usr/local/siliconpanel/bin/v-update-sys-queue traffic',
				label: 'Weekly Bandwidth Rollup',
				status: 'active',
			},
		],
		firewallRules: [
			{ id: 'fw-1', action: 'ACCEPT', protocol: 'TCP', port: '8443', source: '0.0.0.0/0', comment: 'Silicon Panel HTTPS', enabled: true },
			{ id: 'fw-2', action: 'ACCEPT', protocol: 'TCP', port: '80,443', source: '0.0.0.0/0', comment: 'Nginx HTTP/HTTPS', enabled: true },
			{ id: 'fw-3', action: 'ACCEPT', protocol: 'TCP', port: '22', source: '0.0.0.0/0', comment: 'OpenSSH Jailed', enabled: true },
			{ id: 'fw-4', action: 'ACCEPT', protocol: 'TCP', port: '25,465,587,993', source: '0.0.0.0/0', comment: 'Exim & Dovecot Mail', enabled: true },
		],
		firewallBans: [
			{ id: 'ban-1', ip: '203.0.113.45', chain: 'SSH', reason: 'Fail2Ban brute-force (14 attempts)', bannedAt: '4h ago' },
			{ id: 'ban-2', ip: '192.0.2.88', chain: 'MAIL', reason: 'SMTP auth flood', bannedAt: '9h ago' },
		],
		services: [
			{ id: 'svc-1', name: 'apache2', label: 'web server', status: 'running', uptime: '19 hours', cpu: '0.0', memory: '475 MB', configFile: '/etc/apache2/apache2.conf', config: 'Timeout 30\nKeepAlive On\nMaxKeepAliveRequests 100\nKeepAliveTimeout 5' },
			{ id: 'svc-2', name: 'nginx', label: 'reverse proxy', status: 'running', uptime: '4 days', cpu: '0.2', memory: '148 MB', configFile: '/etc/nginx/nginx.conf', config: 'worker_processes auto;\nworker_connections 2048;\nclient_max_body_size 256m;\ngzip on;' },
			{ id: 'svc-3', name: 'php8.3-fpm', label: 'php-fpm backend', status: 'running', uptime: '4 days', cpu: '0.4', memory: '312 MB', configFile: '/etc/php/8.3/fpm/php.ini', config: 'memory_limit = 512M\nupload_max_filesize = 128M\npost_max_size = 128M\nmax_execution_time = 60' },
			{ id: 'svc-4', name: 'bind9', label: 'dns server', status: 'running', uptime: '2 days', cpu: '0.0', memory: '137 MB', configFile: '/etc/bind/named.conf.options', config: 'recursion no;\nallow-transfer { none; };\ndnssec-validation auto;' },
			{ id: 'svc-5', name: 'clamav-daemon', label: 'email anti-virus', status: 'running', uptime: '4 days', cpu: '0.0', memory: '1014 MB', configFile: '/etc/clamav/clamd.conf', config: 'MaxThreads 4\nMaxFileSize 100M\nScanMail true' },
			{ id: 'svc-6', name: 'spamassassin', label: 'email anti-spam', status: 'running', uptime: '4 days', cpu: '0.1', memory: '196 MB', configFile: '/etc/spamassassin/local.cf', config: 'required_score 5.0\nrewrite_header Subject [SPAM]' },
			{ id: 'svc-7', name: 'cron', label: 'job scheduler', status: 'running', uptime: '4 days', cpu: '0.0', memory: '0 MB', configFile: '/etc/crontab', config: 'SHELL=/bin/sh\nPATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin' },
			{ id: 'svc-8', name: 'dovecot', label: 'imap/pop3 server', status: 'running', uptime: '2 days', cpu: '0.0', memory: '18 MB', configFile: '/etc/dovecot/dovecot.conf', config: 'protocols = imap pop3 sieve\nssl = required\nssl_min_protocol = TLSv1.2' },
			{ id: 'svc-9', name: 'exim4', label: 'mail server', status: 'running', uptime: '2 days', cpu: '0.0', memory: '17 MB', configFile: '/etc/exim4/exim4.conf.template', config: 'smtp_accept_max = 100\nmessage_size_limit = 50M\ntls_advertise_hosts = *' },
			{ id: 'svc-10', name: 'fail2ban', label: 'brute-force protection', status: 'running', uptime: '4 days', cpu: '0.0', memory: '143 MB', configFile: '/etc/fail2ban/jail.local', config: 'bantime = 600\nfindtime = 600\nmaxretry = 5' },
			{ id: 'svc-11', name: 'iptables', label: 'firewall', status: 'running', uptime: '0 minutes', cpu: '0.0', memory: '0 MB', configFile: '/usr/local/siliconpanel/data/firewall/rules.conf', config: 'POLICY_INPUT=DROP\nPOLICY_OUTPUT=ACCEPT' },
			{ id: 'svc-12', name: 'mariadb', label: 'database server', status: 'running', uptime: '4 days', cpu: '0.1', memory: '808 MB', configFile: '/etc/mysql/mariadb.conf.d/50-server.cnf', config: 'max_connections = 200\ninnodb_buffer_pool_size = 512M\nmax_allowed_packet = 64M' },
			{ id: 'svc-13', name: 'vsftpd', label: 'ftp server', status: 'running', uptime: '4 days', cpu: '0.0', memory: '12 MB', configFile: '/etc/vsftpd.conf', config: 'anonymous_enable=NO\nlocal_enable=YES\nchroot_local_user=YES\nssl_enable=YES' },
			{ id: 'svc-14', name: 'ssh', label: 'openssh server', status: 'running', uptime: '4 days', cpu: '0.0', memory: '18 MB', configFile: '/etc/ssh/sshd_config', config: 'Port 22\nPermitRootLogin prohibit-password\nPasswordAuthentication yes' },
		],
		systemIps: [
			{ id: 'ip-1', ip: '198.51.100.24', netmask: '255.255.255.0', iface: 'eth0', nat: '', owner: 'admin', status: 'shared', domains: 3 },
		],
		userPackages: [
			{ id: 'pkg-1', name: 'default', webDomains: 'Unlimited', mailAccounts: 'Unlimited', databases: 'Unlimited', diskQuota: '50 GB', bandwidth: '200 GB', backups: 3 },
			{ id: 'pkg-2', name: 'empire-pro', webDomains: '25', mailAccounts: '50', databases: '25', diskQuota: '25 GB', bandwidth: '100 GB', backups: 5 },
			{ id: 'pkg-3', name: 'standard', webDomains: '5', mailAccounts: '10', databases: '5', diskQuota: '10 GB', bandwidth: '50 GB', backups: 1 },
		],
		systemUpdates: [
			{ id: 'upd-1', pkg: 'siliconpanel', description: 'Silicon Panel Core Control Plane', current: '1.10.10', latest: '1.10.10', status: 'up-to-date' },
			{ id: 'upd-2', pkg: 'siliconpanel-nginx', description: 'Internal Control Panel NGINX Engine', current: '1.27.3', latest: '1.27.4', status: 'update-available' },
			{ id: 'upd-3', pkg: 'siliconpanel-php', description: 'Internal Control Panel PHP Runtime', current: '8.3.14', latest: '8.3.16', status: 'update-available' },
			{ id: 'upd-4', pkg: 'nginx', description: 'NGINX Edge Reverse Proxy', current: '1.26.2', latest: '1.26.2', status: 'up-to-date' },
			{ id: 'upd-5', pkg: 'mariadb-server', description: 'MariaDB Relational Database Engine', current: '10.11.9', latest: '10.11.10', status: 'update-available' },
			{ id: 'upd-6', pkg: 'fail2ban', description: 'Intrusion Prevention Daemon', current: '1.1.0', latest: '1.1.0', status: 'up-to-date' },
		],
		authLogs: [
			{ id: 'auth-1', user: 'admin', ip: '198.51.100.12', status: 'success', agent: 'Silicon Panel Web Session', time: '12m ago' },
			{ id: 'auth-2', user: 'mainul', ip: '198.51.100.12', status: 'success', agent: 'SSH Key Auth (ed25519)', time: '3h ago' },
			{ id: 'auth-3', user: 'root', ip: '203.0.113.45', status: 'failed', agent: 'Blocked by Fail2Ban SSH jail', time: '4h ago' },
		],
		alerts: [
			{
				id: 'alt-1',
				title: 'Automatic snapshot completed',
				detail: 'Archive admin.2026-11-17_09-00.tar.zst verified cleanly on local storage.',
				severity: 'info',
				time: '2h ago',
				acknowledged: false,
			},
			{
				id: 'alt-2',
				title: 'Fail2Ban mitigated 14 SSH probes',
				detail: 'Source IPs added to temporary ipset jail via v-add-firewall-ban.',
				severity: 'warning',
				time: '4h ago',
				acknowledged: false,
			},
		],
		empireFeed: [
			{
				id: 'feed-1',
				title: 'Security Shield 2.6 Active',
				subtitle: 'Micro-kernel hardened',
			},
			{
				id: 'feed-2',
				title: 'PHP 8.3 & Node 22',
				subtitle: 'Runtime updated',
			},
		],
		auditLog: [
			{
				id: 'log-1',
				icon: 'file',
				message: 'Backup archive created',
				time: '2h ago',
			},
			{
				id: 'log-2',
				icon: 'user-plus',
				message: 'Mailbox configured: demos@siliconpanel.com',
				time: '5h ago',
			},
		],
	};
}

export function computeKpis(state) {
	const activeDomains = state.domains.filter((d) => d.status === 'active').length;
	const domainDisk = state.domains.reduce((sum, d) => sum + (Number(d.diskGb) || 0), 0);
	const diskUsedGb = Number((state.baseDiskUsedGb + domainDisk).toFixed(1));
	const diskPercent = Math.min(100, Math.round((diskUsedGb / state.diskTotalGb) * 100));
	const databasesCount = state.databases.length;
	const databaseUsedMb = state.databases.reduce((sum, db) => sum + (Number(db.sizeMb) || 0), 0);
	const mailAccountsCount = state.mailAccounts.length;
	const mailUsedMb = state.mailAccounts.reduce((sum, m) => sum + (Number(m.usedMb) || 0), 0);
	const bandwidthPercent = Math.min(
		100,
		Math.round((state.bandwidthUsedGb / state.bandwidthTotalGb) * 100),
	);
	const unreadAlertsCount = state.alerts.filter((a) => !a.acknowledged).length;

	return {
		activeDomains,
		totalDomains: state.domains.length,
		diskUsedGb,
		diskTotalGb: state.diskTotalGb,
		diskPercent,
		databasesCount,
		databaseUsedMb,
		mailAccountsCount,
		mailUsedMb,
		bandwidthUsedGb: state.bandwidthUsedGb,
		bandwidthTotalGb: state.bandwidthTotalGb,
		bandwidthPercent,
		unreadAlertsCount,
	};
}

export function computeSiteStats(state) {
	const rows = state.domains.map((d) => ({
		id: d.id,
		domain: d.domain,
		status: d.status,
		ssl: d.ssl,
		visitorsToday: Number(d.visitorsToday) || 0,
		bandwidthGb: Number(d.bandwidthGb) || 0,
		diskGb: Number(d.diskGb) || 0,
	}));
	const totalVisitors = rows.reduce((sum, r) => sum + r.visitorsToday, 0) || state.visitorsToday;
	const totalBandwidthGb = Number(
		rows.reduce((sum, r) => sum + r.bandwidthGb, 0).toFixed(1),
	);
	return {
		totalVisitors,
		totalBandwidthGb,
		activeSites: rows.filter((r) => r.status === 'active').length,
		rows,
	};
}

export function listDirectoryFiles(state, dir = state.currentDir || HOME_DIRECTORY) {
	const targetDir = String(dir || HOME_DIRECTORY).replace(/\/+$/, '') || HOME_DIRECTORY;
	return state.files.filter((f) => f.path === targetDir);
}

export function setCurrentDir(state, dir) {
	const clean = String(dir || HOME_DIRECTORY).replace(/\/+$/, '');
	const safeDir = clean.startsWith(HOME_DIRECTORY) ? clean : HOME_DIRECTORY;
	return {
		...state,
		currentDir: safeDir,
	};
}

function appendAudit(state, message, icon = 'file') {
	const entry = {
		id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
		icon,
		message,
		time: 'Just now',
	};
	return [entry, ...state.auditLog].slice(0, 12);
}

export function addDomain(state, { domain, ip = '198.51.100.24', phpVersion = '8.3', ssl = true }) {
	const clean = String(domain || '').trim().toLowerCase();
	if (!clean?.includes('.')) {
		return { ok: false, error: 'Please enter a valid domain name (e.g. example.com).' };
	}
	if (state.domains.some((d) => d.domain === clean)) {
		return { ok: false, error: `Domain "${clean}" already exists.` };
	}
	const nextDomain = {
		id: `dom-${Date.now()}`,
		domain: clean,
		ip: ip.trim() || '198.51.100.24',
		phpVersion,
		ssl: Boolean(ssl),
		status: 'active',
		diskGb: 0.2,
		subdomains: [],
	};
	return {
		ok: true,
		state: {
			...state,
			domains: [nextDomain, ...state.domains],
			auditLog: appendAudit(state, `Web domain added: ${clean} (v-add-web-domain)`, 'globe'),
		},
	};
}

export function toggleDomainStatus(state, id) {
	const target = state.domains.find((d) => d.id === id);
	if (!target) return state;
	const nextStatus = target.status === 'active' ? 'suspended' : 'active';
	return {
		...state,
		domains: state.domains.map((d) => (d.id === id ? { ...d, status: nextStatus } : d)),
		auditLog: appendAudit(
			state,
			`Domain ${nextStatus}: ${target.domain}`,
			'globe',
		),
	};
}

export function toggleDomainSsl(state, id) {
	const target = state.domains.find((d) => d.id === id);
	if (!target) return state;
	const nextSsl = !target.ssl;
	return {
		...state,
		domains: state.domains.map((d) => (d.id === id ? { ...d, ssl: nextSsl } : d)),
		auditLog: appendAudit(
			state,
			`SSL ${nextSsl ? 'enabled' : 'disabled'} for ${target.domain}`,
			'shield',
		),
	};
}

export function deleteDomain(state, id) {
	const target = state.domains.find((d) => d.id === id);
	if (!target) return state;
	return {
		...state,
		domains: state.domains.filter((d) => d.id !== id),
		auditLog: appendAudit(state, `Web domain removed: ${target.domain}`, 'globe'),
	};
}

export function addSubdomain(state, { domainId, prefix }) {
	const cleanPrefix = String(prefix || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
	const target = state.domains.find((d) => d.id === domainId);
	if (!target) return { ok: false, error: 'Select a valid parent domain.' };
	if (!cleanPrefix) return { ok: false, error: 'Enter a valid subdomain prefix (e.g. blog).' };
	const full = `${cleanPrefix}.${target.domain}`;
	if (target.subdomains.includes(full)) {
		return { ok: false, error: `Subdomain "${full}" already exists.` };
	}
	return {
		ok: true,
		state: {
			...state,
			domains: state.domains.map((d) =>
				d.id === domainId ? { ...d, subdomains: [...d.subdomains, full] } : d,
			),
			auditLog: appendAudit(state, `Subdomain created: ${full}`, 'globe'),
		},
	};
}

export function addDatabase(state, { name, user, engine = 'MariaDB 10.11' }) {
	const cleanName = String(name || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
	const cleanUser = String(user || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
	if (!cleanName || !cleanUser) {
		return { ok: false, error: 'Database name and username are required.' };
	}
	if (state.databases.some((db) => db.name === cleanName)) {
		return { ok: false, error: `Database "${cleanName}" already exists.` };
	}
	const nextDb = {
		id: `db-${Date.now()}`,
		name: cleanName,
		user: cleanUser,
		host: 'localhost',
		sizeMb: 4,
		engine,
	};
	return {
		ok: true,
		state: {
			...state,
			databases: [nextDb, ...state.databases],
			auditLog: appendAudit(state, `Database created: ${cleanName} (v-add-database)`, 'database'),
		},
	};
}

export function deleteDatabase(state, id) {
	const target = state.databases.find((db) => db.id === id);
	if (!target) return state;
	return {
		...state,
		databases: state.databases.filter((db) => db.id !== id),
		auditLog: appendAudit(state, `Database deleted: ${target.name}`, 'database'),
	};
}

function parseEmailList(raw, defaultDomain = '') {
	if (Array.isArray(raw)) {
		return raw.map((item) => String(item || '').trim().toLowerCase()).filter(Boolean);
	}
	return String(raw || '')
		.split(/[\n,;]+/)
		.map((item) => item.trim().toLowerCase())
		.filter(Boolean)
		.map((item) => (defaultDomain && !item.includes('@') ? `${item}@${defaultDomain}` : item));
}

export function computeMailDomainStats(state, domainName) {
	const accounts = (state.mailAccounts || []).filter((m) => m.domain === domainName);
	const diskUsedMb = Number(accounts.reduce((sum, m) => sum + (Number(m.usedMb) || 0), 0).toFixed(2));
	const unreadTotal = accounts.reduce((sum, m) => sum + (Number(m.unreadCount) || 0), 0);
	return {
		accountCount: accounts.length,
		diskUsedMb,
		unreadTotal,
	};
}

export function addMailDomain(
	state,
	{
		domain,
		antiVirus = true,
		spamFilter = true,
		dkim = true,
		ssl = true,
		webmail = 'Roundcube',
		catchAll = '',
		rateLimit = 200,
	},
) {
	const clean = String(domain || '').trim().toLowerCase();
	if (!clean?.includes('.') || !/^[a-z0-9.-]+$/.test(clean)) {
		return { ok: false, error: 'Enter a valid mail domain (e.g. mail.example.com).' };
	}
	if ((state.mailDomains || []).some((d) => d.domain === clean)) {
		return { ok: false, error: `Mail domain "${clean}" already exists.` };
	}
	const nextDomain = {
		id: `mdom-${Date.now()}`,
		domain: clean,
		antiVirus: Boolean(antiVirus),
		spamFilter: Boolean(spamFilter),
		dkim: Boolean(dkim),
		ssl: Boolean(ssl),
		webmail: String(webmail || 'Roundcube').trim(),
		catchAll: String(catchAll || '').trim().toLowerCase(),
		rateLimit: Math.max(10, Number(rateLimit) || 200),
		status: 'active',
	};
	return {
		ok: true,
		state: {
			...state,
			mailDomains: [nextDomain, ...(state.mailDomains || [])],
			auditLog: appendAudit(state, `Mail domain added: ${clean} (v-add-mail-domain)`, 'globe'),
		},
	};
}

export function updateMailDomain(state, id, payload) {
	const target = (state.mailDomains || []).find((d) => d.id === id);
	if (!target) return { ok: false, error: 'Mail domain not found.' };
	const nextDomains = state.mailDomains.map((d) =>
		d.id === id
			? {
					...d,
					antiVirus: Boolean(payload.antiVirus ?? d.antiVirus),
					spamFilter: Boolean(payload.spamFilter ?? d.spamFilter),
					dkim: Boolean(payload.dkim ?? d.dkim),
					ssl: Boolean(payload.ssl ?? d.ssl),
					webmail: String(payload.webmail ?? d.webmail ?? 'Roundcube').trim(),
					catchAll: String(payload.catchAll ?? d.catchAll ?? '').trim().toLowerCase(),
					rateLimit: Math.max(10, Number(payload.rateLimit ?? d.rateLimit) || 200),
				}
			: d,
	);
	return {
		ok: true,
		state: {
			...state,
			mailDomains: nextDomains,
			auditLog: appendAudit(state, `Mail domain updated: ${target.domain}`, 'globe'),
		},
	};
}

export function toggleMailDomainStatus(state, id) {
	const target = (state.mailDomains || []).find((d) => d.id === id);
	if (!target) return state;
	const nextStatus = target.status === 'active' ? 'suspended' : 'active';
	return {
		...state,
		mailDomains: state.mailDomains.map((d) => (d.id === id ? { ...d, status: nextStatus } : d)),
		auditLog: appendAudit(state, `Mail domain ${nextStatus}: ${target.domain}`, 'globe'),
	};
}

export function deleteMailDomain(state, id) {
	const target = (state.mailDomains || []).find((d) => d.id === id);
	if (!target) return state;
	return {
		...state,
		mailDomains: state.mailDomains.filter((d) => d.id !== id),
		mailAccounts: state.mailAccounts.filter((m) => m.domain !== target.domain),
		auditLog: appendAudit(state, `Mail domain removed: ${target.domain}`, 'globe'),
	};
}

export function bulkControlMailDomains(state, ids, action) {
	const selected = new Set(ids || []);
	if (!selected.size) return state;
	if (action === 'delete') {
		const removedDomains = new Set(
			state.mailDomains.filter((d) => selected.has(d.id)).map((d) => d.domain),
		);
		return {
			...state,
			mailDomains: state.mailDomains.filter((d) => !selected.has(d.id)),
			mailAccounts: state.mailAccounts.filter((m) => !removedDomains.has(m.domain)),
			auditLog: appendAudit(state, `${selected.size} mail domain(s) deleted`, 'globe'),
		};
	}
	const nextStatus = action === 'suspend' ? 'suspended' : 'active';
	return {
		...state,
		mailDomains: state.mailDomains.map((d) =>
			selected.has(d.id) ? { ...d, status: nextStatus } : d,
		),
		auditLog: appendAudit(state, `${selected.size} mail domain(s) ${nextStatus}`, 'globe'),
	};
}

export function addMailAccount(
	state,
	{
		localPart,
		domain,
		quotaMb = 2048,
		unlimitedQuota = false,
		aliases = [],
		forwardTo = [],
		doNotStoreForwarded = false,
		autoReplyEnabled = false,
		autoReplySubject = '',
		autoReplyMessage = '',
		rateLimit = 200,
	},
) {
	const cleanLocal = String(localPart || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
	const cleanDomain = String(domain || '').trim().toLowerCase();
	if (!cleanLocal || !cleanDomain) {
		return { ok: false, error: 'Account name and domain are required.' };
	}
	const email = `${cleanLocal}@${cleanDomain}`;
	if (state.mailAccounts.some((m) => m.email === email)) {
		return { ok: false, error: `Mailbox "${email}" already exists.` };
	}
	const parsedAliases = parseEmailList(aliases, cleanDomain);
	const parsedForwards = parseEmailList(forwardTo);
	const nextMail = {
		id: `mail-${Date.now()}`,
		email,
		domain: cleanDomain,
		quotaMb: unlimitedQuota ? 0 : Math.max(0, Number(quotaMb) || 2048),
		unlimitedQuota: Boolean(unlimitedQuota) || Number(quotaMb) === 0,
		usedMb: 0,
		rateLimit: Math.max(10, Number(rateLimit) || 200),
		status: 'active',
		unreadCount: 0,
		aliases: parsedAliases,
		forwardTo: parsedForwards,
		doNotStoreForwarded: Boolean(doNotStoreForwarded),
		autoReply: {
			enabled: Boolean(autoReplyEnabled),
			subject: String(autoReplySubject || '').trim(),
			message: String(autoReplyMessage || '').trim(),
		},
		messages: [],
	};
	return {
		ok: true,
		state: {
			...state,
			mailAccounts: [nextMail, ...state.mailAccounts],
			auditLog: appendAudit(state, `Mailbox configured: ${email}`, 'user-plus'),
		},
	};
}

export function updateMailAccount(state, id, payload) {
	const target = state.mailAccounts.find((m) => m.id === id);
	if (!target) return { ok: false, error: 'Mailbox not found.' };
	const unlimited = Boolean(payload.unlimitedQuota);
	const parsedAliases = parseEmailList(payload.aliases ?? target.aliases, target.domain);
	const parsedForwards = parseEmailList(payload.forwardTo ?? target.forwardTo);
	const nextAccounts = state.mailAccounts.map((m) =>
		m.id === id
			? {
					...m,
					quotaMb: unlimited ? 0 : Math.max(64, Number(payload.quotaMb ?? m.quotaMb) || 2048),
					unlimitedQuota: unlimited,
					rateLimit: Math.max(10, Number(payload.rateLimit ?? m.rateLimit) || 200),
					aliases: parsedAliases,
					forwardTo: parsedForwards,
					doNotStoreForwarded: Boolean(payload.doNotStoreForwarded ?? m.doNotStoreForwarded),
					autoReply: {
						enabled: Boolean(payload.autoReplyEnabled ?? m.autoReply?.enabled),
						subject: String(payload.autoReplySubject ?? m.autoReply?.subject ?? '').trim(),
						message: String(payload.autoReplyMessage ?? m.autoReply?.message ?? '').trim(),
					},
				}
			: m,
	);
	return {
		ok: true,
		state: {
			...state,
			mailAccounts: nextAccounts,
			auditLog: appendAudit(state, `Mailbox updated: ${target.email}`, 'user-plus'),
		},
	};
}

export function toggleMailAccountStatus(state, id) {
	const target = state.mailAccounts.find((m) => m.id === id);
	if (!target) return state;
	const nextStatus = target.status === 'active' ? 'suspended' : 'active';
	return {
		...state,
		mailAccounts: state.mailAccounts.map((m) => (m.id === id ? { ...m, status: nextStatus } : m)),
		auditLog: appendAudit(state, `Mailbox ${nextStatus}: ${target.email}`, 'user-plus'),
	};
}

export function markMailAccountRead(state, id) {
	const target = state.mailAccounts.find((m) => m.id === id);
	if (!target) return state;
	return {
		...state,
		mailAccounts: state.mailAccounts.map((m) =>
			m.id === id
				? {
						...m,
						unreadCount: 0,
						messages: (m.messages || []).map((msg) => ({ ...msg, unread: false })),
					}
				: m,
		),
		auditLog: appendAudit(state, `Inbox marked read: ${target.email}`, 'file'),
	};
}

export function bulkControlMailAccounts(state, ids, action) {
	const selected = new Set(ids || []);
	if (!selected.size) return state;
	if (action === 'delete') {
		return {
			...state,
			mailAccounts: state.mailAccounts.filter((m) => !selected.has(m.id)),
			auditLog: appendAudit(state, `${selected.size} mailbox(es) deleted`, 'user-plus'),
		};
	}
	const nextStatus = action === 'suspend' ? 'suspended' : 'active';
	return {
		...state,
		mailAccounts: state.mailAccounts.map((m) =>
			selected.has(m.id) ? { ...m, status: nextStatus } : m,
		),
		auditLog: appendAudit(state, `${selected.size} mailbox(es) ${nextStatus}`, 'user-plus'),
	};
}

export function deleteMailAccount(state, id) {
	const target = state.mailAccounts.find((m) => m.id === id);
	if (!target) return state;
	return {
		...state,
		mailAccounts: state.mailAccounts.filter((m) => m.id !== id),
		auditLog: appendAudit(state, `Mailbox removed: ${target.email}`, 'user-plus'),
	};
}

export function addFileEntry(state, { name, type = 'file', content = '' }) {
	const cleanName = String(name || '').trim();
	const targetDir = state.currentDir || HOME_DIRECTORY;
	if (!cleanName) {
		return { ok: false, error: 'File or folder name is required.' };
	}
	if (state.files.some((f) => f.path === targetDir && f.name === cleanName)) {
		return { ok: false, error: `"${cleanName}" already exists in this directory.` };
	}
	const entry = {
		id: `file-${Date.now()}`,
		path: targetDir,
		name: cleanName,
		type,
		permissions: type === 'dir' ? '0755' : '0644',
		size: type === 'dir' ? '4.0 KB' : `${Math.max(1, content.length)} B`,
		modified: 'Just now',
		content,
	};
	return {
		ok: true,
		state: {
			...state,
			files: [entry, ...state.files],
			auditLog: appendAudit(
				state,
				`${type === 'dir' ? 'Directory' : 'File'} created: ${cleanName}`,
				'file',
			),
		},
	};
}

export function updateFileContent(state, id, content) {
	const target = state.files.find((f) => f.id === id);
	if (!target) return state;
	return {
		...state,
		files: state.files.map((f) =>
			f.id === id
				? {
						...f,
						content,
						size: `${Math.max(1, content.length)} B`,
						modified: 'Just now',
					}
				: f,
		),
		auditLog: appendAudit(state, `File saved: ${target.name}`, 'file'),
	};
}

export function deleteFileEntry(state, id) {
	const target = state.files.find((f) => f.id === id);
	if (!target) return state;
	return {
		...state,
		files: state.files.filter((f) => f.id !== id),
		auditLog: appendAudit(state, `Deleted ${target.name}`, 'file'),
	};
}

export function addFirewallRule(state, { action = 'ACCEPT', protocol = 'TCP', port, source = '0.0.0.0/0', comment = '' }) {
	const cleanPort = String(port || '').trim();
	if (!cleanPort) {
		return { ok: false, error: 'Port or port range is required.' };
	}
	const rule = {
		id: `fw-${Date.now()}`,
		action,
		protocol,
		port: cleanPort,
		source: source.trim() || '0.0.0.0/0',
		comment: comment.trim() || 'Custom rule',
		enabled: true,
	};
	return {
		ok: true,
		state: {
			...state,
			firewallRules: [rule, ...state.firewallRules],
			auditLog: appendAudit(state, `Firewall rule added: ${action} ${protocol}/${cleanPort}`, 'shield'),
		},
	};
}

export function toggleFirewallRule(state, id) {
	const target = state.firewallRules.find((r) => r.id === id);
	if (!target) return state;
	return {
		...state,
		firewallRules: state.firewallRules.map((r) =>
			r.id === id ? { ...r, enabled: !r.enabled } : r,
		),
		auditLog: appendAudit(
			state,
			`Firewall rule ${target.enabled ? 'suspended' : 'enabled'}: port ${target.port}`,
			'shield',
		),
	};
}

export function addDnsRecord(state, { domain, record, type = 'A', value, ttl = 14400 }) {
	const cleanRecord = String(record || '').trim();
	const cleanValue = String(value || '').trim();
	if (!cleanRecord || !cleanValue) {
		return { ok: false, error: 'Record host and target value are required.' };
	}
	const next = {
		id: `dns-${Date.now()}`,
		domain: domain || 'siliconpanel.com',
		record: cleanRecord,
		type,
		value: cleanValue,
		ttl: Number(ttl) || 14400,
	};
	return {
		ok: true,
		state: {
			...state,
			dnsRecords: [next, ...state.dnsRecords],
			auditLog: appendAudit(state, `DNS ${type} record added for ${next.domain}`, 'globe'),
		},
	};
}

export function addRedirectRule(state, { source, target, code = '301' }) {
	const cleanSource = String(source || '').trim();
	const cleanTarget = String(target || '').trim();
	if (!cleanSource || !cleanTarget) {
		return { ok: false, error: 'Both source and destination URLs are required.' };
	}
	const next = {
		id: `red-${Date.now()}`,
		source: cleanSource,
		target: cleanTarget,
		code,
	};
	return {
		ok: true,
		state: {
			...state,
			redirects: [next, ...state.redirects],
			auditLog: appendAudit(state, `Redirect ${code} configured: ${cleanSource} → ${cleanTarget}`, 'globe'),
		},
	};
}

export function createBackupSnapshot(state, note = 'Manual Snapshot') {
	const now = new Date();
	const stamp = now.toISOString().slice(0, 16).replace('T', '_').replace(':', '-');
	const backup = {
		id: `bkp-${Date.now()}`,
		filename: `admin.${stamp}.tar.zst`,
		size: '1.86 GB',
		createdAt: 'Just now',
		type: note,
	};
	return {
		...state,
		backups: [backup, ...state.backups],
		auditLog: appendAudit(state, 'Backup archive created', 'file'),
	};
}

export function installQuickApp(state, { appName, domain }) {
	const cleanApp = String(appName || '').trim();
	const cleanDomain = String(domain || '').trim();
	if (!cleanApp || !cleanDomain) {
		return { ok: false, error: 'Select both an application and target domain.' };
	}
	return {
		ok: true,
		state: {
			...state,
			auditLog: appendAudit(
				state,
				`${cleanApp} deployed to ${cleanDomain} (v-quick-install-app)`,
				'file',
			),
		},
	};
}

export function restartService(state, id) {
	const target = state.services.find((s) => s.id === id);
	if (!target) return state;
	return {
		...state,
		auditLog: appendAudit(state, `Service restarted: ${target.name}`, 'shield'),
	};
}

export function acknowledgeAlert(state, id) {
	return {
		...state,
		alerts: state.alerts.map((a) => (a.id === id ? { ...a, acknowledged: true } : a)),
	};
}

export function recordLoginAudit(state, username) {
	const cleanUser = String(username || '').trim() || 'admin';
	return {
		...state,
		auditLog: appendAudit(state, `Authenticated session: ${cleanUser} (v-log-user-login)`, 'shield'),
	};
}

export function updateServerSettings(state, payload) {
	const cleanHost = String(payload.host || '').trim().toLowerCase();
	if (!cleanHost?.includes('.') || !/^[a-z0-9.-]+$/.test(cleanHost)) {
		return { ok: false, error: 'Enter a valid server hostname (e.g. node-01.siliconempire.vps).' };
	}
	const portNum = Number(payload.panelPort);
	if (!Number.isInteger(portNum) || portNum < 1024 || portNum > 65535) {
		return { ok: false, error: 'Panel port must be an integer between 1024 and 65535.' };
	}
	const prev = state.serverSettings || {};
	const nextSettings = {
		...prev,
		...payload,
		panelPort: portNum,
		timezone: String(payload.timezone || prev.timezone || 'UTC').trim() || 'UTC',
		language: String(payload.language || prev.language || 'en').trim() || 'en',
		releaseBranch: payload.releaseBranch === 'beta' ? 'beta' : 'stable',
		phpCli: String(payload.phpCli || prev.phpCli || '8.3').trim() || '8.3',
		webmail: String(payload.webmail || prev.webmail || 'Roundcube').trim() || 'Roundcube',
		backupRetention: Math.max(1, Number(payload.backupRetention ?? prev.backupRetention ?? 3) || 3),
		webTerminalPort: Number(payload.webTerminalPort ?? prev.webTerminalPort ?? 8085) || 8085,
		autoUpdates: Boolean(payload.autoUpdates ?? prev.autoUpdates),
		apiEnabled: Boolean(payload.apiEnabled ?? prev.apiEnabled),
	};
	const nextPanelUrl = state.panelUrl.replace(/:\d+$/, `:${portNum}`);
	return {
		ok: true,
		state: {
			...state,
			host: cleanHost,
			panelUrl: nextPanelUrl,
			serverSettings: nextSettings,
			auditLog: appendAudit(
				state,
				`Server settings updated: ${cleanHost}:${portNum} (PHP ${nextSettings.phpCli})`,
				'shield',
			),
		},
	};
}

export function runServerMaintenance(state, action) {
	const labels = {
		'clear-cache': 'FastCGI & proxy cache purged (v-purge-nginx-cache)',
		'reload-services': 'Core server daemons reloaded cleanly',
		'sync-ssl': 'Panel TLS certificates verified & synced (v-update-host-certificate)',
		'sync-dns-cluster': 'Remote DNS cluster zones synchronized (v-sync-dns-cluster)',
		'run-queue': 'System background queue processed (v-update-sys-queue)',
	};
	const message = labels[action] || 'Server maintenance task completed';
	return {
		...state,
		auditLog: appendAudit(state, message, 'shield'),
	};
}

export function toggleServiceState(state, id) {
	const target = state.services.find((s) => s.id === id);
	if (!target) return state;
	const nextStatus = target.status === 'running' ? 'stopped' : 'running';
	return {
		...state,
		services: state.services.map((s) =>
			s.id === id
				? {
						...s,
						status: nextStatus,
						uptime: nextStatus === 'running' ? '0 minutes' : 'stopped',
					}
				: s,
		),
		auditLog: appendAudit(
			state,
			`Service ${nextStatus === 'running' ? 'started' : 'stopped'}: ${target.name}`,
			'shield',
		),
	};
}

export function bulkControlServices(state, ids, action) {
	const selected = new Set(ids || []);
	if (!selected.size) return state;
	const nextServices = state.services.map((s) => {
		if (!selected.has(s.id)) return s;
		if (action === 'stop') {
			return { ...s, status: 'stopped', uptime: 'stopped' };
		}
		return { ...s, status: 'running', uptime: '0 minutes' };
	});
	const verb = action === 'stop' ? 'stopped' : action === 'start' ? 'started' : 'restarted';
	return {
		...state,
		services: nextServices,
		auditLog: appendAudit(state, `${selected.size} service(s) ${verb} via bulk action`, 'shield'),
	};
}

export function updateServiceConfig(state, id, configText) {
	const target = state.services.find((s) => s.id === id);
	if (!target) return state;
	return {
		...state,
		services: state.services.map((s) => (s.id === id ? { ...s, config: String(configText || '') } : s)),
		auditLog: appendAudit(
			state,
			`Service config saved: ${target.name} (v-change-sys-service-config)`,
			'file',
		),
	};
}

export function rebootServer(state) {
	return {
		...state,
		uptime: '0 minutes',
		loadAverage: '0.04 / 0.02 / 0.01',
		services: state.services.map((s) => ({ ...s, status: 'running', uptime: '0 minutes' })),
		auditLog: appendAudit(state, `Server reboot initiated: ${state.host} (v-restart-system)`, 'shield'),
	};
}

export function addSystemIp(state, { ip, netmask = '255.255.255.0', iface = 'eth0', nat = '', owner = 'admin', status = 'shared' }) {
	const cleanIp = String(ip || '').trim();
	if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(cleanIp)) {
		return { ok: false, error: 'Enter a valid IPv4 address (e.g. 198.51.100.42).' };
	}
	if (state.systemIps.some((item) => item.ip === cleanIp)) {
		return { ok: false, error: `IP address "${cleanIp}" is already configured.` };
	}
	const entry = {
		id: `ip-${Date.now()}`,
		ip: cleanIp,
		netmask: String(netmask || '255.255.255.0').trim(),
		iface: String(iface || 'eth0').trim(),
		nat: String(nat || '').trim(),
		owner: String(owner || 'admin').trim(),
		status: status === 'dedicated' ? 'dedicated' : 'shared',
		domains: 0,
	};
	return {
		ok: true,
		state: {
			...state,
			systemIps: [...state.systemIps, entry],
			auditLog: appendAudit(state, `System IP added: ${cleanIp} on ${entry.iface} (v-add-sys-ip)`, 'globe'),
		},
	};
}

export function deleteSystemIp(state, id) {
	if (state.systemIps.length <= 1) return state;
	const target = state.systemIps.find((item) => item.id === id);
	if (!target) return state;
	return {
		...state,
		systemIps: state.systemIps.filter((item) => item.id !== id),
		auditLog: appendAudit(state, `System IP removed: ${target.ip} (v-delete-sys-ip)`, 'globe'),
	};
}

export function addUserPackage(state, { name, webDomains = '10', mailAccounts = '25', databases = '10', diskQuota = '20 GB', bandwidth = '100 GB', backups = 3 }) {
	const cleanName = String(name || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
	if (!cleanName) {
		return { ok: false, error: 'Enter a valid package name (letters, numbers, hyphens).' };
	}
	if (state.userPackages.some((p) => p.name === cleanName)) {
		return { ok: false, error: `Package "${cleanName}" already exists.` };
	}
	const pkg = {
		id: `pkg-${Date.now()}`,
		name: cleanName,
		webDomains: String(webDomains || '10').trim(),
		mailAccounts: String(mailAccounts || '25').trim(),
		databases: String(databases || '10').trim(),
		diskQuota: String(diskQuota || '20 GB').trim(),
		bandwidth: String(bandwidth || '100 GB').trim(),
		backups: Math.max(0, Number(backups) || 0),
	};
	return {
		ok: true,
		state: {
			...state,
			userPackages: [...state.userPackages, pkg],
			auditLog: appendAudit(state, `Hosting package created: ${cleanName} (v-add-user-package)`, 'file'),
		},
	};
}

export function deleteUserPackage(state, id) {
	const target = state.userPackages.find((p) => p.id === id);
	if (!target || target.name === 'default') return state;
	return {
		...state,
		userPackages: state.userPackages.filter((p) => p.id !== id),
		auditLog: appendAudit(state, `Hosting package removed: ${target.name} (v-delete-user-package)`, 'file'),
	};
}

export function applySystemUpdates(state, pkgId = null) {
	let updatedCount = 0;
	const nextUpdates = state.systemUpdates.map((item) => {
		if (pkgId && item.id !== pkgId) return item;
		if (item.status === 'update-available') {
			updatedCount += 1;
			return { ...item, current: item.latest, status: 'up-to-date' };
		}
		return item;
	});
	if (!updatedCount) return state;
	return {
		...state,
		systemUpdates: nextUpdates,
		auditLog: appendAudit(
			state,
			pkgId
				? `Package updated: ${state.systemUpdates.find((u) => u.id === pkgId)?.pkg}`
				: `Installed ${updatedCount} system update(s) (v-update-sys-hestia-all)`,
			'shield',
		),
	};
}

export function addFirewallBan(state, { ip, chain = 'SSH', reason = 'Manual block' }) {
	const cleanIp = String(ip || '').trim();
	if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(cleanIp)) {
		return { ok: false, error: 'Enter a valid IPv4 address to ban.' };
	}
	if (state.firewallBans.some((b) => b.ip === cleanIp)) {
		return { ok: false, error: `IP "${cleanIp}" is already banned.` };
	}
	const nextBan = {
		id: `ban-${Date.now()}`,
		ip: cleanIp,
		chain: String(chain || 'SSH').toUpperCase(),
		reason: String(reason || 'Manual block').trim(),
		bannedAt: 'Just now',
	};
	return {
		ok: true,
		state: {
			...state,
			firewallBans: [nextBan, ...state.firewallBans],
			auditLog: appendAudit(state, `IP banned (${nextBan.chain}): ${cleanIp} (v-add-firewall-ban)`, 'shield'),
		},
	};
}

export function removeFirewallBan(state, id) {
	const target = state.firewallBans.find((b) => b.id === id);
	if (!target) return state;
	return {
		...state,
		firewallBans: state.firewallBans.filter((b) => b.id !== id),
		auditLog: appendAudit(state, `IP unbanned: ${target.ip} (v-delete-firewall-ban)`, 'shield'),
	};
}

export function addPanelUser(state, { username, email, role = 'User', pkg = 'default' }) {
	const cleanUser = String(username || '').trim().toLowerCase();
	const cleanEmail = String(email || '').trim().toLowerCase();
	if (!cleanUser || !/^[a-z0-9._-]+$/.test(cleanUser)) {
		return { ok: false, error: 'Enter a valid username (letters, numbers, dots, underscores, or hyphens).' };
	}
	if (!cleanEmail?.includes('@') || !cleanEmail.includes('.')) {
		return { ok: false, error: 'Enter a valid email address for the user.' };
	}
	if (state.users.some((u) => u.username === cleanUser)) {
		return { ok: false, error: `User "${cleanUser}" already exists.` };
	}
	const nextUser = {
		id: `usr-${Date.now()}`,
		username: cleanUser,
		email: cleanEmail,
		role: role === 'Administrator' ? 'Administrator' : 'User',
		pkg: String(pkg || 'default').trim() || 'default',
		status: 'active',
	};
	return {
		ok: true,
		state: {
			...state,
			users: [nextUser, ...state.users],
			auditLog: appendAudit(state, `User created: ${cleanUser} (v-add-user)`, 'user-plus'),
		},
	};
}

export function togglePanelUserStatus(state, id) {
	const target = state.users.find((u) => u.id === id);
	if (!target || target.username === 'admin') return state;
	const nextStatus = target.status === 'active' ? 'suspended' : 'active';
	return {
		...state,
		users: state.users.map((u) => (u.id === id ? { ...u, status: nextStatus } : u)),
		auditLog: appendAudit(state, `User ${nextStatus}: ${target.username}`, 'user-plus'),
	};
}

export function deletePanelUser(state, id) {
	const target = state.users.find((u) => u.id === id);
	if (!target || target.username === 'admin') return state;
	return {
		...state,
		users: state.users.filter((u) => u.id !== id),
		auditLog: appendAudit(state, `User removed: ${target.username}`, 'user-plus'),
	};
}

export function addCronJob(state, { schedule, command, label = '' }) {
	const cleanSchedule = String(schedule || '').trim().replace(/\s+/g, ' ');
	const cleanCommand = String(command || '').trim();
	const parts = cleanSchedule.split(' ');
	if (parts.length !== 5) {
		return { ok: false, error: 'Enter a valid 5-field cron schedule (e.g. */15 * * * *).' };
	}
	if (!cleanCommand) {
		return { ok: false, error: 'Command to execute is required.' };
	}
	const nextCron = {
		id: `cron-${Date.now()}`,
		schedule: cleanSchedule,
		command: cleanCommand,
		label: String(label || '').trim() || 'Custom Cron Task',
		status: 'active',
	};
	return {
		ok: true,
		state: {
			...state,
			cronJobs: [nextCron, ...state.cronJobs],
			auditLog: appendAudit(state, `Cron job scheduled: ${cleanSchedule} (v-add-cron-job)`, 'file'),
		},
	};
}

export function toggleCronJobStatus(state, id) {
	const target = state.cronJobs.find((c) => c.id === id);
	if (!target) return state;
	const nextStatus = target.status === 'active' ? 'suspended' : 'active';
	return {
		...state,
		cronJobs: state.cronJobs.map((c) => (c.id === id ? { ...c, status: nextStatus } : c)),
		auditLog: appendAudit(state, `Cron job ${nextStatus}: ${target.label}`, 'file'),
	};
}

export function deleteCronJob(state, id) {
	const target = state.cronJobs.find((c) => c.id === id);
	if (!target) return state;
	return {
		...state,
		cronJobs: state.cronJobs.filter((c) => c.id !== id),
		auditLog: appendAudit(state, `Cron job deleted: ${target.label}`, 'file'),
	};
}
