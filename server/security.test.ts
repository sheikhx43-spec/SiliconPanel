// server/security.test.ts
// Silicon Panel — Backend Security, Host Telemetry & Production Parity Test Suite
// Created by MD MAINUL HASAN on 25/12/2026.
// Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.
// Website: https://siliconempire.co.uk/
// Privacy Policy: https://siliconempire.co.uk/privacy%20policy/
// Support: https://siliconempire.co.uk/support/
// License: GPLv3

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import zlib from 'node:zlib';
import {
	authenticateApiKey,
	authenticatePanelUser,
	authenticateWebmail,
	claimFirstRunAdminPassword,
	dbAddAccessKey,
	dbAddDatabase,
	dbAddDnsRecord,
	dbAddDomain,
	dbAddFirewallRule,
	dbAddFtpAccount,
	dbAddMailAccount,
	dbAddMailDomain,
	dbAddRedirect,
	dbAddSshKey,
	dbAddUser,
	dbBeginTotpSetup,
	dbCreateRealBackup,
	dbDeleteBackup,
	dbDeleteDatabase,
	dbDeleteDnsRecord,
	dbDeleteDomain,
	dbDeleteFtpAccount,
	dbDeleteRedirect,
	dbDisableTotp,
	dbEnableTotp,
	dbGetTwoFactorStatus,
	dbGetWebmailMessages,
	dbRestoreBackup,
	dbSendWebmailMessage,
	dbUpdateDomain,
	getAuthStatus,
	getFullPanelState,
	runAtomicProvision,
	setDatabasePath,
} from './db.ts';
import {
	BACKUPS_ROOT,
	chmodRealEntry,
	createRealEntry,
	deleteRealEntry,
	ensureUserHomeDirectory,
	extractRealArchive,
	getMaxUploadSizeBytes,
	getMaxUploadSizeMb,
	inspectTarVerboseOutput,
	inspectUnzipVerboseOutput,
	isSupportedArchiveName,
	listRealDirectory,
	mapFsError,
	readRealBackupArchive,
	readRealFile,
	removeRealBackupArchive,
	resolveBackupDownloadPath,
	resolveDownloadableFile,
	resolveUploadDirectory,
	resolveUploadTargetFile,
	sanitizeUploadFilename,
	saveRealFile,
	validateArchiveEntryPath,
} from './fsManager.ts';
import {
	clearMailboxCredentials,
	configureWebmailForTest,
	getMailboxCredentials,
	getWebmailConfig,
	getWebmailStatus,
	imapAuthenticate,
	imapListMessages,
	imapUpdateMessageFlags,
	sanitizeRoundcubeUrl,
	smtpSendMessage,
	storeMailboxCredentials,
} from './mailTransport.ts';
import {
	AuthRateLimiter,
	buildOtpAuthUri,
	buildSessionCookieHeader,
	confinePath,
	createSessionSecret,
	generateTotpCode,
	generateTotpSecret,
	hasApiScope,
	hashPassword,
	resolveConfinedStaticPath,
	signSessionToken,
	validateChmodMode,
	validateDomainName,
	validateEmailAddress,
	validateIpv4,
	verifyPassword,
	verifySessionToken,
	verifyTotpCode,
} from './security.ts';
import {
	ALLOWLISTED_HOST_COMMANDS,
	configureHostCliForTest,
	executeHostCli,
	isDemoModeEnabled,
	normalizeCanonicalCommand,
	PANEL_VERSION,
	PANEL_VERSION_TAG,
	parseAptUpgradableOutput,
	parseFail2BanBannedIps,
	parseFail2BanJailList,
	parseIptablesRulesOutput,
	parseProcMeminfo,
	parseSystemctlShowOutput,
	parseUfwStatusOutput,
	sanitizeCliArg,
} from './systemBridge.ts';

test('scrypt password hashing verifies matching password and rejects wrong password', () => {
	const hash = hashPassword('SiliconStrong#2026');
	assert.ok(hash.startsWith('scrypt$'));
	assert.equal(verifyPassword('SiliconStrong#2026', hash), true);
	assert.equal(verifyPassword('wrong-pass', hash), false);
});

test('createSessionSecret enforces >= 32-char secret in production and allows dev fallback', () => {
	assert.throws(() => createSessionSecret({ requireInProd: true, envSecret: '' }), /SILICON_SESSION_SECRET/);
	assert.throws(() => createSessionSecret({ requireInProd: true, envSecret: 'too-short-secret' }), /SILICON_SESSION_SECRET/);
	const valid = 'a'.repeat(32);
	assert.equal(createSessionSecret({ requireInProd: true, envSecret: valid }), valid);
	const devFallback = createSessionSecret({ requireInProd: false, envSecret: '' });
	assert.ok(devFallback.length >= 32);
});

test('RFC 6238 TOTP secret generation, code verification, and otpauth URI', () => {
	const secret = generateTotpSecret();
	assert.ok(secret.length >= 26);
	const now = 1_750_000_000_000;
	const code = generateTotpCode(secret, now);
	assert.match(code, /^\d{6}$/);
	assert.equal(verifyTotpCode(secret, code, 1, now), true);
	assert.equal(verifyTotpCode(secret, code, 1, now + 30_000), true);
	assert.equal(verifyTotpCode(secret, '000000', 0, now + 999_999_000), false);
	const uri = buildOtpAuthUri('admin', secret, 'Silicon Panel');
	assert.ok(uri.startsWith('otpauth://totp/'));
	assert.ok(uri.includes(`secret=${secret}`));
});

test('AuthRateLimiter tracks sliding window, triggers progressive lockout, and resets on success', () => {
	const limiter = new AuthRateLimiter({ maxAttempts: 3, windowMs: 60_000, baseLockoutMs: 10_000 });
	let t = 1_000_000;
	assert.equal(limiter.check('ip1:admin', t).allowed, true);

	assert.equal(limiter.recordFailure('ip1:admin', t).allowed, true);
	assert.equal(limiter.recordFailure('ip1:admin', t + 1000).allowed, true);
	const lock1 = limiter.recordFailure('ip1:admin', t + 2000);
	assert.equal(lock1.allowed, false);
	assert.equal(lock1.retryAfterSec, 10);

	// Still locked inside lockout window
	const checkLocked = limiter.check('ip1:admin', t + 5000);
	assert.equal(checkLocked.allowed, false);
	assert.ok(checkLocked.retryAfterSec >= 5);

	// After lockout expires, another 3 failures double the lockout duration (20s)
	t += 20_000;
	assert.equal(limiter.check('ip1:admin', t).allowed, true);
	limiter.recordFailure('ip1:admin', t);
	limiter.recordFailure('ip1:admin', t + 100);
	const lock2 = limiter.recordFailure('ip1:admin', t + 200);
	assert.equal(lock2.allowed, false);
	assert.equal(lock2.retryAfterSec, 20);

	// Success clears state
	limiter.recordSuccess('ip1:admin');
	assert.equal(limiter.check('ip1:admin', t + 300).allowed, true);
});

test('HMAC session token signs, verifies, and rejects tampered or expired tokens', () => {
	const secret = 'test-secret-key-for-unit-tests-12345';
	const token = signSessionToken(
		{ sub: 'admin', role: 'Administrator', displayName: 'Root Admin', scope: 'panel' },
		secret,
		60_000,
	);
	const verified = verifySessionToken(token, secret);
	assert.equal(verified?.sub, 'admin');
	assert.equal(verified?.scope, 'panel');

	// Tampered signature must fail
	assert.equal(verifySessionToken(`${token}x`, secret), null);
	// Wrong secret must fail
	assert.equal(verifySessionToken(token, 'other-secret'), null);
});

test('confinePath strictly blocks directory traversal and cross-tenant /home paths', () => {
	const base = '/tmp/sp-home-test';
	const okRoot = confinePath(base, '/home/admin', 'admin');
	assert.equal(okRoot.ok, true);

	const okSub = confinePath(base, '/home/admin/web/siliconpanel.com/public_html', 'admin');
	assert.equal(okSub.ok, true);

	const traversal1 = confinePath(base, '/home/admin/../../etc/passwd', 'admin');
	assert.equal(traversal1.ok, false);

	const traversal2 = confinePath(base, '../sp-home-test-evil/secret', 'admin');
	assert.equal(traversal2.ok, false);

	// Non-admin tenant1 cannot access /home/admin
	const crossTenant = confinePath('/tmp/sp-home-tenant1', '/home/admin', 'tenant1');
	assert.equal(crossTenant.ok, false);
	const ownTenant = confinePath('/tmp/sp-home-tenant1', '/home/tenant1/web', 'tenant1');
	assert.equal(ownTenant.ok, true);
});

test('hasApiScope enforces scoped API permissions accurately', () => {
	const sessionUser = { sub: 'admin', role: 'Administrator', displayName: 'Admin', scope: 'panel' as const, exp: 0, authMethod: 'session' as const };
	assert.equal(hasApiScope(sessionUser, 'admin'), true);

	const dnsKey = { ...sessionUser, authMethod: 'api-key' as const, apiScope: 'dns-cluster' };
	assert.equal(hasApiScope(dnsKey, 'dns-cluster'), true);
	assert.equal(hasApiScope(dnsKey, 'billing'), false);
	assert.equal(hasApiScope(dnsKey, 'admin'), false);

	const billingKey = { ...sessionUser, authMethod: 'api-key' as const, apiScope: 'billing' };
	assert.equal(hasApiScope(billingKey, 'dns-cluster'), true);
	assert.equal(hasApiScope(billingKey, 'billing'), true);
	assert.equal(hasApiScope(billingKey, 'admin'), false);

	const adminKey = { ...sessionUser, authMethod: 'api-key' as const, apiScope: 'admin' };
	assert.equal(hasApiScope(adminKey, 'admin'), true);
});

test('validators accept valid values and reject invalid ones', () => {
	assert.equal(validateDomainName('app.siliconempire.io'), 'app.siliconempire.io');
	assert.equal(validateDomainName('not a domain'), null);
	assert.equal(validateEmailAddress('ops@siliconpanel.com'), 'ops@siliconpanel.com');
	assert.equal(validateEmailAddress('bad-email'), null);
	assert.equal(validateIpv4('198.51.100.24'), '198.51.100.24');
	assert.equal(validateIpv4('999.1.1.1'), null);
	assert.equal(validateChmodMode('0755'), 0o755);
	assert.equal(validateChmodMode('9999'), null);
});

