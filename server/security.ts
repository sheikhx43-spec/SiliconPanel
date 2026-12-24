// server/security.ts
// SiliconPanel
// Created by MD MAINUL HASAN on 17/12/2026.
// Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.

import crypto from 'node:crypto';
import path from 'node:path';

const SCRYPT_KEYLEN = 64;
const DEFAULT_TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function hashPassword(password: string): string {
	const raw = String(password || '');
	const salt = crypto.randomBytes(16).toString('hex');
	const derived = crypto.scryptSync(raw, salt, SCRYPT_KEYLEN).toString('hex');
	return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
	if (!password || !storedHash || !storedHash.startsWith('scrypt$')) return false;
	const parts = storedHash.split('$');
	if (parts.length !== 3) return false;
	const [, salt, expectedHex] = parts;
	if (!salt || !expectedHex) return false;
	try {
		const derived = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN);
		const expected = Buffer.from(expectedHex, 'hex');
		if (derived.length !== expected.length) return false;
		return crypto.timingSafeEqual(derived, expected);
	} catch {
		return false;
	}
}

export function createSessionSecret(options?: { requireInProd?: boolean; envSecret?: string }): string {
	const raw = options?.envSecret !== undefined ? options.envSecret : process.env.SILICON_SESSION_SECRET;
	const envSecret = String(raw || '').trim();
	const isProd = options?.requireInProd ?? process.env.NODE_ENV === 'production';

	if (envSecret.length >= 32) return envSecret;
	if (!isProd && envSecret.length >= 16) return envSecret;

	if (isProd) {
		throw new Error(
			'SILICON_SESSION_SECRET environment variable must be set to at least 32 characters in production mode.',
		);
	}
	return crypto.randomBytes(32).toString('hex');
}

export type ApiKeyScope = 'admin' | 'billing' | 'dns-cluster';

export interface SessionPayload {
	sub: string;
	role: string;
	displayName: string;
	scope: 'panel' | 'webmail';
	authMethod?: 'session' | 'api-key';
	apiScope?: string;
	credId?: string;
	exp: number;
}

export function signSessionToken(
	payload: Omit<SessionPayload, 'exp'>,
	secret: string,
	ttlMs: number = DEFAULT_TOKEN_TTL_MS,
): string {
	const fullPayload: SessionPayload = {
		...payload,
		exp: Date.now() + ttlMs,
	};
	const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
	const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
	return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string, secret: string): SessionPayload | null {
	if (!token || typeof token !== 'string' || !token.includes('.')) return null;
	const [encoded, sig] = token.split('.');
	if (!encoded || !sig) return null;
	try {
		const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
		const a = Buffer.from(sig, 'utf8');
		const b = Buffer.from(expectedSig, 'utf8');
		if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
		const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
		if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
		if (!parsed.sub || !parsed.scope) return null;
		return parsed;
	} catch {
		return null;
	}
}

export function hasApiScope(session: SessionPayload | undefined, required: ApiKeyScope): boolean {
	if (!session) return false;
	if (session.authMethod !== 'api-key') {
		return required === 'admin' ? session.role === 'Administrator' : true;
	}
	const perms = String(session.apiScope || '')
		.toLowerCase()
		.split(/[\s,;]+/)
		.filter(Boolean);
	if (perms.includes('admin') || perms.includes('all')) return true;
	if (required === 'admin') return false;
	if (required === 'billing') {
		return perms.includes('billing') || perms.includes('list-resources');
	}
	if (required === 'dns-cluster') {
		return perms.includes('dns-cluster') || perms.includes('sync-dns-cluster') || perms.includes('billing');
	}
	return false;
}

// ============================================================
// RFC 6238 TOTP TWO-FACTOR AUTHENTICATION (ZERO DEPENDENCY)
// ============================================================

export function base32Encode(buffer: Buffer): string {
	let bits = 0;
	let value = 0;
	let output = '';
	for (const byte of buffer) {
		value = (value << 8) | byte;
		bits += 8;
		while (bits >= 5) {
			output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
			bits -= 5;
		}
	}
	if (bits > 0) {
		output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
	}
	return output;
}

