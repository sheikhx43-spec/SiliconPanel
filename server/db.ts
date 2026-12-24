// server/db.ts
// SiliconPanel
// Created by MD MAINUL HASAN on 17/12/2026.
// Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
	DATA_ROOT,
	ensureRuntimeDirectories,
	readRealBackupArchive,
	removeRealBackupArchive,
	restoreHomeFilesFromBackup,
	writeRealBackupArchive,
} from './fsManager.ts';
import {
	buildOtpAuthUri,
	generateApiKeyPair,
	generateRecoveryCodes,
	generateTotpSecret,
	hashPassword,
	validateDomainName,
	validateEmailAddress,
	validateIpv4,
	verifyPassword,
	verifyTotpCode,
} from './security.ts';
import {
	executeHostCliBatch,
	type HostCliBatchResult,
	type HostCliCommand,
	isHostCliEnabled,
	readLiveTelemetry,
} from './systemBridge.ts';

export interface ActorContext {
	username: string;
	role: string;
}

export const DEFAULT_ADMIN_ACTOR: ActorContext = {
	username: 'admin',
	role: 'Administrator',
};

export function isAdminActor(actor: ActorContext): boolean {
	return actor.role === 'Administrator';
}

function canAccessOwner(rowOwner: unknown, actor: ActorContext): boolean {
	if (isAdminActor(actor)) return true;
	return String(rowOwner || 'admin') === actor.username;
}

let dbInstance: DatabaseSync | null = null;
let currentDbPath = path.resolve(DATA_ROOT, 'silicon-panel.db');

// Serialized async write lock so BEGIN IMMEDIATE transactions never collide across awaited host CLI calls
let provisioningLock: Promise<void> = Promise.resolve();

async function withProvisioningLock<T>(task: () => Promise<T>): Promise<T> {
	const prev = provisioningLock;
	let release!: () => void;
	provisioningLock = new Promise<void>((resolve) => {
		release = resolve;
	});
	await prev;
	try {
		return await task();
	} finally {
		release();
	}
}

export type AtomicProvisionResult<T extends { ok: boolean }> =
	| (Extract<T, { ok: true }> & { cli?: HostCliBatchResult })
	| (Extract<T, { ok: false }> & { rolledBack?: boolean; cli?: HostCliBatchResult })
	| { ok: false; rolledBack: true; error: string; cli: HostCliBatchResult };

/**
 * Runs a SQLite mutation inside a BEGIN IMMEDIATE transaction, then executes its mapped
 * host OS CLI command(s) via /usr/local/siliconpanel/bin. If any host command fails,
 * the SQLite transaction (and optional disk side-effects via onRollback) is atomically
 * rolled back and the exact exit code / stderr error is returned.
 */
export async function runAtomicProvision<T extends { ok: boolean }>(
	mutate: () => T,
	buildCliCommands: (result: Extract<T, { ok: true }>) => HostCliCommand[],
	options?: { onRollback?: (result: Extract<T, { ok: true }>) => void },
): Promise<AtomicProvisionResult<T>> {
	return withProvisioningLock(async () => {
		const db = getDb();
		db.exec('BEGIN IMMEDIATE');
		let mutation: T;
		try {
			mutation = mutate();
		} catch (err) {
			try {
				db.exec('ROLLBACK');
			} catch {
				// ignore rollback error
			}
			throw err;
		}

		if (!mutation.ok) {
			try {
				db.exec('ROLLBACK');
			} catch {
				// ignore rollback error
			}
			return mutation as Extract<T, { ok: false }>;
		}

		const okMutation = mutation as Extract<T, { ok: true }>;
		const commands = buildCliCommands(okMutation).filter((c) => Boolean(c.command));

		if (commands.length > 0 && isHostCliEnabled()) {
			try {
				const cli = await executeHostCliBatch(commands);
				if (!cli.ok) {
					try {
						db.exec('ROLLBACK');
					} catch {
						// ignore rollback error
					}
					if (options?.onRollback) {
						try {
							options.onRollback(okMutation);
						} catch {
							// ignore secondary cleanup error
						}
					}
					return {
						ok: false,
						rolledBack: true,
						error: cli.error || 'Host provisioning failed; database changes were rolled back.',
						cli,
					};
				}
				db.exec('COMMIT');
				return { ...okMutation, cli };
			} catch (err) {
				try {
					db.exec('ROLLBACK');
				} catch {
					// ignore rollback error
				}
				if (options?.onRollback) {
					try {
						options.onRollback(okMutation);
					} catch {
						// ignore
					}
				}
				throw err;
			}
		}

		db.exec('COMMIT');
		return okMutation;
	});
}

export function setDatabasePath(customPath: string): void {
	if (dbInstance) {
		dbInstance.close();
		dbInstance = null;
	}
	currentDbPath = customPath;
}

export function getDb(): DatabaseSync {
	if (dbInstance) return dbInstance;
	ensureRuntimeDirectories();
	fs.mkdirSync(path.dirname(currentDbPath), { recursive: true });
	const db = new DatabaseSync(currentDbPath);
	db.exec('PRAGMA journal_mode = WAL;');
	db.exec('PRAGMA foreign_keys = ON;');
	initSchema(db);
	seedIfEmpty(db);
	dbInstance = db;
	return db;
}

function nowIso(): string {
	return new Date().toISOString();
}

function shortTime(): string {
	return new Date().toISOString().slice(11, 16) + ' UTC';
}

function makeId(prefix: string): string {
	return `${prefix}-${crypto.randomBytes(5).toString('hex')}`;
}

function initSchema(db: DatabaseSync): void {
	db.exec(`
		CREATE TABLE IF NOT EXISTS kv_store (
			key TEXT PRIMARY KEY,
			value TEXT NOT NULL
		);
		CREATE TABLE IF NOT EXISTS users (
			id TEXT PRIMARY KEY,
			username TEXT UNIQUE NOT NULL,
			email TEXT NOT NULL,
			role TEXT NOT NULL,
			pkg TEXT NOT NULL DEFAULT 'default',
			status TEXT NOT NULL DEFAULT 'active',
			password_hash TEXT NOT NULL DEFAULT '',
			created_at TEXT NOT NULL
		);
		CREATE TABLE IF NOT EXISTS domains (
			id TEXT PRIMARY KEY,
			domain TEXT UNIQUE NOT NULL,
			ip TEXT NOT NULL,
			php_version TEXT NOT NULL DEFAULT '8.3',
			web_template TEXT NOT NULL DEFAULT 'default',
			ssl INTEGER NOT NULL DEFAULT 1,
			status TEXT NOT NULL DEFAULT 'active',
			disk_gb REAL NOT NULL DEFAULT 0.2,
			visitors_today INTEGER NOT NULL DEFAULT 0,
			bandwidth_gb REAL NOT NULL DEFAULT 0.4,
			subdomains_json TEXT NOT NULL DEFAULT '[]'
		);
		CREATE TABLE IF NOT EXISTS databases (
			id TEXT PRIMARY KEY,
			name TEXT UNIQUE NOT NULL,
			db_user TEXT NOT NULL,
			db_pass_hash TEXT NOT NULL DEFAULT '',
			host TEXT NOT NULL DEFAULT 'localhost',
			size_mb REAL NOT NULL DEFAULT 2,
			engine TEXT NOT NULL DEFAULT 'MariaDB 10.11',
			created_at TEXT NOT NULL
		);
		CREATE TABLE IF NOT EXISTS mail_domains (
			id TEXT PRIMARY KEY,
			domain TEXT UNIQUE NOT NULL,
			anti_virus INTEGER NOT NULL DEFAULT 1,
			spam_filter INTEGER NOT NULL DEFAULT 1,
			dkim INTEGER NOT NULL DEFAULT 1,
			ssl INTEGER NOT NULL DEFAULT 1,
			webmail TEXT NOT NULL DEFAULT 'Roundcube',
			catch_all TEXT NOT NULL DEFAULT '',
			rate_limit INTEGER NOT NULL DEFAULT 200,
			status TEXT NOT NULL DEFAULT 'active'
		);
		CREATE TABLE IF NOT EXISTS mail_accounts (
			id TEXT PRIMARY KEY,
			email TEXT UNIQUE NOT NULL,
			domain TEXT NOT NULL,
			password_hash TEXT NOT NULL DEFAULT '',
			quota_mb INTEGER NOT NULL DEFAULT 2048,
			unlimited_quota INTEGER NOT NULL DEFAULT 0,
			used_mb REAL NOT NULL DEFAULT 1,
			rate_limit INTEGER NOT NULL DEFAULT 200,
			status TEXT NOT NULL DEFAULT 'active',
			aliases_json TEXT NOT NULL DEFAULT '[]',
			forward_to_json TEXT NOT NULL DEFAULT '[]',
			do_not_store_forwarded INTEGER NOT NULL DEFAULT 0,
			auto_reply_json TEXT NOT NULL DEFAULT '{"enabled":false,"subject":"","message":""}'
		);
		CREATE TABLE IF NOT EXISTS mail_messages (
			id TEXT PRIMARY KEY,
			account_email TEXT NOT NULL,
			folder TEXT NOT NULL DEFAULT 'inbox',
			from_addr TEXT NOT NULL,
			to_addr TEXT NOT NULL,
			subject TEXT NOT NULL,
			body TEXT NOT NULL,
			unread INTEGER NOT NULL DEFAULT 1,
			created_at TEXT NOT NULL
		);
		CREATE TABLE IF NOT EXISTS ftp_accounts (
			id TEXT PRIMARY KEY,
			username TEXT UNIQUE NOT NULL,
			domain TEXT NOT NULL,
			path TEXT NOT NULL,
			password_hash TEXT NOT NULL DEFAULT '',
			status TEXT NOT NULL DEFAULT 'active',
			created_at TEXT NOT NULL
		);
		CREATE TABLE IF NOT EXISTS backups (
			id TEXT PRIMARY KEY,
			filename TEXT UNIQUE NOT NULL,
			size_bytes INTEGER NOT NULL DEFAULT 0,
			size_label TEXT NOT NULL,
			backup_type TEXT NOT NULL DEFAULT 'Full Snapshot',
			created_at TEXT NOT NULL
		);
		CREATE TABLE IF NOT EXISTS dns_records (
			id TEXT PRIMARY KEY,
			domain TEXT NOT NULL,
			record TEXT NOT NULL,
			type TEXT NOT NULL,
			value TEXT NOT NULL,
			ttl INTEGER NOT NULL DEFAULT 14400
		);
		CREATE TABLE IF NOT EXISTS redirects (
			id TEXT PRIMARY KEY,
			source TEXT NOT NULL,
			target TEXT NOT NULL,
			code TEXT NOT NULL DEFAULT '301'
		);
		CREATE TABLE IF NOT EXISTS cron_jobs (
			id TEXT PRIMARY KEY,
			schedule TEXT NOT NULL,
			label TEXT NOT NULL,
			command TEXT NOT NULL,
			status TEXT NOT NULL DEFAULT 'active'
		);
		CREATE TABLE IF NOT EXISTS firewall_rules (
			id TEXT PRIMARY KEY,
			action TEXT NOT NULL,
			protocol TEXT NOT NULL,
			port TEXT NOT NULL,
			source TEXT NOT NULL,
			comment TEXT NOT NULL,
			enabled INTEGER NOT NULL DEFAULT 1
		);
		CREATE TABLE IF NOT EXISTS firewall_bans (
			id TEXT PRIMARY KEY,
			ip TEXT UNIQUE NOT NULL,
			chain TEXT NOT NULL,
			reason TEXT NOT NULL,
			banned_at TEXT NOT NULL
		);
		CREATE TABLE IF NOT EXISTS services (
			id TEXT PRIMARY KEY,
			name TEXT UNIQUE NOT NULL,
			label TEXT NOT NULL,
			status TEXT NOT NULL DEFAULT 'running',
			uptime TEXT NOT NULL DEFAULT '4d 2h',
			cpu TEXT NOT NULL DEFAULT '0.4%',
			memory TEXT NOT NULL DEFAULT '64 MB',
			config_file TEXT NOT NULL,
			config_content TEXT NOT NULL
		);
		CREATE TABLE IF NOT EXISTS system_ips (
			id TEXT PRIMARY KEY,
			ip TEXT UNIQUE NOT NULL,
			iface TEXT NOT NULL,
			netmask TEXT NOT NULL,
			nat TEXT NOT NULL DEFAULT '',
			status TEXT NOT NULL DEFAULT 'shared',
			owner TEXT NOT NULL DEFAULT 'admin'
		);
		CREATE TABLE IF NOT EXISTS user_packages (
			id TEXT PRIMARY KEY,
			name TEXT UNIQUE NOT NULL,
			web_domains TEXT NOT NULL,
			mail_accounts TEXT NOT NULL,
			databases TEXT NOT NULL,
			disk_quota TEXT NOT NULL,
			bandwidth TEXT NOT NULL,
			backups INTEGER NOT NULL DEFAULT 3
		);
		CREATE TABLE IF NOT EXISTS system_updates (
			id TEXT PRIMARY KEY,
			pkg TEXT UNIQUE NOT NULL,
			description TEXT NOT NULL,
			current_ver TEXT NOT NULL,
			latest_ver TEXT NOT NULL,
			status TEXT NOT NULL
		);
		CREATE TABLE IF NOT EXISTS access_keys (
			id TEXT PRIMARY KEY,
			access_key TEXT UNIQUE NOT NULL,
			secret_hash TEXT NOT NULL,
			permissions TEXT NOT NULL,
			comment TEXT NOT NULL,
			created_at TEXT NOT NULL
		);
		CREATE TABLE IF NOT EXISTS ssh_keys (
			id TEXT PRIMARY KEY,
			username TEXT NOT NULL,
			label TEXT NOT NULL,
			key_type TEXT NOT NULL,
			fingerprint TEXT NOT NULL,
			public_key TEXT NOT NULL,
			created_at TEXT NOT NULL
		);
		CREATE TABLE IF NOT EXISTS mail_queue (
			id TEXT PRIMARY KEY,
			recipient TEXT NOT NULL,
			sender TEXT NOT NULL,
			subject TEXT NOT NULL,
			status TEXT NOT NULL,
			detail TEXT NOT NULL,
			created_at TEXT NOT NULL
		);
		CREATE TABLE IF NOT EXISTS alerts (
			id TEXT PRIMARY KEY,
			title TEXT NOT NULL,
			detail TEXT NOT NULL,
			severity TEXT NOT NULL,
			time_label TEXT NOT NULL,
			acknowledged INTEGER NOT NULL DEFAULT 0
		);
		CREATE TABLE IF NOT EXISTS audit_logs (
			id TEXT PRIMARY KEY,
			message TEXT NOT NULL,
			icon TEXT NOT NULL DEFAULT 'file',
			time_label TEXT NOT NULL,
			created_at TEXT NOT NULL
		);
		CREATE TABLE IF NOT EXISTS auth_logs (
			id TEXT PRIMARY KEY,
			username TEXT NOT NULL,
			ip TEXT NOT NULL,
			agent TEXT NOT NULL,
			status TEXT NOT NULL,
			time_label TEXT NOT NULL,
			created_at TEXT NOT NULL
		);
	`);

	runSchemaMigrations(db);
}

const TENANT_OWNED_TABLES = [
	'domains',
	'databases',
	'mail_domains',
	'mail_accounts',
	'ftp_accounts',
	'backups',
	'dns_records',
	'redirects',
	'cron_jobs',
] as const;

function ensureColumn(db: DatabaseSync, table: string, column: string, definition: string): void {
	if (!/^[a-z_]+$/.test(table) || !/^[a-z_]+$/.test(column)) {
		throw new Error(`Invalid SQLite schema identifier: ${table}.${column}`);
	}
	const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
	if (!cols.some((c) => c.name === column)) {
		db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
	}
}

function runSchemaMigrations(db: DatabaseSync): void {
	ensureColumn(db, 'users', 'totp_secret', "TEXT NOT NULL DEFAULT ''");
	ensureColumn(db, 'users', 'totp_enabled', 'INTEGER NOT NULL DEFAULT 0');
	ensureColumn(db, 'users', 'recovery_codes_json', "TEXT NOT NULL DEFAULT '[]'");
	for (const table of TENANT_OWNED_TABLES) {
		ensureColumn(db, table, 'owner', "TEXT NOT NULL DEFAULT 'admin'");
	}
}

function getKv(db: DatabaseSync, key: string): string | null {
	const row = db.prepare('SELECT value FROM kv_store WHERE key = ?').get(key) as { value: string } | undefined;
	return row ? row.value : null;
}