test('SQLite DB first-run claim, TOTP 2FA lifecycle, API key auth, multi-tenant RBAC, and CRUD', () => {
	const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'silicon-panel-test-'));
	const tmpDb = path.join(tmpDir, 'test.db');
	setDatabasePath(tmpDb);

	// 1. First-run admin setup
	const initialAuth = getAuthStatus();
	assert.equal(initialAuth.setupRequired, true);
	const claim = claimFirstRunAdminPassword('RootSecret#2026');
	assert.equal(claim.ok, true);
	// Second claim must be locked
	assert.equal(claimFirstRunAdminPassword('AnotherPass#2026').ok, false);

	// 2. Real auth verification
	assert.equal(authenticatePanelUser('admin', 'wrongpass').ok, false);
	assert.equal(authenticatePanelUser('admin', 'RootSecret#2026').ok, true);

	// 3. TOTP 2FA enrollment, challenge enforcement, recovery code burn, and disable
	const setup2fa = dbBeginTotpSetup('admin');
	assert.equal(setup2fa.ok, true);
	if (!setup2fa.ok) throw new Error('Expected 2FA setup');
	assert.equal(dbEnableTotp('admin', '000000').ok, false);

	const liveCode = generateTotpCode(setup2fa.secret);
	const enabled = dbEnableTotp('admin', liveCode);
	assert.equal(enabled.ok, true);
	if (!enabled.ok) throw new Error('Expected 2FA enable');
	assert.equal(enabled.recoveryCodes.length, 6);
	assert.equal(dbGetTwoFactorStatus('admin').enabled, true);

	// Login without code must challenge with requires2fa
	const challenge = authenticatePanelUser('admin', 'RootSecret#2026');
	assert.equal(challenge.ok, false);
	assert.equal(challenge.requires2fa, true);

	// Login with valid TOTP succeeds
	const okTotpLogin = authenticatePanelUser('admin', 'RootSecret#2026', '127.0.0.1', 'test', generateTotpCode(setup2fa.secret));
	assert.equal(okTotpLogin.ok, true);

	// Login with one-time recovery code succeeds once, then fails on reuse
	const firstRecovery = enabled.recoveryCodes[0];
	const okRecovery = authenticatePanelUser('admin', 'RootSecret#2026', '127.0.0.1', 'test', firstRecovery);
	assert.equal(okRecovery.ok, true);
	assert.equal(dbGetTwoFactorStatus('admin').recoveryCodesRemaining, 5);
	const reuseRecovery = authenticatePanelUser('admin', 'RootSecret#2026', '127.0.0.1', 'test', firstRecovery);
	assert.equal(reuseRecovery.ok, false);

	// Disable 2FA with valid TOTP
	assert.equal(dbDisableTotp('admin', generateTotpCode(setup2fa.secret)).ok, true);
	assert.equal(dbGetTwoFactorStatus('admin').enabled, false);

	// 0. Fresh clean-slate database has zero fake domains, databases, mail, rules, bans, or updates
	const freshState = getFullPanelState() as Record<string, unknown>;
	assert.equal(freshState.panelVersion, 'v1.0.0');
	assert.equal((freshState.domains as unknown[]).length, 0);
	assert.equal((freshState.databases as unknown[]).length, 0);
	assert.equal((freshState.mailDomains as unknown[]).length, 0);
	assert.equal((freshState.mailAccounts as unknown[]).length, 0);
	assert.equal((freshState.firewallRules as unknown[]).length, 0);
	assert.equal((freshState.firewallBans as unknown[]).length, 0);
	assert.equal((freshState.systemUpdates as unknown[]).length, 0);
	assert.equal((freshState.backups as unknown[]).length, 0);
	assert.equal((freshState.alerts as unknown[]).length, 0);

	// 4. Domain, Database, FTP, DNS, Redirect, SSH Key, Access Key CRUD & API Key Auth
	assert.equal(dbAddDomain({ domain: 'prod.example.io', phpVersion: '8.4' }).ok, true);
	assert.equal(dbAddDatabase({ name: 'admin_core', user: 'admin_usr', password: 'DbPassword#2026' }).ok, true);
	assert.equal(
		dbAddFtpAccount({ username: 'ci_deploy', domain: 'prod.example.io', password: 'FtpPassword99!' }).ok,
		true,
	);
	assert.equal(
		dbAddDnsRecord({ domain: 'prod.example.io', record: 'cdn', type: 'A', value: '198.51.100.88' }).ok,
		true,
	);
	assert.equal(
		dbAddRedirect({ source: 'http://old.example.io', target: 'https://prod.example.io', code: '301' }).ok,
		true,
	);
	assert.equal(
		dbAddSshKey({
			label: 'Ops Laptop',
			publicKey: 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIMockKeyDataForUnitTestingOnly ops@silicon',
		}).ok,
		true,
	);
	const apiKey = dbAddAccessKey({ permissions: 'billing', comment: 'WHMCS Billing' });
	assert.equal(apiKey.ok, true);
	assert.ok(apiKey.accessKey.startsWith('sp_'));
	assert.equal(authenticateApiKey(apiKey.accessKey, 'wrong-secret').ok, false);
	const apiAuth = authenticateApiKey(apiKey.accessKey, apiKey.secretKey, '127.0.0.1');
	assert.equal(apiAuth.ok, true);
	if (apiAuth.ok) assert.equal(apiAuth.key.permissions, 'billing');

	// 5. Multi-tenant RBAC isolation
	const userCreate = dbAddUser({
		username: 'tenant1',
		email: 'tenant1@example.com',
		password: 'TenantUser#2026',
		role: 'User',
		pkg: 'default',
	});
	assert.equal(userCreate.ok, true);
	const tenantActor = { username: 'tenant1', role: 'User' };

	// Tenant state must NOT expose admin domains, databases, users, firewall rules, services, or access keys
	const tenantState = getFullPanelState(tenantActor) as Record<string, unknown[]>;
	assert.equal(tenantState.domains.length, 0);
	assert.equal(tenantState.databases.length, 0);
	assert.equal(tenantState.users.length, 0);
	assert.equal(tenantState.firewallRules.length, 0);
	assert.equal(tenantState.services.length, 0);
	assert.equal(tenantState.accessKeys.length, 0);
	assert.equal(tenantState.auditLog.length, 0);

	// Tenant cannot modify or delete admin's domain or database
	const adminState = getFullPanelState() as Record<string, Array<{ id: string }>>;
	const adminDomainId = adminState.domains[0].id;
	const adminDbId = adminState.databases[0].id;
	const forbiddenUpdate = dbUpdateDomain(adminDomainId, { phpVersion: '8.3' }, tenantActor);
	assert.equal(forbiddenUpdate.ok, false);
	assert.equal(forbiddenUpdate.forbidden, true);
	const forbiddenDeleteDom = dbDeleteDomain(adminDomainId, tenantActor);
	assert.equal(forbiddenDeleteDom.ok, false);
	assert.equal(forbiddenDeleteDom.forbidden, true);
	const forbiddenDeleteDb = dbDeleteDatabase(adminDbId, tenantActor);
	assert.equal(forbiddenDeleteDb.ok, false);
	assert.equal(forbiddenDeleteDb.forbidden, true);

	// Tenant CAN create & manage its own domain and database
	assert.equal(dbAddDomain({ domain: 'tenant1-site.io', phpVersion: '8.4' }, tenantActor).ok, true);
	assert.equal(dbAddDatabase({ name: 't1_app', user: 't1_usr', password: 'DbPassword#2026' }, tenantActor).ok, true);
	const tenantStateAfter = getFullPanelState(tenantActor) as Record<string, Array<{ id: string; domain?: string; name?: string }>>;
	assert.equal(tenantStateAfter.domains.length, 1);
	assert.equal(tenantStateAfter.domains[0].domain, 'tenant1-site.io');
	assert.equal(tenantStateAfter.databases.length, 1);
	assert.equal(dbDeleteDomain(tenantStateAfter.domains[0].id, tenantActor).ok, true);
	assert.equal(dbDeleteDatabase(tenantStateAfter.databases[0].id, tenantActor).ok, true);

	// 6. Real Mail Account + Roundcube scrypt auth + local delivery + auto-reply
	assert.equal(dbAddMailDomain({ domain: 'prod.example.io', antiVirus: false, spamFilter: true, dkim: true, ssl: true }).ok, true);
	assert.equal(
		dbAddMailAccount({
			localPart: 'inbox',
			domain: 'prod.example.io',
			password: 'InboxPassword99!',
		}).ok,
		true,
	);
	const mailCreate = dbAddMailAccount({
		localPart: 'ops',
		domain: 'prod.example.io',
		password: 'MailPassword99!',
		sendCredentialsTo: 'inbox@prod.example.io',
	});
	assert.equal(mailCreate.ok, true);
	assert.equal(authenticateWebmail('ops@prod.example.io', 'WrongPass').ok, false);
	assert.equal(authenticateWebmail('ops@prod.example.io', 'MailPassword99!').ok, true);

	const sendRes = dbSendWebmailMessage('ops@prod.example.io', {
		to: 'inbox@prod.example.io',
		subject: 'Node Health Check',
		body: 'All services healthy.',
	});
	assert.equal(sendRes.ok, true);
	if (sendRes.ok) assert.equal(sendRes.deliveredLocally, true);

	const inboxMsgs = dbGetWebmailMessages('inbox@prod.example.io');
	assert.ok(inboxMsgs.some((m) => m.subject === 'Node Health Check'));

	// 7. Real backup create, restore, delete
	const bkp = dbCreateRealBackup('Unit Test Backup');
	assert.ok(bkp.filename.endsWith('.spb.gz'));
	assert.equal(dbRestoreBackup(bkp.id).ok, true);
	dbDeleteBackup(bkp.id);

	// 8. Clean up deleted records check
	const st = getFullPanelState() as Record<string, Array<{ id: string; username?: string; record?: string; source?: string }>>;
	const ftpRow = st.ftpAccounts.find((f) => f.username === 'ci_deploy');
	assert.ok(ftpRow);
	dbDeleteFtpAccount(ftpRow.id);
	const dnsRow = st.dnsRecords.find((d) => d.record === 'cdn');
	assert.ok(dnsRow);
	dbDeleteDnsRecord(dnsRow.id);
	const redRow = st.redirects.find((r) => r.source === 'http://old.example.io');
	assert.ok(redRow);
	dbDeleteRedirect(redRow.id);

	fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('Host CLI bridge enforces allowlist, sanitizes args, resolves sp-*/v-* binaries, and matches sudoers policy', async () => {
	// 1. Allowlist & normalization checks
	assert.equal(normalizeCanonicalCommand('sp-add-web-domain'), 'sp-add-web-domain');
	assert.equal(normalizeCanonicalCommand('v-add-web-domain'), 'sp-add-web-domain');
	assert.equal(normalizeCanonicalCommand('rm -rf /'), null);
	assert.equal(normalizeCanonicalCommand('sp-evil-cmd'), null);

	// 2. Argument sanitization checks
	assert.equal(sanitizeCliArg('siliconpanel.com').ok, true);
	assert.equal(sanitizeCliArg('bad\narg').ok, false);
	assert.equal(sanitizeCliArg('bad\0arg').ok, false);
	assert.equal(sanitizeCliArg('a'.repeat(5000)).ok, false);

	// 3. Sudoers policy parity: every allowlisted command must be declared in siliconpanel.sudoers
	const sudoersPath = path.resolve(process.cwd(), 'install/common/security/siliconpanel.sudoers');
	const sudoersText = fs.readFileSync(sudoersPath, 'utf8');
	for (const cmd of ALLOWLISTED_HOST_COMMANDS) {
		assert.ok(
			sudoersText.includes(`/usr/local/siliconpanel/bin/${cmd}`),
			`Missing ${cmd} in install/common/security/siliconpanel.sudoers`,
		);
	}

	// 4. Execute real temp sp-* and backwards-compatible v-* scripts
	const tmpBin = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-cli-bin-'));
	try {
		const spScript = path.join(tmpBin, 'sp-add-web-domain');
		fs.writeFileSync(spScript, '#!/bin/sh\necho "SP_OK:$1:$2:$3"\nexit 0\n', { mode: 0o755 });

		const vFallback = path.join(tmpBin, 'v-delete-web-domain');
		fs.writeFileSync(vFallback, '#!/bin/sh\necho "LEGACY_V_OK:$1:$2"\nexit 0\n', { mode: 0o755 });

		configureHostCliForTest({ binDir: tmpBin, enabled: true, useSudo: false });

		const okSp = await executeHostCli('sp-add-web-domain', ['admin', 'live.siliconpanel.com', '198.51.100.24']);
		assert.equal(okSp.ok, true);
		assert.equal(okSp.executedOnHost, true);
		assert.equal(okSp.exitCode, 0);
		assert.equal(okSp.stdout, 'SP_OK:admin:live.siliconpanel.com:198.51.100.24');

		const okLegacy = await executeHostCli('sp-delete-web-domain', ['admin', 'live.siliconpanel.com']);
		assert.equal(okLegacy.ok, true);
		assert.equal(okLegacy.executedOnHost, true);
		assert.equal(okLegacy.stdout, 'LEGACY_V_OK:admin:live.siliconpanel.com');

		// Blocked command & control-char injection rejected before spawning
		const blockedCmd = await executeHostCli('sp-not-allowed', ['admin']);
		assert.equal(blockedCmd.ok, false);
		assert.equal(blockedCmd.executedOnHost, false);
		assert.equal(blockedCmd.exitCode, 126);

		const badArg = await executeHostCli('sp-add-web-domain', ['admin', 'evil.com\nrm -rf /']);
		assert.equal(badArg.ok, false);
		assert.equal(badArg.executedOnHost, false);
		assert.equal(badArg.exitCode, 2);
	} finally {
		configureHostCliForTest({ binDir: null, enabled: null, useSudo: null });
		fs.rmSync(tmpBin, { recursive: true, force: true });
	}
});

