import assert from 'node:assert/strict';
import test from 'node:test';
import {
	acknowledgeAlert,
	addCronJob,
	addDatabase,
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

test('initial panel state matches reference dashboard KPIs', () => {
	const state = createInitialPanelState();
	const kpis = computeKpis(state);

	assert.equal(kpis.activeDomains, 3);
	assert.equal(kpis.diskUsedGb, 12.5);
	assert.equal(kpis.diskTotalGb, 50);
	assert.equal(kpis.databasesCount, 5);
	assert.equal(kpis.databaseUsedMb, 374);
	assert.equal(kpis.mailAccountsCount, 3);
	assert.equal(kpis.mailUsedMb, 866);
	assert.equal(kpis.bandwidthUsedGb, 30);
	assert.equal(kpis.bandwidthTotalGb, 200);
	assert.equal(kpis.unreadAlertsCount, 2);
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

	const added = addDomain(initial, { domain: 'cloud.siliconempire.com' });
	assert.equal(added.ok, true);
	assert.equal(computeKpis(added.state).activeDomains, 4);
	assert.match(added.state.auditLog[0].message, /cloud\.siliconempire\.com/);

	const newId = added.state.domains[0].id;
	const suspended = toggleDomainStatus(added.state, newId);
	assert.equal(computeKpis(suspended).activeDomains, 3);

	const removed = deleteDomain(suspended, newId);
	assert.equal(removed.domains.length, 3);
});

test('adding and deleting a database updates database count and usage KPIs', () => {
	const initial = createInitialPanelState();
	const bad = addDatabase(initial, { name: '', user: '' });
	assert.equal(bad.ok, false);

	const added = addDatabase(initial, { name: 'admin_billing', user: 'admin_bill' });
	assert.equal(added.ok, true);
	assert.equal(computeKpis(added.state).databasesCount, 6);
	assert.equal(computeKpis(added.state).databaseUsedMb, 378);

	const removed = deleteDatabase(added.state, added.state.databases[0].id);
	assert.equal(computeKpis(removed).databasesCount, 5);
	assert.equal(computeKpis(removed).databaseUsedMb, 374);
});

test('adding mail account, file entry, firewall rule, backup, and acknowledging alerts', () => {
	let state = createInitialPanelState();

	const mailRes = addMailAccount(state, { localPart: 'support', domain: 'siliconpanel.com' });
	assert.equal(mailRes.ok, true);
	state = mailRes.state;
	assert.equal(state.mailAccounts[0].email, 'support@siliconpanel.com');
	assert.equal(computeKpis(state).mailAccountsCount, 4);
	assert.equal(computeKpis(state).mailUsedMb, 866);

	const fileRes = addFileEntry(state, { name: 'health.json', type: 'file', content: '{"ok":true}' });
	assert.equal(fileRes.ok, true);
	state = fileRes.state;
	assert.equal(state.files[0].name, 'health.json');

	const fwRes = addFirewallRule(state, { action: 'ACCEPT', protocol: 'TCP', port: '8083' });
	assert.equal(fwRes.ok, true);
	state = fwRes.state;
	assert.equal(state.firewallRules[0].port, '8083');

	state = createBackupSnapshot(state, 'Pre-upgrade');
	assert.equal(state.backups.length, 2);
	assert.equal(state.auditLog[0].message, 'Backup archive created');

	state = acknowledgeAlert(state, 'alt-1');
	assert.equal(computeKpis(state).unreadAlertsCount, 1);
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
		password: 'silicon2026',
		requireTotp: true,
		totp: '12ab',
	});
	assert.equal(badTotp.ok, false);
	assert.match(badTotp.error, /6-digit 2FA/i);

	const validRoot = validateLoginCredentials({
		username: 'admin',
		password: 'silicon2026',
		requireTotp: true,
		totp: '482910',
	});
	assert.equal(validRoot.ok, true);
	assert.equal(validRoot.session.displayName, 'Root Admin');
	assert.equal(validRoot.session.role, 'Administrator');

	const validUser = validateLoginCredentials({ username: 'mainul', password: 'silicon2026' });
	assert.equal(validUser.ok, true);
	assert.equal(validUser.session.displayName, 'mainul');

	const nextState = recordLoginAudit(createInitialPanelState(), validUser.session.username);
	assert.match(nextState.auditLog[0].message, /mainul/);
});

