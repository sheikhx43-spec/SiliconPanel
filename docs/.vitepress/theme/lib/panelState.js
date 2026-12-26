// docs/.vitepress/theme/lib/panelState.js
// SiliconPanel
// Created by MD MAINUL HASAN on 17/12/2026.
// Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.
// Website: https://siliconempire.co.uk/
// Privacy Policy: https://siliconempire.co.uk/privacy%20policy/
// Support: https://siliconempire.co.uk/support/
// License: GPLv3

export const PANEL_VERSION = '1.0.0';
export const PANEL_VERSION_TAG = `v${PANEL_VERSION}`;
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
		(cleanEmail.includes('@') ? cleanEmail.split('@')[1] : '');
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
		return { ok: false, error: 'Enter a valid email address (e.g. user@example.com).' };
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
		host: 'localhost',
		os: 'Linux',
		kernel: '',
		cpuModel: '',
		cpuCores: 1,
		panelVersion: PANEL_VERSION_TAG,
		loadAverage: '0.00 / 0.00 / 0.00',
		uptime: '—',
		panelUrl: '',
		hostCliAvailable: false,
		hostCliMode: 'preview',
		hostBinDir: '/usr/local/siliconpanel/bin',
		firewallStatus: 'unknown',
		firewallBackend: 'none',
		fail2banStatus: 'not-installed',
		fail2banJails: [],
		diskTotalGb: 0,
		baseDiskUsedGb: 0,
		diskUsedGb: 0,
		diskPercent: 0,
		bandwidthUsedGb: 0,
		bandwidthTotalGb: 0,
		visitorsToday: 0,
		cpuUsagePct: 0,
		memoryUsedGb: 0,
		memoryTotalGb: 0,
		currentDir: HOME_DIRECTORY,
		serverSettings: {
			panelPort: 8443,
			timezone: 'UTC',
			language: 'en',
			releaseBranch: 'stable',
			phpCli: '8.3',
			phpVersions: ['8.2', '8.3', '8.4'],
			webmail: 'Disabled',
			dbAlias: 'phpmyadmin',
			pmaSso: false,
			smtpRelayEnabled: false,
			smtpRelayHost: '',
			clamavEnabled: false,
			spamassassinEnabled: false,
			dnsClusterEnabled: false,
			dnsClusterHost: '',
			backupCompression: 'zstd',
			backupRetention: 3,
			remoteBackupType: 'local',
			remoteBackupHost: '',
			sshJail: true,
			sftpJail: true,
			systemQuota: false,
			cgroupsEnabled: false,
			webTerminalEnabled: false,
			webTerminalPort: 8085,
			fileManagerEnabled: true,
			autoUpdates: false,
			apiEnabled: false,
			apiAllowedIps: '127.0.0.1',
			demoMode: false,
		},
		domains: [],
		databases: [],
		mailDomains: [],
		mailAccounts: [],
		mailQueue: [],
		files: [],
		ftpAccounts: [],
		dnsRecords: [],
		redirects: [],
		backups: [],
		users: [
			{ id: 'usr-1', username: 'admin', email: '', role: 'Administrator', pkg: 'default', status: 'active' },
		],
		cronJobs: [],
		firewallRules: [],
		firewallBans: [],
		services: [],
		systemIps: [],
		liveNetworkInterfaces: [],
		userPackages: [
			{ id: 'pkg-1', name: 'default', webDomains: 'Unlimited', mailAccounts: 'Unlimited', databases: 'Unlimited', diskQuota: '50 GB', bandwidth: '200 GB', backups: 3 },
		],
		systemUpdates: [],
		sshKeys: [],
		accessKeys: [],
		authLogs: [],
		alerts: [],
		auditLog: [],
	};
}

export function computeKpis(state) {
	const domains = state.domains || [];
	const databases = state.databases || [];
	const mailAccounts = state.mailAccounts || [];
	const alerts = state.alerts || [];
	const activeDomains = domains.filter((d) => d.status === 'active').length;
	const domainDisk = domains.reduce((sum, d) => sum + (Number(d.diskGb) || 0), 0);
	const diskTotalGb = Number(state.diskTotalGb) || 0;
	const diskUsedGb =
		typeof state.diskUsedGb === 'number' && state.diskUsedGb > 0
			? Number(state.diskUsedGb.toFixed(1))
			: Number(((Number(state.baseDiskUsedGb) || 0) + domainDisk).toFixed(1));
	const diskPercent =
		typeof state.diskPercent === 'number'
			? Math.min(100, Math.max(0, state.diskPercent))
			: diskTotalGb > 0
				? Math.min(100, Math.round((diskUsedGb / diskTotalGb) * 100))
				: 0;
	const databasesCount = databases.length;
	const databaseUsedMb = databases.reduce((sum, db) => sum + (Number(db.sizeMb) || 0), 0);
	const mailAccountsCount = mailAccounts.length;
	const mailUsedMb = mailAccounts.reduce((sum, m) => sum + (Number(m.usedMb) || 0), 0);
	const bandwidthUsedGb = Number(state.bandwidthUsedGb) || 0;
	const bandwidthTotalGb = Number(state.bandwidthTotalGb) || 0;
	const bandwidthPercent =
		bandwidthTotalGb > 0 ? Math.min(100, Math.round((bandwidthUsedGb / bandwidthTotalGb) * 100)) : 0;
	const unreadAlertsCount = alerts.filter((a) => !a.acknowledged).length;

	return {
		activeDomains,
		totalDomains: domains.length,
		diskUsedGb,
		diskTotalGb,
		diskPercent,
		databasesCount,
		databaseUsedMb,
		mailAccountsCount,
		mailUsedMb,
		bandwidthUsedGb,
		bandwidthTotalGb,
		bandwidthPercent,
		unreadAlertsCount,
	};
}

export function computeSiteStats(state) {
	const rows = (state.domains || []).map((d) => ({
		id: d.id,
		domain: d.domain,
		status: d.status,
		ssl: d.ssl,
		visitorsToday: Number(d.visitorsToday) || 0,
		bandwidthGb: Number(d.bandwidthGb) || 0,
		diskGb: Number(d.diskGb) || 0,
	}));
	const totalVisitors = rows.reduce((sum, r) => sum + r.visitorsToday, 0) || Number(state.visitorsToday) || 0;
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

export function addDomain(state, { domain, ip = '127.0.0.1', phpVersion = '8.3', ssl = true }) {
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
		ip: ip.trim() || '127.0.0.1',
		phpVersion,
		ssl: Boolean(ssl),
		status: 'active',
		diskGb: 0,
		subdomains: [],
	};
	return {
		ok: true,
		state: {
			...state,
			domains: [nextDomain, ...state.domains],
			auditLog: appendAudit(state, `Web domain added: ${clean} (sp-add-web-domain)`, 'globe'),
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
	const cleanDomain = String(domain || '').trim().toLowerCase();
	const cleanRecord = String(record || '').trim();
	const cleanValue = String(value || '').trim();
	if (!cleanDomain || !cleanRecord || !cleanValue) {
		return { ok: false, error: 'Domain, record host, and target value are required.' };
	}
	const next = {
		id: `dns-${Date.now()}`,
		domain: cleanDomain,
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
		return { ok: false, error: 'Enter a valid server hostname (e.g. server.example.com).' };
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
		return { ok: false, error: 'Enter a valid IPv4 address (e.g. 10.0.0.10).' };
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
				: `Installed ${updatedCount} system update(s) (sp-update-sys)`,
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
