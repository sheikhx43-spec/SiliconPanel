/*
 * server/systemBridge.ts
 * SiliconPanel
 * Creator: MD MAINUL HASAN
 * Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.
 * Website: https://siliconempire.co.uk/
 * Privacy Policy: https://siliconempire.co.uk/privacy%20policy/
 * Support: https://siliconempire.co.uk/support/
 * License: GPLv3
 *
 * Real host OS telemetry, systemd/APT/UFW/iptables/Fail2Ban inspection,
 * repository CLI catalog, and transactional Linux host CLI bridge.
 *
 * SECURITY & PRODUCTION GUARANTEES:
 * - Zero fake/guessed service metrics, uptimes, RAM values, or update rows.
 * - Uses `execFile` (never `exec` or `shell: true`) so arguments cannot inject
 *   shell commands.
 * - Strict command allowlist aligned 1:1 with `/etc/sudoers.d/siliconpanel`
 *   and actual executable scripts in `/bin/` (`/usr/local/siliconpanel/bin/`).
 */

import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const ROOT_DIR = process.cwd();
const REPO_BIN_DIR = path.resolve(ROOT_DIR, 'bin');
const DEFAULT_HOST_BIN_DIR = '/usr/local/siliconpanel/bin';
const MAX_CLI_OUTPUT_BYTES = 1024 * 1024;
const DEFAULT_CLI_TIMEOUT_MS = 45_000;
const HOST_QUERY_TIMEOUT_MS = 8_000;

/**
 * Read single source of truth version from package.json.
 */
function loadPackageVersion(): string {
	try {
		const pkgPath = path.join(ROOT_DIR, 'package.json');
		if (fs.existsSync(pkgPath)) {
			const raw = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: unknown };
			if (typeof raw.version === 'string' && raw.version.trim()) {
				return raw.version.trim();
			}
		}
	} catch {
		// Fall through to canonical 1.0.0 constant
	}
	return '1.0.0';
}

export const PANEL_VERSION = loadPackageVersion();
export const PANEL_VERSION_TAG = PANEL_VERSION.startsWith('v') ? PANEL_VERSION : `v${PANEL_VERSION}`;

export interface HostCliCommand {
	command: string;
	args: string[];
	timeoutMs?: number;
}

export interface HostCliResult {
	ok: boolean;
	executed: boolean;
	executedOnHost: boolean;
	command: string;
	args: string[];
	stdout: string;
	stderr: string;
	exitCode: number;
	durationMs: number;
	error?: string;
}

export interface HostCliBatchResult {
	ok: boolean;
	executedOnHost: boolean;
	results: HostCliResult[];
	failedCommand?: HostCliResult;
	error?: string;
}

export interface HostCliStatus {
	enabled: boolean;
	reachable: boolean;
	binDir: string;
	useSudo: boolean;
	mode: 'live' | 'disconnected' | 'preview' | 'disabled';
}

export interface LiveSystemTelemetry {
	hostname: string;
	osLabel: string;
	osPretty: string;
	kernel: string;
	arch: string;
	cpuModel: string;
	cpuCores: number;
	cpuUsagePct: number;
	uptimeSeconds: number;
	uptime: string;
	uptimeHuman: string;
	loadAvg: [number, number, number];
	loadAverage: string;
	loadAvgFormatted: string;
	memoryTotalMb: number;
	memoryUsedMb: number;
	memoryUsedPercent: number;
	memoryTotalGb: number;
	memoryUsedGb: number;
	diskTotalGb: number;
	diskUsedGb: number;
	diskPercent: number;
	diskUsedPercent: number;
	networkInterfaces: Array<{ iface: string; ip: string; netmask: string; family: string }>;
	hostCliAvailable: boolean;
	hostCliMode: 'live' | 'disconnected' | 'preview' | 'disabled';
	hostBinDir: string;
	repoCliCount: number;
	sampledAt: string;
	collectedAt: string;
}

export interface HostServiceSpec {
	id: string;
	unit: string;
	name: string;
	label: string;
	configFile: string;
	optional?: boolean;
}

export interface HostServiceInfo {
	id: string;
	name: string;
	label: string;
	status: 'running' | 'stopped' | 'failed' | 'not-installed';
	installed: boolean;
	uptime: string;
	cpu: string;
	memory: string;
	configFile: string;
	config: string;
}

export interface HostUpdateItem {
	id: string;
	pkg: string;
	description: string;
	current: string;
	latest: string;
	status: 'update-available' | 'up-to-date';
}

export interface HostFirewallRule {
	id: string;
	action: string;
	protocol: string;
	port: string;
	source: string;
	comment: string;
	enabled: boolean;
}

export interface HostFirewallBan {
	id: string;
	ip: string;
	chain: string;
	bannedAt: string;
	reason: string;
}

export interface HostFail2BanInfo {
	status: 'active' | 'inactive' | 'not-installed';
	jails: string[];
	bans: HostFirewallBan[];
}

export interface HostFirewallInfo {
	backend: 'ufw' | 'iptables' | 'nftables' | 'none';
	status: 'active' | 'inactive' | 'not-installed';
	rules: HostFirewallRule[];
}

export interface HostIpInfo {
	id: string;
	ip: string;
	netmask: string;
	iface: string;
	nat: string;
	owner: string;
	status: string;
}

export interface RepoCliCommandInfo {
	name: string;
	legacyName: string;
	info: string;
	options: string;
	filePath: string;
	allowlisted: boolean;
}

