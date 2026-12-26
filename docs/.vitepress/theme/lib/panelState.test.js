// docs/.vitepress/theme/lib/panelState.test.js
// Silicon Panel — Pure Frontend Panel State Unit Tests
// Created by MD MAINUL HASAN on 25/12/2026.
// Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.
// Website: https://siliconempire.co.uk/
// Privacy Policy: https://siliconempire.co.uk/privacy%20policy/
// Support: https://siliconempire.co.uk/support/
// License: GPLv3

import assert from 'node:assert/strict';
import test from 'node:test';
import {
	acknowledgeAlert,
	addCronJob,
	addDatabase,
	addDnsRecord,
	addDomain,
	addFileEntry,
	addFirewallBan,
	addFirewallRule,
	addMailAccount,
	addMailDomain,
	addPanelUser,
	addSystemIp,
	addUserPackage,
	applySystemUpdates,
	bulkControlMailAccounts,
	bulkControlMailDomains,
	bulkControlServices,
	buildRoundcubeLoginUrl,
	computeKpis,
	computeMailDomainStats,
	computeSiteStats,
	createBackupSnapshot,
	createInitialPanelState,
	deleteCronJob,
	deleteDatabase,
	deleteDomain,
	deleteMailDomain,
	deletePanelUser,
	deleteSystemIp,
	deleteUserPackage,
	HOME_DIRECTORY,
	listDirectoryFiles,
	markMailAccountRead,
	PANEL_VERSION,
	PANEL_VERSION_TAG,
	rebootServer,
	recordLoginAudit,
	removeFirewallBan,
	resolveTheme,
	runServerMaintenance,
	setCurrentDir,
	toggleCronJobStatus,
	toggleDomainStatus,
	toggleMailAccountStatus,
	toggleMailDomainStatus,
	togglePanelUserStatus,
	toggleServiceState,
	updateMailAccount,
	updateMailDomain,
	updateServerSettings,
	updateServiceConfig,
	validateLoginCredentials,
	validateWebmailCredentials,
} from './panelState.js';

test('initial panel state is clean-slate with zero fake data and v1.0.0 version', () => {
	assert.equal(PANEL_VERSION, '1.0.0');
	assert.equal(PANEL_VERSION_TAG, 'v1.0.0');

	const state = createInitialPanelState();
	const kpis = computeKpis(state);

	assert.equal(state.panelVersion, 'v1.0.0');
	assert.equal(state.hostCliMode, 'preview');
	assert.equal(state.hostCliAvailable, false);
	assert.equal(kpis.activeDomains, 0);
	assert.equal(kpis.diskUsedGb, 0);
	assert.equal(kpis.diskTotalGb, 0);
	assert.equal(kpis.diskPercent, 0);
	assert.equal(kpis.databasesCount, 0);
	assert.equal(kpis.databaseUsedMb, 0);
	assert.equal(kpis.mailAccountsCount, 0);
	assert.equal(kpis.mailUsedMb, 0);
	assert.equal(kpis.bandwidthUsedGb, 0);
	assert.equal(kpis.bandwidthTotalGb, 0);
	assert.equal(kpis.bandwidthPercent, 0);
	assert.equal(kpis.unreadAlertsCount, 0);
	assert.equal(state.domains.length, 0);
	assert.equal(state.databases.length, 0);
	assert.equal(state.mailDomains.length, 0);
	assert.equal(state.mailAccounts.length, 0);
	assert.equal(state.firewallRules.length, 0);
	assert.equal(state.firewallBans.length, 0);
	assert.equal(state.services.length, 0);
	assert.equal(state.systemUpdates.length, 0);
	assert.equal(state.auditLog.length, 0);
});

test('resolveTheme defaults to dark and honors light preference', () => {
	assert.equal(resolveTheme(null), 'dark');
	assert.equal(resolveTheme('dark'), 'dark');
	assert.equal(resolveTheme('light'), 'light');
});