test('runAtomicProvision commits SQLite on host CLI success and rolls back SQLite + disk archive on failure', async () => {
	const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-atomic-test-'));
	const tmpDb = path.join(tmpDir, 'atomic.db');
	const tmpBin = path.join(tmpDir, 'bin');
	fs.mkdirSync(tmpBin, { recursive: true });
	setDatabasePath(tmpDb);

	try {
		// Script that succeeds for domains
		fs.writeFileSync(
			path.join(tmpBin, 'sp-add-web-domain'),
			'#!/bin/sh\necho "PROVISIONED:$2"\nexit 0\n',
			{ mode: 0o755 },
		);
		// Script that fails with exit 42 + stderr for firewall rules
		fs.writeFileSync(
			path.join(tmpBin, 'sp-add-firewall-rule'),
			'#!/bin/sh\necho "iptables: chain SP_INPUT locked" >&2\nexit 42\n',
			{ mode: 0o755 },
		);
		// Script that fails for backup so we verify onRollback deletes the created archive file
		fs.writeFileSync(
			path.join(tmpBin, 'sp-backup-user'),
			'#!/bin/sh\necho "disk quota exceeded on /backup" >&2\nexit 28\n',
			{ mode: 0o755 },
		);

		configureHostCliForTest({ binDir: tmpBin, enabled: true, useSudo: false });

		// 1. Succeeding host CLI commits SQLite row
		const addDomRes = await runAtomicProvision(
			() => dbAddDomain({ domain: 'atomic-ok.siliconpanel.com', phpVersion: '8.4' }),
			(r) => [{ command: 'sp-add-web-domain', args: [r.owner, r.domain, r.ip] }],
		);
		assert.equal(addDomRes.ok, true);
		const stAfterOk = getFullPanelState() as { domains: Array<{ domain: string }> };
		assert.ok(stAfterOk.domains.some((d) => d.domain === 'atomic-ok.siliconpanel.com'));

		// 2. Failing host CLI atomically rolls back SQLite row and returns exitCode + stderr
		const beforeRules = (getFullPanelState() as { firewallRules: Array<{ port: string }> }).firewallRules.length;
		const failFwRes = await runAtomicProvision(
			() => dbAddFirewallRule({ action: 'ACCEPT', protocol: 'TCP', port: '9443', source: '0.0.0.0/0', comment: 'Should Rollback' }),
			(r) => [{ command: 'sp-add-firewall-rule', args: [r.action, r.source, r.port, r.protocol, r.comment] }],
		);
		assert.equal(failFwRes.ok, false);
		assert.equal(failFwRes.rolledBack, true);
		assert.equal(failFwRes.cli?.failedCommand?.exitCode, 42);
		assert.match(failFwRes.cli?.failedCommand?.stderr || '', /iptables: chain SP_INPUT locked/);

		const afterRules = (getFullPanelState() as { firewallRules: Array<{ port: string }> }).firewallRules;
		assert.equal(afterRules.length, beforeRules);
		assert.equal(afterRules.some((r) => r.port === '9443'), false);

		// 3. Failing sp-backup-user rolls back both SQLite backup row AND deletes created archive via onRollback
		let createdFilename = '';
		const beforeBackups = (getFullPanelState() as { backups: unknown[] }).backups.length;
		const failBackupRes = await runAtomicProvision(
			() => {
				const b = dbCreateRealBackup('Rollback Test Snapshot');
				createdFilename = b.filename;
				return b;
			},
			(r) => [{ command: 'sp-backup-user', args: [r.owner] }],
			{ onRollback: (r) => removeRealBackupArchive(r.filename) },
		);
		assert.equal(failBackupRes.ok, false);
		assert.equal(failBackupRes.rolledBack, true);
		assert.equal(failBackupRes.cli?.failedCommand?.exitCode, 28);
		assert.ok(createdFilename.endsWith('.spb.gz'));
		assert.equal(resolveBackupDownloadPath(createdFilename), null);
		assert.equal((getFullPanelState() as { backups: unknown[] }).backups.length, beforeBackups);

		// 4. Missing binary when live CLI is enabled also rolls back cleanly (exit 127)
		const beforeDbs = (getFullPanelState() as { databases: Array<{ name: string }> }).databases.length;
		const missingBinRes = await runAtomicProvision(
			() => dbAddDatabase({ name: 'rollback_db', user: 'rollback_usr', password: 'StrongDbPassword#2026' }),
			(r) => [{ command: 'sp-add-database', args: [r.owner, r.name, r.user, 'StrongDbPassword#2026'] }],
		);
		assert.equal(missingBinRes.ok, false);
		assert.equal(missingBinRes.rolledBack, true);
		assert.equal(missingBinRes.cli?.failedCommand?.exitCode, 127);
		assert.equal((getFullPanelState() as { databases: Array<{ name: string }> }).databases.length, beforeDbs);
	} finally {
		configureHostCliForTest({ binDir: null, enabled: null, useSudo: null });
		fs.rmSync(tmpDir, { recursive: true, force: true });
	}
});

test('Phase 4 low-RAM configs, systemd OOM drop-ins, rebranding, and GPLv3 notices satisfy production invariants', () => {
	const root = process.cwd();
	const read = (rel: string) => fs.readFileSync(path.resolve(root, rel), 'utf8');

	// 1. Low-RAM Nginx, PHP-FPM ondemand, MariaDB ACID, Fail2Ban, Swap & Systemd OOM configs
	const nginxCfg = read('install/common/low-ram/nginx-lowram.conf');
	assert.match(nginxCfg, /worker_processes\s+1;/);
	assert.match(nginxCfg, /worker_connections\s+512;/);
	assert.match(nginxCfg, /fastcgi_buffers\s+16\s+16k;/);

	const phpTpl = read('install/common/low-ram/php-fpm-ondemand.tpl');
	assert.match(phpTpl, /^pm\s*=\s*ondemand$/m);
	assert.match(phpTpl, /^pm\.process_idle_timeout\s*=\s*10s$/m);
	assert.match(phpTpl, /^pm\.max_requests\s*=\s*500$/m);

	const maria512 = read('install/common/low-ram/mariadb-512m.cnf');
	assert.match(maria512, /^performance_schema\s*=\s*OFF$/m);
	assert.match(maria512, /^innodb_buffer_pool_size\s*=\s*64M$/m);
	assert.match(maria512, /^innodb_flush_log_at_trx_commit\s*=\s*1$/m);

	const maria1g = read('install/common/low-ram/mariadb-1g.cnf');
	assert.match(maria1g, /^performance_schema\s*=\s*OFF$/m);
	assert.match(maria1g, /^innodb_buffer_pool_size\s*=\s*128M$/m);
	assert.match(maria1g, /^innodb_flush_log_at_trx_commit\s*=\s*1$/m);

	const f2b = read('install/common/low-ram/fail2ban-jail.local');
	assert.match(f2b, /\[siliconpanel-auth\]/);
	assert.match(f2b, /dbpurgeage\s*=\s*1d/);

	assert.match(read('install/common/systemd/oom/sshd-oom.conf'), /OOMScoreAdjust=-900/);
	assert.match(read('install/common/systemd/oom/nginx-oom.conf'), /OOMScoreAdjust=-400/);
	assert.match(read('install/common/systemd/oom/mariadb-oom.conf'), /OOMScoreAdjust=-300/);
	assert.match(read('install/common/systemd/siliconpanel.service'), /--max-old-space-size=128/);
	assert.match(read('install/common/low-ram/setup-swap.sh'), /vm\.swappiness\s*=\s*20/);

	// 2. Rebranding & GPLv3 Section 5 headers across bin/ and func/
	const legacyRe = /\/usr\/local\/hestia|\/etc\/hestiacp|hestiacp\.com|hestiamail|hestia-nginx|hestia-php/;
	const sampleScript = read('bin/v-add-web-domain');
	assert.match(sampleScript, /Modified by (?:MD MAINUL HASAN \/ )?Silicon Empire Ltd/);
	assert.match(sampleScript, /\/etc\/siliconpanel\/siliconpanel\.conf/);
	assert.equal(legacyRe.test(sampleScript), false);

	const funcMain = read('func/main.sh');
	assert.match(funcMain, /Modified by (?:MD MAINUL HASAN \/ )?Silicon Empire Ltd/);
	assert.match(funcMain, /SILICON_PANEL=/);
	assert.equal(legacyRe.test(funcMain), false);

	// 3. Verbatim GPLv3 LICENSE + NOTICE.md + README.md attribution & trademark separation
	const license = read('LICENSE');
	assert.match(license, /GNU GENERAL PUBLIC LICENSE/);
	assert.match(license, /Version 3, 29 June 2007/);
	const notice = read('NOTICE.md');
	assert.match(notice, /Hestia Control Panel/);
	assert.match(notice, /Vesta Control Panel/);
	assert.match(notice, /Section 7\(e\)/);
	const readme = read('README.md');
	assert.match(readme, /GPLv3/);
	assert.match(readme, /Silicon Empire Ltd/);
	assert.match(readme, /Trademark Notice/);
});