test('file manager defaults to home directory and navigates subfolders safely', () => {
	let state = createInitialPanelState();
	assert.equal(state.currentDir, HOME_DIRECTORY);

	const homeFiles = listDirectoryFiles(state);
	assert.ok(homeFiles.some((f) => f.name === 'web' && f.type === 'dir'));
	assert.ok(homeFiles.some((f) => f.name === '.bashrc' && f.type === 'file'));

	state = setCurrentDir(state, '/home/admin/web');
	assert.equal(state.currentDir, '/home/admin/web');
	assert.ok(listDirectoryFiles(state).some((f) => f.name === 'siliconpanel.com'));

	// Never escape above /home/admin
	state = setCurrentDir(state, '/etc');
	assert.equal(state.currentDir, HOME_DIRECTORY);

	const stats = computeSiteStats(state);
	assert.equal(stats.activeSites, 3);
	assert.equal(stats.totalVisitors, 452);
	assert.equal(stats.totalBandwidthGb, 30);
});

test('server settings validate inputs, update node config, and record maintenance tasks', () => {
	const initial = createInitialPanelState();
	assert.equal(initial.serverSettings.panelPort, 8443);

	const badHost = updateServerSettings(initial, {
		...initial.serverSettings,
		host: 'invalid host!',
	});
	assert.equal(badHost.ok, false);

	const badPort = updateServerSettings(initial, {
		...initial.serverSettings,
		host: 'node-02.siliconempire.vps',
		panelPort: 80,
	});
	assert.equal(badPort.ok, false);

	const updated = updateServerSettings(initial, {
		host: 'node-02.siliconempire.vps',
		panelPort: 8083,
		timezone: 'Asia/Dhaka',
		phpCli: '8.4',
		webmail: 'SnappyMail',
		autoUpdates: false,
		apiEnabled: true,
	});
	assert.equal(updated.ok, true);
	assert.equal(updated.state.host, 'node-02.siliconempire.vps');
	assert.equal(updated.state.panelUrl, 'https://panel.siliconpanel.com:8083');
	assert.equal(updated.state.serverSettings.timezone, 'Asia/Dhaka');
	assert.equal(updated.state.serverSettings.phpCli, '8.4');
	assert.match(updated.state.auditLog[0].message, /node-02\.siliconempire\.vps:8083/);

	const purged = runServerMaintenance(updated.state, 'clear-cache');
	assert.match(purged.auditLog[0].message, /cache purged/i);
});

test('panel users and cron jobs validate, create, toggle, and delete safely', () => {
	let state = createInitialPanelState();
	assert.equal(state.users.length, 3);
	assert.equal(state.cronJobs.length, 3);

	const badUser = addPanelUser(state, { username: 'bad user!', email: 'x@y.com' });
	assert.equal(badUser.ok, false);

	const dupUser = addPanelUser(state, { username: 'admin', email: 'dup@siliconpanel.com' });
	assert.equal(dupUser.ok, false);

	const addedUser = addPanelUser(state, {
		username: 'ops_web',
		email: 'ops@siliconpanel.com',
		role: 'User',
		pkg: 'standard',
	});
	assert.equal(addedUser.ok, true);
	state = addedUser.state;
	assert.equal(state.users.length, 4);

	// Admin user cannot be suspended or deleted
	const adminId = state.users.find((u) => u.username === 'admin').id;
	assert.equal(togglePanelUserStatus(state, adminId).users.find((u) => u.id === adminId).status, 'active');
	assert.equal(deletePanelUser(state, adminId).users.length, 4);

	const newUserId = state.users[0].id;
	state = togglePanelUserStatus(state, newUserId);
	assert.equal(state.users.find((u) => u.id === newUserId).status, 'suspended');
	state = deletePanelUser(state, newUserId);
	assert.equal(state.users.length, 3);

	const badCron = addCronJob(state, { schedule: '0 *', command: 'echo hi' });
	assert.equal(badCron.ok, false);

	const addedCron = addCronJob(state, {
		schedule: '*/5 * * * *',
		command: 'php /home/admin/artisan schedule:run',
		label: 'Laravel Scheduler',
	});
	assert.equal(addedCron.ok, true);
	state = addedCron.state;
	assert.equal(state.cronJobs.length, 4);

	const newCronId = state.cronJobs[0].id;
	state = toggleCronJobStatus(state, newCronId);
	assert.equal(state.cronJobs.find((c) => c.id === newCronId).status, 'suspended');
	state = deleteCronJob(state, newCronId);
	assert.equal(state.cronJobs.length, 3);
});

