// server/fsManager.ts
// SiliconPanel
// Creator: MD MAINUL HASAN
// Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.
// Website: https://siliconempire.co.uk/
// Privacy Policy: https://siliconempire.co.uk/privacy%20policy/
// Support: https://siliconempire.co.uk/support/
// License: GPLv3

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {
	confinePath,
	formatOctalMode,
	toVirtualHomePath,
	validateChmodMode,
	validateSafeName,
	validateSafeUsername,
} from './security.ts';
import { isDemoModeEnabled, isHostCliEnabled } from './systemBridge.ts';

export const DATA_ROOT = path.resolve(process.cwd(), 'data');
export const HOMES_ROOT = path.resolve(DATA_ROOT, 'home');
export const HOME_ROOT = path.resolve(HOMES_ROOT, 'admin');
export const BACKUPS_ROOT = path.resolve(DATA_ROOT, 'backups');

function getActiveHomesBase(): string {
	if (isHostCliEnabled()) {
		const configured = (process.env.SILICON_HOST_HOME_BASE || '').trim();
		return path.resolve(configured || '/home');
	}
	return HOMES_ROOT;
}

export function getUserHomeRoot(username: string = 'admin'): string {
	const safeUser = validateSafeUsername(username) || 'admin';
	const homesBase = getActiveHomesBase();
	const resolved = path.resolve(homesBase, safeUser);
	if (!resolved.startsWith(homesBase + path.sep)) {
		throw new Error('Invalid user home directory.');
	}
	return resolved;
}

export function ensureUserHomeDirectory(username: string = 'admin'): string {
	const safeUser = validateSafeUsername(username) || 'admin';
	const userHome = getUserHomeRoot(safeUser);
	fs.mkdirSync(BACKUPS_ROOT, { recursive: true });

	// In live host mode, never fabricate fake domain folders inside /home/<user>.
	if (isHostCliEnabled()) {
		return userHome;
	}

	fs.mkdirSync(userHome, { recursive: true });

	// Only seed sample domain directories when explicitly opted into SILICON_DEMO_MODE=true
	if (isDemoModeEnabled()) {
		const existing = fs.readdirSync(userHome);
		if (existing.length === 0) {
			if (safeUser === 'admin') {
				fs.mkdirSync(path.join(userHome, 'web', 'siliconpanel.com', 'public_html'), { recursive: true });
				fs.mkdirSync(path.join(userHome, 'web', 'siliconempire.io', 'public_html'), { recursive: true });
				fs.mkdirSync(path.join(userHome, 'conf', 'web'), { recursive: true });
				fs.mkdirSync(path.join(userHome, 'mail', 'siliconpanel.com'), { recursive: true });
				fs.mkdirSync(path.join(userHome, 'tmp'), { recursive: true });

				fs.writeFileSync(
					path.join(userHome, '.bashrc'),
					'# Silicon Panel shell profile\nexport PATH=$PATH:/usr/local/siliconpanel/bin\n',
					'utf8',
				);
				fs.writeFileSync(
					path.join(userHome, 'web', 'siliconpanel.com', 'public_html', 'index.html'),
					'<!doctype html>\n<html lang="en">\n<head><meta charset="utf-8"><title>Silicon Panel Node</title></head>\n<body><h1>SILICON PANEL — Powered by Silicon Empire Ltd</h1></body>\n</html>\n',
					'utf8',
				);
				fs.writeFileSync(
					path.join(userHome, 'web', 'siliconpanel.com', 'public_html', 'robots.txt'),
					'User-agent: *\nAllow: /\n',
					'utf8',
				);
				fs.writeFileSync(
					path.join(userHome, 'conf', 'web', 'siliconpanel.com.nginx.conf'),
					'server {\n  listen 443 ssl http2;\n  server_name siliconpanel.com www.siliconpanel.com;\n  root /home/admin/web/siliconpanel.com/public_html;\n  index index.php index.html;\n}\n',
					'utf8',
				);
				fs.writeFileSync(
					path.join(userHome, 'web', 'siliconempire.io', 'public_html', 'index.html'),
					'<!doctype html>\n<html><head><title>Silicon Empire Ltd</title></head><body><h1>Silicon Empire Ltd</h1></body></html>\n',
					'utf8',
				);
			} else {
				fs.mkdirSync(path.join(userHome, 'web'), { recursive: true });
				fs.mkdirSync(path.join(userHome, 'tmp'), { recursive: true });
				fs.writeFileSync(
					path.join(userHome, '.bashrc'),
					`# Silicon Panel isolated tenant profile for ${safeUser}\n`,
					'utf8',
				);
			}
		}
	}
	return userHome;
}