test('adding, suspending, and deleting a domain updates KPIs and audit log', () => {
	const initial = createInitialPanelState();
	const invalid = addDomain(initial, { domain: 'invalid-domain' });
	assert.equal(invalid.ok, false);

	const added = addDomain(initial, { domain: 'cloud.example.com' });
	assert.equal(added.ok, true);
	assert.equal(computeKpis(added.state).activeDomains, 1);
	assert.match(added.state.auditLog[0].message, /cloud\.example\.com/);
	assert.match(added.state.auditLog[0].message, /sp-add-web-domain/);

	const newId = added.state.domains[0].id;
	const suspended = toggleDomainStatus(added.state, newId);
	assert.equal(computeKpis(suspended).activeDomains, 0);

	const removed = deleteDomain(suspended, newId);
	assert.equal(removed.domains.length, 0);
});

test('adding and deleting a database updates database count and usage KPIs', () => {
	const initial = createInitialPanelState();
	const bad = addDatabase(initial, { name: '', user: '' });
	assert.equal(bad.ok, false);

	const added = addDatabase(initial, { name: 'admin_billing', user: 'admin_bill' });
	assert.equal(added.ok, true);
	assert.equal(computeKpis(added.state).databasesCount, 1);

	const removed = deleteDatabase(added.state, added.state.databases[0].id);
	assert.equal(computeKpis(removed).databasesCount, 0);
	assert.equal(computeKpis(removed).databaseUsedMb, 0);
});

test('adding mail account, DNS record, file entry, firewall rule, backup, and acknowledging alerts', () => {
	let state = createInitialPanelState();
	state.alerts = [
		{ id: 'alt-1', level: 'info', title: 'Test Notice', detail: 'System check', time: 'Just now', acknowledged: false },
	];

	const mailRes = addMailAccount(state, { localPart: 'support', domain: 'example.com' });
	assert.equal(mailRes.ok, true);
	state = mailRes.state;
	assert.equal(state.mailAccounts[0].email, 'support@example.com');
	assert.equal(computeKpis(state).mailAccountsCount, 1);

	const badDns = addDnsRecord(state, { domain: '', record: 'www', type: 'A', value: '10.0.0.10' });
	assert.equal(badDns.ok, false);
	const okDns = addDnsRecord(state, { domain: 'example.com', record: 'www', type: 'A', value: '10.0.0.10' });
	assert.equal(okDns.ok, true);
	state = okDns.state;
	assert.equal(state.dnsRecords[0].domain, 'example.com');

	const fileRes = addFileEntry(state, { name: 'health.json', type: 'file', content: '{"ok":true}' });
	assert.equal(fileRes.ok, true);
	state = fileRes.state;
	assert.equal(state.files[0].name, 'health.json');

	const fwRes = addFirewallRule(state, { action: 'ACCEPT', protocol: 'TCP', port: '8443' });
	assert.equal(fwRes.ok, true);
	state = fwRes.state;
	assert.equal(state.firewallRules[0].port, '8443');

	state = createBackupSnapshot(state, 'Pre-upgrade');
	assert.equal(state.backups.length, 1);
	assert.equal(state.auditLog[0].message, 'Backup archive created');

	assert.equal(computeKpis(state).unreadAlertsCount, 1);
	state = acknowledgeAlert(state, 'alt-1');
	assert.equal(computeKpis(state).unreadAlertsCount, 0);
});

test('validateLoginCredentials enforces required username, password length, and optional 2FA', () => {
	const noUser = validateLoginCredentials({ username: '   ', password: 'secret' });
	assert.equal(noUser.ok, false);
	assert.match(noUser.error, /Username is required/i);

	const shortPass = validateLoginCredentials({ username: 'admin', password: '123' });
	assert.equal(shortPass.ok, false);
	assert.match(shortPass.error, /at least 4 characters/i);

	const badTotp = validateLoginCredentials({
		username: 'admin',
		password: 'Password#2026',
		requireTotp: true,
		totp: '12ab',
	});
	assert.equal(badTotp.ok, false);
	assert.match(badTotp.error, /6-digit 2FA/i);

	const validRoot = validateLoginCredentials({
		username: 'admin',
		password: 'Password#2026',
		requireTotp: true,
		totp: '482910',
	});
	assert.equal(validRoot.ok, true);
	assert.equal(validRoot.session.displayName, 'Root Admin');
	assert.equal(validRoot.session.role, 'Administrator');

	const validUser = validateLoginCredentials({ username: 'mainul', password: 'Password#2026' });
	assert.equal(validUser.ok, true);
	assert.equal(validUser.session.displayName, 'mainul');

	const nextState = recordLoginAudit(createInitialPanelState(), validUser.session.username);
	assert.match(nextState.auditLog[0].message, /mainul/);
});