export function base32Decode(encoded: string): Buffer {
	const cleaned = String(encoded || '')
		.toUpperCase()
		.replace(/=+$/, '')
		.replace(/[^A-Z2-7]/g, '');
	let bits = 0;
	let value = 0;
	const bytes: number[] = [];
	for (const ch of cleaned) {
		const idx = BASE32_ALPHABET.indexOf(ch);
		if (idx === -1) continue;
		value = (value << 5) | idx;
		bits += 5;
		if (bits >= 8) {
			bytes.push((value >>> (bits - 8)) & 0xff);
			bits -= 8;
		}
	}
	return Buffer.from(bytes);
}

export function generateTotpSecret(bytes: number = 20): string {
	return base32Encode(crypto.randomBytes(bytes));
}

export function generateTotpCode(
	secret: string,
	timeMs: number = Date.now(),
	stepSec: number = 30,
	digits: number = 6,
): string {
	const key = base32Decode(secret);
	const counter = Math.floor(timeMs / 1000 / stepSec);
	const counterBuf = Buffer.alloc(8);
	counterBuf.writeBigUInt64BE(BigInt(counter), 0);
	const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
	const offset = hmac[hmac.length - 1] & 0x0f;
	const binCode =
		((hmac[offset] & 0x7f) << 24) |
		((hmac[offset + 1] & 0xff) << 16) |
		((hmac[offset + 2] & 0xff) << 8) |
		(hmac[offset + 3] & 0xff);
	return String(binCode % 10 ** digits).padStart(digits, '0');
}

export function verifyTotpCode(
	secret: string,
	code: string,
	windowSteps: number = 1,
	timeMs: number = Date.now(),
	stepSec: number = 30,
): boolean {
	const cleanCode = String(code || '').replace(/\s+/g, '');
	if (!secret || !/^\d{6}$/.test(cleanCode)) return false;
	const candidate = Buffer.from(cleanCode, 'utf8');
	for (let delta = -windowSteps; delta <= windowSteps; delta++) {
		const expected = generateTotpCode(secret, timeMs + delta * stepSec * 1000, stepSec, 6);
		const expectedBuf = Buffer.from(expected, 'utf8');
		if (candidate.length === expectedBuf.length && crypto.timingSafeEqual(candidate, expectedBuf)) {
			return true;
		}
	}
	return false;
}

export function buildOtpAuthUri(username: string, secret: string, issuer: string = 'Silicon Panel'): string {
	const label = encodeURIComponent(`${issuer}:${username}`);
	const encIssuer = encodeURIComponent(issuer);
	return `otpauth://totp/${label}?secret=${encodeURIComponent(secret)}&issuer=${encIssuer}&algorithm=SHA1&digits=6&period=30`;
}

export function generateRecoveryCodes(count: number = 6): string[] {
	const codes: string[] = [];
	for (let i = 0; i < count; i++) {
		const raw = crypto.randomBytes(4).toString('hex').toUpperCase();
		codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
	}
	return codes;
}

// ============================================================
// SLIDING-WINDOW LOGIN RATE LIMITER & PROGRESSIVE LOCKOUT
// ============================================================

export interface RateLimitDecision {
	allowed: boolean;
	retryAfterSec: number;
	remaining: number;
}

interface RateLimitBucket {
	attempts: number[];
	lockoutCount: number;
	lockedUntil: number;
}

export class AuthRateLimiter {
	private readonly maxAttempts: number;
	private readonly windowMs: number;
	private readonly baseLockoutMs: number;
	private readonly maxLockoutMs: number;
	private readonly buckets = new Map<string, RateLimitBucket>();

	constructor(options?: {
		maxAttempts?: number;
		windowMs?: number;
		baseLockoutMs?: number;
		maxLockoutMs?: number;
	}) {
		this.maxAttempts = options?.maxAttempts ?? 5;
		this.windowMs = options?.windowMs ?? 15 * 60 * 1000;
		this.baseLockoutMs = options?.baseLockoutMs ?? 60 * 1000;
		this.maxLockoutMs = options?.maxLockoutMs ?? 15 * 60 * 1000;
	}