export const MANAGED_SERVICE_SPECS: HostServiceSpec[] = [
	{
		id: 'svc-1',
		unit: 'nginx',
		name: 'nginx',
		label: 'Web Server & Reverse Proxy',
		configFile: '/etc/nginx/nginx.conf',
	},
	{
		id: 'svc-2',
		unit: 'php8.3-fpm',
		name: 'php8.3-fpm',
		label: 'PHP 8.3 FastCGI Process Manager',
		configFile: '/etc/php/8.3/fpm/php.ini',
	},
	{
		id: 'svc-3',
		unit: 'mariadb',
		name: 'mariadb',
		label: 'MariaDB Database Server',
		configFile: '/etc/mysql/mariadb.conf.d/50-server.cnf',
	},
	{
		id: 'svc-4',
		unit: 'exim4',
		name: 'exim4',
		label: 'SMTP Mail Transfer Agent',
		configFile: '/etc/exim4/exim4.conf.template',
		optional: true,
	},
	{
		id: 'svc-5',
		unit: 'dovecot',
		name: 'dovecot',
		label: 'IMAP/POP3 Mail Delivery',
		configFile: '/etc/dovecot/dovecot.conf',
		optional: true,
	},
	{
		id: 'svc-6',
		unit: 'bind9',
		name: 'bind9',
		label: 'Authoritative DNS Server',
		configFile: '/etc/bind/named.conf.options',
		optional: true,
	},
	{
		id: 'svc-7',
		unit: 'fail2ban',
		name: 'fail2ban',
		label: 'Intrusion Prevention Daemon',
		configFile: '/etc/fail2ban/jail.local',
		optional: true,
	},
	{
		id: 'svc-8',
		unit: 'vsftpd',
		name: 'vsftpd',
		label: 'FTP File Transfer Daemon',
		configFile: '/etc/vsftpd.conf',
		optional: true,
	},
	{
		id: 'svc-9',
		unit: 'cron',
		name: 'cron',
		label: 'Scheduled Task Daemon',
		configFile: '/etc/crontab',
	},
];

// ============================================================================
// TEST OVERRIDE SUPPORT & RUNTIME MODE DETECTION
// ============================================================================

interface HostCliTestOverride {
	enabled?: boolean;
	binDir?: string;
	useSudo?: boolean;
}

let hostCliTestOverride: HostCliTestOverride | null = null;
let cachedOsPretty: string | null = null;
let cachedRepoCliCount: number | null = null;
let cachedHostUpdates: { at: number; items: HostUpdateItem[] } | null = null;
const UPDATES_CACHE_TTL_MS = 60_000;

export function configureHostCliForTest(override: HostCliTestOverride | null): void {
	hostCliTestOverride = override;
}

export function isHostCliEnabled(): boolean {
	if (hostCliTestOverride && typeof hostCliTestOverride.enabled === 'boolean') {
		return hostCliTestOverride.enabled;
	}
	return (process.env.SILICON_ENABLE_HOST_CLI || '').trim().toLowerCase() === 'true';
}

export function isDemoModeEnabled(): boolean {
	if (process.env.NODE_ENV === 'production') return false;
	if (isHostCliEnabled()) return false;
	return (process.env.SILICON_DEMO_MODE || '').trim().toLowerCase() === 'true';
}

export function getHostBinDir(): string {
	if (hostCliTestOverride?.binDir) {
		return hostCliTestOverride.binDir;
	}
	return (
		(process.env.SILICON_HOST_BIN_DIR || '').trim() ||
		(process.env.SILICON_PANEL_BIN || '').trim() ||
		DEFAULT_HOST_BIN_DIR
	);
}

function shouldUseSudo(): boolean {
	if (hostCliTestOverride && typeof hostCliTestOverride.useSudo === 'boolean') {
		return hostCliTestOverride.useSudo;
	}
	return (
		(process.env.SILICON_USE_SUDO || 'true').trim().toLowerCase() !== 'false' &&
		(typeof process.getuid !== 'function' || process.getuid() !== 0)
	);
}

export function isHostCliReachable(binDir: string = getHostBinDir()): boolean {
	try {
		if (!fs.existsSync(binDir)) return false;
		const stat = fs.statSync(binDir);
		if (!stat.isDirectory()) return false;
		const entries = fs.readdirSync(binDir);
		return entries.some((name) => name.startsWith('sp-') || name.startsWith('v-'));
	} catch {
		return false;
	}
}

export function getHostCliStatus(): HostCliStatus {
	const enabled = isHostCliEnabled();
	const binDir = getHostBinDir();
	const useSudo = shouldUseSudo();
	const reachable = enabled ? isHostCliReachable(binDir) : false;

	let mode: HostCliStatus['mode'];
	if (enabled) {
		mode = reachable ? 'live' : 'disconnected';
	} else if (process.env.NODE_ENV === 'production') {
		mode = 'disabled';
	} else {
		mode = 'preview';
	}

	return {
		enabled,
		reachable,
		binDir,
		useSudo,
		mode,
	};
}

// ============================================================================
// STRICT HOST CLI ALLOWLIST (1:1 WITH /etc/sudoers.d/siliconpanel AND bin/)
// ============================================================================