test('file manager defaults to empty home directory and confines navigation', () => {
	let state = createInitialPanelState();
	assert.equal(state.currentDir, HOME_DIRECTORY);
	assert.equal(listDirectoryFiles(state).length, 0);

	// Create a folder and navigate into it
	const mkDir = addFileEntry(state, { name: 'web', type: 'dir' });
	assert.equal(mkDir.ok, true);
	state = mkDir.state;
	assert.ok(listDirectoryFiles(state).some((f) => f.name === 'web' && f.type === 'dir'));

	state = setCurrentDir(state, '/home/admin/web');
	assert.equal(state.currentDir, '/home/admin/web');

	// Never escape above /home/admin
	state = setCurrentDir(state, '/etc');
	assert.equal(state.currentDir, HOME_DIRECTORY);

	const stats = computeSiteStats(state);
	assert.equal(stats.activeSites, 0);
	assert.equal(stats.totalVisitors, 0);
	assert.equal(stats.totalBandwidthGb, 0);
});

test('server settings validate inputs, update node config, and record maintenance tasks', () => {
	const initial = createInitialPanelState();
	initial.panelUrl = 'https://server.example.com:8443';
	assert.equal(initial.serverSettings.panelPort, 8443);

	const badHost = updateServerSettings(initial, {
		...initial.serverSettings,
		host: 'invalid host!',
	});
	assert.equal(badHost.ok, false);

	const badPort = updateServerSettings(initial, {
		...initial.serverSettings,
		host: 'node-02.example.com',
		panelPort: 80,
	});
	assert.equal(badPort.ok, false);

	const updated = updateServerSettings(initial, {
		host: 'node-02.example.com',
		panelPort: 8083,
		timezone: 'Asia/Dhaka',
		phpCli: '8.4',
		webmail: 'Roundcube',
		autoUpdates: false,
		apiEnabled: true,
	});
	assert.equal(updated.ok, true);
	assert.equal(updated.state.host, 'node-02.example.com');
	assert.equal(updated.state.panelUrl, 'https://server.example.com:8083');
	assert.equal(updated.state.serverSettings.timezone, 'Asia/Dhaka');
	assert.equal(updated.state.serverSettings.phpCli, '8.4');
	assert.match(updated.state.auditLog[0].message, /node-02\.example\.com:8083/);

	const purged = runServerMaintenance(updated.state, 'clear-cache');
	assert.match(purged.auditLog[0].message, /cache purged/i);
});

test('panel users and cron jobs validate, create, toggle, and delete safely', () => {
	let state = createInitialPanelState();
	state.users = [
		{ id: 'usr-1', username: 'admin', email: '', role: 'Administrator', pkg: 'default', status: 'active' },
	];
	assert.equal(state.users.length, 1);
	assert.equal(state.cronJobs.length, 0);

	const badUser = addPanelUser(state, { username: 'bad user!', email: 'x@y.com' });
	assert.equal(badUser.ok, false);

	const dupUser = addPanelUser(state, { username: 'admin', email: 'dup@example.com' });
	assert.equal(dupUser.ok, false);

	const addedUser = addPanelUser(state, {
		username: 'ops_web',
		email: 'ops@example.com',
		role: 'User',
		pkg: 'default',
	});
	assert.equal(addedUser.ok, true);
	state = addedUser.state;
	assert.equal(state.users.length, 2);

	// Admin user cannot be suspended or deleted
	const adminId = state.users.find((u) => u.username === 'admin').id;
	assert.equal(togglePanelUserStatus(state, adminId).users.find((u) => u.id === adminId).status, 'active');
	assert.equal(deletePanelUser(state, adminId).users.length, 2);

	const newUserId = state.users[0].id;
	state = togglePanelUserStatus(state, newUserId);
	assert.equal(state.users.find((u) => u.id === newUserId).status, 'suspended');
	state = deletePanelUser(state, newUserId);
	assert.equal(state.users.length, 1);

	const badCron = addCronJob(state, { schedule: '0 *', command: 'echo hi' });
	assert.equal(badCron.ok, false);

	const addedCron = addCronJob(state, {
		schedule: '*/5 * * * *',
		command: 'php /home/admin/artisan schedule:run',
		label: 'Laravel Scheduler',
	});
	assert.equal(addedCron.ok, true);
	state = addedCron.state;
	assert.equal(state.cronJobs.length, 1);

	const newCronId = state.cronJobs[0].id;
	state = toggleCronJobStatus(state, newCronId);
	assert.equal(state.cronJobs.find((c) => c.id === newCronId).status, 'suspended');
	state = deleteCronJob(state, newCronId);
	assert.equal(state.cronJobs.length, 0);
});

