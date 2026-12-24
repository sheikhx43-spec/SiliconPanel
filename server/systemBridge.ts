// server/systemBridge.ts
// SiliconPanel
// Created by MD MAINUL HASAN on 24/12/2026.
// Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.

import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const REPO_BIN_DIR = path.resolve(process.cwd(), 'bin');
export const PRIMARY_HOST_BIN = '/usr/local/siliconpanel/bin';
export const LEGACY_HOST_BIN = '/usr/local/hestia/bin';

// Test/runtime override hooks (used by unit tests & custom deployments)
let testOverrideBinDir: string | null = null;
let testOverrideEnabled: boolean | null = null;
let testOverrideUseSudo: boolean | null = null;

export function configureHostCliForTest(options: {
	binDir?: string | null;
	enabled?: boolean | null;
	useSudo?: boolean | null;
}): void {
	if ('binDir' in options) testOverrideBinDir = options.binDir ?? null;
	if ('enabled' in options) testOverrideEnabled = options.enabled ?? null;
	if ('useSudo' in options) testOverrideUseSudo = options.useSudo ?? null;
}

let prevCpuTimes = sampleCpuTotals();

function sampleCpuTotals(): { idle: number; total: number } {
	const cpus = os.cpus();
	let idle = 0;
	let total = 0;
	for (const cpu of cpus) {
		idle += cpu.times.idle;
		total += cpu.times.user + cpu.times.nice + cpu.times.sys + cpu.times.idle + cpu.times.irq;
	}
	return { idle, total };
}

export function formatUptime(seconds: number): string {
	const days = Math.floor(seconds / 86400);
	const hours = Math.floor((seconds % 86400) / 3600);
	const mins = Math.floor((seconds % 3600) / 60);
	if (days > 0) return `${days}d ${hours}h`;
	if (hours > 0) return `${hours}h ${mins}m`;
	return `${Math.max(1, mins)}m`;
}

export interface HostCliStatus {
	enabled: boolean;
	mode: 'live' | 'managed-sandbox' | 'disabled';
	binDir: string | null;
	isLegacy: boolean;
}

export function resolveHostBinDir(): { binDir: string; isLegacy: boolean } | null {
	if (testOverrideBinDir) {
		return fs.existsSync(testOverrideBinDir)
			? { binDir: path.resolve(testOverrideBinDir), isLegacy: false }
			: null;
	}
	const envBin = String(process.env.SILICON_PANEL_BIN || '').trim();
	if (envBin) {
		return fs.existsSync(envBin) ? { binDir: path.resolve(envBin), isLegacy: false } : null;
	}
	if (fs.existsSync(PRIMARY_HOST_BIN)) {
		return { binDir: PRIMARY_HOST_BIN, isLegacy: false };
	}
	if (fs.existsSync(LEGACY_HOST_BIN)) {
		return { binDir: LEGACY_HOST_BIN, isLegacy: true };
	}
	return null;
}

export function getHostCliStatus(): HostCliStatus {
	const resolved = resolveHostBinDir();
	if (testOverrideEnabled === false) {
		return { enabled: false, mode: 'disabled', binDir: resolved?.binDir || null, isLegacy: Boolean(resolved?.isLegacy) };
	}
	if (testOverrideEnabled === true) {
		return { enabled: true, mode: 'live', binDir: resolved?.binDir || testOverrideBinDir || PRIMARY_HOST_BIN, isLegacy: Boolean(resolved?.isLegacy) };
	}
	const rawEnv = String(process.env.SILICON_ENABLE_HOST_CLI || '').trim().toLowerCase();
	if (rawEnv === 'false' || rawEnv === '0' || rawEnv === 'no') {
		return { enabled: false, mode: 'disabled', binDir: resolved?.binDir || null, isLegacy: Boolean(resolved?.isLegacy) };
	}
	if (rawEnv === 'true' || rawEnv === '1' || rawEnv === 'yes') {
		return {
			enabled: true,
			mode: 'live',
			binDir: resolved?.binDir || String(process.env.SILICON_PANEL_BIN || PRIMARY_HOST_BIN),
			isLegacy: Boolean(resolved?.isLegacy),
		};
	}
	// Enabled by default whenever a provisioned Silicon Panel (or legacy Hestia) host bin directory is present
	if (resolved) {
		return { enabled: true, mode: 'live', binDir: resolved.binDir, isLegacy: resolved.isLegacy };
	}
	return { enabled: false, mode: 'managed-sandbox', binDir: null, isLegacy: false };
}

