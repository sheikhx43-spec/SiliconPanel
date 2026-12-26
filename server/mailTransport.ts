// server/mailTransport.ts
// SiliconPanel
// Creator: MD MAINUL HASAN
// Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.
// Website: https://siliconempire.co.uk/
// Privacy Policy: https://siliconempire.co.uk/privacy%20policy/
// Support: https://siliconempire.co.uk/support/
// License: GPLv3
//
// Zero-dependency native IMAP4rev1 / SMTP transport & Roundcube bridge.
// Powered by Silicon Empire (https://siliconempire.co.uk/) · Zero data collection.

import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import tls from 'node:tls';
import { isHostCliEnabled } from './systemBridge.ts';

export type WebmailMode = 'roundcube-live' | 'imap-smtp-live' | 'managed-sandbox' | 'disabled';

export interface WebmailTransportConfig {
	mode: WebmailMode;
	imapHost: string;
	imapPort: number;
	imapTls: boolean;
	imapRejectUnauthorized: boolean;
	smtpHost: string;
	smtpPort: number;
	smtpTls: boolean;
	smtpRejectUnauthorized: boolean;
	roundcubeUrl: string | null;
	timeoutMs: number;
}

export interface WebmailStatus {
	mode: WebmailMode;
	liveImapSmtp: boolean;
	roundcubeUrl: string | null;
	imapHost: string;
	imapPort: number;
	smtpHost: string;
	smtpPort: number;
}

export interface WebmailMessageItem {
	id: string;
	folder: string;
	from: string;
	to: string;
	subject: string;
	snippet: string;
	body: string;
	time: string;
	unread: boolean;
}

interface StoredCredential {
	email: string;
	password: string;
	expiresAt: number;
}

const CREDENTIAL_TTL_MS = 12 * 60 * 60 * 1000;
const credentialVault = new Map<string, StoredCredential>();

let testOverride: Partial<WebmailTransportConfig> | null = null;

export function configureWebmailForTest(override: Partial<WebmailTransportConfig> | null) {
	testOverride = override;
}

export function sanitizeRoundcubeUrl(raw: string | null | undefined): string | null {
	if (!raw) return null;
	const trimmed = raw.trim();
	if (!trimmed) return null;
	if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
	try {
		const parsed = new URL(trimmed);
		if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
			return parsed.toString();
		}
	} catch {
		return null;
	}
	return null;
}

function isLoopbackHost(host: string): boolean {
	const h = host.trim().toLowerCase();
	return h === '127.0.0.1' || h === 'localhost' || h === '::1';
}

export function getWebmailConfig(): WebmailTransportConfig {
	const rawMode = (process.env.SILICON_WEBMAIL_MODE || '').trim().toLowerCase();
	const envRcUrl = sanitizeRoundcubeUrl(process.env.SILICON_ROUNDCUBE_URL);
	const hostRoundcubeDetected =
		fs.existsSync('/var/lib/roundcube/index.php') || fs.existsSync('/usr/share/roundcube/index.php');
	const imapHost = (process.env.SILICON_IMAP_HOST || '').trim() || '127.0.0.1';
	const smtpHost = (process.env.SILICON_SMTP_HOST || '').trim() || '127.0.0.1';
	const imapPort = Number(process.env.SILICON_IMAP_PORT || 993) || 993;
	const smtpPort = Number(process.env.SILICON_SMTP_PORT || 465) || 465;
	const imapTls = process.env.SILICON_IMAP_TLS ? process.env.SILICON_IMAP_TLS !== 'false' : imapPort === 993;
	const smtpTls = process.env.SILICON_SMTP_TLS ? process.env.SILICON_SMTP_TLS !== 'false' : smtpPort === 465;

	let mode: WebmailMode = isHostCliEnabled() ? 'disabled' : 'managed-sandbox';
	if (rawMode === 'disabled') {
		mode = 'disabled';
	} else if (rawMode === 'roundcube-live') {
		mode = 'roundcube-live';
	} else if (rawMode === 'imap-smtp-live') {
		mode = 'imap-smtp-live';
	} else if (rawMode === 'managed-sandbox' && !isHostCliEnabled()) {
		mode = 'managed-sandbox';
	} else if (envRcUrl || hostRoundcubeDetected) {
		mode = 'roundcube-live';
	} else if (process.env.SILICON_IMAP_HOST) {
		mode = 'imap-smtp-live';
	}

	const tlsVerifyEnv = (process.env.SILICON_MAIL_TLS_VERIFY || '').trim().toLowerCase();
	const defaultImapVerify = isLoopbackHost(imapHost) ? tlsVerifyEnv === 'true' : tlsVerifyEnv !== 'false';
	const defaultSmtpVerify = isLoopbackHost(smtpHost) ? tlsVerifyEnv === 'true' : tlsVerifyEnv !== 'false';

	const base: WebmailTransportConfig = {
		mode,
		imapHost,
		imapPort,
		imapTls,
		imapRejectUnauthorized: defaultImapVerify,
		smtpHost,
		smtpPort,
		smtpTls,
		smtpRejectUnauthorized: defaultSmtpVerify,
		roundcubeUrl: envRcUrl || (hostRoundcubeDetected ? '/webmail-roundcube/' : null),
		timeoutMs: 8000,
	};

	if (testOverride) {
		return {
			...base,
			...testOverride,
			roundcubeUrl:
				testOverride.roundcubeUrl !== undefined
					? sanitizeRoundcubeUrl(testOverride.roundcubeUrl)
					: base.roundcubeUrl,
		};
	}
	return base;
}