function setKv(db: DatabaseSync, key: string, value: string): void {
	db.prepare(
		'INSERT INTO kv_store (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
	).run(key, value);
}

export function appendAuditLog(db: DatabaseSync, message: string, icon: string = 'file'): void {
	db.prepare(
		'INSERT INTO audit_logs (id, message, icon, time_label, created_at) VALUES (?, ?, ?, ?, ?)',
	).run(makeId('aud'), message, icon, shortTime(), nowIso());
}

export function appendAuthLog(
	db: DatabaseSync,
	username: string,
	ip: string,
	agent: string,
	status: 'success' | 'failed',
): void {
	db.prepare(
		'INSERT INTO auth_logs (id, username, ip, agent, status, time_label, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
	).run(makeId('auth'), username, ip, agent, status, shortTime(), nowIso());
}

const DEFAULT_SERVER_SETTINGS = {
	host: 'node-01.siliconempire.vps',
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
};

function seedIfEmpty(db: DatabaseSync): void {
	const seeded = getKv(db, 'seeded_v1');
	if (seeded === 'true') return;

	setKv(db, 'server_settings', JSON.stringify(DEFAULT_SERVER_SETTINGS));

	const ts = nowIso();
	// Users
	db.prepare(
		'INSERT OR IGNORE INTO users (id, username, email, role, pkg, status, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
	).run('usr-1', 'admin', 'admin@siliconempire.io', 'Administrator', 'default', 'active', '', ts);
	db.prepare(
		'INSERT OR IGNORE INTO users (id, username, email, role, pkg, status, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
	).run('usr-2', 'deploy', 'deploy@siliconempire.io', 'User', 'production', 'active', '', ts);

	// Domains
	const seedDomains = [
		['dom-1', 'siliconpanel.com', '198.51.100.24', '8.3', 'default', 1, 'active', 0.9, 268, 16.4, JSON.stringify(['panel.siliconpanel.com', 'docs.siliconpanel.com'])],
		['dom-2', 'siliconempire.io', '198.51.100.24', '8.3', 'hosting', 1, 'active', 0.6, 124, 9.8, JSON.stringify(['api.siliconempire.io'])],
		['dom-3', 'demos.siliconpanel.com', '198.51.100.24', '8.2', 'default', 1, 'active', 0.3, 60, 3.8, JSON.stringify([])],
	];
	const insDom = db.prepare(
		'INSERT OR IGNORE INTO domains (id, domain, ip, php_version, web_template, ssl, status, disk_gb, visitors_today, bandwidth_gb, subdomains_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
	);
	for (const d of seedDomains) insDom.run(...d);

	// Databases
	const seedDbs = [
		['db-1', 'admin_silicon_core', 'admin_core', 'localhost', 142, 'MariaDB 10.11'],
		['db-2', 'admin_empire_crm', 'admin_crm', 'localhost', 88, 'MariaDB 10.11'],
		['db-3', 'admin_wp_portal', 'admin_wp', 'localhost', 64, 'MariaDB 10.11'],
		['db-4', 'admin_analytics', 'admin_metrics', 'localhost', 51, 'MariaDB 10.11'],
		['db-5', 'admin_mail_store', 'admin_mail', 'localhost', 29, 'MariaDB 10.11'],
	];
	const insDb = db.prepare(
		'INSERT OR IGNORE INTO databases (id, name, db_user, db_pass_hash, host, size_mb, engine, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
	);
	for (const row of seedDbs) insDb.run(row[0], row[1], row[2], '', row[3], row[4], row[5], ts);

	// Mail Domains
	const insMD = db.prepare(
		'INSERT OR IGNORE INTO mail_domains (id, domain, anti_virus, spam_filter, dkim, ssl, webmail, catch_all, rate_limit, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
	);
	insMD.run('mdom-1', 'siliconpanel.com', 1, 1, 1, 1, 'Roundcube', '', 200, 'active');
	insMD.run('mdom-2', 'siliconempire.io', 1, 1, 1, 1, 'Roundcube', 'admin@siliconempire.io', 500, 'active');
	insMD.run('mdom-3', 'demos.siliconpanel.com', 1, 1, 0, 0, 'Roundcube', '', 100, 'active');

	// Mail Accounts (seed mailboxes have no plaintext hardcoded secret; admin sets password or uses authenticated SSO)
	const insMA = db.prepare(
		'INSERT OR IGNORE INTO mail_accounts (id, email, domain, password_hash, quota_mb, unlimited_quota, used_mb, rate_limit, status, aliases_json, forward_to_json, do_not_store_forwarded, auto_reply_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
	);
	insMA.run(
		'mail-1',
		'demos@siliconpanel.com',
		'siliconpanel.com',
		'',
		2048,
		0,
		184,
		200,
		'active',
		JSON.stringify(['hello@siliconpanel.com']),
		JSON.stringify([]),
		0,
		JSON.stringify({ enabled: false, subject: '', message: '' }),
	);
	insMA.run(
		'mail-2',
		'admin@siliconempire.io',
		'siliconempire.io',
		'',
		5120,
		0,
		640,
		500,
		'active',
		JSON.stringify(['root@siliconempire.io', 'ops@siliconempire.io']),
		JSON.stringify(['demos@siliconpanel.com']),
		0,
		JSON.stringify({
			enabled: true,
			subject: 'Silicon Empire Support Received',
			message: 'Thank you for contacting Silicon Empire Ltd. Our operations desk will respond within 2 hours.',
		}),
	);
	insMA.run(
		'mail-3',
		'alerts@demos.siliconpanel.com',
		'demos.siliconpanel.com',
		'',
		1024,
		0,
		42,
		100,
		'active',
		JSON.stringify([]),
		JSON.stringify(['admin@siliconempire.io']),
		0,
		JSON.stringify({ enabled: false, subject: '', message: '' }),
	);

	// Mail Messages
	const insMsg = db.prepare(
		'INSERT OR IGNORE INTO mail_messages (id, account_email, folder, from_addr, to_addr, subject, body, unread, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
	);
	insMsg.run('msg-101', 'demos@siliconpanel.com', 'inbox', 'billing@siliconempire.io', 'demos@siliconpanel.com', 'Invoice #SP-4821 Paid', 'Your monthly dedicated node renewal has cleared cleanly on node-01.siliconempire.vps.', 1, ts);
	insMsg.run('msg-102', 'demos@siliconpanel.com', 'inbox', 'alerts@node-01.siliconempire.vps', 'demos@siliconpanel.com', 'SSL Certificate Renewed', 'Let’s Encrypt TLS certificate for siliconpanel.com renewed cleanly.', 1, ts);
	insMsg.run('msg-103', 'demos@siliconpanel.com', 'inbox', 'ops@siliconempire.io', 'demos@siliconpanel.com', 'Backup Verification Passed', 'Latest SQLite & Home directory backup snapshot checksum verified OK.', 1, ts);
	insMsg.run('msg-201', 'admin@siliconempire.io', 'inbox', 'security@siliconempire.io', 'admin@siliconempire.io', 'Fail2Ban Daily Summary', '14 SSH probes mitigated on node-01.siliconempire.vps.', 1, ts);

	// FTP Accounts
	const insFtp = db.prepare(
		'INSERT OR IGNORE INTO ftp_accounts (id, username, domain, path, password_hash, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
	);
	insFtp.run('ftp-1', 'admin_deploy', 'siliconpanel.com', '/home/admin/web/siliconpanel.com/public_html', '', 'active', ts);
	insFtp.run('ftp-2', 'admin_media', 'siliconempire.io', '/home/admin/web/siliconempire.io/public_html', '', 'active', ts);

	// DNS Records
	const insDns = db.prepare(
		'INSERT OR IGNORE INTO dns_records (id, domain, record, type, value, ttl) VALUES (?, ?, ?, ?, ?, ?)',
	);
	insDns.run('dns-1', 'siliconpanel.com', '@', 'A', '198.51.100.24', 14400);
	insDns.run('dns-2', 'siliconpanel.com', 'www', 'CNAME', 'siliconpanel.com', 14400);
	insDns.run('dns-3', 'siliconpanel.com', 'mail', 'MX', 'mail.siliconpanel.com', 14400);
	insDns.run('dns-4', 'siliconempire.io', '@', 'A', '198.51.100.24', 14400);

	// Redirects
	const insRed = db.prepare(
		'INSERT OR IGNORE INTO redirects (id, source, target, code) VALUES (?, ?, ?, ?)',
	);
	insRed.run('red-1', 'http://siliconpanel.com', 'https://siliconpanel.com', '301');
	insRed.run('red-2', 'https://www.siliconempire.io', 'https://siliconempire.io', '301');

	// Cron Jobs
	const insCron = db.prepare(
		'INSERT OR IGNORE INTO cron_jobs (id, schedule, label, command, status) VALUES (?, ?, ?, ?, ?)',
	);
	insCron.run('cron-1', '0 3 * * *', 'Nightly Backup Sync', 'v-backup-users', 'active');
	insCron.run('cron-2', '*/15 * * * *', 'SSL Renewal Check', 'v-update-letsencrypt-ssl', 'active');
	insCron.run('cron-3', '0 * * * *', 'Update RRD Telemetry', 'v-update-sys-rrd', 'active');

	// Firewall Rules
	const insFw = db.prepare(
		'INSERT OR IGNORE INTO firewall_rules (id, action, protocol, port, source, comment, enabled) VALUES (?, ?, ?, ?, ?, ?, ?)',
	);
	insFw.run('fw-1', 'ACCEPT', 'TCP', '8443', '0.0.0.0/0', 'Silicon Panel HTTPS', 1);
	insFw.run('fw-2', 'ACCEPT', 'TCP', '80,443', '0.0.0.0/0', 'Web HTTP/HTTPS', 1);
	insFw.run('fw-3', 'ACCEPT', 'TCP', '22', '0.0.0.0/0', 'OpenSSH', 1);
	insFw.run('fw-4', 'ACCEPT', 'TCP', '25,465,587,993', '0.0.0.0/0', 'Exim4 & Dovecot Mail', 1);

	// Fail2Ban Bans
	db.prepare(
		'INSERT OR IGNORE INTO firewall_bans (id, ip, chain, reason, banned_at) VALUES (?, ?, ?, ?, ?)',
	).run('ban-1', '185.220.101.42', 'SSH', 'Repeated failed SSH auth', '2h ago');
	db.prepare(
		'INSERT OR IGNORE INTO firewall_bans (id, ip, chain, reason, banned_at) VALUES (?, ?, ?, ?, ?)',
	).run('ban-2', '91.240.118.17', 'MAIL', 'SMTP relay probe', '5h ago');

	// Services
	const seedServices = [
		['svc-1', 'nginx', 'Reverse Proxy & HTTP/3', 'running', '4d 2h', '0.6%', '84 MB', '/etc/nginx/nginx.conf', 'worker_processes auto;\nworker_connections 2048;\ngzip on;\nclient_max_body_size 128m;'],
		['svc-2', 'php8.3-fpm', 'PHP 8.3 FastCGI Process Manager', 'running', '4d 2h', '1.2%', '312 MB', '/etc/php/8.3/fpm/php.ini', 'memory_limit = 512M\nupload_max_filesize = 128M\npost_max_size = 128M\nmax_execution_time = 120'],
		['svc-3', 'mariadb', 'MariaDB 10.11 Database Engine', 'running', '4d 2h', '2.1%', '808 MB', '/etc/mysql/mariadb.conf.d/50-server.cnf', '[mysqld]\ninnodb_buffer_pool_size = 1G\nmax_connections = 200\nslow_query_log = 1'],
		['svc-4', 'exim4', 'SMTP Mail Transfer Agent', 'running', '4d 2h', '0.3%', '48 MB', '/etc/exim4/exim4.conf.template', 'smtp_accept_max = 100\nmessage_size_limit = 50M\ntls_advertise_hosts = *'],
		['svc-5', 'dovecot', 'IMAP/POP3 Mail Delivery', 'running', '4d 2h', '0.2%', '36 MB', '/etc/dovecot/dovecot.conf', 'protocols = imap pop3 lmtp\nssl = required\nmail_max_userip_connections = 30'],
		['svc-6', 'bind9', 'Authoritative DNS Server', 'running', '4d 2h', '0.1%', '42 MB', '/etc/bind/named.conf.options', 'options {\n  recursion no;\n  dnssec-validation auto;\n};'],
		['svc-7', 'fail2ban', 'Intrusion Prevention Daemon', 'running', '4d 2h', '0.1%', '28 MB', '/etc/fail2ban/jail.local', '[DEFAULT]\nbantime = 10m\nfindtime = 10m\nmaxretry = 5'],
		['svc-8', 'vsftpd', 'FTP File Transfer Daemon', 'running', '4d 2h', '0.1%', '14 MB', '/etc/vsftpd.conf', 'listen=YES\nanonymous_enable=NO\nlocal_enable=YES\nwrite_enable=YES'],
		['svc-9', 'cron', 'Scheduled Task Daemon', 'running', '4d 2h', '0.0%', '8 MB', '/etc/crontab', 'SHELL=/bin/bash\nPATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin'],
	];
	const insSvc = db.prepare(
		'INSERT OR IGNORE INTO services (id, name, label, status, uptime, cpu, memory, config_file, config_content) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
	);
	for (const s of seedServices) insSvc.run(...s);

	// System IPs
	db.prepare(
		'INSERT OR IGNORE INTO system_ips (id, ip, iface, netmask, nat, status, owner) VALUES (?, ?, ?, ?, ?, ?, ?)',
	).run('ip-1', '198.51.100.24', 'eth0', '255.255.255.0', '', 'shared', 'admin');

	// Packages
	const insPkg = db.prepare(
		'INSERT OR IGNORE INTO user_packages (id, name, web_domains, mail_accounts, databases, disk_quota, bandwidth, backups) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
	);
	insPkg.run('pkg-1', 'default', '10', '25', '10', '25 GB', '200 GB', 3);
	insPkg.run('pkg-2', 'production', 'unlimited', 'unlimited', 'unlimited', '100 GB', '1 TB', 7);

	// Updates
	const insUpd = db.prepare(
		'INSERT OR IGNORE INTO system_updates (id, pkg, description, current_ver, latest_ver, status) VALUES (?, ?, ?, ?, ?, ?)',
	);
	insUpd.run('upd-1', 'silicon-panel', 'Silicon Panel Core Control Plane', '1.10.10', '1.10.11', 'update-available');
	insUpd.run('upd-2', 'nginx', 'NGINX HTTP/3 & Reverse Proxy', '1.26.2', '1.26.3', 'update-available');
	insUpd.run('upd-3', 'php8.3-fpm', 'PHP 8.3 FastCGI Runtime', '8.3.14', '8.3.14', 'up-to-date');
	insUpd.run('upd-4', 'mariadb-server', 'MariaDB 10.11 Database Server', '10.11.9', '10.11.9', 'up-to-date');

	// Alerts
	const insAlert = db.prepare(
		'INSERT OR IGNORE INTO alerts (id, title, detail, severity, time_label, acknowledged) VALUES (?, ?, ?, ?, ?, ?)',
	);
	insAlert.run('al-1', 'Fail2Ban SSH Protection Active', 'Blocked 14 unauthorized SSH login probes via v-add-firewall-ban.', 'info', '1h ago', 0);
	insAlert.run('al-2', 'System Updates Available', '2 packages (silicon-panel, nginx) have newer versions ready.', 'warn', '2h ago', 0);

	// Initial real backup archive on disk
	const initialSnap = writeRealBackupArchive(
		{ note: 'Initial baseline snapshot', seededAt: ts },
		'Baseline Snapshot',
	);
	db.prepare(
		'INSERT OR IGNORE INTO backups (id, filename, size_bytes, size_label, backup_type, created_at) VALUES (?, ?, ?, ?, ?, ?)',
	).run('bkp-1', initialSnap.filename, initialSnap.sizeBytes, initialSnap.sizeLabel, 'Baseline Snapshot', ts.slice(0, 16).replace('T', ' '));

	appendAuditLog(db, 'Silicon Panel SQLite database & real home directory initialized', 'shield');
	appendAuthLog(db, 'admin', '127.0.0.1', 'Silicon Panel Init', 'success');

	setKv(db, 'seeded_v1', 'true');
}

// ============================================================
// AUTHENTICATION HELPERS (Server-side scrypt + env override)
// ============================================================

export function getAuthStatus(): {
	setupRequired: boolean;
	envPasswordActive: boolean;
} {
	const db = getDb();
	const envPass = process.env.SILICON_ADMIN_PASSWORD?.trim() || '';
	if (envPass.length > 0) {
		return { setupRequired: false, envPasswordActive: true };
	}
	const storedHash = getKv(db, 'admin_password_hash');
	return { setupRequired: !storedHash, envPasswordActive: false };
}