test('Phase 5 live IMAP4rev1 + SMTP TCP transport, credential vault, and URL sanitization work end-to-end', async () => {
	// 1. Roundcube URL sanitization blocks XSS schemes
	assert.equal(sanitizeRoundcubeUrl('https://mail.example.com/roundcube/'), 'https://mail.example.com/roundcube/');
	assert.equal(sanitizeRoundcubeUrl('/webmail-roundcube/'), '/webmail-roundcube/');
	assert.equal(sanitizeRoundcubeUrl('javascript:alert(1)'), null);
	assert.equal(sanitizeRoundcubeUrl('data:text/html,<script>alert(1)</script>'), null);

	// 2. Server-side in-memory credential vault scopes by email and clears on logout
	const credId = storeMailboxCredentials('ops@siliconpanel.com', 'MailboxPass#2026');
	assert.deepEqual(getMailboxCredentials(credId, 'ops@siliconpanel.com'), {
		email: 'ops@siliconpanel.com',
		password: 'MailboxPass#2026',
	});
	assert.equal(getMailboxCredentials(credId, 'other@siliconpanel.com'), null);
	clearMailboxCredentials(credId);
	assert.equal(getMailboxCredentials(credId, 'ops@siliconpanel.com'), null);

	// 3. Spin up real loopback IMAP4rev1 and SMTP servers on ephemeral ports
	let seenFlagAdded = false;
	const imapServer = net.createServer((socket) => {
		socket.setEncoding('utf8');
		socket.write('* OK [CAPABILITY IMAP4rev1 AUTH=PLAIN] Silicon Panel Mock Dovecot ready\r\n');
		let buf = '';
		let authed = false;
		let selected = '';
		socket.on('data', (chunk: string) => {
			buf += chunk;
			while (buf.includes('\r\n')) {
				const idx = buf.indexOf('\r\n');
				const line = buf.slice(0, idx);
				buf = buf.slice(idx + 2);
				const space = line.indexOf(' ');
				if (space <= 0) continue;
				const tag = line.slice(0, space);
				const rest = line.slice(space + 1);
				if (rest.startsWith('LOGIN ')) {
					if (rest.includes('"ops@siliconpanel.com"') && rest.includes('"MailboxPass#2026"')) {
						authed = true;
						socket.write(`${tag} OK Logged in\r\n`);
					} else {
						socket.write(`${tag} NO Authentication failed\r\n`);
					}
				} else if (rest.startsWith('SELECT ')) {
					if (!authed) {
						socket.write(`${tag} NO Not authenticated\r\n`);
					} else if (rest.includes('"INBOX"')) {
						selected = 'INBOX';
						socket.write('* 1 EXISTS\r\n');
						socket.write(`${tag} OK [READ-WRITE] Select completed\r\n`);
					} else {
						selected = '';
						socket.write(`${tag} NO Mailbox does not exist\r\n`);
					}
				} else if (rest === 'UID SEARCH ALL') {
					socket.write(selected === 'INBOX' ? '* SEARCH 42\r\n' : '* SEARCH\r\n');
					socket.write(`${tag} OK Search completed\r\n`);
				} else if (rest.startsWith('UID FETCH 42 ')) {
					const flags = seenFlagAdded ? '(\\Seen)' : '()';
					socket.write(`* 1 FETCH (UID 42 FLAGS ${flags} BODY[] {120}\r\n`);
					socket.write('From: billing@siliconpanel.com\r\n');
					socket.write('To: ops@siliconpanel.com\r\n');
					socket.write('Subject: Live Dovecot Sync Test\r\n');
					socket.write('Date: Mon, 14 Dec 2026 12:00:00 +0000\r\n');
					socket.write('\r\n');
					socket.write('Verified direct IMAP4rev1 transport.\r\n');
					socket.write(')\r\n');
					socket.write(`${tag} OK Fetch completed\r\n`);
				} else if (rest.startsWith('UID STORE 42 +FLAGS (\\Seen)')) {
					seenFlagAdded = true;
					socket.write(`${tag} OK Store completed\r\n`);
				} else if (rest === 'LOGOUT') {
					socket.write('* BYE Logging out\r\n');
					socket.write(`${tag} OK Logout completed\r\n`);
					socket.end();
				} else {
					socket.write(`${tag} BAD Unsupported command\r\n`);
				}
			}
		});
	});

	let capturedSmtpData = '';
	let capturedRcpt = '';
	const smtpServer = net.createServer((socket) => {
		socket.setEncoding('utf8');
		socket.write('220 mail.siliconpanel.local ESMTP Exim 4.97\r\n');
		let buf = '';
		let inData = false;
		socket.on('data', (chunk: string) => {
			buf += chunk;
			while (buf.includes('\r\n')) {
				const idx = buf.indexOf('\r\n');
				const line = buf.slice(0, idx);
				buf = buf.slice(idx + 2);
				if (inData) {
					if (line === '.') {
						inData = false;
						socket.write('250 2.0.0 OK queued as SP12345\r\n');
					} else {
						capturedSmtpData += `${line}\n`;
					}
					continue;
				}
				if (line.startsWith('EHLO ')) {
					socket.write('250-mail.siliconpanel.local Hello\r\n250 AUTH PLAIN\r\n');
				} else if (line.startsWith('AUTH PLAIN ')) {
					const expected = Buffer.from('\0ops@siliconpanel.com\0MailboxPass#2026', 'utf8').toString('base64');
					if (line.slice('AUTH PLAIN '.length).trim() === expected) {
						socket.write('235 2.7.0 Authentication succeeded\r\n');
					} else {
						socket.write('535 5.7.8 Authentication credentials invalid\r\n');
					}
				} else if (line.startsWith('MAIL FROM:')) {
					socket.write('250 OK\r\n');
				} else if (line.startsWith('RCPT TO:')) {
					capturedRcpt = line;
					socket.write('250 Accepted\r\n');
				} else if (line === 'DATA') {
					inData = true;
					socket.write('354 Enter message, ending with "." on a line by itself\r\n');
				} else if (line === 'QUIT') {
					socket.write('221 Bye\r\n');
					socket.end();
				} else {
					socket.write('500 Unrecognized command\r\n');
				}
			}
		});
	});

	await new Promise<void>((resolve) => imapServer.listen(0, '127.0.0.1', resolve));
	await new Promise<void>((resolve) => smtpServer.listen(0, '127.0.0.1', resolve));

	try {
		const imapPort = (imapServer.address() as net.AddressInfo).port;
		const smtpPort = (smtpServer.address() as net.AddressInfo).port;
		configureWebmailForTest({
			mode: 'imap-smtp-live',
			imapHost: '127.0.0.1',
			imapPort,
			imapTls: false,
			smtpHost: '127.0.0.1',
			smtpPort,
			smtpTls: false,
			timeoutMs: 3000,
		});

		const cfg = getWebmailConfig();
		const status = getWebmailStatus('siliconpanel.com');
		assert.equal(status.mode, 'imap-smtp-live');
		assert.equal(status.liveImapSmtp, true);

		// Valid login + invalid login + CRLF injection guard
		const okLogin = await imapAuthenticate(cfg, 'ops@siliconpanel.com', 'MailboxPass#2026');
		assert.equal(okLogin.ok, true);
		const badLogin = await imapAuthenticate(cfg, 'ops@siliconpanel.com', 'WrongPassword');
		assert.equal(badLogin.ok, false);
		const crlfLogin = await imapAuthenticate(cfg, 'ops@siliconpanel.com\r\nA2 LOGOUT', 'MailboxPass#2026');
		assert.equal(crlfLogin.ok, false);

		// List messages and verify unread -> read flag update
		const initialMsgs = await imapListMessages(cfg, 'ops@siliconpanel.com', 'MailboxPass#2026');
		assert.equal(initialMsgs.length, 1);
		assert.equal(initialMsgs[0].id, 'inbox:42');
		assert.equal(initialMsgs[0].subject, 'Live Dovecot Sync Test');
		assert.equal(initialMsgs[0].unread, true);

		const updated = await imapUpdateMessageFlags(cfg, 'ops@siliconpanel.com', 'MailboxPass#2026', 'inbox:42', {
			unread: false,
		});
		assert.equal(updated, true);
		assert.equal(seenFlagAdded, true);

		// Send SMTP message including dot-stuffed body line & verify CRLF header injection is blocked
		const sent = await smtpSendMessage(cfg, 'ops@siliconpanel.com', 'MailboxPass#2026', {
			to: 'client@example.org',
			subject: 'Production Dispatch',
			body: 'Hello\n.leading-dot-line\nDone',
		});
		assert.equal(sent.ok, true);
		assert.equal(capturedRcpt, 'RCPT TO:<client@example.org>');
		assert.match(capturedSmtpData, /Subject: Production Dispatch/);
		assert.match(capturedSmtpData, /\.\.leading-dot-line/);

		const injected = await smtpSendMessage(cfg, 'ops@siliconpanel.com', 'MailboxPass#2026', {
			to: 'client@example.org',
			subject: 'Bad\r\nBcc: attacker@evil.test',
			body: 'blocked',
		});
		assert.equal(injected.ok, false);
	} finally {
		configureWebmailForTest(null);
		await new Promise<void>((resolve) => imapServer.close(() => resolve()));
		await new Promise<void>((resolve) => smtpServer.close(() => resolve()));
	}
});