test('full server management supports bulk service controls, configs, IPs, packages, updates, bans, and reboot', () => {
	let state = createInitialPanelState();
	state.services = [
		{ id: 'svc-1', name: 'nginx', status: 'running', uptime: '2h', ramMb: 24, config: '' },
		{ id: 'svc-2', name: 'mariadb', status: 'running', uptime: '2h', ramMb: 68, config: '' },
	];
	state.systemIps = [
		{ id: 'ip-1', ip: '10.0.0.5', netmask: '255.255.255.0', iface: 'eth0', status: 'shared', owner: 'admin', domains: 0 },
	];
	state.userPackages = [
		{ id: 'pkg-1', name: 'default', webDomains: 'Unlimited', mailAccounts: 'Unlimited', databases: 'Unlimited', diskQuota: 'Unlimited', bandwidth: 'Unlimited', backups: 3 },
	];
	state.systemUpdates = [
		{ id: 'upd-1', pkg: 'openssl', current: '3.0.2-0ubuntu1.18', latest: '3.0.2-0ubuntu1.19', status: 'update-available' },
	];

	// Bulk stop & start services
	state = bulkControlServices(state, ['svc-1', 'svc-2'], 'stop');
	assert.equal(state.services.find((s) => s.id === 'svc-1').status, 'stopped');
	assert.equal(state.services.find((s) => s.id === 'svc-2').status, 'stopped');

	state = toggleServiceState(state, 'svc-1');
	assert.equal(state.services.find((s) => s.id === 'svc-1').status, 'running');

	// Edit service config
	state = updateServiceConfig(state, 'svc-1', 'worker_processes 1;');
	assert.equal(state.services.find((s) => s.id === 'svc-1').config, 'worker_processes 1;');

	// System IPs
	const badIp = addSystemIp(state, { ip: 'not-an-ip' });
	assert.equal(badIp.ok, false);
	const addedIp = addSystemIp(state, { ip: '10.0.0.42', iface: 'eth0', status: 'dedicated' });
	assert.equal(addedIp.ok, true);
	state = addedIp.state;
	assert.equal(state.systemIps.length, 2);
	state = deleteSystemIp(state, state.systemIps[1].id);
	assert.equal(state.systemIps.length, 1);

	// User packages
	const addedPkg = addUserPackage(state, { name: 'enterprise', diskQuota: '100 GB', bandwidth: '1 TB' });
	assert.equal(addedPkg.ok, true);
	state = addedPkg.state;
	assert.equal(state.userPackages.length, 2);
	// Default package is protected
	state = deleteUserPackage(state, 'pkg-1');
	assert.equal(state.userPackages.length, 2);
	state = deleteUserPackage(state, state.userPackages[1].id);
	assert.equal(state.userPackages.length, 1);

	// System updates use sp-update-sys command
	assert.ok(state.systemUpdates.some((u) => u.status === 'update-available'));
	state = applySystemUpdates(state);
	assert.ok(state.systemUpdates.every((u) => u.status === 'up-to-date'));
	assert.match(state.auditLog[0].message, /sp-update-sys/);

	// Fail2Ban banned IPs
	const banRes = addFirewallBan(state, { ip: '203.0.113.99', chain: 'SSH', reason: 'Scanner' });
	assert.equal(banRes.ok, true);
	state = banRes.state;
	assert.equal(state.firewallBans.length, 1);
	state = removeFirewallBan(state, state.firewallBans[0].id);
	assert.equal(state.firewallBans.length, 0);

	// Reboot server
	state = rebootServer(state);
	assert.equal(state.uptime, '0 minutes');
	assert.ok(state.services.every((s) => s.status === 'running'));
});