export function claimFirstRunAdminPassword(
	password: string,
	ip: string = '127.0.0.1',
): { ok: true; user: { username: string; displayName: string; role: string } } | { ok: false; error: string } {
	const db = getDb();
	const envPass = process.env.SILICON_ADMIN_PASSWORD?.trim() || '';
	if (envPass.length > 0) {
		return { ok: false, error: 'Admin password is managed by environment configuration.' };
	}
	const existingHash = getKv(db, 'admin_password_hash');
	if (existingHash) {
		return { ok: false, error: 'Admin account has already been claimed. Please sign in.' };
	}
	const raw = String(password || '');
	if (raw.length < 8) {
		return { ok: false, error: 'Choose an admin password with at least 8 characters.' };
	}
	const hashed = hashPassword(raw);
	setKv(db, 'admin_password_hash', hashed);
	db.prepare('UPDATE users SET password_hash = ? WHERE username = ?').run(hashed, 'admin');
	appendAuditLog(db, 'Root admin credentials claimed via first-run setup (scrypt)', 'shield');
	appendAuthLog(db, 'admin', ip, 'First-Run Admin Setup', 'success');
	return {
		ok: true,
		user: { username: 'admin', displayName: 'Root Admin', role: 'Administrator' },
	};
}

function verifyUserTwoFactor(
	db: DatabaseSync,
	username: string,
	totpSecret: string,
	recoveryCodesJson: string,
	code: string,
): boolean {
	const cleaned = String(code || '').trim();
	if (!cleaned) return false;
	if (verifyTotpCode(totpSecret, cleaned)) {
		return true;
	}
	// Check one-time recovery codes (stored as scrypt hashes)
	let hashes: string[] = [];
	try {
		hashes = JSON.parse(recoveryCodesJson || '[]');
	} catch {
		hashes = [];
	}
	const upperCode = cleaned.toUpperCase();
	for (let i = 0; i < hashes.length; i++) {
		if (verifyPassword(upperCode, hashes[i])) {
			hashes.splice(i, 1);
			db.prepare('UPDATE users SET recovery_codes_json = ? WHERE username = ?').run(
				JSON.stringify(hashes),
				username,
			);
			appendAuditLog(db, `2FA recovery code consumed for ${username} (${hashes.length} remaining)`, 'shield');
			return true;
		}
	}
	return false;
}

export function dbGetTwoFactorStatus(username: string): {
	enabled: boolean;
	hasPendingSecret: boolean;
	recoveryCodesRemaining: number;
} {
	const db = getDb();
	const row = db
		.prepare('SELECT totp_secret, totp_enabled, recovery_codes_json FROM users WHERE username = ?')
		.get(username) as
		| { totp_secret: string; totp_enabled: number; recovery_codes_json: string }
		| undefined;
	if (!row) return { enabled: false, hasPendingSecret: false, recoveryCodesRemaining: 0 };
	let count = 0;
	try {
		const parsed = JSON.parse(row.recovery_codes_json || '[]');
		count = Array.isArray(parsed) ? parsed.length : 0;
	} catch {
		count = 0;
	}
	return {
		enabled: Boolean(row.totp_enabled),
		hasPendingSecret: Boolean(row.totp_secret && !row.totp_enabled),
		recoveryCodesRemaining: count,
	};
}

export function dbBeginTotpSetup(
	username: string,
): { ok: true; secret: string; otpauthUri: string } | { ok: false; error: string } {
	const db = getDb();
	const row = db.prepare('SELECT username, totp_enabled FROM users WHERE username = ?').get(username) as
		| { username: string; totp_enabled: number }
		| undefined;
	if (!row) return { ok: false, error: 'User account not found.' };
	if (row.totp_enabled) {
		return { ok: false, error: 'Two-factor authentication is already enabled on this account.' };
	}
	const secret = generateTotpSecret();
	db.prepare('UPDATE users SET totp_secret = ?, totp_enabled = 0 WHERE username = ?').run(secret, username);
	return {
		ok: true,
		secret,
		otpauthUri: buildOtpAuthUri(username, secret, 'Silicon Panel'),
	};
}

export function dbEnableTotp(
	username: string,
	code: string,
): { ok: true; recoveryCodes: string[] } | { ok: false; error: string } {
	const db = getDb();
	const row = db
		.prepare('SELECT totp_secret, totp_enabled FROM users WHERE username = ?')
		.get(username) as { totp_secret: string; totp_enabled: number } | undefined;
	if (!row || !row.totp_secret) {
		return { ok: false, error: 'Start 2FA setup first to generate a secret key.' };
	}
	if (row.totp_enabled) {
		return { ok: false, error: 'Two-factor authentication is already active.' };
	}
	if (!verifyTotpCode(row.totp_secret, code)) {
		return { ok: false, error: 'Invalid 6-digit authenticator code. Verify device clock and try again.' };
	}
	const recoveryCodes = generateRecoveryCodes(6);
	const hashedCodes = recoveryCodes.map((c) => hashPassword(c));
	db.prepare('UPDATE users SET totp_enabled = 1, recovery_codes_json = ? WHERE username = ?').run(
		JSON.stringify(hashedCodes),
		username,
	);
	appendAuditLog(db, `Two-factor authentication (TOTP) enabled for ${username}`, 'shield');
	return { ok: true, recoveryCodes };
}

export function dbDisableTotp(
	username: string,
	codeOrRecovery: string,
): { ok: true } | { ok: false; error: string } {
	const db = getDb();
	const row = db
		.prepare('SELECT totp_secret, totp_enabled, recovery_codes_json FROM users WHERE username = ?')
		.get(username) as
		| { totp_secret: string; totp_enabled: number; recovery_codes_json: string }
		| undefined;
	if (!row || !row.totp_enabled) {
		return { ok: false, error: 'Two-factor authentication is not enabled.' };
	}
	if (!verifyUserTwoFactor(db, username, row.totp_secret, row.recovery_codes_json, codeOrRecovery)) {
		return { ok: false, error: 'Valid 6-digit TOTP code or recovery code is required to disable 2FA.' };
	}
	db.prepare("UPDATE users SET totp_secret = '', totp_enabled = 0, recovery_codes_json = '[]' WHERE username = ?").run(
		username,
	);
	appendAuditLog(db, `Two-factor authentication (TOTP) disabled for ${username}`, 'shield');
	return { ok: true };
}

export function authenticatePanelUser(
	username: string,
	password: string,
	ip: string = '127.0.0.1',
	userAgent: string = 'Web Browser',
	totpCode?: string,
):
	| { ok: true; user: { username: string; displayName: string; role: string; twoFactorEnabled: boolean } }
	| { ok: false; error: string; requires2fa?: boolean } {
	const db = getDb();
	const cleanUser = String(username || '').trim().toLowerCase();
	const rawPass = String(password || '');
	if (!cleanUser || !rawPass) {
		return { ok: false, error: 'Username and password are required.' };
	}

	const userRow = db
		.prepare(
			'SELECT username, role, status, password_hash, totp_secret, totp_enabled, recovery_codes_json FROM users WHERE username = ?',
		)
		.get(cleanUser) as
		| {
				username: string;
				role: string;
				status: string;
				password_hash: string;
				totp_secret: string;
				totp_enabled: number;
				recovery_codes_json: string;
		  }
		| undefined;

	let passwordMatched = false;
	const envPass = process.env.SILICON_ADMIN_PASSWORD?.trim() || '';
	if (cleanUser === 'admin' && envPass.length > 0) {
		const a = Buffer.from(rawPass, 'utf8');
		const b = Buffer.from(envPass, 'utf8');
		passwordMatched = a.length === b.length && crypto.timingSafeEqual(a, b);
	} else {
		if (!userRow) {
			appendAuthLog(db, cleanUser, ip, userAgent.slice(0, 60), 'failed');
			return { ok: false, error: 'Invalid username or password.' };
		}
		if (userRow.status !== 'active') {
			appendAuthLog(db, cleanUser, ip, userAgent.slice(0, 60), 'failed');
			return { ok: false, error: 'Account is suspended.' };
		}
		const hashToCheck =
			cleanUser === 'admin'
				? getKv(db, 'admin_password_hash') || userRow.password_hash
				: userRow.password_hash;
		passwordMatched = Boolean(hashToCheck && verifyPassword(rawPass, hashToCheck));
	}

	if (!passwordMatched) {
		appendAuthLog(db, cleanUser, ip, userAgent.slice(0, 60), 'failed');
		return { ok: false, error: 'Invalid username or password.' };
	}

	const twoFactorEnabled = Boolean(userRow?.totp_enabled && userRow?.totp_secret);
	if (twoFactorEnabled && userRow) {
		const supplied = String(totpCode || '').trim();
		if (!supplied) {
			return {
				ok: false,
				requires2fa: true,
				error: 'Enter your 6-digit authenticator code or a recovery code to continue.',
			};
		}
		if (!verifyUserTwoFactor(db, cleanUser, userRow.totp_secret, userRow.recovery_codes_json, supplied)) {
			appendAuthLog(db, cleanUser, ip, `${userAgent.slice(0, 44)} (2FA failed)`, 'failed');
			return {
				ok: false,
				requires2fa: true,
				error: 'Invalid two-factor authentication code.',
			};
		}
	}

	appendAuthLog(db, cleanUser, ip, userAgent.slice(0, 60), 'success');
	const role = userRow?.role || (cleanUser === 'admin' ? 'Administrator' : 'User');
	return {
		ok: true,
		user: {
			username: cleanUser,
			displayName: cleanUser === 'admin' ? 'Root Admin' : cleanUser,
			role,
			twoFactorEnabled,
		},
	};
}

export function authenticateApiKey(
	accessKey: string,
	secretKey: string,
	ip: string = '127.0.0.1',
):
	| { ok: true; key: { id: string; accessKey: string; permissions: string; comment: string } }
	| { ok: false; error: string } {
	const db = getDb();
	const cleanKey = String(accessKey || '').trim();
	const cleanSecret = String(secretKey || '').trim();
	if (!cleanKey || !cleanSecret) {
		return { ok: false, error: 'API access key and secret key are required.' };
	}
	const savedSettingsRaw = getKv(db, 'server_settings');
	if (savedSettingsRaw) {
		const settings = JSON.parse(savedSettingsRaw);
		if (settings.apiEnabled === false) {
			return { ok: false, error: 'REST API access is currently disabled in server settings.' };
		}
	}
	const row = db
		.prepare('SELECT id, access_key, secret_hash, permissions, comment FROM access_keys WHERE access_key = ?')
		.get(cleanKey) as
		| { id: string; access_key: string; secret_hash: string; permissions: string; comment: string }
		| undefined;
	if (!row || !verifyPassword(cleanSecret, row.secret_hash)) {
		appendAuthLog(db, `api:${cleanKey.slice(0, 16)}`, ip, 'REST API Key', 'failed');
		return { ok: false, error: 'Invalid API access key or secret.' };
	}
	return {
		ok: true,
		key: {
			id: row.id,
			accessKey: row.access_key,
			permissions: row.permissions,
			comment: row.comment,
		},
	};
}

// ============================================================
// FULL HYDRATED PANEL STATE (SQLite + Real OS Telemetry)
// ============================================================