export function ensureRuntimeDirectories(): void {
	ensureUserHomeDirectory('admin');
}

export function formatBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
	return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

const MAX_GUNZIP_BYTES = 25 * 1024 * 1024;
const MAX_RESTORE_FILES = 2000;
const MAX_RESTORE_TOTAL_BYTES = 25 * 1024 * 1024;

function isPathWithinRealRoot(realRoot: string, candidateReal: string): boolean {
	return candidateReal === realRoot || candidateReal.startsWith(realRoot + path.sep);
}

function assertNoSymlinkEscape(
	userHome: string,
	targetPath: string,
	options: { mustExist?: boolean; allowRoot?: boolean } = {},
): { ok: true; realTarget: string } | { ok: false; error: string } {
	let realHome: string;
	try {
		realHome = fs.realpathSync(userHome);
	} catch {
		return { ok: false, error: 'Home directory unavailable.' };
	}

	const checkExistingTarget = (p: string): { ok: true; real: string } | { ok: false; error: string } => {
		try {
			const lst = fs.lstatSync(p);
			if (lst.isSymbolicLink()) {
				return { ok: false, error: 'Symbolic links are blocked for tenant security.' };
			}
			const real = fs.realpathSync(p);
			if (!isPathWithinRealRoot(realHome, real)) {
				return { ok: false, error: 'Path traversal blocked: target escapes home directory.' };
			}
			return { ok: true, real };
		} catch {
			return { ok: false, error: 'Target entry not found.' };
		}
	};

	if (fs.existsSync(targetPath)) {
		const res = checkExistingTarget(targetPath);
		if (!res.ok) return res;
		if (!options.allowRoot && res.real === realHome) {
			return { ok: false, error: 'Operation blocked on home root directory.' };
		}
		return { ok: true, realTarget: res.real };
	}

	if (options.mustExist) {
		return { ok: false, error: 'Target entry not found.' };
	}

	// For new files/dirs, walk up to nearest existing ancestor and verify realpath confinement
	let ancestor = path.dirname(targetPath);
	while (ancestor && !fs.existsSync(ancestor)) {
		const next = path.dirname(ancestor);
		if (next === ancestor) break;
		ancestor = next;
	}
	const ancRes = checkExistingTarget(ancestor);
	if (!ancRes.ok) return ancRes;
	return { ok: true, realTarget: targetPath };
}

export interface RealFileEntry {
	id: string;
	name: string;
	path: string;
	dir: string;
	type: 'dir' | 'file';
	permissions: string;
	sizeBytes: number;
	size: string;
	modified: string;
}

export function listRealDirectory(
	requestedDir: string,
	username: string = 'admin',
): {
	ok: true;
	dir: string;
	entries: RealFileEntry[];
} | { ok: false; error: string } {
	const safeUser = validateSafeUsername(username) || 'admin';
	const userHome = ensureUserHomeDirectory(safeUser);
	const virtualRoot = `/home/${safeUser}`;
	const confined = confinePath(userHome, requestedDir || virtualRoot, safeUser);
	if (!confined.ok) return confined;

	if (!fs.existsSync(confined.resolved)) {
		if (confined.resolved === userHome) {
			return { ok: true, dir: virtualRoot, entries: [] };
		}
		return { ok: false, error: 'Directory does not exist.' };
	}
	if (!fs.statSync(confined.resolved).isDirectory()) {
		return { ok: false, error: 'Directory does not exist.' };
	}
	const symCheck = assertNoSymlinkEscape(userHome, confined.resolved, { mustExist: true, allowRoot: true });
	if (!symCheck.ok) return symCheck;

	const virtualDir = toVirtualHomePath(userHome, confined.resolved, safeUser);
	const dirents = fs.readdirSync(confined.resolved, { withFileTypes: true });
	const entries: RealFileEntry[] = [];

	for (const d of dirents) {
		if (d.isSymbolicLink()) continue;
		const full = path.join(confined.resolved, d.name);
		try {
			const stat = fs.lstatSync(full);
			if (stat.isSymbolicLink()) continue;
			const isDir = stat.isDirectory();
			const virtualPath = virtualDir === virtualRoot ? `${virtualRoot}/${d.name}` : `${virtualDir}/${d.name}`;
			entries.push({
				id: Buffer.from(virtualPath, 'utf8').toString('base64url'),
				name: d.name,
				path: virtualPath,
				dir: virtualDir,
				type: isDir ? 'dir' : 'file',
				permissions: formatOctalMode(stat.mode),
				sizeBytes: isDir ? 0 : stat.size,
				size: isDir ? '—' : formatBytes(stat.size),
				modified: stat.mtime.toISOString().slice(0, 16).replace('T', ' '),
			});
		} catch {
			// skip unreadable entry
		}
	}

	entries.sort((a, b) => {
		if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
		return a.name.localeCompare(b.name);
	});

	return { ok: true, dir: virtualDir, entries };
}

