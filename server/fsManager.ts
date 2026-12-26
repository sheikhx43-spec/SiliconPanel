// server/fsManager.ts
// SiliconPanel
// Creator: MD MAINUL HASAN
// Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.
// Website: https://siliconempire.co.uk/
// Privacy Policy: https://siliconempire.co.uk/privacy%20policy/
// Support: https://siliconempire.co.uk/support/
// License: GPLv3

import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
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

const execFileAsync = promisify(execFile);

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
	try {
		fs.mkdirSync(BACKUPS_ROOT, { recursive: true });
	} catch {
		// Non-fatal during File Manager operations if backups directory is managed separately
	}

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

export type FsErrorStatus = 400 | 403 | 404 | 409 | 500;

function isPathWithinRealRoot(realRoot: string, candidateReal: string): boolean {
	return candidateReal === realRoot || candidateReal.startsWith(realRoot + path.sep);
}

function isOutsideVirtualHomeAbsolute(requestedPath: string, safeUser: string): boolean {
	const raw = String(requestedPath || '').trim();
	if (!raw || raw === '/') return false;
	const virtualRoot = `/home/${safeUser}`;
	if (raw.startsWith('/')) {
		return raw !== virtualRoot && !raw.startsWith(`${virtualRoot}/`);
	}
	return false;
}