export function getFullPanelState(actor: ActorContext = DEFAULT_ADMIN_ACTOR): Record<string, unknown> {
	const db = getDb();
	const admin = isAdminActor(actor);
	const telemetry = readLiveTelemetry();
	const savedSettingsRaw = getKv(db, 'server_settings');
	const fullServerSettings = savedSettingsRaw
		? { ...DEFAULT_SERVER_SETTINGS, ...JSON.parse(savedSettingsRaw) }
		: { ...DEFAULT_SERVER_SETTINGS };
	const serverSettings = admin
		? fullServerSettings
		: {
				host: fullServerSettings.host,
				panelPort: fullServerSettings.panelPort,
				phpCli: fullServerSettings.phpCli,
				phpVersions: fullServerSettings.phpVersions,
				webmail: fullServerSettings.webmail,
			};

	const twoFactor = dbGetTwoFactorStatus(actor.username);

	const domainRows = admin
		? (db.prepare('SELECT * FROM domains ORDER BY domain ASC').all() as Array<Record<string, unknown>>)
		: (db.prepare('SELECT * FROM domains WHERE owner = ? ORDER BY domain ASC').all(actor.username) as Array<Record<string, unknown>>);

	const domains = domainRows.map((r) => ({
		id: r.id,
		owner: r.owner || 'admin',
		domain: r.domain,
		ip: r.ip,
		phpVersion: r.php_version,
		webTemplate: r.web_template,
		ssl: Boolean(r.ssl),
		status: r.status,
		diskGb: Number(r.disk_gb),
		visitorsToday: Number(r.visitors_today),
		bandwidthGb: Number(r.bandwidth_gb),
		subdomains: JSON.parse(String(r.subdomains_json || '[]')),
	}));

	const dbRows = admin
		? (db.prepare('SELECT * FROM databases ORDER BY name ASC').all() as Array<Record<string, unknown>>)
		: (db.prepare('SELECT * FROM databases WHERE owner = ? ORDER BY name ASC').all(actor.username) as Array<Record<string, unknown>>);

	const databases = dbRows.map((r) => ({
		id: r.id,
		owner: r.owner || 'admin',
		name: r.name,
		user: r.db_user,
		host: r.host,
		sizeMb: Number(r.size_mb),
		engine: r.engine,
		createdAt: r.created_at,
	}));

	const mailDomainRows = admin
		? (db.prepare('SELECT * FROM mail_domains ORDER BY domain ASC').all() as Array<Record<string, unknown>>)
		: (db.prepare('SELECT * FROM mail_domains WHERE owner = ? ORDER BY domain ASC').all(actor.username) as Array<Record<string, unknown>>);

	const mailDomains = mailDomainRows.map((r) => ({
		id: r.id,
		owner: r.owner || 'admin',
		domain: r.domain,
		antiVirus: Boolean(r.anti_virus),
		spamFilter: Boolean(r.spam_filter),
		dkim: Boolean(r.dkim),
		ssl: Boolean(r.ssl),
		webmail: r.webmail,
		catchAll: r.catch_all,
		rateLimit: Number(r.rate_limit),
		status: r.status,
	}));

	const mailAccountRows = admin
		? (db.prepare('SELECT * FROM mail_accounts ORDER BY email ASC').all() as Array<Record<string, unknown>>)
		: (db.prepare('SELECT * FROM mail_accounts WHERE owner = ? ORDER BY email ASC').all(actor.username) as Array<Record<string, unknown>>);

	const allMsgs = db
		.prepare('SELECT * FROM mail_messages ORDER BY created_at DESC')
		.all() as Array<Record<string, unknown>>;

	const mailAccounts = mailAccountRows.map((r) => {
		const acctEmail = String(r.email);
		const acctMsgs = allMsgs
			.filter((m) => m.account_email === acctEmail && m.folder === 'inbox')
			.map((m) => ({
				id: m.id,
				from: m.from_addr,
				to: m.to_addr,
				subject: m.subject,
				snippet: String(m.body || '').slice(0, 140),
				body: m.body,
				time: String(m.created_at || '').slice(0, 16).replace('T', ' '),
				unread: Boolean(m.unread),
			}));
		const unreadCount = acctMsgs.filter((m) => m.unread).length;
		return {
			id: r.id,
			owner: r.owner || 'admin',
			email: acctEmail,
			domain: r.domain,
			hasPassword: Boolean(r.password_hash),
			quotaMb: Number(r.quota_mb),
			unlimitedQuota: Boolean(r.unlimited_quota),
			usedMb: Number(r.used_mb),
			rateLimit: Number(r.rate_limit),
			status: r.status,
			unreadCount,
			aliases: JSON.parse(String(r.aliases_json || '[]')),
			forwardTo: JSON.parse(String(r.forward_to_json || '[]')),
			doNotStoreForwarded: Boolean(r.do_not_store_forwarded),
			autoReply: JSON.parse(String(r.auto_reply_json || '{"enabled":false,"subject":"","message":""}')),
			messages: acctMsgs,
		};
	});

	const ftpRows = admin
		? (db.prepare('SELECT * FROM ftp_accounts ORDER BY username ASC').all() as Array<Record<string, unknown>>)
		: (db.prepare('SELECT * FROM ftp_accounts WHERE owner = ? ORDER BY username ASC').all(actor.username) as Array<Record<string, unknown>>);

	const ftpAccounts = ftpRows.map((r) => ({
		id: r.id,
		owner: r.owner || 'admin',
		username: r.username,
		domain: r.domain,
		path: r.path,
		status: r.status,
		createdAt: r.created_at,
	}));

	const backupRows = admin
		? (db.prepare('SELECT * FROM backups ORDER BY created_at DESC').all() as Array<Record<string, unknown>>)
		: (db.prepare('SELECT * FROM backups WHERE owner = ? ORDER BY created_at DESC').all(actor.username) as Array<Record<string, unknown>>);

	const backups = backupRows.map((r) => ({
		id: r.id,
		owner: r.owner || 'admin',
		filename: r.filename,
		sizeBytes: Number(r.size_bytes),
		size: r.size_label,
		type: r.backup_type,
		createdAt: r.created_at,
	}));

	const dnsRows = admin
		? (db.prepare('SELECT * FROM dns_records ORDER BY domain ASC, record ASC').all() as Array<Record<string, unknown>>)
		: (db.prepare('SELECT * FROM dns_records WHERE owner = ? ORDER BY domain ASC, record ASC').all(actor.username) as Array<Record<string, unknown>>);

	const dnsRecords = dnsRows.map((r) => ({
		id: r.id,
		owner: r.owner || 'admin',
		domain: r.domain,
		record: r.record,
		type: r.type,
		value: r.value,
		ttl: Number(r.ttl),
	}));

	const redirectRows = admin
		? (db.prepare('SELECT * FROM redirects ORDER BY id DESC').all() as Array<Record<string, unknown>>)
		: (db.prepare('SELECT * FROM redirects WHERE owner = ? ORDER BY id DESC').all(actor.username) as Array<Record<string, unknown>>);

	const redirects = redirectRows.map((r) => ({
		id: r.id,
		owner: r.owner || 'admin',
		source: r.source,
		target: r.target,
		code: r.code,
	}));

	const cronRows = admin
		? (db.prepare('SELECT * FROM cron_jobs ORDER BY id DESC').all() as Array<Record<string, unknown>>)
		: (db.prepare('SELECT * FROM cron_jobs WHERE owner = ? ORDER BY id DESC').all(actor.username) as Array<Record<string, unknown>>);

	const cronJobs = cronRows.map((r) => ({
		id: r.id,
		owner: r.owner || 'admin',
		schedule: r.schedule,
		label: r.label,
		command: r.command,
		status: r.status,
	}));

	const sshKeyRows = admin
		? (db.prepare('SELECT id, username, label, key_type, fingerprint, created_at FROM ssh_keys ORDER BY created_at DESC').all() as Array<Record<string, unknown>>)
		: (db.prepare('SELECT id, username, label, key_type, fingerprint, created_at FROM ssh_keys WHERE username = ? ORDER BY created_at DESC').all(actor.username) as Array<Record<string, unknown>>);

	const sshKeys = sshKeyRows.map((r) => ({
		id: r.id,
		username: r.username,
		label: r.label,
		keyType: r.key_type,
		fingerprint: r.fingerprint,
		createdAt: String(r.created_at || '').slice(0, 16).replace('T', ' '),
	}));

	// Admin-only infrastructure collections
	const users = admin
		? (db.prepare('SELECT id, username, email, role, pkg, status, totp_enabled, created_at FROM users ORDER BY username ASC').all() as Array<Record<string, unknown>>).map((r) => ({
				id: r.id,
				username: r.username,
				email: r.email,
				role: r.role,
				pkg: r.pkg,
				status: r.status,
				twoFactorEnabled: Boolean(r.totp_enabled),
				createdAt: r.created_at,
			}))
		: [];

	const firewallRules = admin
		? (db.prepare('SELECT * FROM firewall_rules ORDER BY id ASC').all() as Array<Record<string, unknown>>).map((r) => ({
				id: r.id,
				action: r.action,
				protocol: r.protocol,
				port: r.port,
				source: r.source,
				comment: r.comment,
				enabled: Boolean(r.enabled),
			}))
		: [];

	const firewallBans = admin
		? (db.prepare('SELECT * FROM firewall_bans ORDER BY id DESC').all() as Array<Record<string, unknown>>).map((r) => ({
				id: r.id,
				ip: r.ip,
				chain: r.chain,
				reason: r.reason,
				bannedAt: r.banned_at,
			}))
		: [];

	const services = admin
		? (db.prepare('SELECT * FROM services ORDER BY name ASC').all() as Array<Record<string, unknown>>).map((r) => ({
				id: r.id,
				name: r.name,
				label: r.label,
				status: r.status,
				uptime: r.uptime,
				cpu: r.cpu,
				memory: r.memory,
				configFile: r.config_file,
				config: r.config_content,
			}))
		: [];

	const systemIps = admin
		? (db.prepare('SELECT * FROM system_ips ORDER BY id ASC').all() as Array<Record<string, unknown>>).map((r) => ({
				id: r.id,
				ip: r.ip,
				iface: r.iface,
				netmask: r.netmask,
				nat: r.nat,
				status: r.status,
				owner: r.owner,
			}))
		: [];

	const userPackages = admin
		? (db.prepare('SELECT * FROM user_packages ORDER BY name ASC').all() as Array<Record<string, unknown>>).map((r) => ({
				id: r.id,
				name: r.name,
				webDomains: r.web_domains,
				mailAccounts: r.mail_accounts,
				databases: r.databases,
				diskQuota: r.disk_quota,
				bandwidth: r.bandwidth,
				backups: Number(r.backups),
			}))
		: [];

	const systemUpdates = admin
		? (db.prepare('SELECT * FROM system_updates ORDER BY pkg ASC').all() as Array<Record<string, unknown>>).map((r) => ({
				id: r.id,
				pkg: r.pkg,
				description: r.description,
				current: r.current_ver,
				latest: r.latest_ver,
				status: r.status,
			}))
		: [];

	const accessKeys = admin
		? (db.prepare('SELECT id, access_key, permissions, comment, created_at FROM access_keys ORDER BY created_at DESC').all() as Array<Record<string, unknown>>).map((r) => ({
				id: r.id,
				accessKey: r.access_key,
				permissions: r.permissions,
				comment: r.comment,
				createdAt: String(r.created_at || '').slice(0, 16).replace('T', ' '),
			}))
		: [];

	const mailQueue = admin
		? (db.prepare('SELECT * FROM mail_queue ORDER BY created_at DESC LIMIT 30').all() as Array<Record<string, unknown>>).map((r) => ({
				id: r.id,
				recipient: r.recipient,
				sender: r.sender,
				subject: r.subject,
				status: r.status,
				detail: r.detail,
				createdAt: String(r.created_at || '').slice(0, 16).replace('T', ' '),
			}))
		: [];

	const alerts = admin
		? (db.prepare('SELECT * FROM alerts ORDER BY id ASC').all() as Array<Record<string, unknown>>).map((r) => ({
				id: r.id,
				title: r.title,
				detail: r.detail,
				severity: r.severity,
				time: r.time_label,
				acknowledged: Boolean(r.acknowledged),
			}))
		: [];

	const auditLog = admin
		? (db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 60').all() as Array<Record<string, unknown>>).map((r) => ({
				id: r.id,
				message: r.message,
				icon: r.icon,
				time: r.time_label,
			}))
		: [];

	const authLogs = admin
		? (db.prepare('SELECT * FROM auth_logs ORDER BY created_at DESC LIMIT 40').all() as Array<Record<string, unknown>>).map((r) => ({
				id: r.id,
				user: r.username,
				ip: r.ip,
				agent: r.agent,
				status: r.status,
				time: r.time_label,
			}))
		: [];

	const totalVisitors = domains.reduce((sum, d) => sum + d.visitorsToday, 0);
	const totalBandwidth = Number(domains.reduce((sum, d) => sum + d.bandwidthGb, 0).toFixed(1));

	return {
		currentUser: {
			username: actor.username,
			role: actor.role,
			twoFactorEnabled: twoFactor.enabled,
			recoveryCodesRemaining: twoFactor.recoveryCodesRemaining,
		},
		host: fullServerSettings.host || telemetry.hostname,
		os: telemetry.osLabel,
		kernel: telemetry.kernel,
		cpuModel: telemetry.cpuModel,
		cpuCores: telemetry.cpuCores,
		panelVersion: 'v1.10.10',
		loadAverage: telemetry.loadAverage,
		uptime: telemetry.uptime,
		panelUrl: `https://panel.siliconpanel.com:${fullServerSettings.panelPort}`,
		diskTotalGb: telemetry.diskTotalGb,
		diskUsedGb: telemetry.diskUsedGb,
		diskPercent: telemetry.diskPercent,
		baseDiskUsedGb: telemetry.diskUsedGb,
		bandwidthUsedGb: totalBandwidth,
		bandwidthTotalGb: 200,
		visitorsToday: totalVisitors,
		cpuUsagePct: telemetry.cpuUsagePct,
		memoryUsedGb: telemetry.memoryUsedGb,
		memoryTotalGb: telemetry.memoryTotalGb,
		liveNetworkInterfaces: admin ? telemetry.networkInterfaces : [],
		hostCliAvailable: admin ? telemetry.hostCliAvailable : false,
		hostCliMode: admin ? telemetry.hostCliMode : 'managed-sandbox',
		hostBinDir: admin ? telemetry.hostBinDir : null,
		repoCliCount: admin ? telemetry.repoCliCount : 0,
		telemetrySampledAt: telemetry.sampledAt,
		currentDir: `/home/${actor.username}`,
		serverSettings,
		domains,
		databases,
		mailDomains,
		mailAccounts,
		ftpAccounts,
		backups,
		dnsRecords,
		redirects,
		users,
		cronJobs,
		firewallRules,
		firewallBans,
		services,
		systemIps,
		userPackages,
		systemUpdates,
		accessKeys,
		sshKeys,
		mailQueue,
		alerts,
		auditLog,
		authLogs,
		empireFeed: [
			{
				id: 'feed-1',
				title: admin ? 'SQLite & Filesystem Backend Active' : 'Isolated Tenant Workspace Active',
				subtitle: admin
					? `${telemetry.repoCliCount} repo CLI scripts indexed · Real disk storage`
					: `Home confined to /home/${actor.username} · Role: ${actor.role}`,
			},
			{
				id: 'feed-2',
				title: `Runtime ${process.version} · PHP ${fullServerSettings.phpCli}`,
				subtitle: `${telemetry.cpuCores} CPU cores · ${telemetry.memoryTotalGb} GB RAM`,
			},
		],
	};
}

// ============================================================
// DOMAIN OPERATIONS
// ============================================================

export function dbAddDomain(
	payload: { domain: string; phpVersion?: string; webTemplate?: string },
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; domain: string; owner: string; ip: string; phpVersion: string; webTemplate: string } | { ok: false; error: string } {
	const db = getDb();
	const clean = validateDomainName(payload.domain);
	if (!clean) return { ok: false, error: 'Enter a valid domain name (e.g. app.siliconempire.com).' };
	const exists = db.prepare('SELECT id FROM domains WHERE domain = ?').get(clean);
	if (exists) return { ok: false, error: `Domain "${clean}" already exists.` };
	const primaryIp = (db.prepare('SELECT ip FROM system_ips LIMIT 1').get() as { ip: string } | undefined)?.ip || '198.51.100.24';
	const phpVersion = payload.phpVersion || '8.3';
	const webTemplate = payload.webTemplate || 'default';
	db.prepare(
		'INSERT INTO domains (id, owner, domain, ip, php_version, web_template, ssl, status, disk_gb, visitors_today, bandwidth_gb, subdomains_json) VALUES (?, ?, ?, ?, ?, ?, 1, ?, 0.2, 0, 0.2, ?)',
	).run(makeId('dom'), actor.username, clean, primaryIp, phpVersion, webTemplate, 'active', '[]');
	appendAuditLog(db, `Web domain added: ${clean} by ${actor.username} (sp-add-web-domain)`, 'globe');
	return { ok: true, domain: clean, owner: actor.username, ip: primaryIp, phpVersion, webTemplate };
}

export function dbUpdateDomain(
	id: string,
	payload: { phpVersion?: string; webTemplate?: string; ssl?: boolean },
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; domain: string; owner: string; phpVersion: string; webTemplate: string; ssl: boolean } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const row = db.prepare('SELECT * FROM domains WHERE id = ?').get(id) as Record<string, unknown> | undefined;
	if (!row) return { ok: false, error: 'Domain not found.' };
	if (!canAccessOwner(row.owner, actor)) return { ok: false, forbidden: true, error: 'Access denied.' };
	const nextPhp = payload.phpVersion || String(row.php_version);
	const nextTpl = payload.webTemplate || String(row.web_template);
	const nextSsl = typeof payload.ssl === 'boolean' ? (payload.ssl ? 1 : 0) : Number(row.ssl);
	db.prepare('UPDATE domains SET php_version = ?, web_template = ?, ssl = ? WHERE id = ?').run(nextPhp, nextTpl, nextSsl, id);
	appendAuditLog(db, `Web domain updated: ${row.domain} (PHP ${nextPhp}, template: ${nextTpl})`, 'globe');
	return {
		ok: true,
		domain: String(row.domain),
		owner: String(row.owner || actor.username),
		phpVersion: nextPhp,
		webTemplate: nextTpl,
		ssl: Boolean(nextSsl),
	};
}

export function dbToggleDomainSsl(
	id: string,
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; domain: string; owner: string; sslEnabled: boolean } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const row = db.prepare('SELECT owner, domain, ssl FROM domains WHERE id = ?').get(id) as
		| { owner: string; domain: string; ssl: number }
		| undefined;
	if (!row) return { ok: false, error: 'Domain not found.' };
	if (!canAccessOwner(row.owner, actor)) return { ok: false, forbidden: true, error: 'Access denied.' };
	const next = row.ssl ? 0 : 1;
	db.prepare('UPDATE domains SET ssl = ? WHERE id = ?').run(next, id);
	appendAuditLog(db, `TLS ${next ? 'enabled' : 'disabled'} for ${row.domain} (sp-${next ? 'add-letsencrypt-domain' : 'delete-web-domain-ssl'})`, 'shield');
	return { ok: true, domain: row.domain, owner: row.owner || actor.username, sslEnabled: Boolean(next) };
}

export function dbToggleDomainStatus(
	id: string,
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; domain: string; owner: string; newStatus: string } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const row = db.prepare('SELECT owner, domain, status FROM domains WHERE id = ?').get(id) as
		| { owner: string; domain: string; status: string }
		| undefined;
	if (!row) return { ok: false, error: 'Domain not found.' };
	if (!canAccessOwner(row.owner, actor)) return { ok: false, forbidden: true, error: 'Access denied.' };
	const next = row.status === 'active' ? 'suspended' : 'active';
	db.prepare('UPDATE domains SET status = ? WHERE id = ?').run(next, id);
	appendAuditLog(db, `Web domain ${next}: ${row.domain}`, 'globe');
	return { ok: true, domain: row.domain, owner: row.owner || actor.username, newStatus: next };
}

export function dbDeleteDomain(
	id: string,
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; domain: string; owner: string } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const row = db.prepare('SELECT owner, domain FROM domains WHERE id = ?').get(id) as
		| { owner: string; domain: string }
		| undefined;
	if (!row) return { ok: false, error: 'Domain not found.' };
	if (!canAccessOwner(row.owner, actor)) return { ok: false, forbidden: true, error: 'Access denied.' };
	db.prepare('DELETE FROM domains WHERE id = ?').run(id);
	appendAuditLog(db, `Web domain removed: ${row.domain} (sp-delete-web-domain)`, 'globe');
	return { ok: true, domain: row.domain, owner: row.owner || actor.username };
}

export function dbAddSubdomain(
	domainId: string,
	prefix: string,
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; fqdn: string; owner: string } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const cleanPrefix = String(prefix || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
	if (!cleanPrefix) return { ok: false, error: 'Enter a valid subdomain prefix (letters, numbers, hyphens).' };
	const row = db.prepare('SELECT owner, domain, subdomains_json FROM domains WHERE id = ?').get(domainId) as
		| { owner: string; domain: string; subdomains_json: string }
		| undefined;
	if (!row) return { ok: false, error: 'Parent domain not found.' };
	if (!canAccessOwner(row.owner, actor)) return { ok: false, forbidden: true, error: 'Access denied.' };
	const subs: string[] = JSON.parse(row.subdomains_json || '[]');
	const fqdn = `${cleanPrefix}.${row.domain}`;
	if (subs.includes(fqdn)) return { ok: false, error: `Subdomain "${fqdn}" already exists.` };
	subs.push(fqdn);
	db.prepare('UPDATE domains SET subdomains_json = ? WHERE id = ?').run(JSON.stringify(subs), domainId);
	appendAuditLog(db, `Subdomain created: ${fqdn} (sp-add-web-domain)`, 'globe');
	return { ok: true, fqdn, owner: row.owner || actor.username };
}