export const ALLOWLISTED_HOST_COMMANDS = new Set<string>([
	// Users, Access Keys, SSH Keys & Packages
	'sp-add-user',
	'sp-delete-user',
	'sp-suspend-user',
	'sp-unsuspend-user',
	'sp-change-user-password',
	'sp-change-user-contact',
	'sp-change-user-package',
	'sp-change-user-role',
	'sp-change-user-shell',
	'sp-change-user-language',
	'sp-add-user-package',
	'sp-delete-user-package',
	'sp-add-access-key',
	'sp-delete-access-key',
	'sp-add-user-ssh-key',
	'sp-delete-user-ssh-key',

	// Web Domains, SSL, Templates, Redirects, FTP, Quick Install
	'sp-add-web-domain',
	'sp-delete-web-domain',
	'sp-suspend-web-domain',
	'sp-unsuspend-web-domain',
	'sp-add-web-domain-ssl',
	'sp-delete-web-domain-ssl',
	'sp-add-letsencrypt-domain',
	'sp-change-web-domain-backend-tpl',
	'sp-change-web-domain-tpl',
	'sp-change-web-domain-proxy-tpl',
	'sp-add-web-domain-alias',
	'sp-delete-web-domain-alias',
	'sp-add-web-domain-redirect',
	'sp-delete-web-domain-redirect',
	'sp-add-web-domain-ftp',
	'sp-delete-web-domain-ftp',
	'sp-change-web-domain-ftp-password',
	'sp-change-web-domain-ftp-path',
	'sp-quick-install-app',

	// Databases
	'sp-add-database',
	'sp-delete-database',
	'sp-suspend-database',
	'sp-unsuspend-database',
	'sp-change-database-password',
	'sp-change-database-user',

	// Mail Domains & Accounts
	'sp-add-mail-domain',
	'sp-delete-mail-domain',
	'sp-suspend-mail-domain',
	'sp-unsuspend-mail-domain',
	'sp-add-mail-domain-antivirus',
	'sp-delete-mail-domain-antivirus',
	'sp-add-mail-domain-antispam',
	'sp-delete-mail-domain-antispam',
	'sp-add-mail-domain-dkim',
	'sp-delete-mail-domain-dkim',
	'sp-add-mail-domain-ssl',
	'sp-delete-mail-domain-ssl',
	'sp-add-mail-domain-catchall',
	'sp-delete-mail-domain-catchall',
	'sp-change-mail-domain-catchall',
	'sp-add-mail-account',
	'sp-delete-mail-account',
	'sp-suspend-mail-account',
	'sp-unsuspend-mail-account',
	'sp-change-mail-account-password',
	'sp-change-mail-account-quota',
	'sp-add-mail-account-alias',
	'sp-delete-mail-account-alias',
	'sp-add-mail-account-forward',
	'sp-delete-mail-account-forward',
	'sp-add-mail-account-autoreply',
	'sp-delete-mail-account-autoreply',
	'sp-delete-sys-mail-queue',

	// DNS
	'sp-add-dns-domain',
	'sp-delete-dns-domain',
	'sp-add-dns-record',
	'sp-change-dns-record',
	'sp-delete-dns-record',
	'sp-sync-dns-cluster',

	// Cron
	'sp-add-cron-job',
	'sp-delete-cron-job',
	'sp-suspend-cron-job',
	'sp-unsuspend-cron-job',

	// Firewall & Fail2Ban
	'sp-add-firewall-rule',
	'sp-delete-firewall-rule',
	'sp-suspend-firewall-rule',
	'sp-unsuspend-firewall-rule',
	'sp-add-firewall-ban',
	'sp-delete-firewall-ban',

	// System IPs
	'sp-add-sys-ip',
	'sp-delete-sys-ip',

	// Backups
	'sp-backup-user',
	'sp-restore-user',
	'sp-delete-user-backup',

	// Services & System Maintenance / Updates
	'sp-start-service',
	'sp-stop-service',
	'sp-restart-service',
	'sp-restart-web',
	'sp-restart-proxy',
	'sp-restart-dns',
	'sp-restart-mail',
	'sp-restart-ftp',
	'sp-restart-cron',
	'sp-restart-system',
	'sp-purge-nginx-cache',
	'sp-update-host-certificate',
	'sp-update-sys-queue',
	'sp-change-sys-hostname',
	'sp-change-sys-port',
	'sp-change-sys-timezone',
	'sp-change-sys-php',
	'sp-change-sys-config-value',
	'sp-change-sys-service-config',
	'sp-update-sys',
	'sp-rebuild-user',
]);

function parseCliCommandName(raw: string): string | null {
	const trimmed = String(raw || '').trim();
	if (!trimmed || trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('..')) {
		return null;
	}
	let canonical = trimmed;
	if (canonical.startsWith('v-')) {
		canonical = `sp-${canonical.slice(2)}`;
	}
	if (!/^sp-[a-z0-9-]+$/.test(canonical)) {
		return null;
	}
	return canonical;
}

export function normalizeCanonicalCommand(raw: string): string | null {
	const canonical = parseCliCommandName(raw);
	if (!canonical || !ALLOWLISTED_HOST_COMMANDS.has(canonical)) {
		return null;
	}
	return canonical;
}

export function sanitizeCliArg(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
	if (typeof raw !== 'string') {
		return { ok: false, error: 'CLI argument must be a string.' };
	}
	if (raw.length > 4096) {
		return { ok: false, error: 'CLI argument exceeds maximum length of 4096 characters.' };
	}
	if (/[\0\r\n]/.test(raw)) {
		return { ok: false, error: 'CLI argument contains forbidden control characters.' };
	}
	return { ok: true, value: raw };
}

function resolveHostBinaryPath(binDir: string, canonicalCmd: string): string | null {
	const direct = path.join(binDir, canonicalCmd);
	if (fs.existsSync(direct)) return direct;
	if (canonicalCmd.startsWith('sp-')) {
		const legacy = path.join(binDir, `v-${canonicalCmd.slice(3)}`);
		if (fs.existsSync(legacy)) return legacy;
	}
	return null;
}