test('mail domains and mail accounts support domain switching stats, aliases, forwarding, auto-reply, unread badges, and bulk actions', () => {
	let state = createInitialPanelState();
	assert.equal(state.mailDomains.length, 0);
	assert.deepEqual(computeMailDomainStats(state, 'example.com'), {
		accountCount: 0,
		diskUsedMb: 0,
		unreadTotal: 0,
	});

	// Add & update mail domain
	const badDom = addMailDomain(state, { domain: 'not a domain' });
	assert.equal(badDom.ok, false);
	const addedDom = addMailDomain(state, {
		domain: 'example.co.uk',
		antiVirus: true,
		spamFilter: true,
		dkim: true,
		ssl: false,
	});
	assert.equal(addedDom.ok, true);
	state = addedDom.state;
	assert.equal(state.mailDomains.length, 1);

	const newDomId = state.mailDomains[0].id;
	const updatedDom = updateMailDomain(state, newDomId, { ssl: true, catchAll: 'support@example.co.uk' });
	assert.equal(updatedDom.ok, true);
	state = updatedDom.state;
	assert.equal(state.mailDomains[0].ssl, true);
	assert.equal(state.mailDomains[0].catchAll, 'support@example.co.uk');

	state = toggleMailDomainStatus(state, newDomId);
	assert.equal(state.mailDomains[0].status, 'suspended');
	state = bulkControlMailDomains(state, [newDomId], 'unsuspend');
	assert.equal(state.mailDomains[0].status, 'active');

	// Add mail account with aliases, forwarding, auto-reply
	const addedMail = addMailAccount(state, {
		localPart: 'support',
		domain: 'example.co.uk',
		quotaMb: 4096,
		aliases: 'help, billing@example.co.uk',
		forwardTo: 'admin@example.org',
		autoReplyEnabled: true,
		autoReplySubject: 'Ticket Received',
		autoReplyMessage: 'We will respond shortly.',
	});
	assert.equal(addedMail.ok, true);
	state = addedMail.state;
	const createdMail = state.mailAccounts[0];
	assert.equal(createdMail.email, 'support@example.co.uk');
	assert.deepEqual(createdMail.aliases, ['help@example.co.uk', 'billing@example.co.uk']);
	assert.deepEqual(createdMail.forwardTo, ['admin@example.org']);
	assert.equal(createdMail.autoReply.enabled, true);

	// Edit account, suspend, mark unread read, bulk delete
	const editedMail = updateMailAccount(state, createdMail.id, {
		unlimitedQuota: true,
		aliases: 'desk',
		forwardTo: 'ops@example.org',
		autoReplyEnabled: false,
	});
	assert.equal(editedMail.ok, true);
	state = editedMail.state;
	assert.equal(state.mailAccounts[0].unlimitedQuota, true);
	assert.deepEqual(state.mailAccounts[0].aliases, ['desk@example.co.uk']);
	assert.equal(state.mailAccounts[0].autoReply.enabled, false);

	state = toggleMailAccountStatus(state, createdMail.id);
	assert.equal(state.mailAccounts[0].status, 'suspended');

	state.mailAccounts[0].unreadCount = 3;
	state = markMailAccountRead(state, createdMail.id);
	assert.equal(state.mailAccounts[0].unreadCount, 0);

	// Bulk delete created mail and delete created mail domain
	state = bulkControlMailAccounts(state, [createdMail.id], 'delete');
	assert.equal(state.mailAccounts.some((m) => m.id === createdMail.id), false);

	state = deleteMailDomain(state, newDomId);
	assert.equal(state.mailDomains.length, 0);
});

test('Roundcube login URL builder and webmail credential validation work cleanly', () => {
	assert.equal(
		buildRoundcubeLoginUrl('ops@example.com', 'example.com'),
		'/webmail?email=ops%40example.com&domain=example.com',
	);
	assert.equal(
		buildRoundcubeLoginUrl('', 'example.org'),
		'/webmail?domain=example.org',
	);

	const badEmail = validateWebmailCredentials({ email: 'not-an-email', password: 'password123' });
	assert.equal(badEmail.ok, false);

	const shortPass = validateWebmailCredentials({ email: 'ops@example.com', password: '12' });
	assert.equal(shortPass.ok, false);

	const valid = validateWebmailCredentials({ email: 'Ops@Example.com', password: 'MailPass2026!' });
	assert.equal(valid.ok, true);
	assert.equal(valid.account.email, 'ops@example.com');
	assert.equal(valid.account.imapHost, 'mail.example.com');
});