export function mapFsError(
	err: unknown,
	fallbackMessage: string,
	options: { missingStatusCode?: 400 | 404 } = {},
): { statusCode: FsErrorStatus; error: string } {
	const code = (err as NodeJS.ErrnoException)?.code;
	if (code === 'EACCES' || code === 'EPERM') {
		return {
			statusCode: 403,
			error: 'Permission denied accessing the target path on disk. Verify directory ownership for the panel user.',
		};
	}
	if (code === 'EROFS') {
		return {
			statusCode: 403,
			error: 'Filesystem is mounted read-only for this path. Check systemd ProtectHome/ReadWritePaths configuration.',
		};
	}
	if (code === 'EEXIST') {
		return { statusCode: 409, error: 'Target file or folder already exists.' };
	}
	if (code === 'ENOENT') {
		return {
			statusCode: options.missingStatusCode ?? 404,
			error: 'Target file or parent directory does not exist.',
		};
	}
	if (code === 'ENOTDIR') {
		return { statusCode: 400, error: 'Parent path is not a directory.' };
	}
	if (code === 'EISDIR') {
		return { statusCode: 400, error: 'Target path is a directory.' };
	}
	if (code === 'EINVAL' || code === 'ENAMETOOLONG') {
		return { statusCode: 400, error: 'Invalid file path or name.' };
	}
	if (code === 'ENOSPC' || code === 'EDQUOT') {
		return { statusCode: 500, error: 'Insufficient disk space or quota exceeded.' };
	}
	return { statusCode: 500, error: fallbackMessage };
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
} | { ok: false; error: string; statusCode?: FsErrorStatus } {
	const safeUser = validateSafeUsername(username) || 'admin';
	const userHome = ensureUserHomeDirectory(safeUser);
	const virtualRoot = `/home/${safeUser}`;
	if (isOutsideVirtualHomeAbsolute(requestedDir, safeUser)) {
		return { ok: false, error: `Access outside ${virtualRoot} is blocked.`, statusCode: 403 };
	}
	const confined = confinePath(userHome, requestedDir || virtualRoot, safeUser);
	if (!confined.ok) return { ok: false, error: confined.error, statusCode: 403 };

	try {
		if (!fs.existsSync(confined.resolved)) {
			if (confined.resolved === userHome) {
				return { ok: true, dir: virtualRoot, entries: [] };
			}
			return { ok: false, error: 'Directory does not exist.', statusCode: 404 };
		}
		if (!fs.statSync(confined.resolved).isDirectory()) {
			return { ok: false, error: 'Target path is not a directory.', statusCode: 400 };
		}
		const symCheck = assertNoSymlinkEscape(userHome, confined.resolved, { mustExist: true, allowRoot: true });
		if (!symCheck.ok) return { ok: false, error: symCheck.error, statusCode: 403 };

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
	} catch (err) {
		return { ok: false, ...mapFsError(err, 'Failed to list directory.') };
	}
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
} | { ok: false; error: string; statusCode?: FsErrorStatus } {
	const safeUser = validateSafeUsername(username) || 'admin';
	const userHome = ensureUserHomeDirectory(safeUser);
	if (isOutsideVirtualHomeAbsolute(requestedPath, safeUser)) {
		return { ok: false, error: `Access outside /home/${safeUser} is blocked.`, statusCode: 403 };
	}
	const confined = confinePath(userHome, requestedPath, safeUser);
	if (!confined.ok) return { ok: false, error: confined.error, statusCode: 403 };

	try {
		if (!fs.existsSync(confined.resolved)) {
			return { ok: false, error: 'File not found.', statusCode: 404 };
		}
		const symCheck = assertNoSymlinkEscape(userHome, confined.resolved, { mustExist: true });
		if (!symCheck.ok) return { ok: false, error: symCheck.error, statusCode: 403 };
		const stat = fs.lstatSync(confined.resolved);
		if (stat.isDirectory()) {
			return { ok: false, error: 'Cannot read a directory as text.', statusCode: 400 };
		}
		if (stat.size > 2 * 1024 * 1024) {
			return { ok: false, error: 'File exceeds 2 MB inline editor limit. Use Download instead.', statusCode: 400 };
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
	} catch (err) {
		return { ok: false, ...mapFsError(err, 'Failed to read file.') };
	}
}

export function createRealEntry(
	dir: string,
	name: string,
	type: 'file' | 'dir',
	content: string = '',
	username: string = 'admin',
):
	| { ok: true; virtualPath: string; resolvedPath: string; userHome: string; safeUser: string }
	| { ok: false; error: string; statusCode: FsErrorStatus } {
	const safeUser = validateSafeUsername(username) || 'admin';
	const userHome = ensureUserHomeDirectory(safeUser);
	const cleanName = String(name || '').trim();
	if (!validateSafeName(cleanName)) {
		return { ok: false, error: 'Invalid file or folder name.', statusCode: 400 };
	}
	const virtualRoot = `/home/${safeUser}`;
	const requestedDir = String(dir || '').trim() || virtualRoot;
	if (isOutsideVirtualHomeAbsolute(requestedDir, safeUser)) {
		return { ok: false, error: `Access outside ${virtualRoot} is blocked.`, statusCode: 403 };
	}
	const dirCheck = confinePath(userHome, requestedDir, safeUser);
	if (!dirCheck.ok) {
		return { ok: false, error: dirCheck.error, statusCode: 403 };
	}

	// Verify parent directory exists, is not a symlink, and is confined inside realHome
	let parentStat: fs.Stats;
	try {
		parentStat = fs.lstatSync(dirCheck.resolved);
	} catch (err) {
		const code = (err as NodeJS.ErrnoException)?.code;
		if (code === 'ENOENT') {
			return {
				ok: false,
				error: `Target directory "${requestedDir}" does not exist.`,
				statusCode: 400,
			};
		}
		return { ok: false, ...mapFsError(err, 'Unable to access target directory.', { missingStatusCode: 400 }) };
	}
	if (parentStat.isSymbolicLink()) {
		return { ok: false, error: 'Symbolic links are blocked for tenant security.', statusCode: 403 };
	}
	if (!parentStat.isDirectory()) {
		return { ok: false, error: 'Target parent path is not a directory.', statusCode: 400 };
	}

	const dirSymCheck = assertNoSymlinkEscape(userHome, dirCheck.resolved, { mustExist: true, allowRoot: true });
	if (!dirSymCheck.ok) {
		return { ok: false, error: dirSymCheck.error, statusCode: 403 };
	}

	let realHome: string;
	try {
		realHome = fs.realpathSync(userHome);
	} catch (err) {
		return { ok: false, ...mapFsError(err, 'Home directory unavailable.') };
	}

	const target = path.resolve(dirSymCheck.realTarget, cleanName);
	if (!target.startsWith(dirSymCheck.realTarget + path.sep) || !target.startsWith(realHome + path.sep)) {
		return { ok: false, error: 'Target path outside home directory.', statusCode: 403 };
	}

	// Use lstatSync to catch both existing entries and dangling symlinks
	try {
		const existingStat = fs.lstatSync(target);
		if (existingStat.isSymbolicLink()) {
			return { ok: false, error: 'Symbolic links are blocked for tenant security.', statusCode: 403 };
		}
		return {
			ok: false,
			error: `"${cleanName}" already exists in this directory.`,
			statusCode: 409,
		};
	} catch (err) {
		const code = (err as NodeJS.ErrnoException)?.code;
		if (code !== 'ENOENT') {
			return { ok: false, ...mapFsError(err, 'Unable to inspect target path.') };
		}
	}

	try {
		if (type === 'dir') {
			fs.mkdirSync(target, { recursive: false, mode: 0o755 });
		} else {
			fs.writeFileSync(target, String(content ?? ''), { encoding: 'utf8', mode: 0o644, flag: 'wx' });
		}
	} catch (err) {
		return { ok: false, ...mapFsError(err, `Failed to create ${type === 'dir' ? 'folder' : 'file'} "${cleanName}".`, { missingStatusCode: 400 }) };
	}

	return {
		ok: true,
		virtualPath: toVirtualHomePath(realHome, target, safeUser),
		resolvedPath: target,
		userHome: realHome,
		safeUser,
	};
}

export function saveRealFile(
	requestedPath: string,
	content: string,
	username: string = 'admin',
): { ok: true; virtualPath: string } | { ok: false; error: string; statusCode?: FsErrorStatus } {
	const safeUser = validateSafeUsername(username) || 'admin';
	const userHome = ensureUserHomeDirectory(safeUser);
	if (isOutsideVirtualHomeAbsolute(requestedPath, safeUser)) {
		return { ok: false, error: `Access outside /home/${safeUser} is blocked.`, statusCode: 403 };
	}
	const confined = confinePath(userHome, requestedPath, safeUser);
	if (!confined.ok) return { ok: false, error: confined.error, statusCode: 403 };
	const symCheck = assertNoSymlinkEscape(userHome, confined.resolved, { mustExist: true });
	if (!symCheck.ok) {
		const code = symCheck.error.includes('not found') ? 404 : 403;
		return { ok: false, error: symCheck.error, statusCode: code };
	}
	try {
		if (fs.lstatSync(confined.resolved).isDirectory()) {
			return { ok: false, error: 'Cannot save text content to a directory.', statusCode: 400 };
		}
		fs.writeFileSync(confined.resolved, String(content ?? ''), 'utf8');
		return { ok: true, virtualPath: toVirtualHomePath(userHome, confined.resolved, safeUser) };
	} catch (err) {
		return { ok: false, ...mapFsError(err, 'Failed to save file.') };
	}
}

export function chmodRealEntry(
	requestedPath: string,
	modeStr: string,
	username: string = 'admin',
): { ok: true; permissions: string } | { ok: false; error: string; statusCode?: FsErrorStatus } {
	const safeUser = validateSafeUsername(username) || 'admin';
	const userHome = ensureUserHomeDirectory(safeUser);
	const mode = validateChmodMode(modeStr);
	if (mode === null) {
		return { ok: false, error: 'Enter a valid octal permission mode (e.g. 0644 or 0755).', statusCode: 400 };
	}
	if (isOutsideVirtualHomeAbsolute(requestedPath, safeUser)) {
		return { ok: false, error: `Access outside /home/${safeUser} is blocked.`, statusCode: 403 };
	}
	const confined = confinePath(userHome, requestedPath, safeUser);
	if (!confined.ok) return { ok: false, error: confined.error, statusCode: 403 };
	if (confined.resolved === userHome) {
		return { ok: false, error: 'Cannot modify permissions on the home root directory.', statusCode: 403 };
	}
	const symCheck = assertNoSymlinkEscape(userHome, confined.resolved, { mustExist: true });
	if (!symCheck.ok) return { ok: false, error: symCheck.error, statusCode: 403 };
	try {
		fs.chmodSync(confined.resolved, mode);
		const stat = fs.lstatSync(confined.resolved);
		return { ok: true, permissions: formatOctalMode(stat.mode) };
	} catch (err) {
		return { ok: false, ...mapFsError(err, 'Failed to update permissions.') };
	}
}

export function deleteRealEntry(
	requestedPath: string,
	username: string = 'admin',
): { ok: true; name: string } | { ok: false; error: string; statusCode?: FsErrorStatus } {
	const safeUser = validateSafeUsername(username) || 'admin';
	const userHome = ensureUserHomeDirectory(safeUser);
	if (isOutsideVirtualHomeAbsolute(requestedPath, safeUser)) {
		return { ok: false, error: `Access outside /home/${safeUser} is blocked.`, statusCode: 403 };
	}
	const confined = confinePath(userHome, requestedPath, safeUser);
	if (!confined.ok) return { ok: false, error: confined.error, statusCode: 403 };
	if (confined.resolved === userHome) {
		return { ok: false, error: 'Cannot delete the home root directory.', statusCode: 403 };
	}
	const symCheck = assertNoSymlinkEscape(userHome, confined.resolved, { mustExist: true });
	if (!symCheck.ok) return { ok: false, error: symCheck.error, statusCode: 403 };
	try {
		const name = path.basename(confined.resolved);
		fs.rmSync(confined.resolved, { recursive: true, force: true });
		return { ok: true, name };
	} catch (err) {
		return { ok: false, ...mapFsError(err, 'Failed to delete entry.') };
	}
}

export function resolveDownloadableFile(
	requestedPath: string,
	username: string = 'admin',
): {
	ok: true;
	resolved: string;
	name: string;
} | { ok: false; error: string; statusCode?: FsErrorStatus } {
	const safeUser = validateSafeUsername(username) || 'admin';
	const userHome = ensureUserHomeDirectory(safeUser);
	if (isOutsideVirtualHomeAbsolute(requestedPath, safeUser)) {
		return { ok: false, error: `Access outside /home/${safeUser} is blocked.`, statusCode: 403 };
	}
	const confined = confinePath(userHome, requestedPath, safeUser);
	if (!confined.ok) return { ok: false, error: confined.error, statusCode: 403 };
	const symCheck = assertNoSymlinkEscape(userHome, confined.resolved, { mustExist: true });
	if (!symCheck.ok) {
		const code = symCheck.error.includes('not found') ? 404 : 403;
		return { ok: false, error: symCheck.error, statusCode: code };
	}
	try {
		if (fs.lstatSync(confined.resolved).isDirectory()) {
			return { ok: false, error: 'File not found.', statusCode: 404 };
		}
		return { ok: true, resolved: confined.resolved, name: path.basename(confined.resolved) };
	} catch (err) {
		return { ok: false, ...mapFsError(err, 'File not found.') };
	}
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
): { ok: true; filename: string; size: string } | { ok: false; error: string; statusCode?: FsErrorStatus } {
	const safeUser = validateSafeUsername(username) || 'admin';
	const userHome = ensureUserHomeDirectory(safeUser);
	const cleanName = String(archiveName || '').trim().replace(/[^a-zA-Z0-9._-]/g, '');
	if (!cleanName) return { ok: false, error: 'Provide a valid archive name.', statusCode: 400 };
	const finalName = cleanName.endsWith('.json.gz') ? cleanName : `${cleanName}.json.gz`;
	if (isOutsideVirtualHomeAbsolute(dir || `/home/${safeUser}`, safeUser)) {
		return { ok: false, error: `Access outside /home/${safeUser} is blocked.`, statusCode: 403 };
	}
	const dirCheck = confinePath(userHome, dir || `/home/${safeUser}`, safeUser);
	if (!dirCheck.ok) return { ok: false, error: dirCheck.error, statusCode: 403 };

	const targetPath = path.resolve(dirCheck.resolved, finalName);
	if (!targetPath.startsWith(userHome + path.sep)) {
		return { ok: false, error: 'Archive target outside home directory.', statusCode: 403 };
	}
	try {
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
	} catch (err) {
		return { ok: false, ...mapFsError(err, 'Failed to create archive.') };
	}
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

// ============================================================================
// REAL FILE UPLOAD & SAFE ARCHIVE EXTRACTION (ZERO-SLIP / ZERO-SHELL)
// ============================================================================

const DEFAULT_MAX_UPLOAD_MB = 100;
const MIN_MAX_UPLOAD_MB = 1;
const MAX_CONFIGURABLE_UPLOAD_MB = 1024;
const MAX_ARCHIVE_ENTRIES = 5000;
const MAX_EXTRACT_TOTAL_BYTES = 500 * 1024 * 1024;
const ARCHIVE_CMD_TIMEOUT_MS = 120_000;
const ARCHIVE_LIST_MAX_BUFFER = 8 * 1024 * 1024;

export type SupportedArchiveKind = 'zip' | 'tar' | 'tar.gz';

export function getMaxUploadSizeMb(): number {
	const raw = Number(process.env.SILICON_MAX_UPLOAD_MB);
	if (Number.isFinite(raw) && raw >= MIN_MAX_UPLOAD_MB && raw <= MAX_CONFIGURABLE_UPLOAD_MB) {
		return Math.floor(raw);
	}
	return DEFAULT_MAX_UPLOAD_MB;
}

export function getMaxUploadSizeBytes(): number {
	return getMaxUploadSizeMb() * 1024 * 1024;
}

/**
 * Strips any directory components (POSIX or Windows) and rejects null bytes,
 * control characters, dot-traversal names, and oversized filenames.
 */
export function sanitizeUploadFilename(
	rawName: unknown,
): { ok: true; name: string } | { ok: false; error: string } {
	if (typeof rawName !== 'string') {
		return { ok: false, error: 'Missing upload filename.' };
	}
	if (rawName.includes('\0') || /[\x00-\x1f\x7f]/.test(rawName)) {
		return { ok: false, error: 'Filename contains forbidden control characters or null bytes.' };
	}
	const parts = rawName.split(/[\\/]/);
	const base = (parts[parts.length - 1] || '').trim();
	if (!base || base === '.' || base === '..') {
		return { ok: false, error: 'Invalid upload filename.' };
	}
	if (base.includes('/') || base.includes('\\')) {
		return { ok: false, error: 'Invalid upload filename.' };
	}
	if (Buffer.byteLength(base, 'utf8') > 255) {
		return { ok: false, error: 'Filename exceeds 255 bytes.' };
	}
	return { ok: true, name: base };
}

export function isSupportedArchiveName(filename: string): SupportedArchiveKind | null {
	const lower = String(filename || '').trim().toLowerCase();
	if (lower.endsWith('.zip')) return 'zip';
	if (lower.endsWith('.tar.gz') || lower.endsWith('.tgz')) return 'tar.gz';
	if (lower.endsWith('.tar')) return 'tar';
	return null;
}

/**
 * Pure Zip-Slip / path-traversal guard for every archive member path.
 */
export function validateArchiveEntryPath(
	entryPath: string,
	destRootReal: string,
	homeRootReal: string,
): { ok: true; normalized: string } | { ok: false; error: string } {
	if (typeof entryPath !== 'string' || !entryPath.trim()) {
		return { ok: false, error: 'Archive contains an empty entry path.' };
	}
	if (entryPath.includes('\0') || /[\x00-\x1f\x7f]/.test(entryPath)) {
		return { ok: false, error: 'Archive entry contains forbidden control characters or null bytes.' };
	}
	const normalized = entryPath.replace(/\\/g, '/');
	if (normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized)) {
		return {
			ok: false,
			error: `Archive rejected: entry "${entryPath}" uses an absolute path.`,
		};
	}
	const segments = normalized.split('/');
	for (const seg of segments) {
		if (seg === '..') {
			return {
				ok: false,
				error: `Archive rejected: entry "${entryPath}" attempts path traversal (Zip-Slip).`,
			};
		}
	}
	const cleanDest = path.resolve(destRootReal);
	const cleanHome = path.resolve(homeRootReal);
	const resolved = path.resolve(cleanDest, normalized);
	if (
		(resolved !== cleanDest && !resolved.startsWith(cleanDest + path.sep)) ||
		(resolved !== cleanHome && !resolved.startsWith(cleanHome + path.sep))
	) {
		return {
			ok: false,
			error: `Archive rejected: entry "${entryPath}" escapes destination directory.`,
		};
	}
	return { ok: true, normalized };
}

/**
 * Inspects `unzip -Z -l` output for symlinks and total uncompressed size.
 */
export function inspectUnzipVerboseOutput(stdout: string): {
	hasSymlink: boolean;
	totalUncompressedBytes: number;
} {
	let hasSymlink = false;
	let totalUncompressedBytes = 0;
	for (const rawLine of stdout.split(/\r?\n/)) {
		const line = rawLine.trim();
		if (!line) continue;
		// Example ZipInfo line:
		// -rw-r--r--  3.0 unx      123 tx       89 defN 26-Dec-25 19:00 file.txt
		// lrwxrwxrwx  3.0 unx       11 tx       11 stor 26-Dec-25 19:00 evil-link
		const match = line.match(/^([\-dlcbps][rwxstST\-]{9})\s+\S+\s+\S+\s+(\d+)\s+/);
		if (!match) continue;
		const modeStr = match[1];
		const sizeBytes = Number(match[2] || 0);
		if (modeStr.startsWith('l') || modeStr.startsWith('c') || modeStr.startsWith('b') || modeStr.startsWith('p')) {
			hasSymlink = true;
		}
		if (Number.isFinite(sizeBytes) && sizeBytes > 0) {
			totalUncompressedBytes += sizeBytes;
		}
	}
	return { hasSymlink, totalUncompressedBytes };
}

/**
 * Inspects `tar -tvf` / `tar -tzvf` output for symlinks, hardlinks, special files, and total size.
 */
export function inspectTarVerboseOutput(stdout: string): {
	hasUnsafeEntryType: boolean;
	totalUncompressedBytes: number;
} {
	let hasUnsafeEntryType = false;
	let totalUncompressedBytes = 0;
	for (const rawLine of stdout.split(/\r?\n/)) {
		const line = rawLine.trim();
		if (!line) continue;
		// Example tar -tvf line:
		// -rw-r--r-- user/group     1234 2026-12-25 19:00 path/to/file
		// lrwxrwxrwx user/group        0 2026-12-25 19:00 link -> /etc/passwd
		const match = line.match(/^([\-dlhcbpsD][rwxstST\-]{9})\s+\S+\s+(\d+)\s+/);
		if (!match) continue;
		const modeChar = match[1][0];
		const sizeBytes = Number(match[2] || 0);
		if (modeChar !== '-' && modeChar !== 'd') {
			hasUnsafeEntryType = true;
		}
		if (Number.isFinite(sizeBytes) && sizeBytes > 0) {
			totalUncompressedBytes += sizeBytes;
		}
	}
	return { hasUnsafeEntryType, totalUncompressedBytes };
}

export function resolveUploadDirectory(
	requestedDir: string,
	username: string = 'admin',
):
	| {
			ok: true;
			safeUser: string;
			userHome: string;
			resolvedDir: string;
			virtualDir: string;
	  }
	| { ok: false; error: string; statusCode: 400 | 403 } {
	const safeUser = validateSafeUsername(username) || 'admin';
	const userHome = ensureUserHomeDirectory(safeUser);
	const virtualRoot = `/home/${safeUser}`;
	if (isOutsideVirtualHomeAbsolute(requestedDir, safeUser)) {
		return { ok: false, error: `Access outside ${virtualRoot} is blocked.`, statusCode: 403 };
	}
	const confined = confinePath(userHome, requestedDir || virtualRoot, safeUser);
	if (!confined.ok) {
		return { ok: false, error: confined.error, statusCode: 403 };
	}

	if (!fs.existsSync(confined.resolved)) {
		return { ok: false, error: 'Target upload directory does not exist.', statusCode: 400 };
	}
	let stat: fs.Stats;
	try {
		stat = fs.lstatSync(confined.resolved);
	} catch (err) {
		const code = (err as NodeJS.ErrnoException)?.code;
		return {
			ok: false,
			error: code === 'EACCES' || code === 'EPERM' ? 'Permission denied accessing target directory.' : 'Target directory is unavailable.',
			statusCode: code === 'EACCES' || code === 'EPERM' ? 403 : 400,
		};
	}
	if (stat.isSymbolicLink()) {
		return { ok: false, error: 'Symbolic links are blocked for tenant security.', statusCode: 403 };
	}
	if (!stat.isDirectory()) {
		return { ok: false, error: 'Target upload path is not a directory.', statusCode: 400 };
	}
	const symCheck = assertNoSymlinkEscape(userHome, confined.resolved, { mustExist: true, allowRoot: true });
	if (!symCheck.ok) {
		return { ok: false, error: symCheck.error, statusCode: 403 };
	}
	return {
		ok: true,
		safeUser,
		userHome,
		resolvedDir: symCheck.realTarget,
		virtualDir: toVirtualHomePath(userHome, symCheck.realTarget, safeUser),
	};
}

export function resolveUploadTargetFile(
	resolvedDir: string,
	userHome: string,
	rawFilename: string,
): { ok: true; targetPath: string; name: string } | { ok: false; error: string; statusCode: 400 | 403 } {
	const clean = sanitizeUploadFilename(rawFilename);
	if (!clean.ok) {
		return { ok: false, error: clean.error, statusCode: 400 };
	}
	const targetPath = path.resolve(resolvedDir, clean.name);
	let realHome: string;
	try {
		realHome = fs.realpathSync(userHome);
	} catch {
		return { ok: false, error: 'Home directory unavailable.', statusCode: 403 };
	}
	if (!targetPath.startsWith(resolvedDir + path.sep) || !targetPath.startsWith(realHome + path.sep)) {
		return { ok: false, error: 'Upload target path escapes allowed directory.', statusCode: 403 };
	}
	if (fs.existsSync(targetPath)) {
		try {
			const lst = fs.lstatSync(targetPath);
			if (lst.isSymbolicLink()) {
				return { ok: false, error: 'Cannot overwrite a symbolic link.', statusCode: 403 };
			}
			if (lst.isDirectory()) {
				return { ok: false, error: `Cannot overwrite directory "${clean.name}" with an uploaded file.`, statusCode: 400 };
			}
		} catch {
			return { ok: false, error: 'Permission denied inspecting target file.', statusCode: 403 };
		}
	}
	return { ok: true, targetPath, name: clean.name };
}

async function resolveLinuxUserIds(safeUser: string, userHome: string): Promise<{ uid: number; gid: number } | null> {
	try {
		const [{ stdout: uOut }, { stdout: gOut }] = await Promise.all([
			execFileAsync('id', ['-u', safeUser], { timeout: 3000 }),
			execFileAsync('id', ['-g', safeUser], { timeout: 3000 }),
		]);
		const uid = Number(uOut.trim());
		const gid = Number(gOut.trim());
		if (Number.isInteger(uid) && uid >= 0 && Number.isInteger(gid) && gid >= 0) {
			return { uid, gid };
		}
	} catch {
		// Fall back to home directory owner if `id` does not have the user (e.g., preview)
	}
	try {
		const st = fs.statSync(userHome);
		return { uid: st.uid, gid: st.gid };
	} catch {
		return null;
	}
}

function chownTreeBestEffort(targetPath: string, uid: number, gid: number, recursive: boolean): void {
	try {
		const st = fs.lstatSync(targetPath);
		if (st.isSymbolicLink()) return;
		fs.chownSync(targetPath, uid, gid);
		if (recursive && st.isDirectory()) {
			for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
				if (entry.isSymbolicLink()) continue;
				chownTreeBestEffort(path.join(targetPath, entry.name), uid, gid, true);
			}
		}
	} catch {
		// Non-root daemon cannot chown across users unless root/CAP_CHOWN; skip silently after successful write
	}
}