test('Phase 5 installer (sp-install.sh), atomic upgrader (sp-upgrade.sh), and VM health suite pass syntax & contract checks', () => {
	const root = process.cwd();
	const scripts = ['install/sp-install.sh', 'install/sp-upgrade.sh', 'install/sp-health-check.sh'];

	for (const rel of scripts) {
		const abs = path.resolve(root, rel);
		assert.equal(fs.existsSync(abs), true, `${rel} must exist`);
		execFileSync('bash', ['-n', abs], { stdio: 'pipe' });
	}

	const installer = fs.readFileSync(path.resolve(root, 'install/sp-install.sh'), 'utf8');
	assert.match(installer, /ubuntu:22\.04\|ubuntu:24\.04\|debian:11\|debian:12/);
	assert.match(installer, /setup-swap\.sh/);
	assert.match(installer, /visudo -cf/);
	assert.match(installer, /pm = ondemand/);
	assert.match(installer, /mariadb-512m\.cnf/);
	assert.match(installer, /SILICON_SESSION_SECRET=/);
	assert.match(installer, /sp-\$\{base#v-\}/);

	const upgrader = fs.readFileSync(path.resolve(root, 'install/sp-upgrade.sh'), 'utf8');
	assert.match(upgrader, /trap on_upgrade_error ERR/);
	assert.match(upgrader, /restore_snapshot/);
	assert.match(upgrader, /--rollback/);

	const health = fs.readFileSync(path.resolve(root, 'install/sp-health-check.sh'), 'utf8');
	assert.match(health, /OOMScoreAdjust/);
	assert.match(health, /visudo -cf/);
	assert.match(health, /\/api\/health/);
	assert.match(health, /--json/);

	// Verify --help works cleanly without requiring root
	const helpOut = execFileSync('bash', [path.resolve(root, 'install/sp-install.sh'), '--help'], {
		encoding: 'utf8',
	});
	assert.match(helpOut, /--profile <auto\|lowram\|standard>/);
	assert.match(helpOut, /--clamav <yes\|no>/);
});

test('Final v1.0.0 release security hardening, attribution links, zero-bloat hygiene, and static path confinement', () => {
	const root = process.cwd();

	// 1. Standalone SameSite=Strict cookie builder vs iframe preview mode
	const strictHttps = buildSessionCookieHeader({
		name: 'sp_session',
		token: 'abc.def',
		secure: true,
		sameSiteMode: 'strict',
		maxAgeSec: 3600,
	});
	assert.match(strictHttps, /HttpOnly/);
	assert.match(strictHttps, /Secure/);
	assert.match(strictHttps, /SameSite=Strict/);
	assert.equal(/SameSite=None/.test(strictHttps), false);

	const previewHttps = buildSessionCookieHeader({
		name: 'sp_session',
		token: 'abc.def',
		secure: true,
		sameSiteMode: '',
		maxAgeSec: 3600,
	});
	assert.match(previewHttps, /HttpOnly/);
	assert.match(previewHttps, /Secure/);
	assert.match(previewHttps, /SameSite=None; Partitioned/);

	// 2. Static path confinement blocks directory traversal & sibling prefix bypass
	const distRoot = '/opt/siliconpanel/docs/.vitepress/dist';
	const traversalCandidates = resolveConfinedStaticPath(distRoot, '/../../etc/passwd');
	assert.ok(traversalCandidates.length >= 1);
	for (const c of traversalCandidates) {
		assert.equal(c.startsWith(`${distRoot}${path.sep}`), true);
		assert.equal(c.includes('etc/passwd'), false);
	}
	const siblingCandidates = resolveConfinedStaticPath(distRoot, '/../dist-secret/leak');
	for (const c of siblingCandidates) {
		assert.equal(c.startsWith(`${distRoot}${path.sep}`), true);
		assert.equal(c.includes('dist-secret'), false);
	}

	// 3. Zero v-html XSS sink in FeatureList.vue & zero unused public screenshot bloat
	const featureList = fs.readFileSync(path.resolve(root, 'docs/.vitepress/theme/components/FeatureList.vue'), 'utf8');
	assert.equal(/v-html/.test(featureList), false);
	assert.equal(fs.existsSync(path.resolve(root, 'public')), false);
	assert.equal(fs.existsSync(path.resolve(root, 'docs/public/logo.png')), true);
	assert.equal(fs.existsSync(path.resolve(root, 'docs/public/logo.svg')), true);

	// 4. Mandatory Silicon Empire attribution, privacy, support, and zero-telemetry commitment
	const readme = fs.readFileSync(path.resolve(root, 'README.md'), 'utf8');
	const installer = fs.readFileSync(path.resolve(root, 'install/sp-install.sh'), 'utf8');
	const dashboard = fs.readFileSync(path.resolve(root, 'docs/.vitepress/theme/components/SiliconDashboard.vue'), 'utf8');
	for (const content of [readme, installer, dashboard]) {
		assert.match(content, /Created by MD MAINUL HASAN on (17|24|25)\/12\/2026/);
		assert.match(content, /Copyright \(c\) 2026 Silicon Empire Ltd\. All rights reserved\./);
		assert.match(content, /https:\/\/siliconempire\.co\.uk\//);
		assert.match(content, /https:\/\/siliconempire\.co\.uk\/privacy%20policy\//);
		assert.match(content, /https:\/\/siliconempire\.co\.uk\/support\//);
	}

	// 5. Strict .gitignore covers keys, certs, .env, databases, caches, and release bundles
	const gitignore = fs.readFileSync(path.resolve(root, '.gitignore'), 'utf8');
	assert.match(gitignore, /^\.env$/m);
	assert.match(gitignore, /^\*\.pem$/m);
	assert.match(gitignore, /^\*\.key$/m);
	assert.match(gitignore, /^data\/$/m);
	assert.match(gitignore, /^release\/$/m);
});

test('Deep security audit: symlink escape confinement, gzip-bomb defense, protocol-relative URL block, and HTTP hardening', () => {
	// 1. Symlink escape inside a user home directory must be blocked across all File Manager ops
	const symUser = 'symguardtest';
	const userHome = ensureUserHomeDirectory(symUser);
	const outsideTarget = path.resolve(os.tmpdir(), `sp-outside-${Date.now()}.txt`);
	const symlinkPath = path.join(userHome, 'escape-link.txt');
	fs.writeFileSync(outsideTarget, 'TOP_SECRET_OUTSIDE_HOME', 'utf8');
	try {
		if (fs.existsSync(symlinkPath)) fs.unlinkSync(symlinkPath);
		fs.symlinkSync(outsideTarget, symlinkPath);

		const listing = listRealDirectory(`/home/${symUser}`, symUser);
		assert.equal(listing.ok, true);
		if (listing.ok) {
			assert.equal(listing.entries.some((e) => e.name === 'escape-link.txt'), false);
		}

		const readRes = readRealFile(`/home/${symUser}/escape-link.txt`, symUser);
		assert.equal(readRes.ok, false);
		if (!readRes.ok) assert.match(readRes.error, /Symbolic links are blocked/i);

		const saveRes = saveRealFile(`/home/${symUser}/escape-link.txt`, 'overwrite', symUser);
		assert.equal(saveRes.ok, false);

		const chmodRes = chmodRealEntry(`/home/${symUser}/escape-link.txt`, '0600', symUser);
		assert.equal(chmodRes.ok, false);

		const dlRes = resolveDownloadableFile(`/home/${symUser}/escape-link.txt`, symUser);
		assert.equal(dlRes.ok, false);

		const delRes = deleteRealEntry(`/home/${symUser}/escape-link.txt`, symUser);
		assert.equal(delRes.ok, false);
		assert.equal(fs.readFileSync(outsideTarget, 'utf8'), 'TOP_SECRET_OUTSIDE_HOME');
	} finally {
		fs.rmSync(userHome, { recursive: true, force: true });
		fs.rmSync(outsideTarget, { force: true });
	}

	// 2. Oversized gzip backup archive (gzip bomb > 25MB) must be rejected cleanly
	fs.mkdirSync(BACKUPS_ROOT, { recursive: true });
	const bombName = `gzip-bomb-${Date.now()}.spb.gz`;
	const bombPath = path.join(BACKUPS_ROOT, bombName);
	try {
		const bigPayload = Buffer.alloc(26 * 1024 * 1024, 0x41);
		fs.writeFileSync(bombPath, zlib.gzipSync(bigPayload));
		const bombRes = readRealBackupArchive(bombName);
		assert.equal(bombRes.ok, false);
		if (!bombRes.ok) assert.match(bombRes.error, /oversized|corrupted/i);
	} finally {
		fs.rmSync(bombPath, { force: true });
	}

	// 3. Protocol-relative Roundcube URLs blocked; remote mail hosts verify TLS by default
	assert.equal(sanitizeRoundcubeUrl('//evil.example/webmail'), null);
	assert.equal(sanitizeRoundcubeUrl('/webmail-roundcube/'), '/webmail-roundcube/');
	const prevImapHost = process.env.SILICON_IMAP_HOST;
	const prevVerify = process.env.SILICON_MAIL_TLS_VERIFY;
	try {
		process.env.SILICON_IMAP_HOST = 'mail.remote-provider.example';
		delete process.env.SILICON_MAIL_TLS_VERIFY;
		const remoteCfg = getWebmailConfig();
		assert.equal(remoteCfg.imapRejectUnauthorized, true);
	} finally {
		if (prevImapHost === undefined) delete process.env.SILICON_IMAP_HOST;
		else process.env.SILICON_IMAP_HOST = prevImapHost;
		if (prevVerify === undefined) delete process.env.SILICON_MAIL_TLS_VERIFY;
		else process.env.SILICON_MAIL_TLS_VERIFY = prevVerify;
	}

	// 4. Server HTTP hardening: x-powered-by disabled, req.ip used, logout CSRF enforced, API no-store set
	const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
	assert.match(serverSrc, /app\.disable\('x-powered-by'\)/);
	assert.match(serverSrc, /res\.setHeader\('Cache-Control', 'no-store'\)/);
	assert.match(serverSrc, /Strict-Transport-Security/);
	assert.match(serverSrc, /app\.post\('\/api\/auth\/logout'[\s\S]{0,160}verifyMutationCsrf\(req\)/);
	assert.match(serverSrc, /app\.post\('\/api\/webmail\/logout'[\s\S]{0,160}verifyMutationCsrf\(req\)/);
	assert.equal(/headers\['x-forwarded-for'\].*split\(','\)\[0\]/.test(serverSrc), false);
});

test('v1.0.0 upstream parity: critical HestiaCP security fixes, IPv6/HTTP3/Dovecot 2.4/OPcache stack & repo hygiene', () => {
	const root = process.cwd();
	const read = (rel: string) => fs.readFileSync(path.resolve(root, rel), 'utf8');

	// 1. Command injection fix in v-add-database-temp-user
	const dbTemp = read('bin/v-add-database-temp-user');
	assert.match(dbTemp, /is_object_valid\s+["']\.\.\/\.\.\/\.\.\/conf\/\$type["']\s+'HOST'\s+"\$host"/);
	assert.match(dbTemp, /printf '%q '/);

	// 2. Symlink-safe user execution helpers in func/main.sh
	const mainSh = read('func/main.sh');
	assert.match(mainSh, /enter_user_dir\(\)/);
	assert.match(mainSh, /cd_user_dir\(\)/);
	assert.match(mainSh, /user_exec\(\)/);
	assert.match(mainSh, /setpriv/);

	// 3. STDIN bcrypt/Argon2id mail hashing (no -p CLI exposure, no MD5 fallback)
	const mailAcc = read('bin/v-add-mail-account');
	const mailChg = read('bin/v-change-mail-account-password');
	for (const src of [mailAcc, mailChg]) {
		assert.match(src, /v-generate-password-hash bcrypt 10 <<< "\$password"/);
		assert.match(src, /doveadm pw -s ARGON2ID/);
		assert.equal(/doveadm pw -s ARGON2ID -p/.test(src), false);
		assert.equal(/\{MD5\}/.test(src), false);
	}

	// 4. Notification XSS sanitizer
	assert.equal(fs.existsSync(path.resolve(root, 'func/internal/sanitize_html.php')), true);
	assert.match(read('bin/v-add-user-notification'), /sanitize_html\.php/);

	// 5. Fixed v-add-sys-pma-sso API check inversion
	const pmaSso = read('bin/v-add-sys-pma-sso');
	assert.match(pmaSso, /!\s*-f\s+"\$HESTIA\/web\/api\/index\.php"/);

	// 6. Restrictive secret file permissions (umask 117 / install -m 640)
	assert.match(read('bin/v-add-backup-host-restic'), /umask 117|640/);
	assert.match(read('bin/v-add-mail-domain-smtp-relay'), /umask 117|640/);
	assert.match(read('bin/v-add-sys-smtp-relay'), /umask 117|640/);

	// 7. Non-root WP-CLI + SHA-512 verification & strict redirect allowlist
	const wpCli = read('bin/v-add-user-wp-cli');
	assert.match(wpCli, /sha512/i);
	const redirectBin = read('bin/v-add-web-domain-redirect');
	assert.match(redirectBin, /301\|302\|303\|307\|308/);

	// 8. IPv6 dual-stack, HTTP/3 QUIC, DNSBL, PMA restrict, inventory, Dovecot 2.4, OPcache, ECDSA P-384, Node 24
	const requiredFiles = [
		'bin/v-add-firewall-rule-ipv6',
		'bin/v-list-firewall-ipv6',
		'bin/v-change-dns-domain-ipv6',
		'bin/v-change-web-domain-ipv6',
		'bin/v-list-network',
		'install/common/firewall/rules6.conf',
		'bin/v-add-web-domain-ssl-http3',
		'bin/v-delete-web-domain-ssl-http3',
		'bin/v-add-mail-domain-ssl-http3',
		'bin/v-delete-mail-domain-ssl-http3',
		'bin/v-add-sys-mail-dnsbl',
		'bin/v-delete-sys-mail-dnsbl',
		'bin/v-list-sys-mail-dnsbl',
		'bin/v-list-sys-mail-queue',
		'bin/v-add-sys-pma-restrict',
		'bin/v-delete-sys-pma-restrict',
		'bin/v-list-sys-inventory',
		'bin/v-delete-user-wp-cli',
		'install/deb/php-fpm/99-hestia-opcache-isolation.ini',
		'install/common/dovecot/2.4/dovecot.conf',
		'install/deb/fail2ban/filter.d/dovecot-hestia.conf',
	];
	for (const rel of requiredFiles) {
		assert.equal(fs.existsSync(path.resolve(root, rel)), true, `Missing required v1.0.0 file: ${rel}`);
	}
	assert.equal(
		fs.existsSync(path.resolve(root, 'install/deb/templates/web/nginx/php-fpm/wordpress-http3.tpl')),
		false,
	);
	assert.match(read('bin/v-add-letsencrypt-domain'), /ecdsa-384/);
	assert.match(read('bin/v-add-sys-web-terminal'), /24/);

	// 9. Version 1.0.0 consistency & zero obsolete CI files
	const pkg = JSON.parse(read('package.json'));
	assert.equal(pkg.version, '1.0.0');
	assert.match(read('SECURITY.md'), /\|\s*1\.0\.0 \(Latest\)\s*\|/);
	assert.equal(/0\.0\.1/.test(read('SECURITY.md')), false);
	assert.match(read('CHANGELOG.md'), /## \[1\.0\.0\] - 2026-12-24/);
	assert.equal(/## \[0\.0\.1\]/.test(read('CHANGELOG.md')), false);
	assert.match(read('install/sp-install.sh'), /SP_VERSION="1\.0\.0"/);
	assert.equal(fs.existsSync(path.resolve(root, '.drone.yml')), false);
	assert.equal(fs.existsSync(path.resolve(root, 'crowdin.yml')), false);
	assert.equal(fs.existsSync(path.resolve(root, '.github/workflows/crowdin.yml')), false);
});

test('Production host control v1.0.0: zero mock fallbacks, Linux host parsers, CLI/sudoers/bin 1:1 parity, and installer fixes', () => {
	const root = process.cwd();
	const read = (rel: string) => fs.readFileSync(path.resolve(root, rel), 'utf8');

	// 1. Single source of truth for version 1.0.0
	assert.equal(PANEL_VERSION, '1.0.0');
	assert.equal(PANEL_VERSION_TAG, 'v1.0.0');

	// 2. Demo mode is strictly opt-in and never enabled when host CLI or production is active
	const prevDemo = process.env.SILICON_DEMO_MODE;
	const prevHost = process.env.SILICON_ENABLE_HOST_CLI;
	const prevNodeEnv = process.env.NODE_ENV;
	try {
		delete process.env.SILICON_DEMO_MODE;
		delete process.env.SILICON_ENABLE_HOST_CLI;
		process.env.NODE_ENV = 'development';
		assert.equal(isDemoModeEnabled(), false);

		process.env.SILICON_DEMO_MODE = 'true';
		assert.equal(isDemoModeEnabled(), true);

		process.env.SILICON_ENABLE_HOST_CLI = 'true';
		assert.equal(isDemoModeEnabled(), false);

		delete process.env.SILICON_ENABLE_HOST_CLI;
		process.env.NODE_ENV = 'production';
		assert.equal(isDemoModeEnabled(), false);
	} finally {
		if (prevDemo === undefined) delete process.env.SILICON_DEMO_MODE;
		else process.env.SILICON_DEMO_MODE = prevDemo;
		if (prevHost === undefined) delete process.env.SILICON_ENABLE_HOST_CLI;
		else process.env.SILICON_ENABLE_HOST_CLI = prevHost;
		if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = prevNodeEnv;
	}

	// 3. Real /proc/meminfo parser (never exceeds total host RAM)
	const mem = parseProcMeminfo(
		'MemTotal:        1024000 kB\nMemFree:          128000 kB\nMemAvailable:     512000 kB\nBuffers:           32000 kB\n',
	);
	assert.ok(mem);
	assert.equal(mem.totalMb, 1000);
	assert.equal(mem.usedMb, 500);
	assert.equal(mem.usedPercent, 50);

	// 4. Real systemctl show parser (running, stopped, failed, not-installed)
	const runningSvc = parseSystemctlShowOutput(
		'LoadState=loaded\nActiveState=active\nSubState=running\nMemoryCurrent=33554432\nActiveEnterTimestampMonotonic=1000000\nActiveEnterTimestamp=2026-12-25 10:00:00 UTC\n',
		Date.parse('2026-12-25T12:30:00Z'),
	);
	assert.equal(runningSvc.status, 'running');
	assert.equal(runningSvc.installed, true);
	assert.equal(runningSvc.memory, '32 MB');
	assert.equal(runningSvc.uptime, '2h 30m');

	const notInstalledSvc = parseSystemctlShowOutput('LoadState=not-found\nActiveState=inactive\nSubState=dead\nMemoryCurrent=[not set]\n');
	assert.equal(notInstalledSvc.status, 'not-installed');
	assert.equal(notInstalledSvc.installed, false);
	assert.equal(notInstalledSvc.memory, '—');
	assert.equal(notInstalledSvc.uptime, '—');

	const failedSvc = parseSystemctlShowOutput('LoadState=loaded\nActiveState=failed\nSubState=failed\nMemoryCurrent=0\n');
	assert.equal(failedSvc.status, 'failed');

	// 5. Real apt list --upgradable parser
	const updates = parseAptUpgradableOutput(
		'Listing... Done\nnginx/jammy-updates 1.24.0-2ubuntu1 amd64 [upgradable from: 1.24.0-1ubuntu1]\nopenssl/jammy-security 3.0.2-0ubuntu1.19 amd64 [upgradable from: 3.0.2-0ubuntu1.18]\n',
	);
	assert.equal(updates.length, 2);
	assert.equal(updates[0].pkg, 'nginx');
	assert.equal(updates[0].current, '1.24.0-1ubuntu1');
	assert.equal(updates[0].latest, '1.24.0-2ubuntu1');
	assert.equal(updates[1].pkg, 'openssl');

	// 6. Real Fail2Ban & UFW/iptables parsers
	const jails = parseFail2BanJailList('Status\n|- Number of jail:\t2\n`- Jail list:\tsshd, siliconpanel-auth\n');
	assert.deepEqual(jails, ['sshd', 'siliconpanel-auth']);
	const banned = parseFail2BanBannedIps('sshd', '   |- Currently banned:\t2\n   `- Banned IP list:\t203.0.113.10 198.51.100.7\n');
	assert.equal(banned.length, 2);
	assert.equal(banned[0].ip, '203.0.113.10');
	assert.equal(banned[0].chain, 'SSHD');

	const ufwParsed = parseUfwStatusOutput(
		'Status: active\n\n     To                         Action      From\n     --                         ------      ----\n[ 1] 22/tcp                     ALLOW IN    Anywhere                   # SSH\n[ 2] 8443/tcp                   ALLOW IN    Anywhere                   # Silicon Panel\n',
	);
	assert.equal(ufwParsed.status, 'active');
	assert.equal(ufwParsed.rules.length, 2);
	assert.equal(ufwParsed.rules[0].port, '22');
	assert.equal(ufwParsed.rules[0].action, 'ACCEPT');
	assert.equal(ufwParsed.rules[1].port, '8443');

	const iptRules = parseIptablesRulesOutput(
		'-A INPUT -p tcp --dport 443 -j ACCEPT\n-A INPUT -s 10.0.0.0/8 -p udp --dport 53 -j DROP\n',
	);
	assert.equal(iptRules.length, 2);
	assert.equal(iptRules[0].port, '443');
	assert.equal(iptRules[1].action, 'DROP');
	assert.equal(iptRules[1].source, '10.0.0.0/8');

	// 7. 1:1 parity across ALLOWLISTED_HOST_COMMANDS, bin/ scripts, and siliconpanel.sudoers
	const sudoersText = read('install/common/security/siliconpanel.sudoers');
	for (const cmd of ALLOWLISTED_HOST_COMMANDS) {
		assert.ok(sudoersText.includes(`/usr/local/siliconpanel/bin/${cmd}`), `Missing ${cmd} in sudoers`);
		const spPath = path.resolve(root, 'bin', cmd);
		const vPath = path.resolve(root, 'bin', cmd.replace(/^sp-/, 'v-'));
		assert.equal(
			fs.existsSync(spPath) || fs.existsSync(vPath),
			true,
			`Allowlisted host command "${cmd}" has neither bin/${cmd} nor bin/${cmd.replace(/^sp-/, 'v-')}`,
		);
	}
	assert.equal(fs.existsSync(path.resolve(root, 'bin/sp-update-sys')), true);
	execFileSync('bash', ['-n', path.resolve(root, 'bin/sp-update-sys')], { stdio: 'pipe' });

	// 8. Installer & health-check regression guards
	const installer = read('install/sp-install.sh');
	assert.match(installer, /gpg --dearmor --yes/);
	assert.match(installer, /SILICON_ENABLE_HOST_CLI=true/);
	assert.match(installer, /SILICON_DEMO_MODE=false/);
	assert.match(installer, /webmail_mode="disabled"/);
	assert.match(installer, /SILICON_WEBMAIL_MODE=/);
	assert.match(installer, /package-lock\.json/);

	const health = read('install/sp-health-check.sh');
	assert.equal(/printf '---/.test(health), false, 'sp-health-check.sh must not pass raw leading dashes to printf');
	assert.match(health, /sp-update-sys/);
});

// Pure Node ZIP archive builder (STORED method, CRC-32) so tests verify real `unzip` without requiring `zip` CLI
function crc32Buf(buf: Buffer): number {
	let crc = 0xffffffff;
	for (let i = 0; i < buf.length; i++) {
		crc ^= buf[i];
		for (let j = 0; j < 8; j++) {
			crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
		}
	}
	return (crc ^ 0xffffffff) >>> 0;
}

function buildTestZip(entries: Array<{ name: string; content: string }>): Buffer {
	const localParts: Buffer[] = [];
	const centralParts: Buffer[] = [];
	let offset = 0;

	for (const entry of entries) {
		const nameBuf = Buffer.from(entry.name, 'utf8');
		const dataBuf = Buffer.from(entry.content, 'utf8');
		const crc = crc32Buf(dataBuf);

		const localHeader = Buffer.alloc(30);
		localHeader.writeUInt32LE(0x04034b50, 0);
		localHeader.writeUInt16LE(20, 4);
		localHeader.writeUInt16LE(0, 6);
		localHeader.writeUInt16LE(0, 8);
		localHeader.writeUInt16LE(0, 10);
		localHeader.writeUInt16LE(0x5421, 12);
		localHeader.writeUInt32LE(crc, 14);
		localHeader.writeUInt32LE(dataBuf.length, 18);
		localHeader.writeUInt32LE(dataBuf.length, 22);
		localHeader.writeUInt16LE(nameBuf.length, 26);
		localHeader.writeUInt16LE(0, 28);
		localParts.push(localHeader, nameBuf, dataBuf);

		const centralHeader = Buffer.alloc(46);
		centralHeader.writeUInt32LE(0x02014b50, 0);
		centralHeader.writeUInt16LE(20, 4);
		centralHeader.writeUInt16LE(20, 6);
		centralHeader.writeUInt16LE(0, 8);
		centralHeader.writeUInt16LE(0, 10);
		centralHeader.writeUInt16LE(0, 12);
		centralHeader.writeUInt16LE(0x5421, 14);
		centralHeader.writeUInt32LE(crc, 16);
		centralHeader.writeUInt32LE(dataBuf.length, 20);
		centralHeader.writeUInt32LE(dataBuf.length, 24);
		centralHeader.writeUInt16LE(nameBuf.length, 28);
		centralHeader.writeUInt16LE(0, 30);
		centralHeader.writeUInt16LE(0, 32);
		centralHeader.writeUInt16LE(0, 34);
		centralHeader.writeUInt16LE(0, 36);
		centralHeader.writeUInt32LE(0, 38);
		centralHeader.writeUInt32LE(offset, 42);
		centralParts.push(centralHeader, nameBuf);

		offset += localHeader.length + nameBuf.length + dataBuf.length;
	}

	const centralDir = Buffer.concat(centralParts);
	const eocd = Buffer.alloc(22);
	eocd.writeUInt32LE(0x06054b50, 0);
	eocd.writeUInt16LE(0, 4);
	eocd.writeUInt16LE(0, 6);
	eocd.writeUInt16LE(entries.length, 8);
	eocd.writeUInt16LE(entries.length, 10);
	eocd.writeUInt32LE(centralDir.length, 12);
	eocd.writeUInt32LE(offset, 16);
	eocd.writeUInt16LE(0, 20);

	return Buffer.concat([...localParts, centralDir, eocd]);
}

// Pure POSIX ustar TAR builder so we can test real `tar` against Zip-Slip and symlink entries
function buildTestTar(entries: Array<{ name: string; content?: string; typeflag?: '0' | '2'; linkname?: string }>): Buffer {
	const blocks: Buffer[] = [];
	for (const entry of entries) {
		const header = Buffer.alloc(512, 0);
		const data = Buffer.from(entry.content || '', 'utf8');
		const typeflag = entry.typeflag || '0';
		header.write(entry.name, 0, 100, 'utf8');
		header.write('0000644\0', 100, 8, 'ascii');
		header.write('0000000\0', 108, 8, 'ascii');
		header.write('0000000\0', 116, 8, 'ascii');
		const sizeOct = (typeflag === '0' ? data.length : 0).toString(8).padStart(11, '0') + '\0';
		header.write(sizeOct, 124, 12, 'ascii');
		const mtimeOct = Math.floor(Date.now() / 1000).toString(8).padStart(11, '0') + '\0';
		header.write(mtimeOct, 136, 12, 'ascii');
		header.fill(0x20, 148, 156);
		header.write(typeflag, 156, 1, 'ascii');
		if (entry.linkname) header.write(entry.linkname, 157, 100, 'utf8');
		header.write('ustar\0', 257, 6, 'ascii');
		header.write('00', 263, 2, 'ascii');

		let chksum = 0;
		for (let i = 0; i < 512; i++) chksum += header[i];
		header.write(chksum.toString(8).padStart(6, '0') + '\0 ', 148, 8, 'ascii');
		blocks.push(header);

		if (typeflag === '0' && data.length > 0) {
			const paddedLen = Math.ceil(data.length / 512) * 512;
			const dataBlock = Buffer.alloc(paddedLen, 0);
			data.copy(dataBlock);
			blocks.push(dataBlock);
		}
	}
	blocks.push(Buffer.alloc(1024, 0));
	return Buffer.concat(blocks);
}

test('File Manager upload sanitization, Zip-Slip defense, real unzip/tar extraction, and route/installer contracts', async () => {
	// 1. Filename sanitization
	assert.deepEqual(sanitizeUploadFilename('index.html'), { ok: true, name: 'index.html' });
	assert.deepEqual(sanitizeUploadFilename('../../etc/passwd'), { ok: true, name: 'passwd' });
	assert.deepEqual(sanitizeUploadFilename('C:\\Windows\\System32\\bundle.zip'), { ok: true, name: 'bundle.zip' });
	assert.equal(sanitizeUploadFilename('bad\0name.txt').ok, false);
	assert.equal(sanitizeUploadFilename('bad\nname.txt').ok, false);
	assert.equal(sanitizeUploadFilename('.').ok, false);
	assert.equal(sanitizeUploadFilename('..').ok, false);
	assert.equal(sanitizeUploadFilename('').ok, false);
	assert.equal(sanitizeUploadFilename('a'.repeat(256)).ok, false);

	// 2. Supported archive extensions
	assert.equal(isSupportedArchiveName('site.zip'), 'zip');
	assert.equal(isSupportedArchiveName('SITE.ZIP'), 'zip');
	assert.equal(isSupportedArchiveName('backup.tar'), 'tar');
	assert.equal(isSupportedArchiveName('release.tar.gz'), 'tar.gz');
	assert.equal(isSupportedArchiveName('release.tgz'), 'tar.gz');
	assert.equal(isSupportedArchiveName('readme.txt'), null);
	assert.equal(isSupportedArchiveName('data.json.gz'), null);

	// 3. Configurable upload size limit (default 100 MB)
	const prevMaxMb = process.env.SILICON_MAX_UPLOAD_MB;
	try {
		delete process.env.SILICON_MAX_UPLOAD_MB;
		assert.equal(getMaxUploadSizeMb(), 100);
		assert.equal(getMaxUploadSizeBytes(), 100 * 1024 * 1024);
		process.env.SILICON_MAX_UPLOAD_MB = '25';
		assert.equal(getMaxUploadSizeMb(), 25);
		assert.equal(getMaxUploadSizeBytes(), 25 * 1024 * 1024);
	} finally {
		if (prevMaxMb === undefined) delete process.env.SILICON_MAX_UPLOAD_MB;
		else process.env.SILICON_MAX_UPLOAD_MB = prevMaxMb;
	}

	// 4. Zip-Slip entry validator
	const fakeHome = '/tmp/sp-zipslip-home';
	const fakeDest = '/tmp/sp-zipslip-home/public_html';
	assert.equal(validateArchiveEntryPath('assets/app.js', fakeDest, fakeHome).ok, true);
	assert.equal(validateArchiveEntryPath('./assets/app.js', fakeDest, fakeHome).ok, true);
	assert.equal(validateArchiveEntryPath('../escape.txt', fakeDest, fakeHome).ok, false);
	assert.equal(validateArchiveEntryPath('sub/../../escape.txt', fakeDest, fakeHome).ok, false);
	assert.equal(validateArchiveEntryPath('/etc/passwd', fakeDest, fakeHome).ok, false);
	assert.equal(validateArchiveEntryPath('C:\\Windows\\win.ini', fakeDest, fakeHome).ok, false);
	assert.equal(validateArchiveEntryPath('bad\0entry.txt', fakeDest, fakeHome).ok, false);

	// 5. Symlink / special file inspectors for unzip -Z -l and tar -tvf
	const safeUnzipOut = 'Archive:  ok.zip\n-rw-r--r--  2.0 unx      128 b- stor 26-Dec-25 12:00 dir/hello.txt\n1 file, 128 bytes uncompressed, 128 bytes compressed:  0.0%\n';
	const safeUnzipInspect = inspectUnzipVerboseOutput(safeUnzipOut);
	assert.equal(safeUnzipInspect.hasSymlink, false);
	assert.equal(safeUnzipInspect.totalUncompressedBytes, 128);

	const symUnzipOut = 'lrwxrwxrwx  3.0 unx       11 t- stor 26-Dec-25 12:00 evil-link\n';
	assert.equal(inspectUnzipVerboseOutput(symUnzipOut).hasSymlink, true);

	const safeTarOut = '-rw-r--r-- root/root       512 2026-12-25 12:00 app/index.html\n';
	const safeTarInspect = inspectTarVerboseOutput(safeTarOut);
	assert.equal(safeTarInspect.hasUnsafeEntryType, false);
	assert.equal(safeTarInspect.totalUncompressedBytes, 512);

	const symTarOut = 'lrwxrwxrwx root/root         0 2026-12-25 12:00 evil -> /etc/passwd\n';
	assert.equal(inspectTarVerboseOutput(symTarOut).hasUnsafeEntryType, true);

	const hardTarOut = 'hrw-r--r-- root/root         0 2026-12-25 12:00 evil link to /etc/passwd\n';
	assert.equal(inspectTarVerboseOutput(hardTarOut).hasUnsafeEntryType, true);

	// 6. Real filesystem upload path confinement + real unzip/tar extraction + Zip-Slip rejection
	const testUser = 'extracttest';
	const userHome = ensureUserHomeDirectory(testUser);
	const siblingEscapeFile = path.resolve(userHome, '..', 'evil-zip-escape.txt');
	const siblingTarEscapeFile = path.resolve(userHome, '..', 'evil-tar-escape.txt');
	try {
		const okDir = resolveUploadDirectory(`/home/${testUser}`, testUser);
		assert.equal(okDir.ok, true);
		const badDir = resolveUploadDirectory('/etc', testUser);
		assert.equal(badDir.ok, false);
		if (!badDir.ok) assert.equal(badDir.statusCode, 403);

		if (okDir.ok) {
			const okTarget = resolveUploadTargetFile(okDir.resolvedDir, okDir.userHome, '../../safe-file.txt');
			assert.equal(okTarget.ok, true);
			if (okTarget.ok) {
				assert.equal(okTarget.name, 'safe-file.txt');
				assert.equal(okTarget.targetPath, path.join(okDir.resolvedDir, 'safe-file.txt'));
			}
			const badTarget = resolveUploadTargetFile(okDir.resolvedDir, okDir.userHome, 'bad\0file.txt');
			assert.equal(badTarget.ok, false);
			if (!badTarget.ok) assert.equal(badTarget.statusCode, 400);
		}

		// Real safe .zip extraction into current dir
		const safeZipPath = path.join(userHome, 'site-bundle.zip');
		fs.writeFileSync(
			safeZipPath,
			buildTestZip([
				{ name: 'hello-zip/index.html', content: '<h1>Silicon Panel Live Unzip</h1>' },
				{ name: 'hello-zip/readme.txt', content: 'Extracted via system unzip' },
			]),
		);
		const zipRes = await extractRealArchive(`/home/${testUser}/site-bundle.zip`, undefined, testUser);
		assert.equal(zipRes.ok, true, !zipRes.ok ? zipRes.error : '');
		if (zipRes.ok) {
			assert.equal(zipRes.extractedCount, 2);
			assert.equal(
				fs.readFileSync(path.join(userHome, 'hello-zip/index.html'), 'utf8'),
				'<h1>Silicon Panel Live Unzip</h1>',
			);
		}

		// Real safe .tar.gz extraction into a chosen subfolder
		const safeTarRaw = buildTestTar([
			{ name: 'pkg/config.json', content: '{"panel":"silicon"}' },
		]);
		fs.writeFileSync(path.join(userHome, 'release.tar.gz'), zlib.gzipSync(safeTarRaw));
		const tgzRes = await extractRealArchive(`/home/${testUser}/release.tar.gz`, `/home/${testUser}/unpacked-tgz`, testUser);
		assert.equal(tgzRes.ok, true, !tgzRes.ok ? tgzRes.error : '');
		if (tgzRes.ok) {
			assert.equal(
				fs.readFileSync(path.join(userHome, 'unpacked-tgz/pkg/config.json'), 'utf8'),
				'{"panel":"silicon"}',
			);
		}

		// Real malicious Zip-Slip .zip MUST be blocked with HTTP 400 and write zero files outside home
		fs.writeFileSync(
			path.join(userHome, 'malicious-slip.zip'),
			buildTestZip([{ name: '../evil-zip-escape.txt', content: 'pwned' }]),
		);
		const slipZipRes = await extractRealArchive(`/home/${testUser}/malicious-slip.zip`, undefined, testUser);
		assert.equal(slipZipRes.ok, false);
		if (!slipZipRes.ok) {
			assert.equal(slipZipRes.statusCode, 400);
			assert.match(slipZipRes.error, /Zip-Slip|traversal|outside/i);
		}
		assert.equal(fs.existsSync(siblingEscapeFile), false);

		// Real malicious Zip-Slip .tar MUST be blocked with HTTP 400
		fs.writeFileSync(
			path.join(userHome, 'malicious-slip.tar'),
			buildTestTar([{ name: '../evil-tar-escape.txt', content: 'pwned' }]),
		);
		const slipTarRes = await extractRealArchive(`/home/${testUser}/malicious-slip.tar`, undefined, testUser);
		assert.equal(slipTarRes.ok, false);
		if (!slipTarRes.ok) assert.equal(slipTarRes.statusCode, 400);
		assert.equal(fs.existsSync(siblingTarEscapeFile), false);

		// Real malicious symlink .tar MUST be blocked with HTTP 400
		fs.writeFileSync(
			path.join(userHome, 'malicious-symlink.tar'),
			buildTestTar([{ name: 'etc-link', typeflag: '2', linkname: '/etc/passwd' }]),
		);
		const symTarRes = await extractRealArchive(`/home/${testUser}/malicious-symlink.tar`, undefined, testUser);
		assert.equal(symTarRes.ok, false);
		if (!symTarRes.ok) {
			assert.equal(symTarRes.statusCode, 400);
			assert.match(symTarRes.error, /symbolic|hard link/i);
		}
	} finally {
		fs.rmSync(userHome, { recursive: true, force: true });
		fs.rmSync(siblingEscapeFile, { force: true });
		fs.rmSync(siblingTarEscapeFile, { force: true });
	}

	// 7. Route, installer, and Nginx proxy contracts
	const root = process.cwd();
	const serverSrc = fs.readFileSync(path.resolve(root, 'server.ts'), 'utf8');
	assert.match(serverSrc, /panel\.post\('\/files\/upload'/);
	assert.match(serverSrc, /panel\.post\('\/files\/extract'/);
	assert.match(serverSrc, /app\.post\('\/api\/files\/upload'/);
	assert.match(serverSrc, /app\.post\('\/api\/files\/extract'/);
	assert.match(serverSrc, /res\.status\(413\)/);

	const installerSrc = fs.readFileSync(path.resolve(root, 'install/sp-install.sh'), 'utf8');
	assert.match(installerSrc, /\bunzip\b/);
	assert.match(installerSrc, /\btar\b/);

	const nginxProxy = fs.readFileSync(path.resolve(root, 'install/common/nginx/siliconpanel-proxy.conf'), 'utf8');
	assert.match(nginxProxy, /client_max_body_size\s+100m;/);
	assert.match(nginxProxy, /proxy_request_buffering\s+off;/);
});

test('Live Ubuntu 22.04 installer fixes, systemd /home write access, and File Manager Create New File error handling', () => {
	const root = process.cwd();
	const read = (rel: string) => fs.readFileSync(path.resolve(root, rel), 'utf8');

	// 1. sp-install.sh includes all 3 live Ubuntu 22.04 fixes
	const installer = read('install/sp-install.sh');
	assert.match(installer, /chmod 0755 "\$SP_ROOT" "\$\{SP_ROOT\}\/bin"/);
	assert.match(installer, /\/home\/admin\/\{web,mail,tmp,conf\}/);
	assert.match(installer, /chown -R "\$\{SP_USER\}:\$\{SP_USER\}" "\$SP_APP_DIR" "\$SP_LOG_DIR" \/home\/admin/);
	assert.match(installer, /touch "\$\{SP_LOG_DIR\}\/panel\.log"/);
	assert.match(installer, /chmod 0640 "\$\{SP_LOG_DIR\}\/panel\.log"/);

	// 2. siliconpanel.service keeps ProtectSystem=strict while allowing /home writes for File Manager
	const unit = read('install/common/systemd/siliconpanel.service');
	assert.match(unit, /^ProtectSystem=strict$/m);
	assert.match(unit, /^ProtectHome=false$/m);
	assert.match(unit, /^ReadWritePaths=.*\/home(\s|$)/m);

	// 3. mapFsError maps OS error codes to clean HTTP statuses instead of unhandled 500
	assert.equal(mapFsError(Object.assign(new Error('ro'), { code: 'EROFS' }), 'fallback').statusCode, 403);
	assert.equal(mapFsError(Object.assign(new Error('perm'), { code: 'EACCES' }), 'fallback').statusCode, 403);
	assert.equal(mapFsError(Object.assign(new Error('exists'), { code: 'EEXIST' }), 'fallback').statusCode, 409);
	assert.equal(mapFsError(Object.assign(new Error('missing'), { code: 'ENOENT' }), 'fallback', { missingStatusCode: 400 }).statusCode, 400);

	// 4. createRealEntry real disk behavior: create -> 409 duplicate -> 400 missing parent -> 403 /etc & dangling symlink
	const testUser = 'createfiletest';
	const userHome = ensureUserHomeDirectory(testUser);
	const webDir = path.join(userHome, 'web');
	const outsideDanglingTarget = path.resolve(os.tmpdir(), `sp-dangling-${Date.now()}.txt`);
	try {
		fs.mkdirSync(webDir, { recursive: true });

		// Valid file creation inside /home/<user>/web
		const created = createRealEntry(`/home/${testUser}/web`, 'index.html', 'file', '<h1>Hello Silicon</h1>', testUser);
		assert.equal(created.ok, true);
		if (created.ok) {
			assert.equal(created.virtualPath, `/home/${testUser}/web/index.html`);
			assert.equal(fs.readFileSync(path.join(webDir, 'index.html'), 'utf8'), '<h1>Hello Silicon</h1>');
		}

		// Duplicate file returns 409 Conflict
		const dup = createRealEntry(`/home/${testUser}/web`, 'index.html', 'file', 'dup', testUser);
		assert.equal(dup.ok, false);
		if (!dup.ok) assert.equal(dup.statusCode, 409);

		// Missing parent directory returns 400 cleanly (never throws 500)
		const missingDir = createRealEntry(`/home/${testUser}/does-not-exist`, 'test.html', 'file', 'hi', testUser);
		assert.equal(missingDir.ok, false);
		if (!missingDir.ok) assert.equal(missingDir.statusCode, 400);

		// Invalid filename returns 400
		const badName = createRealEntry(`/home/${testUser}/web`, '../evil.html', 'file', 'hi', testUser);
		assert.equal(badName.ok, false);
		if (!badName.ok) assert.equal(badName.statusCode, 400);

		// Absolute path outside /home/<user> returns 403
		const outside = createRealEntry('/etc', 'pwn.txt', 'file', 'x', testUser);
		assert.equal(outside.ok, false);
		if (!outside.ok) assert.equal(outside.statusCode, 403);

		// Dangling symlink target returns 403 and never writes outside home
		const danglingLink = path.join(webDir, 'dangling.html');
		fs.symlinkSync(outsideDanglingTarget, danglingLink);
		const symCreate = createRealEntry(`/home/${testUser}/web`, 'dangling.html', 'file', 'pwn', testUser);
		assert.equal(symCreate.ok, false);
		if (!symCreate.ok) assert.equal(symCreate.statusCode, 403);
		assert.equal(fs.existsSync(outsideDanglingTarget), false);
	} finally {
		fs.rmSync(userHome, { recursive: true, force: true });
		fs.rmSync(outsideDanglingTarget, { force: true });
	}
});