export function getWebmailStatus(domain = ''): WebmailStatus {
	const cfg = getWebmailConfig();
	const liveImapSmtp =
		cfg.mode === 'imap-smtp-live' || (cfg.mode === 'roundcube-live' && Boolean(process.env.SILICON_IMAP_HOST || testOverride?.imapHost));
	const cleanDomain = (domain || '').trim();
	return {
		mode: cfg.mode,
		liveImapSmtp,
		roundcubeUrl: cfg.roundcubeUrl,
		imapHost: liveImapSmtp ? cfg.imapHost : cleanDomain ? `mail.${cleanDomain}` : cfg.imapHost,
		imapPort: cfg.imapPort,
		smtpHost: liveImapSmtp ? cfg.smtpHost : cleanDomain ? `mail.${cleanDomain}` : cfg.smtpHost,
		smtpPort: cfg.smtpPort,
	};
}

// ============================================================================
// SERVER-SIDE IN-MEMORY MAILBOX CREDENTIAL VAULT (NEVER STORED IN SQLITE/CLIENT)
// ============================================================================

function sweepExpiredCredentials() {
	const now = Date.now();
	for (const [key, entry] of credentialVault.entries()) {
		if (entry.expiresAt <= now) credentialVault.delete(key);
	}
}

export function storeMailboxCredentials(email: string, password: string): string {
	sweepExpiredCredentials();
	const credId = crypto.randomBytes(24).toString('hex');
	credentialVault.set(credId, {
		email: email.trim().toLowerCase(),
		password,
		expiresAt: Date.now() + CREDENTIAL_TTL_MS,
	});
	return credId;
}

export function getMailboxCredentials(
	credId: string | undefined,
	expectedEmail: string,
): { email: string; password: string } | null {
	if (!credId) return null;
	sweepExpiredCredentials();
	const entry = credentialVault.get(credId);
	if (!entry) return null;
	if (entry.email !== expectedEmail.trim().toLowerCase()) return null;
	return { email: entry.email, password: entry.password };
}

export function clearMailboxCredentials(credId: string | undefined) {
	if (credId) credentialVault.delete(credId);
}

// ============================================================================
// STRICT PROTOCOL SANITIZATION (BLOCKS IMAP/SMTP COMMAND & HEADER INJECTION)
// ============================================================================

export function sanitizeProtocolArg(value: string, fieldName: string): string {
	if (typeof value !== 'string') {
		throw new Error(`Invalid ${fieldName}`);
	}
	if (/[\r\n\0]/.test(value)) {
		throw new Error(`Invalid control characters in ${fieldName}`);
	}
	return value;
}