export function isHostCliEnabled(): boolean {
	return getHostCliStatus().enabled;
}

export interface LiveTelemetry {
	hostname: string;
	osLabel: string;
	kernel: string;
	arch: string;
	cpuModel: string;
	cpuCores: number;
	cpuUsagePct: number;
	loadAverage: string;
	uptime: string;
	uptimeSeconds: number;
	memoryUsedGb: number;
	memoryTotalGb: number;
	diskUsedGb: number;
	diskTotalGb: number;
	diskPercent: number;
	networkInterfaces: Array<{ iface: string; address: string; netmask: string; family: string }>;
	hostCliAvailable: boolean;
	hostCliMode: 'live' | 'managed-sandbox' | 'disabled';
	hostBinDir: string | null;
	repoCliCount: number;
	sampledAt: string;
}

export function readLiveTelemetry(): LiveTelemetry {
	const nowCpu = sampleCpuTotals();
	const deltaIdle = nowCpu.idle - prevCpuTimes.idle;
	const deltaTotal = nowCpu.total - prevCpuTimes.total;
	prevCpuTimes = nowCpu;

	let cpuUsagePct = 0;
	if (deltaTotal > 0) {
		cpuUsagePct = Math.round(((deltaTotal - deltaIdle) / deltaTotal) * 100);
	} else {
		const load1 = os.loadavg()[0] || 0;
		const cores = Math.max(1, os.cpus().length);
		cpuUsagePct = Math.min(100, Math.max(1, Math.round((load1 / cores) * 100)));
	}
	cpuUsagePct = Math.min(100, Math.max(1, cpuUsagePct));

	const totalMem = os.totalmem();
	const freeMem = os.freemem();
	const usedMem = Math.max(0, totalMem - freeMem);
	const memoryTotalGb = Number((totalMem / 1024 ** 3).toFixed(2));
	const memoryUsedGb = Number((usedMem / 1024 ** 3).toFixed(2));

	let diskTotalGb = 50;
	let diskUsedGb = 12.5;
	try {
		const stat = fs.statfsSync('/');
		const totalBytes = stat.blocks * stat.bsize;
		const freeBytes = stat.bavail * stat.bsize;
		const usedBytes = Math.max(0, totalBytes - freeBytes);
		diskTotalGb = Math.max(1, Number((totalBytes / 1024 ** 3).toFixed(1)));
		diskUsedGb = Number((usedBytes / 1024 ** 3).toFixed(1));
	} catch {
		// fallback if statfs unsupported
	}
	const diskPercent = Math.min(100, Math.max(1, Math.round((diskUsedGb / diskTotalGb) * 100)));

	const load = os.loadavg().map((n) => n.toFixed(2)).join(' / ');
	const cpus = os.cpus();
	const cpuModel = cpus[0]?.model?.trim() || 'Linux Virtual CPU';

	let osPretty = `${os.type()} ${os.release()}`;
	try {
		if (fs.existsSync('/etc/os-release')) {
			const rel = fs.readFileSync('/etc/os-release', 'utf8');
			const match = rel.match(/^PRETTY_NAME="([^"]+)"/m);
			if (match?.[1]) osPretty = match[1];
		}
	} catch {
		// ignore
	}

	const ifaces: Array<{ iface: string; address: string; netmask: string; family: string }> = [];
	const netMap = os.networkInterfaces();
	for (const [iface, entries] of Object.entries(netMap)) {
		for (const item of entries || []) {
			if (!item.internal && item.family === 'IPv4') {
				ifaces.push({
					iface,
					address: item.address,
					netmask: item.netmask,
					family: item.family,
				});
			}
		}
	}

	const cliStatus = getHostCliStatus();
	const repoCliCount = listRepoCliCommands().length;

	return {
		hostname: os.hostname(),
		osLabel: `${osPretty} (${os.arch()})`,
		kernel: `${os.type()} ${os.release()} ${os.arch()}`,
		arch: os.arch(),
		cpuModel,
		cpuCores: cpus.length || 1,
		cpuUsagePct,
		loadAverage: load,
		uptime: formatUptime(os.uptime()),
		uptimeSeconds: Math.floor(os.uptime()),
		memoryUsedGb,
		memoryTotalGb,
		diskUsedGb,
		diskTotalGb,
		diskPercent,
		networkInterfaces: ifaces,
		hostCliAvailable: cliStatus.enabled,
		hostCliMode: cliStatus.mode,
		hostBinDir: cliStatus.binDir,
		repoCliCount,
		sampledAt: new Date().toISOString(),
	};
}