test('full server management supports bulk service controls, configs, IPs, packages, updates, bans, and reboot', () => {
	let state = createInitialPanelState();
	assert.equal(state.services.length, 14);

	// Bulk stop & start services
	state = bulkControlServices(state, ['svc-1', 'svc-4'], 'stop');
	assert.equal(state.services.find((s) => s.id === 'svc-1').status, 'stopped');
	assert.equal(state.services.find((s) => s.id === 'svc-4').status, 'stopped');

	state = toggleServiceState(state, 'svc-1');
	assert.equal(state.services.find((s) => s.id === 'svc-1').status, 'running');

	// Edit service config
	state = updateServiceConfig(state, 'svc-2', 'worker_processes 4;');
	assert.equal(state.services.find((s) => s.id === 'svc-2').config, 'worker_processes 4;');

	// System IPs
	const badIp = addSystemIp(state, { ip: 'not-an-ip' });
	assert.equal(badIp.ok, false);
	const addedIp = addSystemIp(state, { ip: '198.51.100.42', iface: 'eth0', status: 'dedicated' });
	assert.equal(addedIp.ok, true);
	state = addedIp.state;
	assert.equal(state.systemIps.length, 2);
	state = deleteSystemIp(state, state.systemIps[1].id);
	assert.equal(state.systemIps.length, 1);

	// User packages
	const addedPkg = addUserPackage(state, { name: 'enterprise', diskQuota: '100 GB', bandwidth: '1 TB' });
	assert.equal(addedPkg.ok, true);
	state = addedPkg.state;
	assert.equal(state.userPackages.length, 4);
	// Default package is protected
	state = deleteUserPackage(state, 'pkg-1');
	assert.equal(state.userPackages.length, 4);
	state = deleteUserPackage(state, state.userPackages[3].id);
	assert.equal(state.userPackages.length, 3);

	// System updates
	assert.ok(state.systemUpdates.some((u) => u.status === 'update-available'));
	state = applySystemUpdates(state);
	assert.ok(state.systemUpdates.every((u) => u.status === 'up-to-date'));

	// Fail2Ban banned IPs
	const banRes = addFirewallBan(state, { ip: '198.51.100.99', chain: 'WEB', reason: 'Scanner' });
	assert.equal(banRes.ok, true);
	state = banRes.state;
	assert.equal(state.firewallBans.length, 3);
	state = removeFirewallBan(state, state.firewallBans[0].id);
	assert.equal(state.firewallBans.length, 2);

	// Reboot server
	state = rebootServer(state);
	assert.equal(state.uptime, '0 minutes');
	assert.ok(state.services.every((s) => s.status === 'running'));
});