function quoteImapString(value: string, fieldName: string): string {
	const clean = sanitizeProtocolArg(value, fieldName);
	return `"${clean.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

// ============================================================================
// LOW-LEVEL SOCKET READER HELPER
// ============================================================================

class LineSocket {
	private socket: net.Socket;
	private buffer = '';
	private waiters: Array<{
		resolve: (line: string) => void;
		reject: (err: Error) => void;
		timer: ReturnType<typeof setTimeout>;
	}> = [];
	private closedError: Error | null = null;
	private timeoutMs: number;

	constructor(socket: net.Socket, timeoutMs: number) {
		this.socket = socket;
		this.timeoutMs = timeoutMs;
		socket.setEncoding('utf8');
		socket.on('data', (chunk: string) => {
			this.buffer += chunk;
			this.drain();
		});
		socket.on('error', (err) => {
			this.failAll(err instanceof Error ? err : new Error(String(err)));
		});
		socket.on('close', () => {
			this.failAll(new Error('Mail server closed connection unexpectedly'));
		});
	}

	private drain() {
		while (this.waiters.length > 0) {
			const idx = this.buffer.indexOf('\n');
			if (idx === -1) break;
			const rawLine = this.buffer.slice(0, idx).replace(/\r$/, '');
			this.buffer = this.buffer.slice(idx + 1);
			const w = this.waiters.shift()!;
			clearTimeout(w.timer);
			w.resolve(rawLine);
		}
	}

	private failAll(err: Error) {
		if (this.closedError) return;
		this.closedError = err;
		while (this.waiters.length > 0) {
			const w = this.waiters.shift()!;
			clearTimeout(w.timer);
			w.reject(err);
		}
	}

	readLine(): Promise<string> {
		const idx = this.buffer.indexOf('\n');
		if (idx !== -1) {
			const rawLine = this.buffer.slice(0, idx).replace(/\r$/, '');
			this.buffer = this.buffer.slice(idx + 1);
			return Promise.resolve(rawLine);
		}
		if (this.closedError) {
			return Promise.reject(this.closedError);
		}
		return new Promise<string>((resolve, reject) => {
			const timer = setTimeout(() => {
				const pos = this.waiters.findIndex((w) => w.resolve === resolve);
				if (pos >= 0) this.waiters.splice(pos, 1);
				reject(new Error('Mail server timed out waiting for response'));
			}, this.timeoutMs);
			this.waiters.push({ resolve, reject, timer });
		});
	}

	write(data: string): Promise<void> {
		return new Promise<void>((resolve, reject) => {
			this.socket.write(data, 'utf8', (err) => {
				if (err) reject(err);
				else resolve();
			});
		});
	}

	close() {
		try {
			this.socket.end();
			this.socket.destroy();
		} catch {
			// ignore
		}
	}
}

function connectSocket(
	host: string,
	port: number,
	useTls: boolean,
	rejectUnauthorized: boolean,
	timeoutMs: number,
): Promise<LineSocket> {
	return new Promise((resolve, reject) => {
		let settled = false;
		const timer = setTimeout(() => {
			if (settled) return;
			settled = true;
			sock.destroy();
			reject(new Error(`Timed out connecting to ${host}:${port}`));
		}, timeoutMs);

		const onConnect = () => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			resolve(new LineSocket(sock, timeoutMs));
		};

		const sock: net.Socket = useTls
			? tls.connect({ host, port, servername: host, rejectUnauthorized }, onConnect)
			: net.createConnection({ host, port }, onConnect);

		sock.once('error', (err) => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			reject(err);
		});
	});
}

// ============================================================================
// IMAP4rev1 CLIENT (AUTH, FOLDER LIST/FETCH, FLAGS, DELETE)
// ============================================================================

const FOLDER_TO_IMAP: Record<string, string> = {
	inbox: 'INBOX',
	sent: 'Sent',
	drafts: 'Drafts',
	junk: 'Junk',
	trash: 'Trash',
};

interface ImapCommandResult {
	status: 'OK' | 'NO' | 'BAD';
	lines: string[];
	summary: string;
}

class ImapClient {
	private conn: LineSocket;
	private tagSeq = 0;

	constructor(conn: LineSocket) {
		this.conn = conn;
	}

	static async connect(cfg: WebmailTransportConfig): Promise<ImapClient> {
		const conn = await connectSocket(
			cfg.imapHost,
			cfg.imapPort,
			cfg.imapTls,
			cfg.imapRejectUnauthorized,
			cfg.timeoutMs,
		);
		const greeting = await conn.readLine();
		if (!greeting.startsWith('* OK') && !greeting.startsWith('* PREAUTH')) {
			conn.close();
			throw new Error(`Unexpected IMAP greeting: ${greeting}`);
		}
		return new ImapClient(conn);
	}

	async command(cmd: string): Promise<ImapCommandResult> {
		const tag = `SP${++this.tagSeq}`;
		await this.conn.write(`${tag} ${cmd}\r\n`);
		const lines: string[] = [];
		while (true) {
			const line = await this.conn.readLine();
			if (line.startsWith(`${tag} `)) {
				const rest = line.slice(tag.length + 1);
				const statusToken = rest.split(' ')[0].toUpperCase();
				const status: 'OK' | 'NO' | 'BAD' =
					statusToken === 'OK' ? 'OK' : statusToken === 'NO' ? 'NO' : 'BAD';
				return { status, lines, summary: rest };
			}
			lines.push(line);
		}
	}

	async login(email: string, password: string): Promise<boolean> {
		const res = await this.command(
			`LOGIN ${quoteImapString(email, 'email')} ${quoteImapString(password, 'password')}`,
		);
		return res.status === 'OK';
	}

	async logout() {
		try {
			await this.command('LOGOUT');
		} catch {
			// ignore
		} finally {
			this.conn.close();
		}
	}
}

function parseRawRfc822(rawLines: string[], fallbackEmail: string) {
	const headers: Record<string, string> = {};
	const bodyLines: string[] = [];
	let inBody = false;

	for (const line of rawLines) {
		if (!inBody) {
			if (line === '') {
				inBody = true;
				continue;
			}
			const colon = line.indexOf(':');
			if (colon > 0) {
				const k = line.slice(0, colon).trim().toLowerCase();
				const v = line.slice(colon + 1).trim();
				headers[k] = v;
			}
		} else {
			bodyLines.push(line);
		}
	}

	const body = bodyLines.join('\n').trim();
	const snippet = body.replace(/\s+/g, ' ').slice(0, 140) || '(No preview)';
	return {
		from: headers.from || fallbackEmail,
		to: headers.to || fallbackEmail,
		subject: headers.subject || '(No Subject)',
		time: headers.date || 'Recent',
		body,
		snippet,
	};
}

export async function imapAuthenticate(
	cfg: WebmailTransportConfig,
	email: string,
	password: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
	try {
		sanitizeProtocolArg(email, 'email');
		sanitizeProtocolArg(password, 'password');
	} catch (err) {
		return { ok: false, error: err instanceof Error ? err.message : 'Invalid credentials' };
	}

	let client: ImapClient | null = null;
	try {
		client = await ImapClient.connect(cfg);
		const loggedIn = await client.login(email, password);
		if (!loggedIn) {
			return { ok: false, error: 'IMAP authentication rejected by mail server.' };
		}
		return { ok: true };
	} catch (err) {
		return {
			ok: false,
			error: err instanceof Error ? err.message : 'Could not reach IMAP mail server.',
		};
	} finally {
		if (client) await client.logout();
	}
}

export async function imapListMessages(
	cfg: WebmailTransportConfig,
	email: string,
	password: string,
	limitPerFolder = 25,
): Promise<WebmailMessageItem[]> {
	const client = await ImapClient.connect(cfg);
	const collected: WebmailMessageItem[] = [];
	try {
		const loggedIn = await client.login(email, password);
		if (!loggedIn) throw new Error('IMAP authentication failed');

		for (const [folderId, imapBox] of Object.entries(FOLDER_TO_IMAP)) {
			const sel = await client.command(`SELECT ${quoteImapString(imapBox, 'mailbox')}`);
			if (sel.status !== 'OK') continue;

			const search = await client.command('UID SEARCH ALL');
			if (search.status !== 'OK') continue;

			const searchLine = search.lines.find((l) => l.startsWith('* SEARCH')) || '';
			const uids = searchLine
				.replace(/^\* SEARCH\s*/, '')
				.trim()
				.split(/\s+/)
				.filter((u) => /^\d+$/.test(u));

			const recentUids = uids.slice(-limitPerFolder).reverse();
			for (const uid of recentUids) {
				const fetched = await client.command(`UID FETCH ${uid} (FLAGS BODY.PEEK[])`);
				if (fetched.status !== 'OK' || fetched.lines.length === 0) continue;

				const headerLine = fetched.lines[0] || '';
				const unread = !/\\Seen/i.test(headerLine);
				const payloadLines = fetched.lines.slice(1);
				if (payloadLines.length > 0 && payloadLines[payloadLines.length - 1].trim() === ')') {
					payloadLines.pop();
				}
				const parsed = parseRawRfc822(payloadLines, email);
				collected.push({
					id: `${folderId}:${uid}`,
					folder: folderId,
					from: parsed.from,
					to: parsed.to,
					subject: parsed.subject,
					snippet: parsed.snippet,
					body: parsed.body,
					time: parsed.time,
					unread,
				});
			}
		}
		return collected;
	} finally {
		await client.logout();
	}
}

function parseCompositeUid(compositeId: string): { folderId: string; imapBox: string; uid: string } | null {
	const m = /^(inbox|sent|drafts|junk|trash):(\d+)$/.exec(compositeId.trim());
	if (!m) return null;
	const folderId = m[1];
	return { folderId, imapBox: FOLDER_TO_IMAP[folderId], uid: m[2] };
}

export async function imapUpdateMessageFlags(
	cfg: WebmailTransportConfig,
	email: string,
	password: string,
	compositeId: string,
	patch: { unread?: boolean; folder?: string },
): Promise<boolean> {
	const parsed = parseCompositeUid(compositeId);
	if (!parsed) return false;

	const client = await ImapClient.connect(cfg);
	try {
		if (!(await client.login(email, password))) return false;
		const sel = await client.command(`SELECT ${quoteImapString(parsed.imapBox, 'mailbox')}`);
		if (sel.status !== 'OK') return false;

		if (typeof patch.unread === 'boolean') {
			const op = patch.unread ? '-FLAGS' : '+FLAGS';
			await client.command(`UID STORE ${parsed.uid} ${op} (\\Seen)`);
		}
		if (patch.folder && FOLDER_TO_IMAP[patch.folder] && patch.folder !== parsed.folderId) {
			const destBox = FOLDER_TO_IMAP[patch.folder];
			const copyRes = await client.command(`UID COPY ${parsed.uid} ${quoteImapString(destBox, 'mailbox')}`);
			if (copyRes.status === 'OK') {
				await client.command(`UID STORE ${parsed.uid} +FLAGS (\\Deleted)`);
				await client.command('EXPUNGE');
			}
		}
		return true;
	} finally {
		await client.logout();
	}
}

export async function imapDeleteMessage(
	cfg: WebmailTransportConfig,
	email: string,
	password: string,
	compositeId: string,
): Promise<boolean> {
	const parsed = parseCompositeUid(compositeId);
	if (!parsed) return false;

	if (parsed.folderId !== 'trash') {
		return imapUpdateMessageFlags(cfg, email, password, compositeId, { folder: 'trash' });
	}

	const client = await ImapClient.connect(cfg);
	try {
		if (!(await client.login(email, password))) return false;
		const sel = await client.command(`SELECT ${quoteImapString(parsed.imapBox, 'mailbox')}`);
		if (sel.status !== 'OK') return false;
		await client.command(`UID STORE ${parsed.uid} +FLAGS (\\Deleted)`);
		await client.command('EXPUNGE');
		return true;
	} finally {
		await client.logout();
	}
}

// ============================================================================
// SMTP CLIENT (REAL AUTH PLAIN + RFC 5322 MESSAGE SUBMISSION)
// ============================================================================

async function readSmtpReply(conn: LineSocket): Promise<{ code: number; text: string }> {
	const lines: string[] = [];
	let code = 0;
	while (true) {
		const line = await conn.readLine();
		lines.push(line);
		const m = /^(\d{3})([ -])/.exec(line);
		if (m) {
			code = Number(m[1]);
			if (m[2] === ' ') break;
		} else {
			break;
		}
	}
	return { code, text: lines.join('\n') };
}

export async function smtpSendMessage(
	cfg: WebmailTransportConfig,
	fromEmail: string,
	password: string,
	payload: { to: string; subject: string; body: string },
): Promise<{ ok: true } | { ok: false; error: string }> {
	let cleanFrom: string;
	let cleanTo: string;
	let cleanSubject: string;
	try {
		cleanFrom = sanitizeProtocolArg(fromEmail.trim().toLowerCase(), 'from');
		cleanTo = sanitizeProtocolArg(payload.to.trim().toLowerCase(), 'recipient');
		cleanSubject = sanitizeProtocolArg(payload.subject.trim() || '(No Subject)', 'subject');
		sanitizeProtocolArg(password, 'password');
	} catch (err) {
		return { ok: false, error: err instanceof Error ? err.message : 'Invalid mail parameters' };
	}

	if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(cleanTo)) {
		return { ok: false, error: 'Recipient must be a valid email address.' };
	}

	const conn = await connectSocket(
		cfg.smtpHost,
		cfg.smtpPort,
		cfg.smtpTls,
		cfg.smtpRejectUnauthorized,
		cfg.timeoutMs,
	);
	try {
		const greet = await readSmtpReply(conn);
		if (greet.code !== 220) {
			return { ok: false, error: `SMTP greeting error (${greet.code})` };
		}

		await conn.write('EHLO siliconpanel.local\r\n');
		const ehlo = await readSmtpReply(conn);
		if (ehlo.code !== 250) {
			return { ok: false, error: `SMTP EHLO rejected (${ehlo.code})` };
		}

		const authToken = Buffer.from(`\0${cleanFrom}\0${password}`, 'utf8').toString('base64');
		await conn.write(`AUTH PLAIN ${authToken}\r\n`);
		const auth = await readSmtpReply(conn);
		if (auth.code !== 235) {
			return { ok: false, error: `SMTP authentication failed (${auth.code})` };
		}

		await conn.write(`MAIL FROM:<${cleanFrom}>\r\n`);
		const mailFrom = await readSmtpReply(conn);
		if (mailFrom.code !== 250) {
			return { ok: false, error: `SMTP MAIL FROM rejected (${mailFrom.code})` };
		}

		await conn.write(`RCPT TO:<${cleanTo}>\r\n`);
		const rcptTo = await readSmtpReply(conn);
		if (rcptTo.code !== 250 && rcptTo.code !== 251) {
			return { ok: false, error: `SMTP RCPT TO rejected (${rcptTo.code})` };
		}

		await conn.write('DATA\r\n');
		const dataReady = await readSmtpReply(conn);
		if (dataReady.code !== 354) {
			return { ok: false, error: `SMTP DATA rejected (${dataReady.code})` };
		}

		// Dot-stuff body lines per RFC 5321 Section 4.5.2
		const safeBody = String(payload.body || '')
			.replace(/\r\n/g, '\n')
			.replace(/\r/g, '\n')
			.split('\n')
			.map((line) => (line.startsWith('.') ? `.${line}` : line))
			.join('\r\n');

		const messageId = `<${crypto.randomBytes(12).toString('hex')}@${cleanFrom.split('@')[1] || 'siliconpanel.local'}>`;
		const rawMessage = [
			`From: ${cleanFrom}`,
			`To: ${cleanTo}`,
			`Subject: ${cleanSubject}`,
			`Date: ${new Date().toUTCString()}`,
			`Message-ID: ${messageId}`,
			'MIME-Version: 1.0',
			'Content-Type: text/plain; charset=UTF-8',
			'',
			safeBody,
			'.',
			'',
		].join('\r\n');

		await conn.write(rawMessage);
		const sent = await readSmtpReply(conn);
		if (sent.code !== 250) {
			return { ok: false, error: `SMTP message rejected (${sent.code})` };
		}

		await conn.write('QUIT\r\n');
		await readSmtpReply(conn).catch(() => {});
		return { ok: true };
	} finally {
		conn.close();
	}
}