export function readRealFile(
	requestedPath: string,
	username: string = 'admin',
): {
	ok: true;
	path: string;
	name: string;
	content: string;
	permissions: string;
	sizeBytes: number;
} | { ok: false; error: string } {
	const safeUser = validateSafeUsername(username) || 'admin';
	const userHome = ensureUserHomeDirectory(safeUser);
	const confined = confinePath(userHome, requestedPath, safeUser);
	if (!confined.ok) return confined;

	if (!fs.existsSync(confined.resolved)) {
		return { ok: false, error: 'File not found.' };
	}
	const symCheck = assertNoSymlinkEscape(userHome, confined.resolved, { mustExist: true });
	if (!symCheck.ok) return symCheck;
	const stat = fs.lstatSync(confined.resolved);
	if (stat.isDirectory()) {
		return { ok: false, error: 'Cannot read a directory as text.' };
	}
	if (stat.size > 2 * 1024 * 1024) {
		return { ok: false, error: 'File exceeds 2 MB inline editor limit. Use Download instead.' };
	}
	const content = fs.readFileSync(confined.resolved, 'utf8');
	return {
		ok: true,
		path: toVirtualHomePath(userHome, confined.resolved, safeUser),
		name: path.basename(confined.resolved),
		content,
		permissions: formatOctalMode(stat.mode),
		sizeBytes: stat.size,
	};
}

export function createRealEntry(
	dir: string,
	name: string,
	type: 'file' | 'dir',
	content: string = '',
	username: string = 'admin',
): { ok: true; virtualPath: string } | { ok: false; error: string } {
	const safeUser = validateSafeUsername(username) || 'admin';
	const userHome = ensureUserHomeDirectory(safeUser);
	if (!validateSafeName(name)) {
		return { ok: false, error: 'Invalid file or folder name.' };
	}
	const dirCheck = confinePath(userHome, dir || `/home/${safeUser}`, safeUser);
	if (!dirCheck.ok) return dirCheck;

	const target = path.resolve(dirCheck.resolved, name.trim());
	if (!target.startsWith(userHome + path.sep)) {
		return { ok: false, error: 'Target path outside home directory.' };
	}
	const symCheck = assertNoSymlinkEscape(userHome, target, { mustExist: false });
	if (!symCheck.ok) return symCheck;
	if (fs.existsSync(target)) {
		return { ok: false, error: `"${name.trim()}" already exists in this directory.` };
	}

	if (type === 'dir') {
		fs.mkdirSync(target, { recursive: true });
	} else {
		fs.writeFileSync(target, String(content ?? ''), 'utf8');
	}
	return { ok: true, virtualPath: toVirtualHomePath(userHome, target, safeUser) };
}

export function saveRealFile(
	requestedPath: string,
	content: string,
	username: string = 'admin',
): { ok: true; virtualPath: string } | { ok: false; error: string } {
	const safeUser = validateSafeUsername(username) || 'admin';
	const userHome = ensureUserHomeDirectory(safeUser);
	const confined = confinePath(userHome, requestedPath, safeUser);
	if (!confined.ok) return confined;
	const symCheck = assertNoSymlinkEscape(userHome, confined.resolved, { mustExist: true });
	if (!symCheck.ok) return symCheck;
	if (fs.lstatSync(confined.resolved).isDirectory()) {
		return { ok: false, error: 'Target file does not exist.' };
	}
	fs.writeFileSync(confined.resolved, String(content ?? ''), 'utf8');
	return { ok: true, virtualPath: toVirtualHomePath(userHome, confined.resolved, safeUser) };
}