export function dbInstallQuickApp(
	domain: string,
	appName: string,
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; domain: string; appName: string; owner: string } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const row = db.prepare('SELECT id, owner, domain FROM domains WHERE domain = ?').get(domain) as
		| { id: string; owner: string; domain: string }
		| undefined;
	if (!row) return { ok: false, error: 'Select a valid target domain.' };
	if (!canAccessOwner(row.owner, actor)) return { ok: false, forbidden: true, error: 'Access denied.' };
	const cleanApp = String(appName || '').trim();
	if (!cleanApp) return { ok: false, error: 'Select an application to install.' };
	db.prepare('UPDATE domains SET web_template = ? WHERE id = ?').run(cleanApp.toLowerCase().replace(/\s+/g, '-'), row.id);
	appendAuditLog(db, `Quick app deployed: ${cleanApp} on ${row.domain} (sp-add-web-domain-quick-install)`, 'globe');
	return { ok: true, domain: row.domain, appName: cleanApp, owner: row.owner || actor.username };
}

// ============================================================
// DATABASE OPERATIONS
// ============================================================

export function dbAddDatabase(
	payload: { name: string; user: string; password?: string; engine?: string },
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; name: string; user: string; owner: string } | { ok: false; error: string } {
	const db = getDb();
	const cleanName = String(payload.name || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
	const cleanUser = String(payload.user || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
	if (!cleanName || cleanName.length < 3) return { ok: false, error: 'Database name must be at least 3 alphanumeric/underscore characters.' };
	if (!cleanUser || cleanUser.length < 3) return { ok: false, error: 'Database user must be at least 3 characters.' };
	if (db.prepare('SELECT id FROM databases WHERE name = ?').get(cleanName)) {
		return { ok: false, error: `Database "${cleanName}" already exists.` };
	}
	const passHash = payload.password ? hashPassword(payload.password) : '';
	db.prepare(
		'INSERT INTO databases (id, owner, name, db_user, db_pass_hash, host, size_mb, engine, created_at) VALUES (?, ?, ?, ?, ?, ?, 2, ?, ?)',
	).run(makeId('db'), actor.username, cleanName, cleanUser, passHash, 'localhost', payload.engine || 'MariaDB 10.11', nowIso());
	appendAuditLog(db, `Database created: ${cleanName} by ${actor.username} (sp-add-database)`, 'database');
	return { ok: true, name: cleanName, user: cleanUser, owner: actor.username };
}

export function dbChangeDatabasePassword(
	id: string,
	password: string,
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; name: string; owner: string } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const row = db.prepare('SELECT owner, name FROM databases WHERE id = ?').get(id) as
		| { owner: string; name: string }
		| undefined;
	if (!row) return { ok: false, error: 'Database not found.' };
	if (!canAccessOwner(row.owner, actor)) return { ok: false, forbidden: true, error: 'Access denied.' };
	if (!password || password.length < 8) return { ok: false, error: 'Database password must be at least 8 characters.' };
	db.prepare('UPDATE databases SET db_pass_hash = ? WHERE id = ?').run(hashPassword(password), id);
	appendAuditLog(db, `Database password rotated: ${row.name} (sp-change-database-password)`, 'database');
	return { ok: true, name: row.name, owner: row.owner || actor.username };
}

export function dbDeleteDatabase(
	id: string,
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; name: string; owner: string } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const row = db.prepare('SELECT owner, name FROM databases WHERE id = ?').get(id) as
		| { owner: string; name: string }
		| undefined;
	if (!row) return { ok: false, error: 'Database not found.' };
	if (!canAccessOwner(row.owner, actor)) return { ok: false, forbidden: true, error: 'Access denied.' };
	db.prepare('DELETE FROM databases WHERE id = ?').run(id);
	appendAuditLog(db, `Database deleted: ${row.name} (sp-delete-database)`, 'database');
	return { ok: true, name: row.name, owner: row.owner || actor.username };
}

// ============================================================
// MAIL DOMAINS & MAIL ACCOUNTS & ROUNDCUBE WEBMAIL
// ============================================================

export function dbAddMailDomain(
	payload: {
		domain: string;
		antiVirus?: boolean;
		spamFilter?: boolean;
		dkim?: boolean;
		ssl?: boolean;
		webmail?: string;
		catchAll?: string;
		rateLimit?: number;
	},
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; domain: string; owner: string; antiVirus: boolean; spamFilter: boolean; dkim: boolean } | { ok: false; error: string } {
	const db = getDb();
	const clean = validateDomainName(payload.domain);
	if (!clean) return { ok: false, error: 'Enter a valid mail domain (e.g. siliconempire.co.uk).' };
	if (db.prepare('SELECT id FROM mail_domains WHERE domain = ?').get(clean)) {
		return { ok: false, error: `Mail domain "${clean}" already exists.` };
	}
	const antiVirus = payload.antiVirus !== false;
	const spamFilter = payload.spamFilter !== false;
	const dkim = payload.dkim !== false;
	db.prepare(
		'INSERT INTO mail_domains (id, owner, domain, anti_virus, spam_filter, dkim, ssl, webmail, catch_all, rate_limit, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
	).run(
		makeId('mdom'),
		actor.username,
		clean,
		antiVirus ? 1 : 0,
		spamFilter ? 1 : 0,
		dkim ? 1 : 0,
		payload.ssl === false ? 0 : 1,
		payload.webmail || 'Roundcube',
		String(payload.catchAll || '').trim(),
		Math.max(1, Number(payload.rateLimit) || 200),
		'active',
	);
	appendAuditLog(db, `Mail domain added: ${clean} by ${actor.username} (sp-add-mail-domain)`, 'globe');
	return { ok: true, domain: clean, owner: actor.username, antiVirus, spamFilter, dkim };
}

export function dbUpdateMailDomain(
	id: string,
	payload: Record<string, unknown>,
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; domain: string; owner: string; catchAll: string; dkim: boolean } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const row = db.prepare('SELECT * FROM mail_domains WHERE id = ?').get(id) as Record<string, unknown> | undefined;
	if (!row) return { ok: false, error: 'Mail domain not found.' };
	if (!canAccessOwner(row.owner, actor)) return { ok: false, forbidden: true, error: 'Access denied.' };
	const nextDkim = typeof payload.dkim === 'boolean' ? (payload.dkim ? 1 : 0) : Number(row.dkim);
	const nextCatchAll = typeof payload.catchAll === 'string' ? payload.catchAll.trim() : String(row.catch_all);
	db.prepare(
		'UPDATE mail_domains SET anti_virus = ?, spam_filter = ?, dkim = ?, ssl = ?, webmail = ?, catch_all = ?, rate_limit = ? WHERE id = ?',
	).run(
		typeof payload.antiVirus === 'boolean' ? (payload.antiVirus ? 1 : 0) : Number(row.anti_virus),
		typeof payload.spamFilter === 'boolean' ? (payload.spamFilter ? 1 : 0) : Number(row.spam_filter),
		nextDkim,
		typeof payload.ssl === 'boolean' ? (payload.ssl ? 1 : 0) : Number(row.ssl),
		typeof payload.webmail === 'string' ? payload.webmail : String(row.webmail),
		nextCatchAll,
		payload.rateLimit !== undefined ? Math.max(1, Number(payload.rateLimit) || 200) : Number(row.rate_limit),
		id,
	);
	appendAuditLog(db, `Mail domain updated: ${row.domain}`, 'globe');
	return {
		ok: true,
		domain: String(row.domain),
		owner: String(row.owner || actor.username),
		catchAll: nextCatchAll,
		dkim: Boolean(nextDkim),
	};
}

export function dbToggleMailDomainStatus(
	id: string,
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; domain: string; owner: string; newStatus: string } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const row = db.prepare('SELECT owner, domain, status FROM mail_domains WHERE id = ?').get(id) as
		| { owner: string; domain: string; status: string }
		| undefined;
	if (!row) return { ok: false, error: 'Mail domain not found.' };
	if (!canAccessOwner(row.owner, actor)) return { ok: false, forbidden: true, error: 'Access denied.' };
	const next = row.status === 'active' ? 'suspended' : 'active';
	db.prepare('UPDATE mail_domains SET status = ? WHERE id = ?').run(next, id);
	appendAuditLog(db, `Mail domain ${next}: ${row.domain}`, 'globe');
	return { ok: true, domain: row.domain, owner: row.owner || actor.username, newStatus: next };
}

export function dbDeleteMailDomain(
	id: string,
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; domain: string; owner: string } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const row = db.prepare('SELECT owner, domain FROM mail_domains WHERE id = ?').get(id) as
		| { owner: string; domain: string }
		| undefined;
	if (!row) return { ok: false, error: 'Mail domain not found.' };
	if (!canAccessOwner(row.owner, actor)) return { ok: false, forbidden: true, error: 'Access denied.' };
	db.prepare('DELETE FROM mail_domains WHERE id = ?').run(id);
	db.prepare('DELETE FROM mail_accounts WHERE domain = ?').run(row.domain);
	appendAuditLog(db, `Mail domain removed: ${row.domain} (sp-delete-mail-domain)`, 'globe');
	return { ok: true, domain: row.domain, owner: row.owner || actor.username };
}

export function dbBulkMailDomains(
	ids: string[],
	action: string,
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; items: Array<{ domain: string; owner: string }> } {
	const db = getDb();
	const items: Array<{ domain: string; owner: string }> = [];
	for (const id of ids) {
		const row = db.prepare('SELECT owner, domain FROM mail_domains WHERE id = ?').get(id) as
			| { owner: string; domain: string }
			| undefined;
		if (!row || !canAccessOwner(row.owner, actor)) continue;
		items.push({ domain: row.domain, owner: row.owner || actor.username });
		if (action === 'delete') dbDeleteMailDomain(id, actor);
		else if (action === 'suspend') {
			db.prepare('UPDATE mail_domains SET status = ? WHERE id = ?').run('suspended', id);
		} else if (action === 'unsuspend') {
			db.prepare('UPDATE mail_domains SET status = ? WHERE id = ?').run('active', id);
		}
	}
	if (items.length) appendAuditLog(db, `Bulk mail domain action (${action}) applied to ${items.length} domain(s)`, 'globe');
	return { ok: true, items };
}

function normalizeEmailList(input: unknown, defaultDomain: string = ''): string[] {
	const items = Array.isArray(input) ? input : String(input || '').split(/[\n,;]+/);
	const out: string[] = [];
	for (const raw of items) {
		let val = String(raw || '').trim().toLowerCase();
		if (!val) continue;
		if (!val.includes('@') && defaultDomain) val = `${val}@${defaultDomain}`;
		if (val.includes('@') && !out.includes(val)) out.push(val);
	}
	return out;
}

export function dbAddMailAccount(
	payload: {
		localPart: string;
		domain: string;
		password?: string;
		quotaMb?: number;
		unlimitedQuota?: boolean;
		rateLimit?: number;
		aliases?: unknown;
		forwardTo?: unknown;
		doNotStoreForwarded?: boolean;
		autoReply?: { enabled?: boolean; subject?: string; message?: string };
		sendCredentialsTo?: string;
	},
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
):
	| {
			ok: true;
			email: string;
			localPart: string;
			domain: string;
			owner: string;
			quotaMb: number;
			unlimitedQuota: boolean;
			aliases: string[];
			forwardTo: string[];
			autoReply: { enabled: boolean; subject: string; message: string };
			credentialsDispatchedTo?: string;
	  }
	| { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const local = String(payload.localPart || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
	const domain = validateDomainName(payload.domain);
	if (!local || !domain) return { ok: false, error: 'Enter a valid mailbox name and domain.' };
	if (!isAdminActor(actor)) {
		const domRow = db.prepare('SELECT owner FROM mail_domains WHERE domain = ?').get(domain) as
			| { owner: string }
			| undefined;
		if (!domRow || !canAccessOwner(domRow.owner, actor)) {
			return { ok: false, forbidden: true, error: 'You do not own this mail domain.' };
		}
	}
	const email = `${local}@${domain}`;
	if (db.prepare('SELECT id FROM mail_accounts WHERE email = ?').get(email)) {
		return { ok: false, error: `Mailbox "${email}" already exists.` };
	}
	const rawPass = String(payload.password || '');
	if (rawPass.length < 8) {
		return { ok: false, error: 'Mailbox password must be at least 8 characters.' };
	}
	const passHash = hashPassword(rawPass);
	const aliases = normalizeEmailList(payload.aliases, domain);
	const forwardTo = normalizeEmailList(payload.forwardTo, '');
	const autoReply = {
		enabled: Boolean(payload.autoReply?.enabled),
		subject: String(payload.autoReply?.subject || '').trim(),
		message: String(payload.autoReply?.message || '').trim(),
	};
	const unlimitedQuota = Boolean(payload.unlimitedQuota);
	const quotaMb = unlimitedQuota ? 0 : Math.max(1, Number(payload.quotaMb) || 2048);

	db.prepare(
		'INSERT INTO mail_accounts (id, owner, email, domain, password_hash, quota_mb, unlimited_quota, used_mb, rate_limit, status, aliases_json, forward_to_json, do_not_store_forwarded, auto_reply_json) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)',
	).run(
		makeId('mail'),
		actor.username,
		email,
		domain,
		passHash,
		quotaMb,
		unlimitedQuota ? 1 : 0,
		Math.max(1, Number(payload.rateLimit) || 200),
		'active',
		JSON.stringify(aliases),
		JSON.stringify(forwardTo),
		payload.doNotStoreForwarded ? 1 : 0,
		JSON.stringify(autoReply),
	);

	// Welcome email in the new mailbox's real inbox
	db.prepare(
		'INSERT INTO mail_messages (id, account_email, folder, from_addr, to_addr, subject, body, unread, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)',
	).run(
		makeId('msg'),
		email,
		'inbox',
		`postmaster@${domain}`,
		email,
		'Welcome to Silicon Panel Mail',
		`Your mailbox ${email} is active on mail.${domain} (IMAP TLS 993 / SMTP 465).`,
		nowIso(),
	);

	// Handle "Email login credentials to (optional)" genuinely!
	let credentialsDispatchedTo: string | undefined;
	const notifyRecipient = validateEmailAddress(payload.sendCredentialsTo || '');
	if (notifyRecipient) {
		const noticeSubject = `Mail Account Configured: ${email}`;
		const noticeBody = `Your new Silicon Panel mailbox has been provisioned.\n\nUsername: ${email}\nWebmail: https://webmail.${domain}\nIMAP: mail.${domain}:993 (SSL/TLS)\nSMTP: mail.${domain}:465 (SSL/TLS)\n\nFor security, retrieve your password directly from your administrator.`;
		const localTarget = db.prepare('SELECT email FROM mail_accounts WHERE email = ?').get(notifyRecipient);
		if (localTarget) {
			db.prepare(
				'INSERT INTO mail_messages (id, account_email, folder, from_addr, to_addr, subject, body, unread, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)',
			).run(makeId('msg'), notifyRecipient, 'inbox', `postmaster@${domain}`, notifyRecipient, noticeSubject, noticeBody, nowIso());
			db.prepare(
				'INSERT INTO mail_queue (id, recipient, sender, subject, status, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
			).run(makeId('mq'), notifyRecipient, `postmaster@${domain}`, noticeSubject, 'delivered-local', 'Delivered directly to local Silicon Panel mailbox', nowIso());
		} else {
			db.prepare(
				'INSERT INTO mail_queue (id, recipient, sender, subject, status, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
			).run(makeId('mq'), notifyRecipient, `postmaster@${domain}`, noticeSubject, 'queued-smtp', 'Queued for Exim4 outbound SMTP delivery', nowIso());
		}
		credentialsDispatchedTo = notifyRecipient;
		appendAuditLog(db, `Mail setup notice queued for ${notifyRecipient}`, 'user-plus');
	}

	appendAuditLog(db, `Mailbox created: ${email} (sp-add-mail-account)`, 'user-plus');
	return {
		ok: true,
		email,
		localPart: local,
		domain,
		owner: actor.username,
		quotaMb,
		unlimitedQuota,
		aliases,
		forwardTo,
		autoReply,
		credentialsDispatchedTo,
	};
}

export function dbUpdateMailAccount(
	id: string,
	payload: Record<string, unknown>,
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
):
	| {
			ok: true;
			email: string;
			localPart: string;
			domain: string;
			owner: string;
			quotaMb: number;
			unlimitedQuota: boolean;
			aliases: string[];
			forwardTo: string[];
			autoReply: { enabled: boolean; subject: string; message: string };
			passwordChanged: boolean;
	  }
	| { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const row = db.prepare('SELECT * FROM mail_accounts WHERE id = ?').get(id) as Record<string, unknown> | undefined;
	if (!row) return { ok: false, error: 'Mail account not found.' };
	if (!canAccessOwner(row.owner, actor)) return { ok: false, forbidden: true, error: 'Access denied.' };
	const domain = String(row.domain);
	const email = String(row.email);
	const localPart = email.split('@')[0] || '';
	let passHash = String(row.password_hash || '');
	let passwordChanged = false;
	if (typeof payload.password === 'string' && payload.password.length > 0) {
		if (payload.password.length < 8) return { ok: false, error: 'New password must be at least 8 characters.' };
		passHash = hashPassword(payload.password);
		passwordChanged = true;
	}
	const unlimited = typeof payload.unlimitedQuota === 'boolean' ? (payload.unlimitedQuota ? 1 : 0) : Number(row.unlimited_quota);
	const quotaMb = unlimited ? 0 : Math.max(1, Number(payload.quotaMb ?? row.quota_mb) || 2048);
	const rateLimit = Math.max(1, Number(payload.rateLimit ?? row.rate_limit) || 200);
	const aliases: string[] =
		payload.aliases !== undefined ? normalizeEmailList(payload.aliases, domain) : JSON.parse(String(row.aliases_json || '[]'));
	const forwardTo: string[] =
		payload.forwardTo !== undefined ? normalizeEmailList(payload.forwardTo, '') : JSON.parse(String(row.forward_to_json || '[]'));
	const doNotStore = typeof payload.doNotStoreForwarded === 'boolean' ? (payload.doNotStoreForwarded ? 1 : 0) : Number(row.do_not_store_forwarded);
	const autoReply = payload.autoReply
		? {
				enabled: Boolean((payload.autoReply as Record<string, unknown>).enabled),
				subject: String((payload.autoReply as Record<string, unknown>).subject || '').trim(),
				message: String((payload.autoReply as Record<string, unknown>).message || '').trim(),
			}
		: JSON.parse(String(row.auto_reply_json || '{"enabled":false,"subject":"","message":""}'));

	db.prepare(
		'UPDATE mail_accounts SET password_hash = ?, quota_mb = ?, unlimited_quota = ?, rate_limit = ?, aliases_json = ?, forward_to_json = ?, do_not_store_forwarded = ?, auto_reply_json = ? WHERE id = ?',
	).run(passHash, quotaMb, unlimited, rateLimit, JSON.stringify(aliases), JSON.stringify(forwardTo), doNotStore, JSON.stringify(autoReply), id);

	appendAuditLog(db, `Mailbox updated: ${email}`, 'user-plus');
	return {
		ok: true,
		email,
		localPart,
		domain,
		owner: String(row.owner || actor.username),
		quotaMb,
		unlimitedQuota: Boolean(unlimited),
		aliases,
		forwardTo,
		autoReply,
		passwordChanged,
	};
}

export function dbToggleMailAccountStatus(
	id: string,
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; email: string; localPart: string; domain: string; owner: string; newStatus: string } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const row = db.prepare('SELECT owner, email, domain, status FROM mail_accounts WHERE id = ?').get(id) as
		| { owner: string; email: string; domain: string; status: string }
		| undefined;
	if (!row) return { ok: false, error: 'Mail account not found.' };
	if (!canAccessOwner(row.owner, actor)) return { ok: false, forbidden: true, error: 'Access denied.' };
	const next = row.status === 'active' ? 'suspended' : 'active';
	db.prepare('UPDATE mail_accounts SET status = ? WHERE id = ?').run(next, id);
	appendAuditLog(db, `Mailbox ${next}: ${row.email}`, 'user-plus');
	return {
		ok: true,
		email: row.email,
		localPart: row.email.split('@')[0] || '',
		domain: row.domain,
		owner: row.owner || actor.username,
		newStatus: next,
	};
}

