// docs/.vitepress/theme/lib/panelApi.js
// SiliconPanel
// Created by MD MAINUL HASAN on 17/12/2026.
// Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.
// Website: https://siliconempire.co.uk/
// Privacy Policy: https://siliconempire.co.uk/privacy%20policy/
// Support: https://siliconempire.co.uk/support/
// License: GPLv3
//
// Frontend API client for Silicon Panel real backend (/api/*)
// Holds optional bearer token strictly in JS memory (never localStorage) and uses HttpOnly cookies + CSRF header.

let memoryPanelToken = '';
let memoryWebmailToken = '';

export function setPanelToken(token) {
	memoryPanelToken = token || '';
}

export function setWebmailToken(token) {
	memoryWebmailToken = token || '';
}

async function requestJson(url, options = {}, scope = 'panel') {
	const headers = {
		'Content-Type': 'application/json',
		'X-Requested-With': 'SiliconPanel',
		...(options.headers || {}),
	};
	const token = scope === 'webmail' ? memoryWebmailToken : memoryPanelToken;
	if (token && !headers.Authorization) {
		headers.Authorization = `Bearer ${token}`;
	}
	const res = await fetch(url, {
		credentials: 'same-origin',
		...options,
		headers,
	});
	let data = null;
	try {
		data = await res.json();
	} catch {
		data = { ok: false, error: `Server responded with status ${res.status}` };
	}
	if (!res.ok) {
		return {
			ok: false,
			status: res.status,
			error: data?.error || `Request failed (${res.status})`,
			requires2fa: Boolean(data?.requires2fa),
			retryAfterSec: data?.retryAfterSec,
			rolledBack: Boolean(data?.rolledBack),
			cli: data?.cli || null,
		};
	}
	return data;
}

// --- Auth & Two-Factor (TOTP 2FA) ---
export const apiGetAuthStatus = () => requestJson('/api/auth/status', { method: 'GET' });
export const apiSetupAdmin = (password) =>
	requestJson('/api/auth/setup', { method: 'POST', body: JSON.stringify({ password }) });
export const apiLogin = (username, password, totpCode = '') =>
	requestJson('/api/auth/login', {
		method: 'POST',
		body: JSON.stringify({ username, password, ...(totpCode ? { totpCode } : {}) }),
	});
export const apiLogout = () => requestJson('/api/auth/logout', { method: 'POST' });
export const apiGet2faStatus = () => requestJson('/api/panel/auth/2fa/status', { method: 'GET' });
export const apiSetup2fa = () => requestJson('/api/panel/auth/2fa/setup', { method: 'POST' });
export const apiEnable2fa = (code) =>
	requestJson('/api/panel/auth/2fa/enable', { method: 'POST', body: JSON.stringify({ code }) });
export const apiDisable2fa = (code) =>
	requestJson('/api/panel/auth/2fa/disable', { method: 'POST', body: JSON.stringify({ code }) });

// --- Panel State, Telemetry, Repo CLI ---
export const apiGetPanelState = () => requestJson('/api/panel/state', { method: 'GET' });
export const apiGetTelemetry = () => requestJson('/api/panel/telemetry', { method: 'GET' });
export const apiGetCliCatalog = () => requestJson('/api/panel/cli-catalog', { method: 'GET' });
export const apiInspectCli = (cmd) =>
	requestJson(`/api/panel/cli-inspect/${encodeURIComponent(cmd)}`, { method: 'GET' });

// --- Domains ---
export const apiAddDomain = (payload) =>
	requestJson('/api/panel/domains', { method: 'POST', body: JSON.stringify(payload) });