export async function applyTargetUserOwnership(
	targetPath: string,
	safeUser: string,
	userHome: string,
	recursive: boolean = false,
): Promise<void> {
	if (!isHostCliEnabled()) return;
	const ids = await resolveLinuxUserIds(safeUser, userHome);
	if (!ids) return;
	chownTreeBestEffort(targetPath, ids.uid, ids.gid, recursive);
}

/**
 * Extracts a `.zip`, `.tar`, `.tar.gz`, or `.tgz` archive inside `/home/<user>/`
 * using real system `unzip` / `tar` binaries via `execFile` (never a shell),
 * after strictly pre-scanning all entries against Zip-Slip, absolute paths,
 * symlinks/hardlinks, and archive bombs.
 */
export async function extractRealArchive(
	requestedArchivePath: string,
	requestedTargetDir: string | undefined,
	username: string = 'admin',
): Promise<
	| {
			ok: true;
			archiveName: string;
			destination: string;
			extractedCount: number;
	  }
	| { ok: false; error: string; statusCode: 400 | 403 | 404 | 500 | 501 }
> {
	const safeUser = validateSafeUsername(username) || 'admin';
	const userHome = ensureUserHomeDirectory(safeUser);
	if (isOutsideVirtualHomeAbsolute(requestedArchivePath, safeUser)) {
		return { ok: false, error: `Access outside /home/${safeUser} is blocked.`, statusCode: 403 };
	}
	const confinedArchive = confinePath(userHome, requestedArchivePath, safeUser);
	if (!confinedArchive.ok) {
		return { ok: false, error: confinedArchive.error, statusCode: 403 };
	}

	if (!fs.existsSync(confinedArchive.resolved)) {
		return { ok: false, error: 'Archive file not found.', statusCode: 404 };
	}
	const archiveSymCheck = assertNoSymlinkEscape(userHome, confinedArchive.resolved, { mustExist: true });
	if (!archiveSymCheck.ok) {
		return { ok: false, error: archiveSymCheck.error, statusCode: 403 };
	}
	const archiveReal = archiveSymCheck.realTarget;
	let archiveStat: fs.Stats;
	try {
		archiveStat = fs.lstatSync(archiveReal);
	} catch {
		return { ok: false, error: 'Permission denied reading archive.', statusCode: 403 };
	}
	if (archiveStat.isDirectory()) {
		return { ok: false, error: 'Cannot extract a directory.', statusCode: 400 };
	}

	const archiveName = path.basename(archiveReal);
	const kind = isSupportedArchiveName(archiveName);
	if (!kind) {
		return {
			ok: false,
			error: 'Unsupported archive format. Supported formats: .zip, .tar, .tar.gz, .tgz.',
			statusCode: 400,
		};
	}

	let realHome: string;
	try {
		realHome = fs.realpathSync(userHome);
	} catch {
		return { ok: false, error: 'Home directory unavailable.', statusCode: 403 };
	}

	// Determine destination directory (default: same folder as archive)
	const virtualDefaultDest = toVirtualHomePath(userHome, path.dirname(archiveReal), safeUser);
	const rawDest = requestedTargetDir && requestedTargetDir.trim() ? requestedTargetDir.trim() : virtualDefaultDest;
	if (isOutsideVirtualHomeAbsolute(rawDest, safeUser)) {
		return { ok: false, error: `Extraction destination outside /home/${safeUser} is blocked.`, statusCode: 403 };
	}
	const confinedDest = confinePath(userHome, rawDest, safeUser);
	if (!confinedDest.ok) {
		return { ok: false, error: confinedDest.error, statusCode: 403 };
	}

	const destExists = fs.existsSync(confinedDest.resolved);
	const destSymCheck = assertNoSymlinkEscape(userHome, confinedDest.resolved, {
		mustExist: false,
		allowRoot: true,
	});
	if (!destSymCheck.ok) {
		return { ok: false, error: destSymCheck.error, statusCode: 403 };
	}
	if (destExists && !fs.lstatSync(confinedDest.resolved).isDirectory()) {
		return { ok: false, error: 'Extraction destination is not a directory.', statusCode: 400 };
	}
	const destReal = destExists ? destSymCheck.realTarget : confinedDest.resolved;

	// Step 1: Pre-scan archive members BEFORE extracting any file to disk
	let entryNames: string[] = [];
	try {
		if (kind === 'zip') {
			const [{ stdout: namesOut }, { stdout: verboseOut }] = await Promise.all([
				execFileAsync('unzip', ['-Z', '-1', archiveReal], {
					timeout: ARCHIVE_CMD_TIMEOUT_MS,
					maxBuffer: ARCHIVE_LIST_MAX_BUFFER,
					windowsHide: true,
				}),
				execFileAsync('unzip', ['-Z', '-l', archiveReal], {
					timeout: ARCHIVE_CMD_TIMEOUT_MS,
					maxBuffer: ARCHIVE_LIST_MAX_BUFFER,
					windowsHide: true,
				}),
			]);
			entryNames = namesOut
				.split(/\r?\n/)
				.map((l) => l.trimEnd())
				.filter(Boolean);
			const meta = inspectUnzipVerboseOutput(verboseOut);
			if (meta.hasSymlink) {
				return {
					ok: false,
					error: 'Archive rejected: symbolic links or special files inside archives are blocked for security.',
					statusCode: 400,
				};
			}
			const maxBytes = Math.max(MAX_EXTRACT_TOTAL_BYTES, getMaxUploadSizeBytes() * 5);
			if (meta.totalUncompressedBytes > maxBytes) {
				return {
					ok: false,
					error: `Archive rejected: uncompressed size exceeds maximum limit (${formatBytes(maxBytes)}).`,
					statusCode: 400,
				};
			}
		} else {
			const listFlag = kind === 'tar.gz' ? '-tzf' : '-tf';
			const verboseFlag = kind === 'tar.gz' ? '-tzvf' : '-tvf';
			const [{ stdout: namesOut }, { stdout: verboseOut }] = await Promise.all([
				execFileAsync('tar', [listFlag, archiveReal], {
					timeout: ARCHIVE_CMD_TIMEOUT_MS,
					maxBuffer: ARCHIVE_LIST_MAX_BUFFER,
					windowsHide: true,
				}),
				execFileAsync('tar', [verboseFlag, archiveReal], {
					timeout: ARCHIVE_CMD_TIMEOUT_MS,
					maxBuffer: ARCHIVE_LIST_MAX_BUFFER,
					windowsHide: true,
				}),
			]);
			entryNames = namesOut
				.split(/\r?\n/)
				.map((l) => l.trimEnd())
				.filter(Boolean);
			const meta = inspectTarVerboseOutput(verboseOut);
			if (meta.hasUnsafeEntryType) {
				return {
					ok: false,
					error: 'Archive rejected: symbolic links, hard links, or special files inside archives are blocked for security.',
					statusCode: 400,
				};
			}
			const maxBytes = Math.max(MAX_EXTRACT_TOTAL_BYTES, getMaxUploadSizeBytes() * 5);
			if (meta.totalUncompressedBytes > maxBytes) {
				return {
					ok: false,
					error: `Archive rejected: uncompressed size exceeds maximum limit (${formatBytes(maxBytes)}).`,
					statusCode: 400,
				};
			}
		}
	} catch (err) {
		const execErr = err as NodeJS.ErrnoException & { stderr?: string };
		if (execErr.code === 'ENOENT') {
			const tool = kind === 'zip' ? 'unzip' : 'tar';
			return {
				ok: false,
				error: `System extraction binary "${tool}" is not installed on this server.`,
				statusCode: 501,
			};
		}
		if (execErr.code === 'EACCES' || execErr.code === 'EPERM') {
			return { ok: false, error: 'Permission denied inspecting archive.', statusCode: 403 };
		}
		return {
			ok: false,
			error: `Invalid or corrupted archive: ${(execErr.stderr || execErr.message || 'unable to inspect contents').trim().slice(0, 240)}`,
			statusCode: 400,
		};
	}

	if (entryNames.length === 0) {
		return { ok: false, error: 'Archive is empty.', statusCode: 400 };
	}
	if (entryNames.length > MAX_ARCHIVE_ENTRIES) {
		return {
			ok: false,
			error: `Archive rejected: contains ${entryNames.length} entries (limit is ${MAX_ARCHIVE_ENTRIES}).`,
			statusCode: 400,
		};
	}

	// Validate every single archive entry against Zip-Slip & root escape
	for (const entry of entryNames) {
		const check = validateArchiveEntryPath(entry, destReal, realHome);
		if (!check.ok) {
			return { ok: false, error: check.error, statusCode: 400 };
		}
	}

	// Ensure destination directory exists after security checks succeed
	try {
		if (!destExists) {
			fs.mkdirSync(destReal, { recursive: true });
		}
	} catch (err) {
		const code = (err as NodeJS.ErrnoException)?.code;
		return {
			ok: false,
			error: code === 'EACCES' || code === 'EPERM' ? 'Permission denied creating destination directory.' : 'Could not create extraction destination.',
			statusCode: code === 'EACCES' || code === 'EPERM' ? 403 : 400,
		};
	}

	const finalDestReal = fs.realpathSync(destReal);
	if (!isPathWithinRealRoot(realHome, finalDestReal)) {
		return { ok: false, error: 'Extraction destination escapes home directory.', statusCode: 403 };
	}

	// Step 2: Execute real extraction via execFile (strict argument arrays, zero shell)
	try {
		if (kind === 'zip') {
			await execFileAsync('unzip', ['-o', '-q', archiveReal, '-d', finalDestReal], {
				timeout: ARCHIVE_CMD_TIMEOUT_MS,
				maxBuffer: ARCHIVE_LIST_MAX_BUFFER,
				windowsHide: true,
			});
		} else {
			const extractFlag = kind === 'tar.gz' ? '-xzf' : '-xf';
			await execFileAsync(
				'tar',
				['--no-same-owner', '--no-same-permissions', extractFlag, archiveReal, '-C', finalDestReal],
				{
					timeout: ARCHIVE_CMD_TIMEOUT_MS,
					maxBuffer: ARCHIVE_LIST_MAX_BUFFER,
					windowsHide: true,
				},
			);
		}
	} catch (err) {
		const execErr = err as NodeJS.ErrnoException & { stderr?: string };
		if (execErr.code === 'ENOENT') {
			const tool = kind === 'zip' ? 'unzip' : 'tar';
			return {
				ok: false,
				error: `System extraction binary "${tool}" is not installed on this server.`,
				statusCode: 501,
			};
		}
		if (execErr.code === 'EACCES' || execErr.code === 'EPERM') {
			return { ok: false, error: 'Permission denied writing extracted files.', statusCode: 403 };
		}
		return {
			ok: false,
			error: `Extraction failed: ${(execErr.stderr || execErr.message || 'unknown error').trim().slice(0, 240)}`,
			statusCode: 500,
		};
	}

	// Post-extraction ownership alignment when running via host CLI
	for (const entry of entryNames) {
		const topLevel = entry.replace(/\\/g, '/').split('/').filter(Boolean)[0];
		if (!topLevel) continue;
		const extractedTop = path.resolve(finalDestReal, topLevel);
		if (extractedTop.startsWith(finalDestReal + path.sep) && fs.existsSync(extractedTop)) {
			await applyTargetUserOwnership(extractedTop, safeUser, userHome, true);
		}
	}

	return {
		ok: true,
		archiveName,
		destination: toVirtualHomePath(userHome, finalDestReal, safeUser),
		extractedCount: entryNames.length,
	};
}