	private prune(bucket: RateLimitBucket, now: number): void {
		const cutoff = now - this.windowMs;
		bucket.attempts = bucket.attempts.filter((ts) => ts > cutoff);
	}

	check(key: string, now: number = Date.now()): RateLimitDecision {
		const bucket = this.buckets.get(key);
		if (!bucket) {
			return { allowed: true, retryAfterSec: 0, remaining: this.maxAttempts };
		}
		if (bucket.lockedUntil > now) {
			return {
				allowed: false,
				retryAfterSec: Math.max(1, Math.ceil((bucket.lockedUntil - now) / 1000)),
				remaining: 0,
			};
		}
		this.prune(bucket, now);
		const remaining = Math.max(0, this.maxAttempts - bucket.attempts.length);
		return { allowed: true, retryAfterSec: 0, remaining };
	}

	recordFailure(key: string, now: number = Date.now()): RateLimitDecision {
		let bucket = this.buckets.get(key);
		if (!bucket) {
			bucket = { attempts: [], lockoutCount: 0, lockedUntil: 0 };
			this.buckets.set(key, bucket);
		}
		this.prune(bucket, now);
		bucket.attempts.push(now);
		if (bucket.attempts.length >= this.maxAttempts) {
			bucket.lockoutCount += 1;
			const multiplier = Math.min(16, 2 ** (bucket.lockoutCount - 1));
			const duration = Math.min(this.maxLockoutMs, this.baseLockoutMs * multiplier);
			bucket.lockedUntil = now + duration;
			bucket.attempts = [];
			return {
				allowed: false,
				retryAfterSec: Math.max(1, Math.ceil(duration / 1000)),
				remaining: 0,
			};
		}
		return {
			allowed: true,
			retryAfterSec: 0,
			remaining: Math.max(0, this.maxAttempts - bucket.attempts.length),
		};
	}

	recordSuccess(key: string): void {
		this.buckets.delete(key);
	}

	reset(): void {
		this.buckets.clear();
	}
}

// ============================================================
// COOKIES, PATH CONFINEMENT & INPUT VALIDATION
// ============================================================

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
	const out: Record<string, string> = {};
	if (!cookieHeader) return out;
	for (const part of cookieHeader.split(';')) {
		const idx = part.indexOf('=');
		if (idx <= 0) continue;
		const key = part.slice(0, idx).trim();
		const val = part.slice(idx + 1).trim();
		if (key) {
			try {
				out[key] = decodeURIComponent(val);
			} catch {
				out[key] = val;
			}
		}
	}
	return out;
}

export function validateSafeUsername(username: string): string | null {
	const clean = String(username || '').trim().toLowerCase();
	if (!/^[a-z0-9._-]{1,32}$/.test(clean) || clean === '.' || clean === '..') return null;
	return clean;
}

export function confinePath(
	baseDir: string,
	requestedPath: string,
	username: string = 'admin',
): { ok: true; resolved: string; relative: string } | { ok: false; error: string } {
	const safeUser = validateSafeUsername(username) || 'admin';
	const virtualPrefix = `/home/${safeUser}`;
	const normalizedBase = path.resolve(baseDir);
	const raw = String(requestedPath || '').trim();

	if (raw.includes('\0')) {
		return { ok: false, error: 'Invalid null byte in file path.' };
	}

	// Explicitly reject cross-user /home/<other> paths
	if (raw.startsWith('/home/') && raw !== virtualPrefix && !raw.startsWith(`${virtualPrefix}/`)) {
		return { ok: false, error: 'Access outside home directory is blocked.' };
	}

	let cleaned = raw;
	if (cleaned === virtualPrefix || cleaned === `${virtualPrefix}/` || cleaned === '' || cleaned === '/') {
		cleaned = '.';
	} else if (cleaned.startsWith(`${virtualPrefix}/`)) {
		cleaned = cleaned.slice(`${virtualPrefix}/`.length);
	} else if (cleaned.startsWith('/')) {
		cleaned = cleaned.replace(/^\/+/, '');
	}

	const resolved = path.resolve(normalizedBase, cleaned);
	const isInside = resolved === normalizedBase || resolved.startsWith(normalizedBase + path.sep);
	if (!isInside) {
		return { ok: false, error: 'Access outside home directory is blocked.' };
	}
	const relative = path.relative(normalizedBase, resolved);
	return { ok: true, resolved, relative };
}