export const apiUpdateDomain = (id, payload) =>
	requestJson(`/api/panel/domains/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) });
export const apiToggleDomainSsl = (id) =>
	requestJson(`/api/panel/domains/${encodeURIComponent(id)}/ssl`, { method: 'POST' });
export const apiToggleDomainStatus = (id) =>
	requestJson(`/api/panel/domains/${encodeURIComponent(id)}/toggle`, { method: 'POST' });
export const apiDeleteDomain = (id) =>
	requestJson(`/api/panel/domains/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const apiAddSubdomain = (domainId, prefix) =>
	requestJson(`/api/panel/domains/${encodeURIComponent(domainId)}/subdomains`, {
		method: 'POST',
		body: JSON.stringify({ prefix }),
	});
export const apiInstallQuickApp = (payload) =>
	requestJson('/api/panel/quick-app', { method: 'POST', body: JSON.stringify(payload) });

// --- Databases ---
export const apiAddDatabase = (payload) =>
	requestJson('/api/panel/databases', { method: 'POST', body: JSON.stringify(payload) });
export const apiChangeDatabasePassword = (id, password) =>
	requestJson(`/api/panel/databases/${encodeURIComponent(id)}/password`, {
		method: 'PATCH',
		body: JSON.stringify({ password }),
	});
export const apiDeleteDatabase = (id) =>
	requestJson(`/api/panel/databases/${encodeURIComponent(id)}`, { method: 'DELETE' });

// --- Mail Domains & Mail Accounts ---
export const apiAddMailDomain = (payload) =>
	requestJson('/api/panel/mail-domains', { method: 'POST', body: JSON.stringify(payload) });
export const apiUpdateMailDomain = (id, payload) =>
	requestJson(`/api/panel/mail-domains/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) });
export const apiToggleMailDomainStatus = (id) =>
	requestJson(`/api/panel/mail-domains/${encodeURIComponent(id)}/toggle`, { method: 'POST' });
export const apiDeleteMailDomain = (id) =>
	requestJson(`/api/panel/mail-domains/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const apiBulkMailDomains = (payload) =>
	requestJson('/api/panel/mail-domains/bulk', { method: 'POST', body: JSON.stringify(payload) });

export const apiAddMailAccount = (payload) =>
	requestJson('/api/panel/mail-accounts', { method: 'POST', body: JSON.stringify(payload) });
export const apiUpdateMailAccount = (id, payload) =>
	requestJson(`/api/panel/mail-accounts/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) });
export const apiToggleMailAccountStatus = (id) =>
	requestJson(`/api/panel/mail-accounts/${encodeURIComponent(id)}/toggle`, { method: 'POST' });
export const apiMarkMailRead = (id) =>
	requestJson(`/api/panel/mail-accounts/${encodeURIComponent(id)}/mark-read`, { method: 'POST' });
export const apiDeleteMailAccount = (id) =>
	requestJson(`/api/panel/mail-accounts/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const apiBulkMailAccounts = (payload) =>
	requestJson('/api/panel/mail-accounts/bulk', { method: 'POST', body: JSON.stringify(payload) });
export const apiFlushMailQueue = () =>
	requestJson('/api/panel/mail-queue', { method: 'DELETE' });

// --- Real File Manager ---
export const apiListFiles = (dir = '/home/admin') =>
	requestJson(`/api/panel/files?dir=${encodeURIComponent(dir)}`, { method: 'GET' });
export const apiReadFile = (filePath) =>
	requestJson(`/api/panel/files/read?path=${encodeURIComponent(filePath)}`, { method: 'GET' });
export const apiCreateFileEntry = (payload) =>
	requestJson('/api/panel/files/create', { method: 'POST', body: JSON.stringify(payload) });
export const apiSaveFile = (filePath, content) =>
	requestJson('/api/panel/files/save', { method: 'PUT', body: JSON.stringify({ path: filePath, content }) });
export const apiChmodFile = (filePath, mode) =>
	requestJson('/api/panel/files/chmod', { method: 'POST', body: JSON.stringify({ path: filePath, mode }) });
export const apiArchiveDir = (dir, name) =>
	requestJson('/api/panel/files/archive', { method: 'POST', body: JSON.stringify({ dir, name }) });
export const apiExtractArchive = (filePath, targetDir = '', currentDir = '') =>
	requestJson('/api/panel/files/extract', {
		method: 'POST',
		body: JSON.stringify({
			path: filePath,
			...(targetDir ? { targetDir } : {}),
			...(currentDir ? { currentDir } : {}),
		}),
	});
export function apiUploadFiles(dir, files, onProgress = null) {
	return new Promise((resolve) => {
		const list = Array.from(files || []);
		if (list.length === 0) {
			resolve({ ok: false, status: 400, error: 'Please select at least one file to upload.' });
			return;
		}
		const formData = new FormData();
		formData.append('dir', dir || '/home/admin');
		for (const file of list) {
			formData.append('files', file, file.name);
		}
		const xhr = new XMLHttpRequest();
		xhr.open('POST', `/api/panel/files/upload?dir=${encodeURIComponent(dir || '/home/admin')}`, true);
		xhr.withCredentials = true;
		xhr.setRequestHeader('X-Requested-With', 'SiliconPanel');
		if (memoryPanelToken) {
			xhr.setRequestHeader('Authorization', `Bearer ${memoryPanelToken}`);
		}
		xhr.upload.onprogress = (evt) => {
			if (typeof onProgress === 'function') {
				const total = evt.lengthComputable && evt.total > 0 ? evt.total : 0;
				const loaded = evt.loaded || 0;
				const percent = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
				onProgress({ loaded, total, percent });
			}
		};
		xhr.onload = () => {
			let data = null;
			try {
				data = JSON.parse(xhr.responseText || '{}');
			} catch {
				data = { ok: false, error: `Server responded with status ${xhr.status}` };
			}
			if (xhr.status >= 200 && xhr.status < 300 && data?.ok) {
				resolve(data);
				return;
			}
			resolve({
				ok: false,
				status: xhr.status,
				error: data?.error || `Upload failed (${xhr.status})`,
			});
		};
		xhr.onerror = () => {
			resolve({ ok: false, status: 0, error: 'Network error while uploading file(s).' });
		};
		xhr.onabort = () => {
			resolve({ ok: false, status: 0, error: 'Upload cancelled.' });
		};
		xhr.send(formData);
	});
}
export const apiDeleteFileEntry = (filePath) =>
	requestJson(`/api/panel/files?path=${encodeURIComponent(filePath)}`, { method: 'DELETE' });

// --- FTP Accounts ---
export const apiAddFtp = (payload) =>
	requestJson('/api/panel/ftp', { method: 'POST', body: JSON.stringify(payload) });
export const apiUpdateFtp = (id, payload) =>
	requestJson(`/api/panel/ftp/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) });
export const apiDeleteFtp = (id) =>
	requestJson(`/api/panel/ftp/${encodeURIComponent(id)}`, { method: 'DELETE' });

// --- Backups ---
export const apiCreateBackup = (label) =>
	requestJson('/api/panel/backups', { method: 'POST', body: JSON.stringify({ label }) });
export const apiRestoreBackup = (id) =>
	requestJson(`/api/panel/backups/${encodeURIComponent(id)}/restore`, { method: 'POST' });
export const apiDeleteBackup = (id) =>
	requestJson(`/api/panel/backups/${encodeURIComponent(id)}`, { method: 'DELETE' });

// --- DNS & Redirects ---
export const apiAddDns = (payload) =>
	requestJson('/api/panel/dns', { method: 'POST', body: JSON.stringify(payload) });
export const apiUpdateDns = (id, payload) =>
	requestJson(`/api/panel/dns/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) });
export const apiDeleteDns = (id) =>
	requestJson(`/api/panel/dns/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const apiAddRedirect = (payload) =>
	requestJson('/api/panel/redirects', { method: 'POST', body: JSON.stringify(payload) });
export const apiDeleteRedirect = (id) =>
	requestJson(`/api/panel/redirects/${encodeURIComponent(id)}`, { method: 'DELETE' });

// --- Users & Cron ---
export const apiAddUser = (payload) =>
	requestJson('/api/panel/users', { method: 'POST', body: JSON.stringify(payload) });
export const apiToggleUser = (id) =>
	requestJson(`/api/panel/users/${encodeURIComponent(id)}/toggle`, { method: 'POST' });
export const apiDeleteUser = (id) =>
	requestJson(`/api/panel/users/${encodeURIComponent(id)}`, { method: 'DELETE' });

export const apiAddCron = (payload) =>
	requestJson('/api/panel/cron', { method: 'POST', body: JSON.stringify(payload) });
export const apiToggleCron = (id) =>
	requestJson(`/api/panel/cron/${encodeURIComponent(id)}/toggle`, { method: 'POST' });
export const apiDeleteCron = (id) =>
	requestJson(`/api/panel/cron/${encodeURIComponent(id)}`, { method: 'DELETE' });

// --- Security: Firewall, Fail2Ban, SSH Keys, Access Keys ---
export const apiAddFirewallRule = (payload) =>
	requestJson('/api/panel/firewall/rules', { method: 'POST', body: JSON.stringify(payload) });
export const apiToggleFirewallRule = (id) =>
	requestJson(`/api/panel/firewall/rules/${encodeURIComponent(id)}/toggle`, { method: 'POST' });
export const apiDeleteFirewallRule = (id) =>
	requestJson(`/api/panel/firewall/rules/${encodeURIComponent(id)}`, { method: 'DELETE' });

export const apiAddBan = (payload) =>
	requestJson('/api/panel/firewall/bans', { method: 'POST', body: JSON.stringify(payload) });
export const apiRemoveBan = (id) =>
	requestJson(`/api/panel/firewall/bans/${encodeURIComponent(id)}`, { method: 'DELETE' });

export const apiAddSshKey = (payload) =>
	requestJson('/api/panel/ssh-keys', { method: 'POST', body: JSON.stringify(payload) });
export const apiDeleteSshKey = (id) =>
	requestJson(`/api/panel/ssh-keys/${encodeURIComponent(id)}`, { method: 'DELETE' });

export const apiAddAccessKey = (payload) =>
	requestJson('/api/panel/access-keys', { method: 'POST', body: JSON.stringify(payload) });
export const apiDeleteAccessKey = (id) =>
	requestJson(`/api/panel/access-keys/${encodeURIComponent(id)}`, { method: 'DELETE' });

// --- Services, Server Settings, IPs, Packages, Updates, Alerts ---
export const apiRestartService = (id) =>
	requestJson(`/api/panel/services/${encodeURIComponent(id)}/restart`, { method: 'POST' });
export const apiToggleService = (id) =>
	requestJson(`/api/panel/services/${encodeURIComponent(id)}/toggle`, { method: 'POST' });
export const apiBulkServices = (payload) =>
	requestJson('/api/panel/services/bulk', { method: 'POST', body: JSON.stringify(payload) });
export const apiSaveServiceConfig = (id, config) =>
	requestJson(`/api/panel/services/${encodeURIComponent(id)}/config`, { method: 'PUT', body: JSON.stringify({ config }) });

export const apiUpdateServerSettings = (payload) =>
	requestJson('/api/panel/server/settings', { method: 'PUT', body: JSON.stringify(payload) });
export const apiRunMaintenance = (action) =>
	requestJson('/api/panel/server/maintenance', { method: 'POST', body: JSON.stringify({ action }) });
export const apiRebootServer = () =>
	requestJson('/api/panel/server/reboot', { method: 'POST' });

export const apiAddIp = (payload) =>
	requestJson('/api/panel/ips', { method: 'POST', body: JSON.stringify(payload) });
export const apiDeleteIp = (id) =>
	requestJson(`/api/panel/ips/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const apiAddPackage = (payload) =>
	requestJson('/api/panel/packages', { method: 'POST', body: JSON.stringify(payload) });
export const apiDeletePackage = (id) =>
	requestJson(`/api/panel/packages/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const apiApplyUpdates = (pkgId, pkg = null) =>
	requestJson('/api/panel/updates/apply', {
		method: 'POST',
		body: JSON.stringify({ pkgId, ...(pkg ? { pkg } : {}) }),
	});
export const apiAckAlert = (id) =>
	requestJson(`/api/panel/alerts/${encodeURIComponent(id)}/ack`, { method: 'POST' });

// --- Roundcube Webmail ---
export const apiWebmailSession = () => requestJson('/api/webmail/session', { method: 'GET' }, 'webmail');
export const apiWebmailLogin = (payload) =>
	requestJson('/api/webmail/login', { method: 'POST', body: JSON.stringify(payload) }, 'webmail');
export const apiWebmailLogout = () => requestJson('/api/webmail/logout', { method: 'POST' }, 'webmail');
export const apiWebmailMessages = () => requestJson('/api/webmail/messages', { method: 'GET' }, 'webmail');
export const apiWebmailSend = (payload) =>
	requestJson('/api/webmail/send', { method: 'POST', body: JSON.stringify(payload) }, 'webmail');
export const apiWebmailSaveDraft = (payload) =>
	requestJson('/api/webmail/draft', { method: 'POST', body: JSON.stringify(payload) }, 'webmail');
export const apiWebmailUpdateMsg = (id, patch) =>
	requestJson(`/api/webmail/messages/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) }, 'webmail');
export const apiWebmailDeleteMsg = (id) =>
	requestJson(`/api/webmail/messages/${encodeURIComponent(id)}`, { method: 'DELETE' }, 'webmail');