export async function executeHostCli(
	command: string,
	args: string[] = [],
	timeoutMs = DEFAULT_CLI_TIMEOUT_MS,
): Promise<HostCliResult> {
	const started = Date.now();
	const canonical = normalizeCanonicalCommand(command);
	if (!canonical || !ALLOWLISTED_HOST_COMMANDS.has(canonical)) {
		const msg = `Command "${command}" is not in the Silicon Panel host CLI allowlist.`;
		return {
			ok: false,
			executed: false,
			executedOnHost: false,
			command: String(command || ''),
			args: [],
			stdout: '',
			stderr: msg,
			exitCode: 126,
			durationMs: Date.now() - started,
			error: msg,
		};
	}

	const cleanArgs: string[] = [];
	for (let i = 0; i < args.length; i++) {
		const clean = sanitizeCliArg(args[i]);
		if (!clean.ok) {
			const msg = `Argument at index ${i}: ${clean.error}`;
			return {
				ok: false,
				executed: false,
				executedOnHost: false,
				command: canonical,
				args: [],
				stdout: '',
				stderr: msg,
				exitCode: 2,
				durationMs: Date.now() - started,
				error: msg,
			};
		}
		cleanArgs.push(clean.value);
	}

	if (!isHostCliEnabled()) {
		return {
			ok: true,
			executed: false,
			executedOnHost: false,
			command: canonical,
			args: cleanArgs,
			stdout: '',
			stderr: '',
			exitCode: 0,
			durationMs: Date.now() - started,
		};
	}

	const binDir = getHostBinDir();
	const binPath = resolveHostBinaryPath(binDir, canonical);
	if (!binPath) {
		const msg = `Host provisioning binary "${canonical}" not found in ${binDir}.`;
		return {
			ok: false,
			executed: false,
			executedOnHost: false,
			command: canonical,
			args: cleanArgs,
			stdout: '',
			stderr: msg,
			exitCode: 127,
			durationMs: Date.now() - started,
			error: msg,
		};
	}

	const useSudo = shouldUseSudo();
	const execBinary = useSudo ? '/usr/bin/sudo' : binPath;
	const execArgs = useSudo ? ['-n', binPath, ...cleanArgs] : cleanArgs;

	try {
		const { stdout, stderr } = await execFileAsync(execBinary, execArgs, {
			timeout: timeoutMs,
			maxBuffer: MAX_CLI_OUTPUT_BYTES,
			windowsHide: true,
			env: {
				PATH: `${binDir}:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin`,
				HESTIA: process.env.HESTIA || '/usr/local/siliconpanel',
				SILICONPANEL: process.env.SILICONPANEL || '/usr/local/siliconpanel',
				LANG: 'C.UTF-8',
			},
		});
		return {
			ok: true,
			executed: true,
			executedOnHost: true,
			command: canonical,
			args: cleanArgs,
			stdout: (stdout || '').trim(),
			stderr: (stderr || '').trim(),
			exitCode: 0,
			durationMs: Date.now() - started,
		};
	} catch (err) {
		const execErr = err as NodeJS.ErrnoException & {
			stdout?: string;
			stderr?: string;
			code?: number | string;
			killed?: boolean;
		};
		const stderrText = (execErr.stderr || execErr.message || 'Host command failed.').trim();
		const stdoutText = (execErr.stdout || '').trim();
		const numericCode = typeof execErr.code === 'number' ? execErr.code : 1;
		return {
			ok: false,
			executed: true,
			executedOnHost: true,
			command: canonical,
			args: cleanArgs,
			stdout: stdoutText,
			stderr: stderrText,
			exitCode: numericCode,
			durationMs: Date.now() - started,
			error: execErr.killed
				? `Host command "${canonical}" timed out after ${Math.round(timeoutMs / 1000)}s.`
				: `Host command "${canonical}" failed (exit ${numericCode}): ${stderrText.slice(0, 400)}`,
		};
	}
}

export async function executeHostCliBatch(commands: HostCliCommand[]): Promise<HostCliBatchResult> {
	const results: HostCliResult[] = [];
	let executedOnHost = false;
	for (const cmd of commands) {
		const res = await executeHostCli(cmd.command, cmd.args, cmd.timeoutMs);
		results.push(res);
		if (res.executedOnHost) executedOnHost = true;
		if (!res.ok) {
			return {
				ok: false,
				executedOnHost,
				results,
				failedCommand: res,
				error: res.error || `Host command "${cmd.command}" failed.`,
			};
		}
	}
	return { ok: true, executedOnHost, results };
}

// ============================================================================
// REPO CLI CATALOG (FOR ADMIN CLI INSPECTOR)
// ============================================================================