export function toVirtualHomePath(baseDir: string, resolvedPath: string, username: string = 'admin'): string {
	const safeUser = validateSafeUsername(username) || 'admin';
	const virtualRoot = `/home/${safeUser}`;
	const rel = path.relative(path.resolve(baseDir), path.resolve(resolvedPath));
	if (!rel || rel === '.') return virtualRoot;
	return `${virtualRoot}/${rel.split(path.sep).join('/')}`;
}

export function validateSafeName(name: string): boolean {
	const trimmed = String(name || '').trim();
	if (!trimmed || trimmed === '.' || trimmed === '..') return false;
	if (trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('\0')) return false;
	return trimmed.length <= 128;
}

export function validateChmodMode(mode: string): number | null {
	const clean = String(mode || '').trim();
	if (!/^[0-7]{3,4}$/.test(clean)) return null;
	return Number.parseInt(clean, 8);
}

export function validateDomainName(domain: string): string | null {
	const clean = String(domain || '').trim().toLowerCase();
	if (!clean || clean.length > 253) return null;
	if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(clean)) {
		return null;
	}
	return clean;
}

export function validateEmailAddress(email: string): string | null {
	const clean = String(email || '').trim().toLowerCase();
	if (!clean || clean.length > 254) return null;
	if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(clean)) return null;
	return clean;
}

export function validateIpv4(ip: string): string | null {
	const clean = String(ip || '').trim();
	const parts = clean.split('.');
	if (parts.length !== 4) return null;
	for (const part of parts) {
		if (!/^\d{1,3}$/.test(part)) return null;
		const n = Number(part);
		if (n < 0 || n > 255) return null;
	}
	return clean;
}

export function generateApiKeyPair(): { accessKey: string; secretKey: string; secretHash: string } {
	const accessKey = `sp_${crypto.randomBytes(10).toString('hex')}`;
	const secretKey = `sps_${crypto.randomBytes(20).toString('hex')}`;
	const secretHash = hashPassword(secretKey);
	return { accessKey, secretKey, secretHash };
}

export function formatOctalMode(modeNum: number): string {
	return `0${(modeNum & 0o777).toString(8).padStart(3, '0')}`;
}

export function buildSessionCookieHeader(options: {
	name: string;
	token: string;
	secure: boolean;
	sameSiteMode?: string;
	maxAgeSec: number;
}): string {
	const mode = String(options.sameSiteMode || '').trim().toLowerCase();
	const parts = [
		`${options.name}=${encodeURIComponent(options.token)}`,
		'Path=/',
		'HttpOnly',
		`Max-Age=${options.maxAgeSec}`,
	];
	if (mode === 'strict') {
		if (options.secure) parts.push('Secure');
		parts.push('SameSite=Strict');
	} else if (options.secure) {
		parts.push('Secure', 'SameSite=None', 'Partitioned');
	} else {
		parts.push('SameSite=Lax');
	}
	return parts.join('; ');
}

export function resolveConfinedStaticPath(distDir: string, rawReqPath: string): string[] {
	const root = path.resolve(distDir);
	const clean = String(rawReqPath || '').replace(/\0/g, '').replace(/^\/+|\/+$/g, '');
	const rawCandidates = clean
		? [path.resolve(root, `${clean}.html`), path.resolve(root, clean, 'index.html'), path.resolve(root, 'index.html')]
		: [path.resolve(root, 'index.html')];
	return rawCandidates.filter((candidate) => candidate.startsWith(root + path.sep));
}