export function dbDeleteMailAccount(
	id: string,
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; email: string; localPart: string; domain: string; owner: string } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const row = db.prepare('SELECT owner, email, domain FROM mail_accounts WHERE id = ?').get(id) as
		| { owner: string; email: string; domain: string }
		| undefined;
	if (!row) return { ok: false, error: 'Mail account not found.' };
	if (!canAccessOwner(row.owner, actor)) return { ok: false, forbidden: true, error: 'Access denied.' };
	db.prepare('DELETE FROM mail_accounts WHERE id = ?').run(id);
	db.prepare('DELETE FROM mail_messages WHERE account_email = ?').run(row.email);
	appendAuditLog(db, `Mailbox deleted: ${row.email} (sp-delete-mail-account)`, 'user-plus');
	return {
		ok: true,
		email: row.email,
		localPart: row.email.split('@')[0] || '',
		domain: row.domain,
		owner: row.owner || actor.username,
	};
}

export function dbBulkMailAccounts(
	ids: string[],
	action: string,
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; items: Array<{ localPart: string; domain: string; owner: string }> } {
	const db = getDb();
	const items: Array<{ localPart: string; domain: string; owner: string }> = [];
	for (const id of ids) {
		const row = db.prepare('SELECT owner, email, domain FROM mail_accounts WHERE id = ?').get(id) as
			| { owner: string; email: string; domain: string }
			| undefined;
		if (!row || !canAccessOwner(row.owner, actor)) continue;
		items.push({ localPart: row.email.split('@')[0] || '', domain: row.domain, owner: row.owner || actor.username });
		if (action === 'delete') dbDeleteMailAccount(id, actor);
		else if (action === 'suspend') {
			db.prepare('UPDATE mail_accounts SET status = ? WHERE id = ?').run('suspended', id);
		} else if (action === 'unsuspend') {
			db.prepare('UPDATE mail_accounts SET status = ? WHERE id = ?').run('active', id);
		}
	}
	if (items.length) appendAuditLog(db, `Bulk mailbox action (${action}) applied to ${items.length} account(s)`, 'user-plus');
	return { ok: true, items };
}

export function dbMarkMailAccountRead(
	id: string,
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const row = db.prepare('SELECT owner, email FROM mail_accounts WHERE id = ?').get(id) as
		| { owner: string; email: string }
		| undefined;
	if (!row) return { ok: false, error: 'Mail account not found.' };
	if (!canAccessOwner(row.owner, actor)) return { ok: false, forbidden: true, error: 'Access denied.' };
	db.prepare('UPDATE mail_messages SET unread = 0 WHERE account_email = ? AND folder = ?').run(row.email, 'inbox');
	return { ok: true };
}

// ============================================================
// ROUNDCUBE REAL WEBMAIL BACKEND
// ============================================================

export function authenticateWebmail(
	email: string,
	password: string,
	allowAdminSso: boolean = false,
): { ok: true; account: { email: string; domain: string; imapHost: string } } | { ok: false; error: string } {
	const db = getDb();
	const clean = validateEmailAddress(email);
	if (!clean) return { ok: false, error: 'Enter a valid email address.' };
	const row = db
		.prepare('SELECT email, domain, password_hash, status FROM mail_accounts WHERE email = ?')
		.get(clean) as { email: string; domain: string; password_hash: string; status: string } | undefined;
	if (!row) {
		return { ok: false, error: `Mailbox "${clean}" does not exist on this server.` };
	}
	if (row.status !== 'active') {
		return { ok: false, error: 'This mailbox is currently suspended.' };
	}
	if (allowAdminSso) {
		return { ok: true, account: { email: row.email, domain: row.domain, imapHost: `mail.${row.domain}` } };
	}
	if (!row.password_hash) {
		return {
			ok: false,
			error: 'No password has been set for this mailbox yet. Set a password in Mail Accounts -> Edit, or use Admin SSO.',
		};
	}
	if (!verifyPassword(password, row.password_hash)) {
		return { ok: false, error: 'Incorrect mailbox password.' };
	}
	return { ok: true, account: { email: row.email, domain: row.domain, imapHost: `mail.${row.domain}` } };
}

export function dbGetWebmailMessages(accountEmail: string): Array<Record<string, unknown>> {
	const db = getDb();
	return (
		db
			.prepare('SELECT * FROM mail_messages WHERE account_email = ? ORDER BY created_at DESC')
			.all(accountEmail) as Array<Record<string, unknown>>
	).map((m) => ({
		id: m.id,
		folder: m.folder,
		from: m.from_addr,
		to: m.to_addr,
		subject: m.subject,
		body: m.body,
		snippet: String(m.body || '').slice(0, 140),
		unread: Boolean(m.unread),
		time: String(m.created_at || '').slice(0, 16).replace('T', ' '),
	}));
}

export function dbSendWebmailMessage(
	senderEmail: string,
	payload: { to: string; subject: string; body: string },
): { ok: true; deliveredLocally: boolean } | { ok: false; error: string } {
	const db = getDb();
	const to = validateEmailAddress(payload.to);
	if (!to) return { ok: false, error: 'Enter a valid recipient email address.' };
	const subject = String(payload.subject || '').trim();
	const body = String(payload.body || '').trim();
	if (!subject || !body) return { ok: false, error: 'Subject and message body are required.' };

	const ts = nowIso();
	// Store in sender's Sent folder
	db.prepare(
		'INSERT INTO mail_messages (id, account_email, folder, from_addr, to_addr, subject, body, unread, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)',
	).run(makeId('msg'), senderEmail, 'sent', senderEmail, to, subject, body, ts);

	// Check if recipient is hosted locally (primary email or alias!)
	let deliveredLocally = false;
	const allAccounts = db.prepare('SELECT email, aliases_json, forward_to_json, auto_reply_json, status FROM mail_accounts').all() as Array<Record<string, unknown>>;
	for (const acct of allAccounts) {
		const aliases: string[] = JSON.parse(String(acct.aliases_json || '[]'));
		if ((acct.email === to || aliases.includes(to)) && acct.status === 'active') {
			deliveredLocally = true;
			db.prepare(
				'INSERT INTO mail_messages (id, account_email, folder, from_addr, to_addr, subject, body, unread, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)',
			).run(makeId('msg'), String(acct.email), 'inbox', senderEmail, to, subject, body, ts);

			// Real auto-reply execution if enabled!
			const autoReply = JSON.parse(String(acct.auto_reply_json || '{"enabled":false}'));
			if (autoReply.enabled && senderEmail !== acct.email) {
				db.prepare(
					'INSERT INTO mail_messages (id, account_email, folder, from_addr, to_addr, subject, body, unread, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)',
				).run(
					makeId('msg'),
					senderEmail,
					'inbox',
					String(acct.email),
					senderEmail,
					`Auto-Reply: ${autoReply.subject || subject}`,
					autoReply.message || 'Thank you for your message.',
					ts,
				);
			}
		}
	}

	db.prepare(
		'INSERT INTO mail_queue (id, recipient, sender, subject, status, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
	).run(
		makeId('mq'),
		to,
		senderEmail,
		subject,
		deliveredLocally ? 'delivered-local' : 'queued-smtp',
		deliveredLocally ? 'Delivered via local Dovecot LMTP' : 'Queued for Exim4 outbound SMTP relay',
		ts,
	);

	return { ok: true, deliveredLocally };
}

export function dbSaveWebmailDraft(
	accountEmail: string,
	payload: { to?: string; subject?: string; body?: string },
): void {
	const db = getDb();
	db.prepare(
		'INSERT INTO mail_messages (id, account_email, folder, from_addr, to_addr, subject, body, unread, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)',
	).run(
		makeId('msg'),
		accountEmail,
		'drafts',
		accountEmail,
		String(payload.to || '').trim(),
		String(payload.subject || '(No subject)').trim(),
		String(payload.body || ''),
		nowIso(),
	);
}

export function dbUpdateWebmailMessage(
	accountEmail: string,
	msgId: string,
	patch: { unread?: boolean; folder?: string },
): void {
	const db = getDb();
	const row = db
		.prepare('SELECT id, unread, folder FROM mail_messages WHERE id = ? AND account_email = ?')
		.get(msgId, accountEmail) as { id: string; unread: number; folder: string } | undefined;
	if (!row) return;
	const allowedFolders = new Set(['inbox', 'sent', 'drafts', 'junk', 'trash']);
	const nextUnread = typeof patch.unread === 'boolean' ? (patch.unread ? 1 : 0) : row.unread;
	const nextFolder = patch.folder && allowedFolders.has(patch.folder) ? patch.folder : row.folder;
	db.prepare('UPDATE mail_messages SET unread = ?, folder = ? WHERE id = ? AND account_email = ?').run(
		nextUnread,
		nextFolder,
		msgId,
		accountEmail,
	);
}

export function dbDeleteWebmailMessage(accountEmail: string, msgId: string): void {
	const db = getDb();
	const row = db
		.prepare('SELECT folder FROM mail_messages WHERE id = ? AND account_email = ?')
		.get(msgId, accountEmail) as { folder: string } | undefined;
	if (!row) return;
	if (row.folder === 'trash') {
		db.prepare('DELETE FROM mail_messages WHERE id = ? AND account_email = ?').run(msgId, accountEmail);
	} else {
		db.prepare('UPDATE mail_messages SET folder = ?, unread = 0 WHERE id = ? AND account_email = ?').run('trash', msgId, accountEmail);
	}
}

export function dbFlushMailQueue(): { ok: true } {
	const db = getDb();
	db.prepare('DELETE FROM mail_queue').run();
	appendAuditLog(db, 'System mail queue flushed (sp-delete-mail-queue-all)', 'file');
	return { ok: true };
}

// ============================================================
// FTP ACCOUNTS CRUD
// ============================================================

export function dbAddFtpAccount(
	payload: { username: string; domain: string; path?: string; password?: string },
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; username: string; domain: string; path: string; owner: string } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const cleanUser = String(payload.username || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
	const domain = validateDomainName(payload.domain);
	if (!cleanUser || cleanUser.length < 3) return { ok: false, error: 'FTP username must be at least 3 characters.' };
	if (!domain) return { ok: false, error: 'Select a valid domain for this FTP account.' };
	if (!isAdminActor(actor)) {
		const domRow = db.prepare('SELECT owner FROM domains WHERE domain = ?').get(domain) as
			| { owner: string }
			| undefined;
		if (!domRow || !canAccessOwner(domRow.owner, actor)) {
			return { ok: false, forbidden: true, error: 'You do not own this web domain.' };
		}
	}
	if (db.prepare('SELECT id FROM ftp_accounts WHERE username = ?').get(cleanUser)) {
		return { ok: false, error: `FTP account "${cleanUser}" already exists.` };
	}
	const rawPass = String(payload.password || '');
	if (rawPass.length < 8) return { ok: false, error: 'FTP password must be at least 8 characters.' };
	const userHomePrefix = `/home/${actor.username}`;
	const requestedPath = String(payload.path || '').trim();
	const homePath =
		requestedPath && (isAdminActor(actor) || requestedPath === userHomePrefix || requestedPath.startsWith(`${userHomePrefix}/`))
			? requestedPath
			: `${userHomePrefix}/web/${domain}/public_html`;
	db.prepare(
		'INSERT INTO ftp_accounts (id, owner, username, domain, path, password_hash, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
	).run(makeId('ftp'), actor.username, cleanUser, domain, homePath, hashPassword(rawPass), 'active', nowIso());
	appendAuditLog(db, `FTP account created: ${cleanUser} (${domain}) (sp-add-web-domain-ftp)`, 'file');
	return { ok: true, username: cleanUser, domain, path: homePath, owner: actor.username };
}

export function dbUpdateFtpAccount(
	id: string,
	payload: { path?: string; password?: string },
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; username: string; domain: string; path: string; owner: string; passwordChanged: boolean } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const row = db.prepare('SELECT * FROM ftp_accounts WHERE id = ?').get(id) as Record<string, unknown> | undefined;
	if (!row) return { ok: false, error: 'FTP account not found.' };
	if (!canAccessOwner(row.owner, actor)) return { ok: false, forbidden: true, error: 'Access denied.' };
	let passHash = String(row.password_hash || '');
	let passwordChanged = false;
	if (payload.password) {
		if (payload.password.length < 8) return { ok: false, error: 'FTP password must be at least 8 characters.' };
		passHash = hashPassword(payload.password);
		passwordChanged = true;
	}
	const userHomePrefix = `/home/${actor.username}`;
	const requestedPath = payload.path?.trim();
	if (requestedPath && !isAdminActor(actor) && requestedPath !== userHomePrefix && !requestedPath.startsWith(`${userHomePrefix}/`)) {
		return { ok: false, forbidden: true, error: 'FTP path must remain within your home directory.' };
	}
	const nextPath = requestedPath || String(row.path);
	db.prepare('UPDATE ftp_accounts SET path = ?, password_hash = ? WHERE id = ?').run(nextPath, passHash, id);
	appendAuditLog(db, `FTP account updated: ${row.username} (sp-change-web-domain-ftp-password)`, 'file');
	return {
		ok: true,
		username: String(row.username),
		domain: String(row.domain),
		path: nextPath,
		owner: String(row.owner || actor.username),
		passwordChanged,
	};
}