export interface RepoCliEntry {
	name: string;
	category: string;
	action: string;
	summary: string;
}

function categorizeCli(name: string): { category: string; action: string } {
	const actionMatch = name.match(/^(?:sp|v)-([a-z]+)-/);
	const action = actionMatch ? actionMatch[1] : 'manage';
	if (name.includes('-web-') || name.includes('-letsencrypt-') || name.includes('-fastcgi-') || name.includes('-quick-install-')) {
		return { category: 'Web', action };
	}
	if (name.includes('-mail-')) return { category: 'Mail', action };
	if (name.includes('-dns-') || name.includes('-remote-dns-')) return { category: 'DNS', action };
	if (name.includes('-database')) return { category: 'Database', action };
	if (name.includes('-firewall-')) return { category: 'Firewall', action };
	if (name.includes('-backup') || name.includes('-restore')) return { category: 'Backup', action };
	if (name.includes('-cron-')) return { category: 'Cron', action };
	if (name.includes('-fs-')) return { category: 'File Manager', action };
	if (name.includes('-user') || name.includes('-access-key') || name.includes('-api-key')) {
		return { category: 'Users & Keys', action };
	}
	return { category: 'System', action };
}

let cachedCatalog: RepoCliEntry[] | null = null;

export function listRepoCliCommands(): RepoCliEntry[] {
	if (cachedCatalog) return cachedCatalog;
	if (!fs.existsSync(REPO_BIN_DIR)) return [];
	const files = fs
		.readdirSync(REPO_BIN_DIR)
		.filter((f) => /^(?:sp|v)-[a-z0-9-]+$/.test(f))
		.sort();

	cachedCatalog = files.map((name) => {
		const { category, action } = categorizeCli(name);
		let summary = '';
		try {
			const head = fs.readFileSync(path.join(REPO_BIN_DIR, name), 'utf8').slice(0, 600);
			const infoLine = head
				.split('\n')
				.find((l) => l.startsWith('# info:') || l.startsWith('# options:'));
			if (infoLine) {
				summary = infoLine.replace(/^#\s*(info|options):\s*/i, '').trim();
			}
		} catch {
			// ignore
		}
		return {
			name,
			category,
			action,
			summary: summary || `Silicon Panel CLI handler (${category})`,
		};
	});
	return cachedCatalog;
}

export function inspectRepoCliCommand(cmdName: string): {
	ok: true;
	name: string;
	category: string;
	header: string;
} | { ok: false; error: string } {
	const clean = String(cmdName || '').trim();
	if (!/^(?:sp|v)-[a-z0-9-]+$/.test(clean)) {
		return { ok: false, error: 'Invalid CLI command name.' };
	}
	const candidates = [clean];
	if (clean.startsWith('sp-')) candidates.push(`v-${clean.slice(3)}`);
	for (const candidate of candidates) {
		const fullPath = path.resolve(REPO_BIN_DIR, candidate);
		if (fullPath.startsWith(REPO_BIN_DIR + path.sep) && fs.existsSync(fullPath)) {
			const content = fs.readFileSync(fullPath, 'utf8');
			const lines = content.split('\n').slice(0, 35).join('\n');
			const { category } = categorizeCli(candidate);
			return { ok: true, name: candidate, category, header: lines };
		}
	}
	return { ok: false, error: `Command "${clean}" not found in repository bin/.` };
}

// ============================================================
// CANONICAL ALLOWLISTED HOST PROVISIONING COMMANDS (sp-* / v-*)
// Mirrors /install/common/security/siliconpanel.sudoers
// ============================================================

export const ALLOWLISTED_HOST_COMMANDS = new Set<string>([
	// Users & SSH Keys
	'sp-add-user',
	'sp-delete-user',
	'sp-suspend-user',
	'sp-unsuspend-user',
	'sp-change-user-password',
	'sp-add-user-ssh-key',
	'sp-delete-user-ssh-key',
	'sp-rebuild-user',
	// Web Domains, SSL, HTTP/3, IPv6, FTP, Redirects, Quick Apps
	'sp-add-web-domain',
	'sp-change-web-domain-tpl',
	'sp-change-web-domain-backend-tpl',
	'sp-change-web-domain-ipv6',
	'sp-add-letsencrypt-domain',
	'sp-delete-web-domain-ssl',
	'sp-add-web-domain-ssl-http3',
	'sp-delete-web-domain-ssl-http3',
	'sp-suspend-web-domain',
	'sp-unsuspend-web-domain',
	'sp-delete-web-domain',
	'sp-add-web-domain-ftp',
	'sp-change-web-domain-ftp-password',
	'sp-delete-web-domain-ftp',
	'sp-add-web-domain-redirect',
	'sp-delete-web-domain-redirect',
	'sp-add-web-domain-quick-install',
	'sp-delete-user-wp-cli',
	// Databases & phpMyAdmin Restriction
	'sp-add-database',
	'sp-change-database-password',
	'sp-delete-database',
	'sp-add-sys-pma-restrict',
	'sp-delete-sys-pma-restrict',
	// DNS & IPv6
	'sp-add-dns-record',
	'sp-change-dns-record',
	'sp-delete-dns-record',
	'sp-change-dns-domain-ipv6',
	// Mail Domains, HTTP/3, DNSBL, Mailboxes & Queue
	'sp-add-mail-domain',
	'sp-change-mail-domain-catchall',
	'sp-add-mail-domain-dkim',
	'sp-delete-mail-domain-dkim',
	'sp-add-mail-domain-ssl-http3',
	'sp-delete-mail-domain-ssl-http3',
	'sp-suspend-mail-domain',
	'sp-unsuspend-mail-domain',
	'sp-delete-mail-domain',
	'sp-add-mail-account',
	'sp-change-mail-account-password',
	'sp-change-mail-account-quota',
	'sp-suspend-mail-account',
	'sp-unsuspend-mail-account',
	'sp-delete-mail-account',
	'sp-add-mail-account-alias',
	'sp-add-mail-account-forward',
	'sp-add-mail-account-autoreply',
	'sp-delete-mail-account-autoreply',
	'sp-add-sys-mail-dnsbl',
	'sp-delete-sys-mail-dnsbl',
	'sp-list-sys-mail-dnsbl',
	'sp-list-sys-mail-queue',
	'sp-delete-mail-queue-all',
	// Cron & Backups
	'sp-add-cron-job',
	'sp-suspend-cron-job',
	'sp-unsuspend-cron-job',
	'sp-delete-cron-job',
	'sp-backup-user',
	'sp-restore-user',
	'sp-delete-user-backup',
	// Firewall (IPv4 + IPv6) & Fail2Ban
	'sp-add-firewall-rule',
	'sp-suspend-firewall-rule',
	'sp-unsuspend-firewall-rule',
	'sp-delete-firewall-rule',
	'sp-add-firewall-rule-ipv6',
	'sp-change-firewall-ipv6-rule',
	'sp-suspend-firewall-rule-ipv6',
	'sp-unsuspend-firewall-rule-ipv6',
	'sp-delete-firewall-rule-ipv6',
	'sp-list-firewall-ipv6',
	'sp-update-firewall-ipv6',
	'sp-add-firewall-ban',
	'sp-delete-firewall-ban',
	// System Services, Network, Inventory, Packages, Updates, Hostname & Maintenance
	'sp-restart-service',
	'sp-stop-service',
	'sp-start-service',
	'sp-add-sys-ip',
	'sp-delete-sys-ip',
	'sp-list-network',
	'sp-list-sys-inventory',
	'sp-add-user-package',
	'sp-delete-user-package',
	'sp-update-sys-hestia-all',
	'sp-change-sys-hostname',
	'sp-change-sys-config-value',
	'sp-purge-nginx-cache',
	'sp-restart-web',
	'sp-update-host-certificate',
	'sp-sync-dns-cluster',
	'sp-update-sys-queue',
	'sp-restart-system',
	// Access Keys
	'sp-add-access-key',
	'sp-delete-access-key',
]);

export function normalizeCanonicalCommand(command: string): string | null {
	const clean = String(command || '').trim();
	if (!/^(?:sp|v)-[a-z0-9-]+$/.test(clean)) return null;
	const canonical = clean.startsWith('v-') ? `sp-${clean.slice(2)}` : clean;
	return ALLOWLISTED_HOST_COMMANDS.has(canonical) ? canonical : null;
}

export function sanitizeCliArg(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
	const str = String(raw ?? '');
	if (str.length > 4096) {
		return { ok: false, error: 'CLI argument exceeds maximum allowed length (4096 bytes).' };
	}
	if (/[\0\r\n]/.test(str)) {
		return { ok: false, error: 'CLI argument contains forbidden control characters (NUL/CR/LF).' };
	}
	return { ok: true, value: str };
}

export function resolveHostBinary(binDir: string, canonicalCommand: string): string | null {
	const root = path.resolve(binDir);
	const suffix = canonicalCommand.replace(/^sp-/, '');
	const candidates = [`sp-${suffix}`, `v-${suffix}`];
	for (const name of candidates) {
		const resolved = path.resolve(root, name);
		if (!resolved.startsWith(root + path.sep)) continue;
		if (fs.existsSync(resolved)) return resolved;
	}
	return null;
}

function shouldUseSudo(binDir: string): boolean {
	if (testOverrideUseSudo !== null) return testOverrideUseSudo;
	if (process.env.SILICON_USE_SUDO === 'false' || process.env.SILICON_USE_SUDO === '0') return false;
	if (process.env.SILICON_USE_SUDO === 'true' || process.env.SILICON_USE_SUDO === '1') return true;
	const isRoot = typeof process.getuid === 'function' && process.getuid() === 0;
	if (isRoot) return false;
	// Only wrap with sudo -n when running against system panel bin directories
	const resolved = path.resolve(binDir);
	return resolved === PRIMARY_HOST_BIN || resolved === LEGACY_HOST_BIN;
}

export interface HostCliCommand {
	command: string;
	args: string[];
	timeoutMs?: number;
}

export interface HostCliResult {
	ok: boolean;
	executedOnHost: boolean;
	command: string;
	resolvedBinary?: string;
	exitCode: number;
	stdout: string;
	stderr: string;
	error?: string;
	durationMs: number;
}

/**
 * Executes an allowlisted host provisioning binary under /usr/local/siliconpanel/bin
 * (with sp-* primary and v-* backwards-compatible fallback) via execFile (never shell: true).
 * Captures real exit code, stdout, and stderr; returns ok: false on any host failure so callers
 * can atomically roll back SQLite state.
 */
export async function executeHostCli(
	command: string,
	args: string[] = [],
	options?: { timeoutMs?: number },
): Promise<HostCliResult> {
	const started = Date.now();
	const canonical = normalizeCanonicalCommand(command);
	if (!canonical) {
		return {
			ok: false,
			executedOnHost: false,
			command: String(command || ''),
			exitCode: 126,
			stdout: '',
			stderr: `Command "${String(command || '')}" is not in the Silicon Panel host allowlist.`,
			error: `Blocked unallowlisted host command: ${String(command || '')}`,
			durationMs: Date.now() - started,
		};
	}

	const safeArgs: string[] = [];
	for (const raw of args) {
		const sanitized = sanitizeCliArg(raw);
		if (!sanitized.ok) {
			return {
				ok: false,
				executedOnHost: false,
				command: canonical,
				exitCode: 2,
				stdout: '',
				stderr: sanitized.error,
				error: sanitized.error,
				durationMs: Date.now() - started,
			};
		}
		safeArgs.push(sanitized.value);
	}

	const status = getHostCliStatus();
	if (!status.enabled) {
		return {
			ok: true,
			executedOnHost: false,
			command: canonical,
			exitCode: 0,
			stdout: '',
			stderr: '',
			durationMs: Date.now() - started,
		};
	}

	const binDir = status.binDir || PRIMARY_HOST_BIN;
	const binaryPath = resolveHostBinary(binDir, canonical);
	if (!binaryPath) {
		const msg = `Host provisioning binary "${canonical}" not found in ${binDir}.`;
		return {
			ok: false,
			executedOnHost: true,
			command: canonical,
			exitCode: 127,
			stdout: '',
			stderr: msg,
			error: msg,
			durationMs: Date.now() - started,
		};
	}

	const useSudo = shouldUseSudo(binDir);
	const execTarget = useSudo ? '/usr/bin/sudo' : binaryPath;
	const execArgs = useSudo ? ['-n', binaryPath, ...safeArgs] : safeArgs;
	const timeout = options?.timeoutMs ?? 20_000;

	try {
		const { stdout, stderr } = await execFileAsync(execTarget, execArgs, {
			timeout,
			shell: false,
			maxBuffer: 1024 * 1024,
			env: {
				PATH: `${binDir}:/usr/sbin:/usr/bin:/sbin:/bin`,
				SILICON_PANEL: path.dirname(binDir),
				HESTIA: path.dirname(binDir),
				LANG: 'C.UTF-8',
			},
		});
		return {
			ok: true,
			executedOnHost: true,
			command: canonical,
			resolvedBinary: binaryPath,
			exitCode: 0,
			stdout: String(stdout || '').trim(),
			stderr: String(stderr || '').trim(),
			durationMs: Date.now() - started,
		};
	} catch (err) {
		const e = err as {
			code?: number | string;
			stdout?: string;
			stderr?: string;
			message?: string;
			killed?: boolean;
		};
		const exitCode = typeof e.code === 'number' ? e.code : e.killed ? 124 : 1;
		const stdout = String(e.stdout || '').trim();
		const stderr = String(e.stderr || '').trim();
		const detail = (stderr || stdout || e.message || 'Host command exited with non-zero status').slice(0, 500);
		return {
			ok: false,
			executedOnHost: true,
			command: canonical,
			resolvedBinary: binaryPath,
			exitCode,
			stdout,
			stderr,
			error: `Host provisioning failed (${canonical}, exit ${exitCode}): ${detail}`,
			durationMs: Date.now() - started,
		};
	}
}

export interface HostCliBatchResult {
	ok: boolean;
	executedOnHost: boolean;
	results: HostCliResult[];
	failedCommand?: HostCliResult;
	error?: string;
}

export async function executeHostCliBatch(commands: HostCliCommand[]): Promise<HostCliBatchResult> {
	const results: HostCliResult[] = [];
	let anyExecuted = false;
	for (const item of commands) {
		const res = await executeHostCli(item.command, item.args, { timeoutMs: item.timeoutMs });
		results.push(res);
		if (res.executedOnHost) anyExecuted = true;
		if (!res.ok) {
			return {
				ok: false,
				executedOnHost: anyExecuted,
				results,
				failedCommand: res,
				error: res.error || `Host command ${item.command} failed (exit ${res.exitCode}).`,
			};
		}
	}
	return { ok: true, executedOnHost: anyExecuted, results };
}

/** Backwards-compatible helper name preserved for callers */
export async function executeHostCliIfAvailable(
	command: string,
	args: string[] = [],
): Promise<HostCliResult> {
	return executeHostCli(command, args);
}