export function chmodRealEntry(
	requestedPath: string,
	modeStr: string,
	username: string = 'admin',
): { ok: true; permissions: string } | { ok: false; error: string } {
	const safeUser = validateSafeUsername(username) || 'admin';
	const userHome = ensureUserHomeDirectory(safeUser);
	const mode = validateChmodMode(modeStr);
	if (mode === null) {
		return { ok: false, error: 'Enter a valid octal permission mode (e.g. 0644 or 0755).' };
	}
	const confined = confinePath(userHome, requestedPath, safeUser);
	if (!confined.ok) return confined;
	if (confined.resolved === userHome) {
		return { ok: false, error: 'Cannot modify permissions on the home root directory.' };
	}
	const symCheck = assertNoSymlinkEscape(userHome, confined.resolved, { mustExist: true });
	if (!symCheck.ok) return symCheck;
	fs.chmodSync(confined.resolved, mode);
	const stat = fs.lstatSync(confined.resolved);
	return { ok: true, permissions: formatOctalMode(stat.mode) };
}

export function deleteRealEntry(
	requestedPath: string,
	username: string = 'admin',
): { ok: true; name: string } | { ok: false; error: string } {
	const safeUser = validateSafeUsername(username) || 'admin';
	const userHome = ensureUserHomeDirectory(safeUser);
	const confined = confinePath(userHome, requestedPath, safeUser);
	if (!confined.ok) return confined;
	if (confined.resolved === userHome) {
		return { ok: false, error: 'Cannot delete the home root directory.' };
	}
	const symCheck = assertNoSymlinkEscape(userHome, confined.resolved, { mustExist: true });
	if (!symCheck.ok) return symCheck;
	const name = path.basename(confined.resolved);
	fs.rmSync(confined.resolved, { recursive: true, force: true });
	return { ok: true, name };
}

export function resolveDownloadableFile(
	requestedPath: string,
	username: string = 'admin',
): {
	ok: true;
	resolved: string;
	name: string;
} | { ok: false; error: string } {
	const safeUser = validateSafeUsername(username) || 'admin';
	const userHome = ensureUserHomeDirectory(safeUser);
	const confined = confinePath(userHome, requestedPath, safeUser);
	if (!confined.ok) return confined;
	const symCheck = assertNoSymlinkEscape(userHome, confined.resolved, { mustExist: true });
	if (!symCheck.ok) return symCheck;
	if (fs.lstatSync(confined.resolved).isDirectory()) {
		return { ok: false, error: 'File not found.' };
	}
	return { ok: true, resolved: confined.resolved, name: path.basename(confined.resolved) };
}

function collectDirectorySnapshot(dirPath: string, basePath: string): Record<string, string> {
	const files: Record<string, string> = {};
	if (!fs.existsSync(dirPath)) return files;
	const items = fs.readdirSync(dirPath, { withFileTypes: true });
	for (const item of items) {
		if (item.isSymbolicLink()) continue;
		const full = path.join(dirPath, item.name);
		const rel = path.relative(basePath, full).split(path.sep).join('/');
		if (item.isDirectory()) {
			Object.assign(files, collectDirectorySnapshot(full, basePath));
		} else {
			const stat = fs.lstatSync(full);
			if (!stat.isSymbolicLink() && stat.size <= 512 * 1024) {
				files[rel] = fs.readFileSync(full).toString('base64');
			}
		}
	}
	return files;
}

export function createArchiveInDir(
	dir: string,
	archiveName: string,
	username: string = 'admin',
): { ok: true; filename: string; size: string } | { ok: false; error: string } {
	const safeUser = validateSafeUsername(username) || 'admin';
	const userHome = ensureUserHomeDirectory(safeUser);
	const cleanName = String(archiveName || '').trim().replace(/[^a-zA-Z0-9._-]/g, '');
	if (!cleanName) return { ok: false, error: 'Provide a valid archive name.' };
	const finalName = cleanName.endsWith('.json.gz') ? cleanName : `${cleanName}.json.gz`;
	const dirCheck = confinePath(userHome, dir || `/home/${safeUser}`, safeUser);
	if (!dirCheck.ok) return dirCheck;

	const targetPath = path.resolve(dirCheck.resolved, finalName);
	if (!targetPath.startsWith(userHome + path.sep)) {
		return { ok: false, error: 'Archive target outside home directory.' };
	}
	const files = collectDirectorySnapshot(dirCheck.resolved, dirCheck.resolved);
	const payload = JSON.stringify({
		format: 'silicon-panel-archive-v1',
		createdAt: new Date().toISOString(),
		sourceDir: toVirtualHomePath(userHome, dirCheck.resolved, safeUser),
		files,
	});
	const gz = zlib.gzipSync(Buffer.from(payload, 'utf8'));
	fs.writeFileSync(targetPath, gz);
	return { ok: true, filename: finalName, size: formatBytes(gz.length) };
}