export function dbDeleteFtpAccount(
	id: string,
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; username: string; domain: string; owner: string } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const row = db.prepare('SELECT owner, username, domain FROM ftp_accounts WHERE id = ?').get(id) as
		| { owner: string; username: string; domain: string }
		| undefined;
	if (!row) return { ok: false, error: 'FTP account not found.' };
	if (!canAccessOwner(row.owner, actor)) return { ok: false, forbidden: true, error: 'Access denied.' };
	db.prepare('DELETE FROM ftp_accounts WHERE id = ?').run(id);
	appendAuditLog(db, `FTP account deleted: ${row.username} (sp-delete-web-domain-ftp)`, 'file');
	return { ok: true, username: row.username, domain: row.domain, owner: row.owner || actor.username };
}

// ============================================================
// REAL BACKUPS (CREATE / DOWNLOAD / RESTORE / DELETE)
// ============================================================

export function dbCreateRealBackup(
	label: string = 'Manual Full Snapshot',
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; id: string; filename: string; size: string; owner: string } {
	const db = getDb();
	const admin = isAdminActor(actor);
	const snapshot = admin
		? {
				serverSettings: getKv(db, 'server_settings'),
				domains: db.prepare('SELECT * FROM domains').all(),
				databases: db.prepare('SELECT * FROM databases').all(),
				dnsRecords: db.prepare('SELECT * FROM dns_records').all(),
				redirects: db.prepare('SELECT * FROM redirects').all(),
				cronJobs: db.prepare('SELECT * FROM cron_jobs').all(),
			}
		: {
				owner: actor.username,
				domains: db.prepare('SELECT * FROM domains WHERE owner = ?').all(actor.username),
				databases: db.prepare('SELECT * FROM databases WHERE owner = ?').all(actor.username),
				dnsRecords: db.prepare('SELECT * FROM dns_records WHERE owner = ?').all(actor.username),
				redirects: db.prepare('SELECT * FROM redirects WHERE owner = ?').all(actor.username),
				cronJobs: db.prepare('SELECT * FROM cron_jobs WHERE owner = ?').all(actor.username),
			};
	const archive = writeRealBackupArchive(snapshot, label, actor.username);
	const id = makeId('bkp');
	const createdAt = nowIso().slice(0, 16).replace('T', ' ');
	db.prepare(
		'INSERT INTO backups (id, owner, filename, size_bytes, size_label, backup_type, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
	).run(id, actor.username, archive.filename, archive.sizeBytes, archive.sizeLabel, label, createdAt);
	appendAuditLog(db, `Backup archive created: ${archive.filename} (${archive.sizeLabel}) (sp-backup-user)`, 'shield');
	return { ok: true, id, filename: archive.filename, size: archive.sizeLabel, owner: actor.username };
}

export function dbGetBackupById(
	id: string,
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { id: string; filename: string; owner: string; forbidden?: boolean } | null {
	const row = getDb().prepare('SELECT id, owner, filename FROM backups WHERE id = ?').get(id) as
		| { id: string; owner: string; filename: string }
		| undefined;
	if (!row) return null;
	if (!canAccessOwner(row.owner, actor)) return { ...row, forbidden: true };
	return row;
}

export function dbRestoreBackup(
	id: string,
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; filename: string; owner: string } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const row = db.prepare('SELECT owner, filename FROM backups WHERE id = ?').get(id) as
		| { owner: string; filename: string }
		| undefined;
	if (!row) return { ok: false, error: 'Backup record not found.' };
	if (!canAccessOwner(row.owner, actor)) return { ok: false, forbidden: true, error: 'Access denied.' };
	const readRes = readRealBackupArchive(row.filename);
	if (!readRes.ok) return readRes;
	restoreHomeFilesFromBackup(readRes.bundle.homeFiles, row.owner || actor.username);
	appendAuditLog(db, `Backup restored from ${row.filename} (sp-restore-user)`, 'shield');
	return { ok: true, filename: row.filename, owner: row.owner || actor.username };
}

export function dbDeleteBackup(
	id: string,
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
	options?: { deferDiskDelete?: boolean },
): { ok: true; filename: string; owner: string } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const row = db.prepare('SELECT owner, filename FROM backups WHERE id = ?').get(id) as
		| { owner: string; filename: string }
		| undefined;
	if (!row) return { ok: false, error: 'Backup not found.' };
	if (!canAccessOwner(row.owner, actor)) return { ok: false, forbidden: true, error: 'Access denied.' };
	if (!options?.deferDiskDelete) {
		removeRealBackupArchive(row.filename);
	}
	db.prepare('DELETE FROM backups WHERE id = ?').run(id);
	appendAuditLog(db, `Backup deleted: ${row.filename} (sp-delete-user-backup)`, 'shield');
	return { ok: true, filename: row.filename, owner: row.owner || actor.username };
}

// ============================================================
// DNS RECORDS & REDIRECTS (FULL CRUD)
// ============================================================

export function dbAddDnsRecord(
	payload: { domain: string; record: string; type: string; value: string; ttl?: number },
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; id: string; domain: string; record: string; type: string; value: string; ttl: number; owner: string } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const cleanDomain = validateDomainName(payload.domain);
	const cleanRec = String(payload.record || '').trim();
	const cleanVal = String(payload.value || '').trim();
	const allowedTypes = new Set(['A', 'AAAA', 'CNAME', 'TXT', 'MX', 'NS', 'SRV', 'CAA']);
	const type = String(payload.type || 'A').toUpperCase();
	if (!cleanDomain || !cleanRec || !cleanVal) return { ok: false, error: 'Domain, host record, and value are required.' };
	if (!allowedTypes.has(type)) return { ok: false, error: 'Unsupported DNS record type.' };
	if (!isAdminActor(actor)) {
		const domRow = db.prepare('SELECT owner FROM domains WHERE domain = ?').get(cleanDomain) as
			| { owner: string }
			| undefined;
		if (!domRow || !canAccessOwner(domRow.owner, actor)) {
			return { ok: false, forbidden: true, error: 'You do not own this DNS zone.' };
		}
	}
	const id = makeId('dns');
	const ttl = Math.max(60, Number(payload.ttl) || 14400);
	db.prepare('INSERT INTO dns_records (id, owner, domain, record, type, value, ttl) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
		id,
		actor.username,
		cleanDomain,
		cleanRec,
		type,
		cleanVal,
		ttl,
	);
	appendAuditLog(db, `DNS ${type} record added: ${cleanRec}.${cleanDomain} (sp-add-dns-record)`, 'globe');
	return { ok: true, id, domain: cleanDomain, record: cleanRec, type, value: cleanVal, ttl, owner: actor.username };
}

export function dbUpdateDnsRecord(
	id: string,
	payload: { record?: string; type?: string; value?: string; ttl?: number },
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; id: string; domain: string; record: string; type: string; value: string; ttl: number; owner: string } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const row = db.prepare('SELECT * FROM dns_records WHERE id = ?').get(id) as Record<string, unknown> | undefined;
	if (!row) return { ok: false, error: 'DNS record not found.' };
	if (!canAccessOwner(row.owner, actor)) return { ok: false, forbidden: true, error: 'Access denied.' };
	const nextRec = String(payload.record ?? row.record).trim();
	const nextType = String(payload.type ?? row.type).toUpperCase();
	const nextVal = String(payload.value ?? row.value).trim();
	const nextTtl = Math.max(60, Number(payload.ttl ?? row.ttl) || 14400);
	db.prepare('UPDATE dns_records SET record = ?, type = ?, value = ?, ttl = ? WHERE id = ?').run(
		nextRec,
		nextType,
		nextVal,
		nextTtl,
		id,
	);
	appendAuditLog(db, `DNS record updated: ${row.domain} (sp-change-dns-record)`, 'globe');
	return {
		ok: true,
		id,
		domain: String(row.domain),
		record: nextRec,
		type: nextType,
		value: nextVal,
		ttl: nextTtl,
		owner: String(row.owner || actor.username),
	};
}

export function dbDeleteDnsRecord(
	id: string,
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; id: string; domain: string; record: string; type: string; owner: string } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const row = db.prepare('SELECT owner, domain, record, type FROM dns_records WHERE id = ?').get(id) as
		| { owner: string; domain: string; record: string; type: string }
		| undefined;
	if (!row) return { ok: false, error: 'DNS record not found.' };
	if (!canAccessOwner(row.owner, actor)) return { ok: false, forbidden: true, error: 'Access denied.' };
	db.prepare('DELETE FROM dns_records WHERE id = ?').run(id);
	appendAuditLog(db, `DNS ${row.type} record deleted: ${row.record}.${row.domain} (sp-delete-dns-record)`, 'globe');
	return { ok: true, id, domain: row.domain, record: row.record, type: row.type, owner: row.owner || actor.username };
}

export function dbAddRedirect(
	payload: { source: string; target: string; code?: string },
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; source: string; target: string; code: string; owner: string } | { ok: false; error: string } {
	const db = getDb();
	const src = String(payload.source || '').trim();
	const tgt = String(payload.target || '').trim();
	if (!src || !tgt) return { ok: false, error: 'Both source and destination URLs are required.' };
	if (!/^https?:\/\//i.test(src) || !/^https?:\/\//i.test(tgt)) {
		return { ok: false, error: 'Source and target must begin with http:// or https://.' };
	}
	const code = payload.code === '302' ? '302' : '301';
	db.prepare('INSERT INTO redirects (id, owner, source, target, code) VALUES (?, ?, ?, ?, ?)').run(
		makeId('red'),
		actor.username,
		src,
		tgt,
		code,
	);
	appendAuditLog(db, `Redirect (${code}) added: ${src} -> ${tgt} (sp-add-web-domain-redirect)`, 'globe');
	return { ok: true, source: src, target: tgt, code, owner: actor.username };
}

export function dbDeleteRedirect(
	id: string,
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; source: string; owner: string } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const row = db.prepare('SELECT owner, source FROM redirects WHERE id = ?').get(id) as
		| { owner: string; source: string }
		| undefined;
	if (!row) return { ok: false, error: 'Redirect not found.' };
	if (!canAccessOwner(row.owner, actor)) return { ok: false, forbidden: true, error: 'Access denied.' };
	db.prepare('DELETE FROM redirects WHERE id = ?').run(id);
	appendAuditLog(db, `Redirect deleted: ${row.source} (sp-delete-web-domain-redirect)`, 'globe');
	return { ok: true, source: row.source, owner: row.owner || actor.username };
}

// ============================================================
// USERS, CRON JOBS, FIREWALL, SSH KEYS, ACCESS KEYS, SERVER
// ============================================================

export function dbAddUser(payload: {
	username: string;
	email: string;
	password?: string;
	role?: string;
	pkg?: string;
}): { ok: true; username: string; email: string; pkg: string } | { ok: false; error: string } {
	const db = getDb();
	const cleanUser = String(payload.username || '').trim().toLowerCase();
	const cleanEmail = validateEmailAddress(payload.email);
	if (!cleanUser || !/^[a-z0-9._-]{3,32}$/.test(cleanUser)) {
		return { ok: false, error: 'Enter a valid username (3-32 lowercase letters, numbers, dots, underscores, or hyphens).' };
	}
	if (!cleanEmail) return { ok: false, error: 'Enter a valid email address.' };
	if (db.prepare('SELECT id FROM users WHERE username = ?').get(cleanUser)) {
		return { ok: false, error: `User "${cleanUser}" already exists.` };
	}
	const rawPass = String(payload.password || '');
	const passHash = rawPass.length >= 8 ? hashPassword(rawPass) : '';
	const pkg = payload.pkg || 'default';
	db.prepare(
		'INSERT INTO users (id, username, email, role, pkg, status, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
	).run(makeId('usr'), cleanUser, cleanEmail, payload.role === 'Administrator' ? 'Administrator' : 'User', pkg, 'active', passHash, nowIso());
	appendAuditLog(db, `User created: ${cleanUser} (sp-add-user)`, 'user-plus');
	return { ok: true, username: cleanUser, email: cleanEmail, pkg };
}

export function dbToggleUserStatus(id: string): { ok: true; username?: string; newStatus?: string; skipped?: boolean } {
	const db = getDb();
	const row = db.prepare('SELECT username, status FROM users WHERE id = ?').get(id) as { username: string; status: string } | undefined;
	if (!row || row.username === 'admin') return { ok: true, skipped: true };
	const next = row.status === 'active' ? 'suspended' : 'active';
	db.prepare('UPDATE users SET status = ? WHERE id = ?').run(next, id);
	appendAuditLog(db, `User ${next}: ${row.username}`, 'user-plus');
	return { ok: true, username: row.username, newStatus: next };
}

export function dbDeleteUser(id: string): { ok: true; username?: string; skipped?: boolean } {
	const db = getDb();
	const row = db.prepare('SELECT username FROM users WHERE id = ?').get(id) as { username: string } | undefined;
	if (!row || row.username === 'admin') return { ok: true, skipped: true };
	db.prepare('DELETE FROM users WHERE id = ?').run(id);
	appendAuditLog(db, `User removed: ${row.username} (sp-delete-user)`, 'user-plus');
	return { ok: true, username: row.username };
}

export function dbAddCronJob(
	payload: { schedule: string; command: string; label?: string },
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; id: string; schedule: string; command: string; owner: string } | { ok: false; error: string } {
	const db = getDb();
	const schedule = String(payload.schedule || '').trim().replace(/\s+/g, ' ');
	const command = String(payload.command || '').trim();
	if (schedule.split(' ').length !== 5) return { ok: false, error: 'Enter a valid 5-field cron schedule (e.g. */15 * * * *).' };
	if (!command) return { ok: false, error: 'Command to execute is required.' };
	const label = String(payload.label || '').trim() || 'Custom Cron Task';
	const id = makeId('cron');
	db.prepare('INSERT INTO cron_jobs (id, owner, schedule, label, command, status) VALUES (?, ?, ?, ?, ?, ?)').run(
		id,
		actor.username,
		schedule,
		label,
		command,
		'active',
	);
	appendAuditLog(db, `Cron job scheduled: ${schedule} by ${actor.username} (sp-add-cron-job)`, 'file');
	return { ok: true, id, schedule, command, owner: actor.username };
}

export function dbToggleCronJob(
	id: string,
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; id: string; newStatus: string; owner: string } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const row = db.prepare('SELECT owner, label, status FROM cron_jobs WHERE id = ?').get(id) as
		| { owner: string; label: string; status: string }
		| undefined;
	if (!row) return { ok: false, error: 'Cron job not found.' };
	if (!canAccessOwner(row.owner, actor)) return { ok: false, forbidden: true, error: 'Access denied.' };
	const next = row.status === 'active' ? 'suspended' : 'active';
	db.prepare('UPDATE cron_jobs SET status = ? WHERE id = ?').run(next, id);
	appendAuditLog(db, `Cron job ${next}: ${row.label}`, 'file');
	return { ok: true, id, newStatus: next, owner: row.owner || actor.username };
}

export function dbDeleteCronJob(
	id: string,
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; id: string; owner: string } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const row = db.prepare('SELECT owner, label FROM cron_jobs WHERE id = ?').get(id) as
		| { owner: string; label: string }
		| undefined;
	if (!row) return { ok: false, error: 'Cron job not found.' };
	if (!canAccessOwner(row.owner, actor)) return { ok: false, forbidden: true, error: 'Access denied.' };
	db.prepare('DELETE FROM cron_jobs WHERE id = ?').run(id);
	appendAuditLog(db, `Cron job deleted: ${row.label} (sp-delete-cron-job)`, 'file');
	return { ok: true, id, owner: row.owner || actor.username };
}