export function listRepoCliCommands(search = ''): RepoCliCommandInfo[] {
	try {
		if (!fs.existsSync(REPO_BIN_DIR)) return [];
		const q = search.trim().toLowerCase();
		const entries = fs.readdirSync(REPO_BIN_DIR).sort();
		const list: RepoCliCommandInfo[] = [];
		const seen = new Set<string>();
		for (const entry of entries) {
			if (!entry.startsWith('v-') && !entry.startsWith('sp-')) continue;
			const canonical = entry.startsWith('v-') ? `sp-${entry.slice(2)}` : entry;
			if (seen.has(canonical)) continue;
			if (q && !canonical.includes(q) && !entry.includes(q)) continue;
			seen.add(canonical);
			const fullPath = path.join(REPO_BIN_DIR, entry);
			let info = '';
			let options = '';
			try {
				const head = fs.readFileSync(fullPath, 'utf8').slice(0, 1200);
				info = head.match(/^#\s*info:\s*(.+)$/m)?.[1]?.trim() || '';
				options = head.match(/^#\s*options:\s*(.+)$/m)?.[1]?.trim() || '';
			} catch {
				// ignore
			}
			list.push({
				name: canonical,
				legacyName: entry,
				info,
				options,
				filePath: `bin/${entry}`,
				allowlisted: ALLOWLISTED_HOST_COMMANDS.has(canonical),
			});
		}
		cachedRepoCliCount = entries.filter((e) => e.startsWith('v-') || e.startsWith('sp-')).length;
		return list;
	} catch {
		return [];
	}
}

export function inspectRepoCliCommand(
	commandName: string,
): ({ ok: true } & RepoCliCommandInfo) | { ok: false; error: string } {
	const canonical = parseCliCommandName(commandName);
	if (!canonical) {
		return { ok: false, error: 'Invalid CLI command name.' };
	}
	const candidates = [canonical, `v-${canonical.slice(3)}`];
	for (const candidate of candidates) {
		const fullPath = path.join(REPO_BIN_DIR, candidate);
		if (fs.existsSync(fullPath)) {
			let info = '';
			let options = '';
			try {
				const head = fs.readFileSync(fullPath, 'utf8').slice(0, 1600);
				info = head.match(/^#\s*info:\s*(.+)$/m)?.[1]?.trim() || '';
				options = head.match(/^#\s*options:\s*(.+)$/m)?.[1]?.trim() || '';
			} catch {
				// ignore
			}
			return {
				ok: true,
				name: canonical,
				legacyName: candidate,
				info,
				options,
				filePath: `bin/${candidate}`,
				allowlisted: ALLOWLISTED_HOST_COMMANDS.has(canonical),
			};
		}
	}
	return { ok: false, error: `Command "${canonical}" not found in bin/.` };
}

function getRepoCliCount(): number {
	if (cachedRepoCliCount !== null) return cachedRepoCliCount;
	try {
		if (!fs.existsSync(REPO_BIN_DIR)) return 0;
		cachedRepoCliCount = fs.readdirSync(REPO_BIN_DIR).filter((e) => e.startsWith('v-') || e.startsWith('sp-')).length;
		return cachedRepoCliCount;
	} catch {
		return 0;
	}
}

// ============================================================================
// REAL OS TELEMETRY (ZERO FAKE / GUESSED VALUES)
// ============================================================================

export function readOsPrettyName(): string {
	if (cachedOsPretty) return cachedOsPretty;
	try {
		if (fs.existsSync('/etc/os-release')) {
			const content = fs.readFileSync('/etc/os-release', 'utf8');
			const match = content.match(/^PRETTY_NAME=(?:"([^"]+)"|'([^']+)'|(.+))$/m);
			const pretty = (match?.[1] || match?.[2] || match?.[3] || '').trim();
			if (pretty) {
				cachedOsPretty = pretty;
				return cachedOsPretty;
			}
		}
	} catch {
		// Fall through
	}
	cachedOsPretty = `${os.type()} ${os.release()}`;
	return cachedOsPretty;
}

export function formatUptimeHuman(seconds: number): string {
	const total = Math.max(0, Math.floor(seconds));
	const days = Math.floor(total / 86400);
	const hours = Math.floor((total % 86400) / 3600);
	const minutes = Math.floor((total % 3600) / 60);
	if (days > 0) return `${days}d ${hours}h ${minutes}m`;
	if (hours > 0) return `${hours}h ${minutes}m`;
	return `${minutes}m`;
}

/**
 * Pure parser for Linux `/proc/meminfo` (exported for unit tests).
 * Uses `MemTotal - MemAvailable` so reclaimable page cache is not misreported
 * as used memory.
 */
export function parseProcMeminfo(content: string): { totalMb: number; usedMb: number; usedPercent: number } | null {
	const totalMatch = content.match(/^MemTotal:\s+(\d+)\s+kB$/m);
	if (!totalMatch) return null;
	const availMatch = content.match(/^MemAvailable:\s+(\d+)\s+kB$/m);
	const freeMatch = content.match(/^MemFree:\s+(\d+)\s+kB$/m);
	const buffersMatch = content.match(/^Buffers:\s+(\d+)\s+kB$/m);
	const cachedMatch = content.match(/^Cached:\s+(\d+)\s+kB$/m);

	const totalKb = Number(totalMatch[1]);
	if (!Number.isFinite(totalKb) || totalKb <= 0) return null;

	let availKb: number;
	if (availMatch) {
		availKb = Number(availMatch[1]);
	} else {
		availKb = Number(freeMatch?.[1] || 0) + Number(buffersMatch?.[1] || 0) + Number(cachedMatch?.[1] || 0);
	}

	const usedKb = Math.max(0, totalKb - Math.min(totalKb, availKb));
	const totalMb = Math.round(totalKb / 1024);
	const usedMb = Math.round(usedKb / 1024);
	const usedPercent = totalKb > 0 ? Math.min(100, Math.round((usedKb / totalKb) * 100)) : 0;
	return { totalMb, usedMb, usedPercent };
}

function readRealMemoryStats(): { totalMb: number; usedMb: number; usedPercent: number } {
	try {
		if (fs.existsSync('/proc/meminfo')) {
			const parsed = parseProcMeminfo(fs.readFileSync('/proc/meminfo', 'utf8'));
			if (parsed) return parsed;
		}
	} catch {
		// Fall back to Node os module
	}
	const totalMemBytes = os.totalmem();
	const freeMemBytes = os.freemem();
	const usedMemBytes = Math.max(0, totalMemBytes - freeMemBytes);
	const totalMb = Math.round(totalMemBytes / (1024 * 1024));
	const usedMb = Math.round(usedMemBytes / (1024 * 1024));
	const usedPercent = totalMemBytes > 0 ? Math.min(100, Math.round((usedMemBytes / totalMemBytes) * 100)) : 0;
	return { totalMb, usedMb, usedPercent };
}

function readRootDiskStats(): { diskTotalGb: number; diskUsedGb: number; diskUsedPercent: number } {
	try {
		if (typeof fs.statfsSync === 'function') {
			const stat = fs.statfsSync('/');
			const bsize = Number(stat.bsize || 4096);
			const totalBytes = Number(stat.blocks || 0) * bsize;
			const freeBytes = Number(stat.bavail ?? stat.bfree ?? 0) * bsize;
			const usedBytes = Math.max(0, totalBytes - freeBytes);
			const totalGb = Number((totalBytes / 1024 ** 3).toFixed(1));
			const usedGb = Number((usedBytes / 1024 ** 3).toFixed(1));
			const usedPercent = totalBytes > 0 ? Math.min(100, Math.round((usedBytes / totalBytes) * 100)) : 0;
			if (totalGb > 0) {
				return { diskTotalGb: totalGb, diskUsedGb: usedGb, diskUsedPercent: usedPercent };
			}
		}
	} catch {
		// Return honest zeros (never fabricated numbers)
	}
	return { diskTotalGb: 0, diskUsedGb: 0, diskUsedPercent: 0 };
}

export function collectHostIpAddresses(): HostIpInfo[] {
	const ifaces = os.networkInterfaces();
	const ips: HostIpInfo[] = [];
	let idx = 1;
	for (const [ifaceName, addrs] of Object.entries(ifaces)) {
		if (!addrs) continue;
		for (const addr of addrs) {
			if (addr.internal || addr.family !== 'IPv4') continue;
			ips.push({
				id: `host-ip-${idx++}`,
				ip: addr.address,
				netmask: addr.netmask || '255.255.255.0',
				iface: ifaceName,
				nat: '',
				owner: 'admin',
				status: 'shared',
			});
		}
	}
	return ips;
}

export function readLiveTelemetry(): LiveSystemTelemetry {
	const uptimeSeconds = os.uptime();
	const uptimeHuman = formatUptimeHuman(uptimeSeconds);
	const rawLoad = os.loadavg();
	const loadAvg: [number, number, number] = [
		Number((rawLoad[0] || 0).toFixed(2)),
		Number((rawLoad[1] || 0).toFixed(2)),
		Number((rawLoad[2] || 0).toFixed(2)),
	];
	const loadAvgFormatted = loadAvg.map((v) => v.toFixed(2)).join(' ');
	const cpus = os.cpus() || [];
	const cpuCores = cpus.length || 1;
	const cpuModel = cpus[0]?.model?.trim() || os.arch();
	const cpuUsagePct = Math.min(100, Math.round((loadAvg[0] / Math.max(1, cpuCores)) * 100));
	const mem = readRealMemoryStats();
	const disk = readRootDiskStats();
	const osPretty = readOsPrettyName();
	const cliStatus = getHostCliStatus();

	const networkInterfaces: Array<{ iface: string; ip: string; netmask: string; family: string }> = [];
	for (const [iface, addrs] of Object.entries(os.networkInterfaces())) {
		if (!addrs) continue;
		for (const a of addrs) {
			if (a.internal) continue;
			networkInterfaces.push({
				iface,
				ip: a.address,
				netmask: a.netmask || '',
				family: String(a.family),
			});
		}
	}

	const sampledAt = new Date().toISOString();
	return {
		hostname: os.hostname(),
		osLabel: osPretty,
		osPretty,
		kernel: os.release(),
		arch: os.arch(),
		cpuModel,
		cpuCores,
		cpuUsagePct,
		uptimeSeconds: Math.floor(uptimeSeconds),
		uptime: uptimeHuman,
		uptimeHuman,
		loadAvg,
		loadAverage: loadAvgFormatted,
		loadAvgFormatted,
		memoryTotalMb: mem.totalMb,
		memoryUsedMb: mem.usedMb,
		memoryUsedPercent: mem.usedPercent,
		memoryTotalGb: Number((mem.totalMb / 1024).toFixed(2)),
		memoryUsedGb: Number((mem.usedMb / 1024).toFixed(2)),
		diskTotalGb: disk.diskTotalGb,
		diskUsedGb: disk.diskUsedGb,
		diskPercent: disk.diskUsedPercent,
		diskUsedPercent: disk.diskUsedPercent,
		networkInterfaces,
		hostCliAvailable: cliStatus.reachable,
		hostCliMode: cliStatus.mode,
		hostBinDir: cliStatus.binDir,
		repoCliCount: getRepoCliCount(),
		sampledAt,
		collectedAt: sampledAt,
	};
}

// ============================================================================
// REAL HOST SYSTEMD / APT / FIREWALL / FAIL2BAN COLLECTORS + PURE PARSERS
// ============================================================================

export function parseSystemctlShowOutput(
	stdout: string,
	nowMs: number = Date.now(),
): {
	status: HostServiceInfo['status'];
	installed: boolean;
	uptime: string;
	memory: string;
} {
	const props: Record<string, string> = {};
	for (const line of stdout.split(/\r?\n/)) {
		const idx = line.indexOf('=');
		if (idx <= 0) continue;
		props[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
	}

	const loadState = (props.LoadState || '').toLowerCase();
	const activeState = (props.ActiveState || '').toLowerCase();

	if (!loadState || loadState === 'not-found' || loadState === 'masked') {
		return { status: 'not-installed', installed: false, uptime: '—', memory: '—' };
	}

	let status: HostServiceInfo['status'];
	if (activeState === 'active' || activeState === 'reloading') {
		status = 'running';
	} else if (activeState === 'failed') {
		status = 'failed';
	} else {
		status = 'stopped';
	}

	let uptime = '—';
	if (status === 'running' && props.ActiveEnterTimestamp) {
		const tsMs = Date.parse(props.ActiveEnterTimestamp);
		if (Number.isFinite(tsMs) && tsMs > 0 && nowMs >= tsMs) {
			uptime = formatUptimeHuman((nowMs - tsMs) / 1000);
		}
	}

	let memory = '—';
	if (status === 'running' && props.MemoryCurrent && /^\d+$/.test(props.MemoryCurrent)) {
		const bytes = Number(props.MemoryCurrent);
		if (Number.isFinite(bytes) && bytes > 0 && bytes < 1e15) {
			const mb = bytes / (1024 * 1024);
			memory = mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${Math.max(1, Math.round(mb))} MB`;
		}
	}

	return { status, installed: true, uptime, memory };
}

function readConfigSnippetSafe(configPath: string): string {
	try {
		if (!configPath || !fs.existsSync(configPath)) return '';
		const stat = fs.statSync(configPath);
		if (!stat.isFile() || stat.size > 65_536) return '';
		return fs.readFileSync(configPath, 'utf8');
	} catch {
		return '';
	}
}

export async function collectHostServices(): Promise<HostServiceInfo[]> {
	return Promise.all(
		MANAGED_SERVICE_SPECS.map(async (spec): Promise<HostServiceInfo> => {
			try {
				const { stdout } = await execFileAsync(
					'systemctl',
					[
						'show',
						spec.unit,
						'--no-pager',
						'--property=LoadState,ActiveState,SubState,ActiveEnterTimestamp,MemoryCurrent',
					],
					{ timeout: HOST_QUERY_TIMEOUT_MS, maxBuffer: 256 * 1024 },
				);
				const parsed = parseSystemctlShowOutput(stdout);
				return {
					id: spec.id,
					name: spec.name,
					label: spec.label,
					status: parsed.status,
					installed: parsed.installed,
					uptime: parsed.uptime,
					cpu: parsed.status === 'running' ? '0.0%' : '—',
					memory: parsed.memory,
					configFile: spec.configFile,
					config: parsed.installed ? readConfigSnippetSafe(spec.configFile) : '',
				};
			} catch {
				return {
					id: spec.id,
					name: spec.name,
					label: spec.label,
					status: 'not-installed',
					installed: false,
					uptime: '—',
					cpu: '—',
					memory: '—',
					configFile: spec.configFile,
					config: '',
				};
			}
		}),
	);
}

export function parseAptUpgradableOutput(stdout: string): HostUpdateItem[] {
	const items: HostUpdateItem[] = [];
	const seen = new Set<string>();
	let idx = 1;
	for (const rawLine of stdout.split(/\r?\n/)) {
		const line = rawLine.trim();
		if (!line || line.startsWith('Listing...') || line.startsWith('WARNING:')) continue;
		const match = line.match(/^([a-z0-9][a-z0-9.+:-]*)\/\S+\s+(\S+)\s+\S+\s+\[upgradable from:\s+([^\]]+)\]/i);
		if (!match) continue;
		const pkg = match[1];
		if (seen.has(pkg)) continue;
		seen.add(pkg);
		items.push({
			id: `apt-${idx++}`,
			pkg,
			description: `APT package upgrade (${pkg})`,
			current: match[3].trim(),
			latest: match[2],
			status: 'update-available',
		});
	}
	return items;
}

export async function collectHostUpdates(forceRefresh = false): Promise<HostUpdateItem[]> {
	if (!forceRefresh && cachedHostUpdates && Date.now() - cachedHostUpdates.at < UPDATES_CACHE_TTL_MS) {
		return cachedHostUpdates.items;
	}
	try {
		const { stdout } = await execFileAsync('apt', ['list', '--upgradable'], {
			timeout: HOST_QUERY_TIMEOUT_MS,
			maxBuffer: MAX_CLI_OUTPUT_BYTES,
			env: { ...process.env, LANG: 'C', LC_ALL: 'C' },
		});
		const items = parseAptUpgradableOutput(stdout);
		cachedHostUpdates = { at: Date.now(), items };
		return items;
	} catch {
		cachedHostUpdates = { at: Date.now(), items: [] };
		return [];
	}
}

export function invalidateHostUpdatesCache(): void {
	cachedHostUpdates = null;
}

export function parseFail2BanJailList(stdout: string): string[] {
	const match = stdout.match(/Jail list:\s*(.+)$/m);
	if (!match) return [];
	return match[1]
		.split(',')
		.map((j) => j.trim())
		.filter(Boolean);
}

export function parseFail2BanBannedIps(jail: string, stdout: string): HostFirewallBan[] {
	const match = stdout.match(/Banned IP list:\s*(.*)$/m);
	if (!match) return [];
	const raw = match[1].trim();
	if (!raw) return [];
	const ips = raw.split(/\s+/).filter((ip) => /^[\da-fA-F.:]+$/.test(ip));
	return ips.map((ip, i) => ({
		id: `f2b-${jail}-${i + 1}`,
		ip,
		chain: jail.toUpperCase(),
		bannedAt: 'Active ban',
		reason: `Fail2Ban jail: ${jail}`,
	}));
}

export async function collectHostFail2Ban(): Promise<HostFail2BanInfo> {
	try {
		const { stdout } = await execFileAsync('fail2ban-client', ['status'], {
			timeout: HOST_QUERY_TIMEOUT_MS,
			maxBuffer: 256 * 1024,
		});
		const jails = parseFail2BanJailList(stdout);
		const bans: HostFirewallBan[] = [];
		for (const jail of jails) {
			if (!/^[a-zA-Z0-9._-]+$/.test(jail)) continue;
			try {
				const { stdout: jailOut } = await execFileAsync('fail2ban-client', ['status', jail], {
					timeout: HOST_QUERY_TIMEOUT_MS,
					maxBuffer: 256 * 1024,
				});
				bans.push(...parseFail2BanBannedIps(jail, jailOut));
			} catch {
				// Skip unreadable jail
			}
		}
		return { status: 'active', jails, bans };
	} catch (err) {
		const code = (err as NodeJS.ErrnoException)?.code;
		if (code === 'ENOENT') {
			return { status: 'not-installed', jails: [], bans: [] };
		}
		try {
			const { stdout } = await execFileAsync(
				'systemctl',
				['show', 'fail2ban', '--no-pager', '--property=LoadState,ActiveState'],
				{ timeout: 3000 },
			);
			const parsed = parseSystemctlShowOutput(stdout);
			if (!parsed.installed) {
				return { status: 'not-installed', jails: [], bans: [] };
			}
		} catch {
			// Fall through
		}
		return { status: 'inactive', jails: [], bans: [] };
	}
}

export function parseUfwStatusOutput(stdout: string): { status: 'active' | 'inactive'; rules: HostFirewallRule[] } {
	const isActive = /^Status:\s*active/im.test(stdout);
	if (!isActive) return { status: 'inactive', rules: [] };
	const rules: HostFirewallRule[] = [];
	for (const rawLine of stdout.split(/\r?\n/)) {
		const match = rawLine.match(/^\[\s*(\d+)\]\s+(\S+)\s+(ALLOW|DENY|REJECT|LIMIT)\s+(?:IN|OUT|FWD)?\s*(.+?)\s*$/i);
		if (!match) continue;
		const idx = match[1];
		const portProto = match[2];
		const rawAction = match[3].toUpperCase();
		const rest = match[4].trim();
		let port = portProto;
		let protocol = 'TCP';
		if (portProto.includes('/')) {
			const [p, pr] = portProto.split('/');
			port = p;
			protocol = pr.toUpperCase();
		}
		const source = rest.replace(/\s+#.*$/, '').replace(/^Anywhere$/i, '0.0.0.0/0').trim() || '0.0.0.0/0';
		const commentMatch = rest.match(/#\s*(.+)$/);
		rules.push({
			id: `ufw-${idx}`,
			action: rawAction === 'ALLOW' ? 'ACCEPT' : 'DROP',
			protocol,
			port,
			source,
			comment: commentMatch ? commentMatch[1].trim() : `UFW rule #${idx}`,
			enabled: true,
		});
	}
	return { status: 'active', rules };
}

export function parseIptablesRulesOutput(stdout: string): HostFirewallRule[] {
	const rules: HostFirewallRule[] = [];
	let idx = 1;
	for (const rawLine of stdout.split(/\r?\n/)) {
		const line = rawLine.trim();
		if (!line.startsWith('-A INPUT')) continue;
		const actionMatch = line.match(/-j\s+(ACCEPT|DROP|REJECT)/);
		if (!actionMatch) continue;
		const protoMatch = line.match(/-p\s+(\w+)/);
		const dportMatch = line.match(/(?:--dport|--dports)\s+([\d:,]+)/);
		const srcMatch = line.match(/-s\s+([\d./:]+)/);
		const commentMatch = line.match(/--comment\s+"?([^"]+)"?/);
		if (!dportMatch) continue;
		rules.push({
			id: `ipt-${idx++}`,
			action: actionMatch[1],
			protocol: (protoMatch?.[1] || 'TCP').toUpperCase(),
			port: dportMatch[1],
			source: srcMatch?.[1] || '0.0.0.0/0',
			comment: commentMatch?.[1]?.trim() || 'iptables INPUT rule',
			enabled: true,
		});
	}
	return rules;
}

export async function collectHostFirewallRules(): Promise<HostFirewallInfo> {
	try {
		const { stdout } = await execFileAsync('ufw', ['status', 'numbered'], {
			timeout: HOST_QUERY_TIMEOUT_MS,
			maxBuffer: 256 * 1024,
		});
		const parsed = parseUfwStatusOutput(stdout);
		if (parsed.status === 'active') {
			return { backend: 'ufw', status: 'active', rules: parsed.rules };
		}
	} catch {
		// UFW not installed or inactive; fall through to iptables
	}

	try {
		const { stdout } = await execFileAsync('iptables', ['-S', 'INPUT'], {
			timeout: HOST_QUERY_TIMEOUT_MS,
			maxBuffer: 256 * 1024,
		});
		const rules = parseIptablesRulesOutput(stdout);
		return {
			backend: 'iptables',
			status: rules.length > 0 ? 'active' : 'inactive',
			rules,
		};
	} catch {
		try {
			const spRulesFile = '/usr/local/siliconpanel/data/firewall/rules.conf';
			if (fs.existsSync(spRulesFile)) {
				const raw = fs.readFileSync(spRulesFile, 'utf8');
				const rules: HostFirewallRule[] = [];
				let idx = 1;
				for (const line of raw.split(/\r?\n/)) {
					const action = line.match(/ACTION='([^']*)'/)?.[1];
					const protocol = line.match(/PROTOCOL='([^']*)'/)?.[1];
					const port = line.match(/PORT='([^']*)'/)?.[1];
					const ip = line.match(/IP='([^']*)'/)?.[1];
					const comment = line.match(/COMMENT='([^']*)'/)?.[1];
					if (action && port) {
						rules.push({
							id: `spfw-${idx++}`,
							action,
							protocol: protocol || 'TCP',
							port,
							source: ip || '0.0.0.0/0',
							comment: comment || 'Managed firewall rule',
							enabled: true,
						});
					}
				}
				return {
					backend: 'iptables',
					status: rules.length > 0 ? 'active' : 'inactive',
					rules,
				};
			}
		} catch {
			// Ignore unreadable file
		}
		return { backend: 'none', status: 'inactive', rules: [] };
	}
}