test('mail domains and mail accounts support domain switching stats, aliases, forwarding, auto-reply, unread badges, and bulk actions', () => {
	let state = createInitialPanelState();
	assert.equal(state.mailDomains.length, 3);
	assert.deepEqual(computeMailDomainStats(state, 'siliconpanel.com'), {
		accountCount: 2,
		diskUsedMb: 226,
		unreadTotal: 6,
	});

	// Add & update mail domain
	const badDom = addMailDomain(state, { domain: 'not a domain' });
	assert.equal(badDom.ok, false);
	const addedDom = addMailDomain(state, {
		domain: 'siliconempire.co.uk',
		antiVirus: true,
		spamFilter: true,
		dkim: true,
		ssl: false,
	});
	assert.equal(addedDom.ok, true);
	state = addedDom.state;
	assert.equal(state.mailDomains.length, 4);

	const newDomId = state.mailDomains[0].id;
	const updatedDom = updateMailDomain(state, newDomId, { ssl: true, catchAll: 'support@siliconempire.co.uk' });
	assert.equal(updatedDom.ok, true);
	state = updatedDom.state;
	assert.equal(state.mailDomains[0].ssl, true);
	assert.equal(state.mailDomains[0].catchAll, 'support@siliconempire.co.uk');

	state = toggleMailDomainStatus(state, newDomId);
	assert.equal(state.mailDomains[0].status, 'suspended');
	state = bulkControlMailDomains(state, [newDomId], 'unsuspend');
	assert.equal(state.mailDomains[0].status, 'active');

	// Add mail account with aliases, forwarding, auto-reply
	const addedMail = addMailAccount(state, {
		localPart: 'support',
		domain: 'siliconempire.co.uk',
		quotaMb: 4096,
		aliases: 'help, billing@siliconempire.co.uk',
		forwardTo: 'admin@siliconempire.io',
		autoReplyEnabled: true,
		autoReplySubject: 'Ticket Received',
		autoReplyMessage: 'We will respond shortly.',
	});
	assert.equal(addedMail.ok, true);
	state = addedMail.state;
	const createdMail = state.mailAccounts[0];
	assert.equal(createdMail.email, 'support@siliconempire.co.uk');
	assert.deepEqual(createdMail.aliases, ['help@siliconempire.co.uk', 'billing@siliconempire.co.uk']);
	assert.deepEqual(createdMail.forwardTo, ['admin@siliconempire.io']);
	assert.equal(createdMail.autoReply.enabled, true);

	// Edit account, suspend, mark unread read, bulk delete
	const editedMail = updateMailAccount(state, createdMail.id, {
		unlimitedQuota: true,
		aliases: 'desk',
		forwardTo: 'ops@siliconempire.io',
		autoReplyEnabled: false,
	});
	assert.equal(editedMail.ok, true);
	state = editedMail.state;
	assert.equal(state.mailAccounts[0].unlimitedQuota, true);
	assert.deepEqual(state.mailAccounts[0].aliases, ['desk@siliconempire.co.uk']);
	assert.equal(state.mailAccounts[0].autoReply.enabled, false);

	state = toggleMailAccountStatus(state, createdMail.id);
	assert.equal(state.mailAccounts[0].status, 'suspended');

	// Mark unread badge cleared on mail-1
	assert.equal(state.mailAccounts.find((m) => m.id === 'mail-1').unreadCount, 4);
	state = markMailAccountRead(state, 'mail-1');
	assert.equal(state.mailAccounts.find((m) => m.id === 'mail-1').unreadCount, 0);

	// Bulk delete created mail and delete created mail domain
	state = bulkControlMailAccounts(state, [createdMail.id], 'delete');
	assert.equal(state.mailAccounts.some((m) => m.id === createdMail.id), false);

	state = deleteMailDomain(state, newDomId);
	assert.equal(state.mailDomains.length, 3);
});

test('Roundcube login URL builder and webmail credential validation work cleanly', () => {
	assert.equal(
		buildRoundcubeLoginUrl('demos@siliconpanel.com', 'siliconpanel.com'),
		'/webmail?email=demos%40siliconpanel.com&domain=siliconpanel.com',
	);
	assert.equal(
		buildRoundcubeLoginUrl('', 'siliconempire.io'),
		'/webmail?domain=siliconempire.io',
	);

	const badEmail = validateWebmailCredentials({ email: 'not-an-email', password: 'password123' });
	assert.equal(badEmail.ok, false);

	const shortPass = validateWebmailCredentials({ email: 'demos@siliconpanel.com', password: '12' });
	assert.equal(shortPass.ok, false);

	const valid = validateWebmailCredentials({ email: 'Demos@SiliconPanel.com', password: 'MailPass2026!' });
	assert.equal(valid.ok, true);
	assert.equal(valid.account.email, 'demos@siliconpanel.com');
	assert.equal(valid.account.imapHost, 'mail.siliconpanel.com');
});