export function dbAddFirewallRule(payload: {
	action?: string;
	protocol?: string;
	port: string;
	source?: string;
	comment?: string;
}): { ok: true; id: string; action: string; protocol: string; port: string; source: string; comment: string } | { ok: false; error: string } {
	const db = getDb();
	const port = String(payload.port || '').trim();
	if (!/^[0-9,:-]+$/.test(port)) return { ok: false, error: 'Enter a valid port or port range (e.g. 8080 or 80,443).' };
	const action = payload.action === 'DROP' ? 'DROP' : 'ACCEPT';
	const protocol = payload.protocol === 'UDP' ? 'UDP' : 'TCP';
	const source = String(payload.source || '0.0.0.0/0').trim();
	const comment = String(payload.comment || 'Custom Rule').trim();
	const id = makeId('fw');
	db.prepare(
		'INSERT INTO firewall_rules (id, action, protocol, port, source, comment, enabled) VALUES (?, ?, ?, ?, ?, ?, 1)',
	).run(id, action, protocol, port, source, comment);
	appendAuditLog(db, `Firewall rule added: ${action} ${protocol}/${port} (sp-add-firewall-rule)`, 'shield');
	return { ok: true, id, action, protocol, port, source, comment };
}

export function dbToggleFirewallRule(id: string): { ok: true; id: string; port?: string; enabled?: boolean; skipped?: boolean } {
	const db = getDb();
	const row = db.prepare('SELECT port, enabled FROM firewall_rules WHERE id = ?').get(id) as { port: string; enabled: number } | undefined;
	if (!row) return { ok: true, id, skipped: true };
	const next = row.enabled ? 0 : 1;
	db.prepare('UPDATE firewall_rules SET enabled = ? WHERE id = ?').run(next, id);
	appendAuditLog(db, `Firewall rule ${next ? 'enabled' : 'suspended'} for port ${row.port}`, 'shield');
	return { ok: true, id, port: row.port, enabled: Boolean(next) };
}

export function dbDeleteFirewallRule(id: string): { ok: true; id: string; port?: string; skipped?: boolean } {
	const db = getDb();
	const row = db.prepare('SELECT port FROM firewall_rules WHERE id = ?').get(id) as { port: string } | undefined;
	if (!row) return { ok: true, id, skipped: true };
	db.prepare('DELETE FROM firewall_rules WHERE id = ?').run(id);
	appendAuditLog(db, `Firewall rule deleted for port ${row.port} (sp-delete-firewall-rule)`, 'shield');
	return { ok: true, id, port: row.port };
}

export function dbAddFirewallBan(payload: {
	ip: string;
	chain?: string;
	reason?: string;
}): { ok: true; id: string; ip: string; chain: string } | { ok: false; error: string } {
	const db = getDb();
	const cleanIp = validateIpv4(payload.ip);
	if (!cleanIp) return { ok: false, error: 'Enter a valid IPv4 address to ban.' };
	if (db.prepare('SELECT id FROM firewall_bans WHERE ip = ?').get(cleanIp)) {
		return { ok: false, error: `IP "${cleanIp}" is already banned.` };
	}
	const chain = String(payload.chain || 'SSH').toUpperCase();
	const id = makeId('ban');
	db.prepare('INSERT INTO firewall_bans (id, ip, chain, reason, banned_at) VALUES (?, ?, ?, ?, ?)').run(
		id,
		cleanIp,
		chain,
		String(payload.reason || 'Manual block').trim(),
		shortTime(),
	);
	appendAuditLog(db, `IP banned (${chain}): ${cleanIp} (sp-add-firewall-ban)`, 'shield');
	return { ok: true, id, ip: cleanIp, chain };
}

export function dbRemoveFirewallBan(id: string): { ok: true; id: string; ip?: string; chain?: string; skipped?: boolean } {
	const db = getDb();
	const row = db.prepare('SELECT ip, chain FROM firewall_bans WHERE id = ?').get(id) as
		| { ip: string; chain: string }
		| undefined;
	if (!row) return { ok: true, id, skipped: true };
	db.prepare('DELETE FROM firewall_bans WHERE id = ?').run(id);
	appendAuditLog(db, `IP unbanned: ${row.ip} (sp-delete-firewall-ban)`, 'shield');
	return { ok: true, id, ip: row.ip, chain: row.chain };
}

export function dbAddSshKey(
	payload: { username?: string; label: string; publicKey: string },
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; id: string; username: string; label: string; publicKey: string } | { ok: false; error: string } {
	const db = getDb();
	const pub = String(payload.publicKey || '').trim();
	if (!/^(ssh-ed25519|ssh-rsa|ecdsa-sha2-nistp256)\s+[A-Za-z0-9+/=]+/.test(pub)) {
		return { ok: false, error: 'Enter a valid OpenSSH public key (ssh-ed25519, ssh-rsa, or ecdsa).' };
	}
	const keyType = pub.split(/\s+/)[0];
	const label = String(payload.label || '').trim() || pub.split(/\s+/)[2] || 'SSH Key';
	const fingerprint = `SHA256:${crypto.createHash('sha256').update(pub).digest('base64').slice(0, 24)}`;
	const targetUser = isAdminActor(actor) ? payload.username || actor.username : actor.username;
	const id = makeId('ssh');
	db.prepare(
		'INSERT INTO ssh_keys (id, username, label, key_type, fingerprint, public_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
	).run(id, targetUser, label, keyType, fingerprint, pub, nowIso());
	appendAuditLog(db, `SSH key authorized: ${label} for ${targetUser} (sp-add-user-ssh-key)`, 'shield');
	return { ok: true, id, username: targetUser, label, publicKey: pub };
}

export function dbDeleteSshKey(
	id: string,
	actor: ActorContext = DEFAULT_ADMIN_ACTOR,
): { ok: true; id: string; username: string; label: string } | { ok: false; forbidden?: boolean; error: string } {
	const db = getDb();
	const row = db.prepare('SELECT username, label FROM ssh_keys WHERE id = ?').get(id) as
		| { username: string; label: string }
		| undefined;
	if (!row) return { ok: false, error: 'SSH key not found.' };
	if (!canAccessOwner(row.username, actor)) return { ok: false, forbidden: true, error: 'Access denied.' };
	db.prepare('DELETE FROM ssh_keys WHERE id = ?').run(id);
	appendAuditLog(db, `SSH key revoked: ${row.label} (sp-delete-user-ssh-key)`, 'shield');
	return { ok: true, id, username: row.username, label: row.label };
}

export function dbAddAccessKey(payload: { permissions?: string; comment?: string }): {
	ok: true;
	accessKey: string;
	secretKey: string;
	permissions: string;
} {
	const db = getDb();
	const pair = generateApiKeyPair();
	const perms = String(payload.permissions || 'sync-dns-cluster,list-resources').trim();
	const comment = String(payload.comment || 'REST API Automation').trim();
	db.prepare(
		'INSERT INTO access_keys (id, access_key, secret_hash, permissions, comment, created_at) VALUES (?, ?, ?, ?, ?, ?)',
	).run(makeId('akey'), pair.accessKey, pair.secretHash, perms, comment, nowIso());
	appendAuditLog(db, `API access key generated: ${pair.accessKey} (sp-add-access-key)`, 'shield');
	return { ok: true, accessKey: pair.accessKey, secretKey: pair.secretKey, permissions: perms };
}

export function dbDeleteAccessKey(id: string): { ok: true; accessKey?: string; skipped?: boolean } {
	const db = getDb();
	const row = db.prepare('SELECT access_key FROM access_keys WHERE id = ?').get(id) as { access_key: string } | undefined;
	if (!row) return { ok: true, skipped: true };
	db.prepare('DELETE FROM access_keys WHERE id = ?').run(id);
	appendAuditLog(db, `API access key revoked: ${row.access_key} (sp-delete-access-key)`, 'shield');
	return { ok: true, accessKey: row.access_key };
}

export function dbRestartService(id: string): { ok: true; serviceName?: string; skipped?: boolean } {
	const db = getDb();
	const row = db.prepare('SELECT name FROM services WHERE id = ?').get(id) as { name: string } | undefined;
	if (!row) return { ok: true, skipped: true };
	db.prepare('UPDATE services SET status = ?, uptime = ? WHERE id = ?').run('running', '0m (restarted)', id);
	appendAuditLog(db, `Service restarted: ${row.name} (sp-restart-service)`, 'shield');
	return { ok: true, serviceName: row.name };
}

export function dbToggleService(id: string): { ok: true; serviceName?: string; newStatus?: string; skipped?: boolean } {
	const db = getDb();
	const row = db.prepare('SELECT name, status FROM services WHERE id = ?').get(id) as { name: string; status: string } | undefined;
	if (!row) return { ok: true, skipped: true };
	const next = row.status === 'running' ? 'stopped' : 'running';
	db.prepare('UPDATE services SET status = ?, uptime = ? WHERE id = ?').run(next, next === 'running' ? '0m' : 'Stopped', id);
	appendAuditLog(db, `Service ${next === 'running' ? 'started' : 'stopped'}: ${row.name} (sp-${next === 'running' ? 'start' : 'stop'}-service)`, 'shield');
	return { ok: true, serviceName: row.name, newStatus: next };
}

export function dbBulkServices(ids: string[], action: string): { ok: true; services: string[] } {
	const db = getDb();
	const services: string[] = [];
	for (const id of ids) {
		const row = db.prepare('SELECT name FROM services WHERE id = ?').get(id) as { name: string } | undefined;
		if (!row) continue;
		services.push(row.name);
		if (action === 'restart') dbRestartService(id);
		else if (action === 'stop') {
			db.prepare('UPDATE services SET status = ?, uptime = ? WHERE id = ?').run('stopped', 'Stopped', id);
		} else if (action === 'start') {
			db.prepare('UPDATE services SET status = ?, uptime = ? WHERE id = ?').run('running', '0m', id);
		}
	}
	if (services.length) appendAuditLog(db, `Bulk service action (${action}) applied to ${services.length} service(s)`, 'shield');
	return { ok: true, services };
}

export function dbSaveServiceConfig(id: string, configContent: string): { ok: true; serviceName?: string; skipped?: boolean } {
	const db = getDb();
	const row = db.prepare('SELECT name FROM services WHERE id = ?').get(id) as { name: string } | undefined;
	if (!row) return { ok: true, skipped: true };
	db.prepare('UPDATE services SET config_content = ?, status = ?, uptime = ? WHERE id = ?').run(String(configContent || ''), 'running', '0m (reloaded)', id);
	appendAuditLog(db, `Service config saved & reloaded: ${row.name} (sp-restart-service)`, 'file');
	return { ok: true, serviceName: row.name };
}

export function dbUpdateServerSettings(payload: Record<string, unknown>): {
	ok: true;
	host: string;
	panelPort: number;
	hostChanged: boolean;
} | { ok: false; error: string } {
	const db = getDb();
	const port = Number(payload.panelPort);
	if (!Number.isInteger(port) || port < 1024 || port > 65535) {
		return { ok: false, error: 'Control panel port must be between 1024 and 65535.' };
	}
	const host = String(payload.host || '').trim();
	if (!host || !/^[a-z0-9.-]+$/i.test(host)) {
		return { ok: false, error: 'Enter a valid server hostname.' };
	}
	const prev = JSON.parse(getKv(db, 'server_settings') || JSON.stringify(DEFAULT_SERVER_SETTINGS));
	const hostChanged = prev.host !== host;
	const next = { ...prev, ...payload, host, panelPort: port };
	setKv(db, 'server_settings', JSON.stringify(next));
	appendAuditLog(db, `Server configuration saved (${host}:${port}) (sp-change-sys-config-value)`, 'shield');
	return { ok: true, host, panelPort: port, hostChanged };
}

export function dbRunServerMaintenance(action: string): { ok: true; action: string } {
	const db = getDb();
	const labels: Record<string, string> = {
		'clear-cache': 'FastCGI & NGINX proxy cache purged (sp-purge-nginx-cache)',
		'reload-services': 'Core server daemons reloaded (sp-restart-web)',
		'sync-ssl': 'Panel TLS host certificates synced (sp-update-host-certificate)',
		'sync-dns-cluster': 'Remote DNS cluster zones synchronized (sp-sync-dns-cluster)',
		'run-queue': 'System background queue processed (sp-update-sys-queue)',
	};
	appendAuditLog(db, labels[action] || `Server maintenance executed: ${action}`, 'shield');
	return { ok: true, action };
}

export function dbRebootServer(): { ok: true } {
	const db = getDb();
	db.prepare('UPDATE services SET status = ?, uptime = ?').run('running', '0m (rebooted)');
	appendAuditLog(db, 'Server reboot sequence logged (sp-restart-system)', 'shield');
	return { ok: true };
}

export function dbAddSystemIp(payload: { ip: string; iface?: string; status?: string }): {
	ok: true;
	ip: string;
	iface: string;
	netmask: string;
} | { ok: false; error: string } {
	const db = getDb();
	const cleanIp = validateIpv4(payload.ip);
	if (!cleanIp) return { ok: false, error: 'Enter a valid IPv4 address.' };
	if (db.prepare('SELECT id FROM system_ips WHERE ip = ?').get(cleanIp)) {
		return { ok: false, error: `IP "${cleanIp}" already exists.` };
	}
	const iface = String(payload.iface || 'eth0').trim().replace(/[^a-z0-9.:_-]/gi, '') || 'eth0';
	const netmask = '255.255.255.0';
	db.prepare(
		'INSERT INTO system_ips (id, ip, iface, netmask, nat, status, owner) VALUES (?, ?, ?, ?, ?, ?, ?)',
	).run(makeId('ip'), cleanIp, iface, netmask, '', payload.status === 'dedicated' ? 'dedicated' : 'shared', 'admin');
	appendAuditLog(db, `System IP added: ${cleanIp} on ${iface} (sp-add-sys-ip)`, 'globe');
	return { ok: true, ip: cleanIp, iface, netmask };
}

export function dbDeleteSystemIp(id: string): { ok: true; ip?: string; skipped?: boolean } {
	const db = getDb();
	const count = (db.prepare('SELECT COUNT(*) as c FROM system_ips').get() as { c: number }).c;
	if (count <= 1) return { ok: true, skipped: true };
	const row = db.prepare('SELECT ip FROM system_ips WHERE id = ?').get(id) as { ip: string } | undefined;
	if (!row) return { ok: true, skipped: true };
	db.prepare('DELETE FROM system_ips WHERE id = ?').run(id);
	appendAuditLog(db, `System IP removed: ${row.ip} (sp-delete-sys-ip)`, 'globe');
	return { ok: true, ip: row.ip };
}

export function dbAddPackage(payload: { name: string; diskQuota?: string; bandwidth?: string }): {
	ok: true;
	name: string;
} | { ok: false; error: string } {
	const db = getDb();
	const name = String(payload.name || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
	if (!name) return { ok: false, error: 'Enter a valid package name.' };
	if (db.prepare('SELECT id FROM user_packages WHERE name = ?').get(name)) {
		return { ok: false, error: `Package "${name}" already exists.` };
	}
	db.prepare(
		'INSERT INTO user_packages (id, name, web_domains, mail_accounts, databases, disk_quota, bandwidth, backups) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
	).run(makeId('pkg'), name, '25', '50', '20', String(payload.diskQuota || '50 GB').trim(), String(payload.bandwidth || '500 GB').trim(), 5);
	appendAuditLog(db, `Hosting package created: ${name} (sp-add-user-package)`, 'file');
	return { ok: true, name };
}

export function dbDeletePackage(id: string): { ok: true; name?: string; skipped?: boolean } {
	const db = getDb();
	const row = db.prepare('SELECT name FROM user_packages WHERE id = ?').get(id) as { name: string } | undefined;
	if (!row || row.name === 'default') return { ok: true, skipped: true };
	db.prepare('DELETE FROM user_packages WHERE id = ?').run(id);
	appendAuditLog(db, `Hosting package removed: ${row.name} (sp-delete-user-package)`, 'file');
	return { ok: true, name: row.name };
}

export function dbApplyUpdates(pkgId: string | null): { ok: true; pkgName?: string } {
	const db = getDb();
	if (pkgId) {
		const row = db.prepare('SELECT pkg, latest_ver FROM system_updates WHERE id = ?').get(pkgId) as { pkg: string; latest_ver: string } | undefined;
		if (!row) return { ok: true };
		db.prepare('UPDATE system_updates SET current_ver = latest_ver, status = ? WHERE id = ?').run('up-to-date', pkgId);
		appendAuditLog(db, `Package updated: ${row.pkg} -> ${row.latest_ver}`, 'shield');
		return { ok: true, pkgName: row.pkg };
	}
	db.prepare('UPDATE system_updates SET current_ver = latest_ver, status = ? WHERE status = ?').run('up-to-date', 'update-available');
	appendAuditLog(db, 'All system packages updated (sp-update-sys-hestia-all)', 'shield');
	return { ok: true };
}

export function dbAckAlert(id: string): void {
	const db = getDb();
	db.prepare('UPDATE alerts SET acknowledged = 1 WHERE id = ?').run(id);
}