export function writeRealBackupArchive(
	snapshotData: Record<string, unknown>,
	backupType: string = 'Full Panel + Home Snapshot',
	username: string = 'admin',
): { filename: string; filePath: string; sizeBytes: number; sizeLabel: string } {
	const safeUser = validateSafeUsername(username) || 'admin';
	const userHome = ensureUserHomeDirectory(safeUser);
	const now = new Date();
	const stamp = now.toISOString().replace(/[:]/g, '-').slice(0, 19);
	const suffix = crypto.randomBytes(3).toString('hex');
	const filename = `${safeUser}.${stamp}-${suffix}.spb.gz`;
	const filePath = path.resolve(BACKUPS_ROOT, filename);
	const homeFiles = collectDirectorySnapshot(userHome, userHome);
	const bundle = {
		format: 'silicon-panel-backup-v1',
		owner: safeUser,
		createdAt: now.toISOString(),
		backupType,
		panelSnapshot: snapshotData,
		homeFiles,
	};
	const gz = zlib.gzipSync(Buffer.from(JSON.stringify(bundle), 'utf8'));
	fs.writeFileSync(filePath, gz);
	return {
		filename,
		filePath,
		sizeBytes: gz.length,
		sizeLabel: formatBytes(gz.length),
	};
}

export function readRealBackupArchive(filename: string): {
	ok: true;
	bundle: {
		format: string;
		owner?: string;
		createdAt: string;
		panelSnapshot: Record<string, unknown>;
		homeFiles?: Record<string, string>;
	};
} | { ok: false; error: string } {
	ensureRuntimeDirectories();
	if (!validateSafeName(filename)) return { ok: false, error: 'Invalid backup filename.' };
	const fullPath = path.resolve(BACKUPS_ROOT, filename);
	if (!fullPath.startsWith(BACKUPS_ROOT + path.sep) || !fs.existsSync(fullPath)) {
		return { ok: false, error: 'Backup archive file not found on disk.' };
	}
	try {
		const raw = zlib
			.gunzipSync(fs.readFileSync(fullPath), { maxOutputLength: MAX_GUNZIP_BYTES })
			.toString('utf8');
		const bundle = JSON.parse(raw);
		return { ok: true, bundle };
	} catch {
		return { ok: false, error: 'Backup archive is corrupted, oversized, or unreadable.' };
	}
}

export function restoreHomeFilesFromBackup(
	homeFiles: Record<string, string> | undefined,
	username: string = 'admin',
): void {
	if (!homeFiles || typeof homeFiles !== 'object') return;
	const safeUser = validateSafeUsername(username) || 'admin';
	const userHome = ensureUserHomeDirectory(safeUser);
	let restoredCount = 0;
	let restoredBytes = 0;
	for (const [relPath, base64Content] of Object.entries(homeFiles)) {
		if (restoredCount >= MAX_RESTORE_FILES) break;
		const resolved = path.resolve(userHome, relPath);
		if (!resolved.startsWith(userHome + path.sep)) continue;
		const symCheck = assertNoSymlinkEscape(userHome, resolved, { mustExist: false });
		if (!symCheck.ok) continue;
		const buf = Buffer.from(String(base64Content || ''), 'base64');
		if (restoredBytes + buf.length > MAX_RESTORE_TOTAL_BYTES) break;
		fs.mkdirSync(path.dirname(resolved), { recursive: true });
		fs.writeFileSync(resolved, buf);
		restoredCount += 1;
		restoredBytes += buf.length;
	}
}

export function removeRealBackupArchive(filename: string): void {
	if (!validateSafeName(filename)) return;
	const fullPath = path.resolve(BACKUPS_ROOT, filename);
	if (fullPath.startsWith(BACKUPS_ROOT + path.sep) && fs.existsSync(fullPath)) {
		fs.rmSync(fullPath, { force: true });
	}
}

export function resolveBackupDownloadPath(filename: string): string | null {
	if (!validateSafeName(filename)) return null;
	const fullPath = path.resolve(BACKUPS_ROOT, filename);
	if (!fullPath.startsWith(BACKUPS_ROOT + path.sep) || !fs.existsSync(fullPath)) return null;
	return fullPath;
}
