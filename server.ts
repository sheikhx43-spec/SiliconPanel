// server.ts
// SiliconPanel
// Creator: MD MAINUL HASAN
// Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.
// Website: https://siliconempire.co.uk/
// Privacy Policy: https://siliconempire.co.uk/privacy%20policy/
// Support: https://siliconempire.co.uk/support/
// License: GPLv3

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Busboy from 'busboy';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
	type ActorContext,
	authenticateApiKey,
	authenticatePanelUser,
	authenticateWebmail,
	claimFirstRunAdminPassword,
	dbAckAlert,
	dbAddAccessKey,
	dbAddCronJob,
	dbAddDatabase,
	dbAddDnsRecord,
	dbAddDomain,
	dbAddFirewallBan,
	dbAddFirewallRule,
	dbAddFtpAccount,
	dbAddMailAccount,
	dbAddMailDomain,
	dbAddPackage,
	dbAddRedirect,
	dbAddSshKey,
	dbAddSubdomain,
	dbAddSystemIp,
	dbAddUser,
	dbApplyUpdates,
	dbBeginTotpSetup,
	dbBulkMailAccounts,
	dbBulkMailDomains,
	dbBulkServices,
	dbChangeDatabasePassword,
	dbCreateRealBackup,
	dbDeleteAccessKey,
	dbDeleteBackup,
	dbDeleteCronJob,
	dbDeleteDatabase,
	dbDeleteDnsRecord,
	dbDeleteDomain,
	dbDeleteFirewallRule,
	dbDeleteFtpAccount,
	dbDeleteMailAccount,
	dbDeleteMailDomain,
	dbDeletePackage,
	dbDeleteRedirect,
	dbDeleteSshKey,
	dbDeleteSystemIp,
	dbDeleteUser,
	dbDeleteWebmailMessage,
	dbDisableTotp,
	dbEnableTotp,
	dbFlushMailQueue,
	dbGetBackupById,
	dbGetTwoFactorStatus,
	dbGetWebmailMessages,
	dbInstallQuickApp,
	dbMarkMailAccountRead,
	dbRebootServer,
	dbRemoveFirewallBan,
	dbRestartService,
	dbRestoreBackup,
	dbRunServerMaintenance,
	dbSaveServiceConfig,
	dbSaveWebmailDraft,
	dbSendWebmailMessage,
	dbToggleCronJob,
	dbToggleDomainSsl,
	dbToggleDomainStatus,
	dbToggleFirewallRule,
	dbToggleMailAccountStatus,
	dbToggleMailDomainStatus,
	dbToggleService,
	dbToggleUserStatus,
	dbUpdateDnsRecord,
	dbUpdateDomain,
	dbUpdateFtpAccount,
	dbUpdateMailAccount,
	dbUpdateMailDomain,
	dbUpdateServerSettings,
	dbUpdateWebmailMessage,
	getAuthStatus,
	getDb,
	getFullPanelState,
	getFullPanelStateAsync,
	runAtomicProvision,
} from './server/db.ts';
import {
	applyTargetUserOwnership,
	chmodRealEntry,
	createArchiveInDir,
	createRealEntry,
	deleteRealEntry,
	ensureRuntimeDirectories,
	extractRealArchive,
	formatBytes,
	getMaxUploadSizeBytes,
	getMaxUploadSizeMb,
	listRealDirectory,
	readRealFile,
	removeRealBackupArchive,
	resolveBackupDownloadPath,
	resolveDownloadableFile,
	resolveUploadDirectory,
	resolveUploadTargetFile,
	saveRealFile,
} from './server/fsManager.ts';
import {
	clearMailboxCredentials,
	getMailboxCredentials,
	getWebmailConfig,
	getWebmailStatus,
	imapAuthenticate,
	imapDeleteMessage,
	imapListMessages,
	imapUpdateMessageFlags,
	smtpSendMessage,
	storeMailboxCredentials,
} from './server/mailTransport.ts';
import {
	type ApiKeyScope,
	AuthRateLimiter,
	buildSessionCookieHeader,
	createSessionSecret,
	hasApiScope,
	parseCookies,
	resolveConfinedStaticPath,
	type SessionPayload,
	signSessionToken,
	verifySessionToken,
} from './server/security.ts';
import {
	getHostCliStatus,
	type HostCliBatchResult,
	type HostCliCommand,
	inspectRepoCliCommand,
	invalidateHostUpdatesCache,
	listRepoCliCommands,
	PANEL_VERSION_TAG,
	readLiveTelemetry,
} from './server/systemBridge.ts';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const SESSION_SECRET = createSessionSecret({ requireInProd: IS_PROD });
const PANEL_COOKIE = 'sp_session';
const WEBMAIL_COOKIE = 'sp_webmail_session';

const loginLimiter = new AuthRateLimiter({
	maxAttempts: 5,
	windowMs: 15 * 60 * 1000,
	baseLockoutMs: 60 * 1000,
	maxLockoutMs: 15 * 60 * 1000,
});

const webmailLimiter = new AuthRateLimiter({
	maxAttempts: 5,
	windowMs: 15 * 60 * 1000,
	baseLockoutMs: 60 * 1000,
	maxLockoutMs: 15 * 60 * 1000,
});

const apiKeyLimiter = new AuthRateLimiter({
	maxAttempts: 10,
	windowMs: 15 * 60 * 1000,
	baseLockoutMs: 60 * 1000,
	maxLockoutMs: 15 * 60 * 1000,
});

declare global {
	namespace Express {
		interface Request {
			panelSession?: SessionPayload;
			webmailSession?: SessionPayload;
		}
	}
}

function isHttpsRequest(req: Request): boolean {
	if (req.secure) return true;
	const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
	return proto.includes('https');
}

const COOKIE_SAMESITE_MODE = String(process.env.SILICON_COOKIE_SAMESITE || '').trim().toLowerCase();

function setSessionCookie(res: Response, req: Request, name: string, token: string): void {
	res.append(
		'Set-Cookie',
		buildSessionCookieHeader({
			name,
			token,
			secure: isHttpsRequest(req),
			sameSiteMode: COOKIE_SAMESITE_MODE,
			maxAgeSec: 60 * 60 * 24 * 7,
		}),
	);
}

function clearSessionCookie(res: Response, req: Request, name: string): void {
	res.append(
		'Set-Cookie',
		buildSessionCookieHeader({
			name,
			token: '',
			secure: isHttpsRequest(req),
			sameSiteMode: COOKIE_SAMESITE_MODE,
			maxAgeSec: 0,
		}),
	);
}

function extractToken(req: Request, cookieName: string): string | null {
	const authHeader = String(req.headers.authorization || '');
	if (authHeader.startsWith('Bearer ')) {
		return authHeader.slice(7).trim();
	}
	const cookies = parseCookies(req.headers.cookie);
	return cookies[cookieName] || null;
}

function extractApiKeyCredentials(req: Request): { accessKey: string; secretKey: string } | null {
	const headerKey = String(req.headers['x-silicon-key'] || '').trim();
	const headerSecret = String(req.headers['x-silicon-secret'] || '').trim();
	if (headerKey && headerSecret) {
		return { accessKey: headerKey, secretKey: headerSecret };
	}
	const authHeader = String(req.headers.authorization || '').trim();
	if (authHeader.startsWith('SiliconKey ')) {
		const raw = authHeader.slice('SiliconKey '.length).trim();
		const sep = raw.indexOf(':');
		if (sep > 0) {
			return {
				accessKey: raw.slice(0, sep).trim(),
				secretKey: raw.slice(sep + 1).trim(),
			};
		}
	}
	return null;
}

function verifyMutationCsrf(req: Request): boolean {
	if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return true;
	// Bearer and API Key requests are immune to cookie CSRF
	const authHeader = String(req.headers.authorization || '');
	if (authHeader.startsWith('Bearer ') || authHeader.startsWith('SiliconKey ')) return true;
	if (req.headers['x-silicon-key'] && req.headers['x-silicon-secret']) return true;
	// Custom header check
	if (req.headers['x-requested-with'] === 'SiliconPanel') return true;
	// Same-origin header verification
	const origin = String(req.headers.origin || '');
	const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
	if (origin && host) {
		try {
			const parsed = new URL(origin);
			if (parsed.host === host) return true;
		} catch {
			return false;
		}
	}
	return false;
}

function clientIp(req: Request): string {
	// Rely on Express's trust-proxy-validated req.ip rather than raw leftmost X-Forwarded-For to prevent rate-limit spoofing
	const raw = String(req.ip || req.socket.remoteAddress || '127.0.0.1').trim();
	return raw.startsWith('::ffff:') ? raw.slice(7) : raw;
}

function getActor(req: Request): ActorContext {
	return {
		username: req.panelSession?.sub || 'admin',
		role: req.panelSession?.role || 'User',
	};
}

function sendMutationError(
	res: Response,
	result: {
		ok: false;
		forbidden?: boolean;
		rolledBack?: boolean;
		error: string;
		cli?: HostCliBatchResult;
	},
): void {
	let status = 400;
	if (result.forbidden) {
		status = 403;
	} else if (result.rolledBack) {
		status = result.cli?.failedCommand?.exitCode === 127 ? 501 : 503;
	}
	res.status(status).json({
		ok: false,
		error: result.error,
		...(result.forbidden ? { forbidden: true } : {}),
		...(result.rolledBack ? { rolledBack: true } : {}),
		...(result.cli?.failedCommand
			? {
					cli: {
						command: result.cli.failedCommand.command,
						exitCode: result.cli.failedCommand.exitCode,
						stderr: result.cli.failedCommand.stderr,
					},
				}
			: {}),
	});
}

function cliMeta(cli?: HostCliBatchResult): Record<string, unknown> {
	if (!cli || !cli.executedOnHost) return {};
	return {
		cli: {
			executedOnHost: true,
			commands: cli.results.map((r) => ({
				command: r.command,
				exitCode: r.exitCode,
				durationMs: r.durationMs,
			})),
		},
	};
}

function requirePanelAuth(req: Request, res: Response, next: NextFunction): void {
	if (!verifyMutationCsrf(req)) {
		res.status(403).json({ ok: false, error: 'Cross-site request blocked.' });
		return;
	}

	// 1. Check API Key headers (WHMCS / automation / DNS cluster)
	const apiCreds = extractApiKeyCredentials(req);
	if (apiCreds) {
		const ip = clientIp(req);
		const rlKey = `apikey:${ip}:${apiCreds.accessKey}`;
		const check = apiKeyLimiter.check(rlKey);
		if (!check.allowed) {
			res.setHeader('Retry-After', String(check.retryAfterSec));
			res.status(429).json({
				ok: false,
				error: `Too many failed API authentication attempts. Retry in ${check.retryAfterSec}s.`,
				retryAfterSec: check.retryAfterSec,
			});
			return;
		}
		const authRes = authenticateApiKey(apiCreds.accessKey, apiCreds.secretKey, ip);
		if (!authRes.ok) {
			const failState = apiKeyLimiter.recordFailure(rlKey);
			if (!failState.allowed) {
				res.setHeader('Retry-After', String(failState.retryAfterSec));
				res.status(429).json({
					ok: false,
					error: `API key temporarily locked. Retry in ${failState.retryAfterSec}s.`,
					retryAfterSec: failState.retryAfterSec,
				});
				return;
			}
			res.status(401).json({ ok: false, error: authRes.error });
			return;
		}
		apiKeyLimiter.recordSuccess(rlKey);
		req.panelSession = {
			sub: 'admin',
			role: 'Administrator',
			displayName: `API:${authRes.key.accessKey}`,
			scope: 'panel',
			authMethod: 'api-key',
			apiScope: authRes.key.permissions,
			exp: Date.now() + 60_000,
		};
		next();
		return;
	}

	// 2. Check signed HttpOnly session cookie or in-memory Bearer token
	const token = extractToken(req, PANEL_COOKIE);
	const session = token ? verifySessionToken(token, SESSION_SECRET) : null;
	if (!session || session.scope !== 'panel') {
		res.status(401).json({ ok: false, error: 'Authentication required.' });
		return;
	}
	req.panelSession = { ...session, authMethod: 'session' };
	next();
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
	const session = req.panelSession;
	if (!session || session.role !== 'Administrator') {
		res.status(403).json({ ok: false, error: 'Administrator privileges are required for this action.' });
		return;
	}
	if (session.authMethod === 'api-key' && !hasApiScope(session, 'admin')) {
		res.status(403).json({ ok: false, error: 'API key lacks required "admin" scope.' });
		return;
	}
	next();
}

function requireApiScope(required: ApiKeyScope) {
	return (req: Request, res: Response, next: NextFunction): void => {
		const session = req.panelSession;
		if (!session) {
			res.status(401).json({ ok: false, error: 'Authentication required.' });
			return;
		}
		if (session.authMethod === 'api-key' && !hasApiScope(session, required)) {
			res.status(403).json({ ok: false, error: `API key lacks required "${required}" scope.` });
			return;
		}
		next();
	};
}

function requireWebmailAuth(req: Request, res: Response, next: NextFunction): void {
	if (!verifyMutationCsrf(req)) {
		res.status(403).json({ ok: false, error: 'Cross-site request blocked.' });
		return;
	}
	const token = extractToken(req, WEBMAIL_COOKIE);
	const session = token ? verifySessionToken(token, SESSION_SECRET) : null;
	if (!session || session.scope !== 'webmail') {
		res.status(401).json({ ok: false, error: 'Webmail session required.' });
		return;
	}
	req.webmailSession = session;
	next();
}

async function startServer(): Promise<void> {
	ensureRuntimeDirectories();
	getDb();

	const app = express();
	app.disable('x-powered-by');
	app.set('trust proxy', 1);
	app.use(express.json({ limit: '4mb' }));

	// Security headers (standalone deployments enforce SAMEORIGIN framing + HSTS; iframe preview preserved otherwise)
	app.use((req, res, next) => {
		res.setHeader('X-Content-Type-Options', 'nosniff');
		res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
		res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
		res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
		if (req.path.startsWith('/api/')) {
			res.setHeader('Cache-Control', 'no-store');
		}
		if (COOKIE_SAMESITE_MODE === 'strict') {
			res.setHeader('X-Frame-Options', 'SAMEORIGIN');
			if (isHttpsRequest(req)) {
				res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
			}
		}
		next();
	});

	// ============================================================
	// PUBLIC HEALTH & AUTH ROUTES
	// ============================================================

	app.get('/api/health', (_req, res) => {
		res.json({ ok: true, service: 'silicon-panel', uptime: Math.floor(process.uptime()) });
	});

	app.get('/api/auth/status', (req, res) => {
		const status = getAuthStatus();
		const token = extractToken(req, PANEL_COOKIE);
		const session = token ? verifySessionToken(token, SESSION_SECRET) : null;
		const authenticated = Boolean(session && session.scope === 'panel');
		const twoFactor = authenticated && session ? dbGetTwoFactorStatus(session.sub) : null;
		const cliStatus = getHostCliStatus();
		res.json({
			ok: true,
			authenticated,
			setupRequired: status.setupRequired,
			envPasswordActive: status.envPasswordActive,
			panelVersion: PANEL_VERSION_TAG,
			hostname: os.hostname(),
			hostCliMode: cliStatus.mode,
			hostCliAvailable: cliStatus.reachable,
			user:
				authenticated && session
					? {
							username: session.sub,
							displayName: session.displayName,
							role: session.role,
							twoFactorEnabled: Boolean(twoFactor?.enabled),
						}
					: null,
		});
	});

	app.post('/api/auth/setup', (req, res) => {
		if (!verifyMutationCsrf(req)) {
			res.status(403).json({ ok: false, error: 'Cross-site request blocked.' });
			return;
		}
		const ip = clientIp(req);
		const rlKey = `setup:${ip}`;
		const check = loginLimiter.check(rlKey);
		if (!check.allowed) {
			res.setHeader('Retry-After', String(check.retryAfterSec));
			res.status(429).json({
				ok: false,
				error: `Too many setup attempts. Retry in ${check.retryAfterSec}s.`,
				retryAfterSec: check.retryAfterSec,
			});
			return;
		}
		const result = claimFirstRunAdminPassword(String(req.body?.password || ''), ip);
		if (!result.ok) {
			loginLimiter.recordFailure(rlKey);
			res.status(403).json(result);
			return;
		}
		loginLimiter.recordSuccess(rlKey);
		const token = signSessionToken(
			{
				sub: result.user.username,
				displayName: result.user.displayName,
				role: result.user.role,
				scope: 'panel',
			},
			SESSION_SECRET,
		);
		setSessionCookie(res, req, PANEL_COOKIE, token);
		res.json({ ok: true, user: { ...result.user, twoFactorEnabled: false }, token });
	});

	app.post('/api/auth/login', (req, res) => {
		if (!verifyMutationCsrf(req)) {
			res.status(403).json({ ok: false, error: 'Cross-site request blocked.' });
			return;
		}
		const ip = clientIp(req);
		const username = String(req.body?.username || '').trim().toLowerCase();
		const password = String(req.body?.password || '');
		const totpCode = req.body?.totpCode !== undefined ? String(req.body.totpCode) : '';
		const rlKey = `panel:${ip}:${username || 'unknown'}`;
		const check = loginLimiter.check(rlKey);
		res.setHeader('X-RateLimit-Remaining', String(check.remaining));
		if (!check.allowed) {
			res.setHeader('Retry-After', String(check.retryAfterSec));
			res.status(429).json({
				ok: false,
				error: `Too many failed login attempts. Account locked for ${check.retryAfterSec}s.`,
				retryAfterSec: check.retryAfterSec,
			});
			return;
		}

		const result = authenticatePanelUser(
			username,
			password,
			ip,
			String(req.headers['user-agent'] || 'Web Browser'),
			totpCode,
		);
		if (!result.ok) {
			// Do not count the initial "password valid, 2FA code needed" prompt as a failed attempt
			const isTwoFactorChallenge = Boolean(result.requires2fa && !totpCode.trim());
			if (!isTwoFactorChallenge) {
				const failState = loginLimiter.recordFailure(rlKey);
				res.setHeader('X-RateLimit-Remaining', String(failState.remaining));
				if (!failState.allowed) {
					res.setHeader('Retry-After', String(failState.retryAfterSec));
					res.status(429).json({
						ok: false,
						error: `Too many failed login attempts. Account locked for ${failState.retryAfterSec}s.`,
						retryAfterSec: failState.retryAfterSec,
					});
					return;
				}
			}
			res.status(401).json(result);
			return;
		}

		loginLimiter.recordSuccess(rlKey);
		const token = signSessionToken(
			{
				sub: result.user.username,
				displayName: result.user.displayName,
				role: result.user.role,
				scope: 'panel',
			},
			SESSION_SECRET,
		);
		setSessionCookie(res, req, PANEL_COOKIE, token);
		res.json({ ok: true, user: result.user, token });
	});

	app.post('/api/auth/logout', (req, res) => {
		if (!verifyMutationCsrf(req)) {
			res.status(403).json({ ok: false, error: 'Cross-site request blocked.' });
			return;
		}
		clearSessionCookie(res, req, PANEL_COOKIE);
		res.json({ ok: true });
	});

	// ============================================================
	// ROUNDCUBE WEBMAIL API (LIVE IMAP/SMTP + ROUNDCUBE + SANDBOX)
	// ============================================================

	app.get('/api/webmail/session', async (req, res) => {
		const wmToken = extractToken(req, WEBMAIL_COOKIE);
		const wmSession = wmToken ? verifySessionToken(wmToken, SESSION_SECRET) : null;
		const panelToken = extractToken(req, PANEL_COOKIE);
		const panelSession = panelToken ? verifySessionToken(panelToken, SESSION_SECRET) : null;
		const canAdminSso = Boolean(panelSession && panelSession.scope === 'panel' && panelSession.role === 'Administrator');
		const requestedDomain = String(req.query.domain || '').trim().toLowerCase();

		if (wmSession && wmSession.scope === 'webmail') {
			const domain = wmSession.sub.split('@')[1] || requestedDomain;
			const status = getWebmailStatus(domain);
			const liveCreds = status.liveImapSmtp ? getMailboxCredentials(wmSession.credId, wmSession.sub) : null;
			let messages = dbGetWebmailMessages(wmSession.sub);
			if (status.liveImapSmtp && liveCreds) {
				try {
					messages = await imapListMessages(getWebmailConfig(), liveCreds.email, liveCreds.password);
				} catch {
					// Keep session alive; client can retry via refresh
				}
			}
			res.json({
				ok: true,
				authenticated: true,
				canAdminSso,
				webmail: status,
				account: { email: wmSession.sub, domain, imapHost: status.imapHost },
				messages,
			});
			return;
		}
		res.json({
			ok: true,
			authenticated: false,
			canAdminSso,
			webmail: getWebmailStatus(requestedDomain),
			account: null,
		});
	});

	app.post('/api/webmail/login', async (req, res) => {
		if (!verifyMutationCsrf(req)) {
			res.status(403).json({ ok: false, error: 'Cross-site request blocked.' });
			return;
		}
		const ip = clientIp(req);
		const email = String(req.body?.email || '').trim().toLowerCase();
		const password = String(req.body?.password || '');
		const useSso = Boolean(req.body?.sso);
		const rlKey = `webmail:${ip}:${email || 'unknown'}`;
		const check = webmailLimiter.check(rlKey);
		res.setHeader('X-RateLimit-Remaining', String(check.remaining));
		if (!check.allowed) {
			res.setHeader('Retry-After', String(check.retryAfterSec));
			res.status(429).json({
				ok: false,
				error: `Too many webmail login attempts. Retry in ${check.retryAfterSec}s.`,
				retryAfterSec: check.retryAfterSec,
			});
			return;
		}

		let allowSso = false;
		if (useSso) {
			const panelToken = extractToken(req, PANEL_COOKIE);
			const panelSession = panelToken ? verifySessionToken(panelToken, SESSION_SECRET) : null;
			allowSso = Boolean(panelSession && panelSession.scope === 'panel' && panelSession.role === 'Administrator');
		}

		const domain = email.split('@')[1] || '';
		const status = getWebmailStatus(domain);
		const cfg = getWebmailConfig();
		if (status.mode === 'disabled') {
			res.status(503).json({
				ok: false,
				error: 'Mail / Roundcube services are not installed on this server.',
			});
			return;
		}

		if (status.liveImapSmtp && !allowSso) {
			const imapRes = await imapAuthenticate(cfg, email, password);
			if (!imapRes.ok) {
				const failState = webmailLimiter.recordFailure(rlKey);
				res.setHeader('X-RateLimit-Remaining', String(failState.remaining));
				if (!failState.allowed) {
					res.setHeader('Retry-After', String(failState.retryAfterSec));
					res.status(429).json({
						ok: false,
						error: `Too many webmail login attempts. Retry in ${failState.retryAfterSec}s.`,
						retryAfterSec: failState.retryAfterSec,
					});
					return;
				}
				res.status(401).json({ ok: false, error: imapRes.error });
				return;
			}
			webmailLimiter.recordSuccess(rlKey);
			const credId = storeMailboxCredentials(email, password);
			const token = signSessionToken(
				{
					sub: email,
					displayName: email,
					role: 'Mailbox',
					scope: 'webmail',
					credId,
				},
				SESSION_SECRET,
			);
			setSessionCookie(res, req, WEBMAIL_COOKIE, token);
			const messages = await imapListMessages(cfg, email, password).catch(() => []);
			res.json({
				ok: true,
				webmail: status,
				account: { email, domain, imapHost: status.imapHost },
				token,
				messages,
			});
			return;
		}

		const result = authenticateWebmail(email, password, allowSso);
		if (!result.ok) {
			const failState = webmailLimiter.recordFailure(rlKey);
			res.setHeader('X-RateLimit-Remaining', String(failState.remaining));
			if (!failState.allowed) {
				res.setHeader('Retry-After', String(failState.retryAfterSec));
				res.status(429).json({
					ok: false,
					error: `Too many webmail login attempts. Retry in ${failState.retryAfterSec}s.`,
					retryAfterSec: failState.retryAfterSec,
				});
				return;
			}
			res.status(401).json(result);
			return;
		}
		webmailLimiter.recordSuccess(rlKey);
		const token = signSessionToken(
			{
				sub: result.account.email,
				displayName: result.account.email,
				role: 'Mailbox',
				scope: 'webmail',
			},
			SESSION_SECRET,
		);
		setSessionCookie(res, req, WEBMAIL_COOKIE, token);
		res.json({
			ok: true,
			webmail: status,
			account: result.account,
			token,
			messages: dbGetWebmailMessages(result.account.email),
		});
	});

	app.post('/api/webmail/logout', (req, res) => {
		if (!verifyMutationCsrf(req)) {
			res.status(403).json({ ok: false, error: 'Cross-site request blocked.' });
			return;
		}
		const wmToken = extractToken(req, WEBMAIL_COOKIE);
		const wmSession = wmToken ? verifySessionToken(wmToken, SESSION_SECRET) : null;
		clearMailboxCredentials(wmSession?.credId);
		clearSessionCookie(res, req, WEBMAIL_COOKIE);
		res.json({ ok: true });
	});

	app.get('/api/webmail/messages', requireWebmailAuth, async (req, res) => {
		const email = req.webmailSession!.sub;
		const status = getWebmailStatus(email.split('@')[1] || '');
		const liveCreds = status.liveImapSmtp ? getMailboxCredentials(req.webmailSession!.credId, email) : null;
		if (status.liveImapSmtp && liveCreds) {
			try {
				const messages = await imapListMessages(getWebmailConfig(), liveCreds.email, liveCreds.password);
				res.json({ ok: true, webmail: status, messages });
				return;
			} catch (err) {
				res.status(503).json({ ok: false, error: err instanceof Error ? err.message : 'IMAP sync failed.' });
				return;
			}
		}
		res.json({ ok: true, webmail: status, messages: dbGetWebmailMessages(email) });
	});

	app.post('/api/webmail/send', requireWebmailAuth, async (req, res) => {
		const email = req.webmailSession!.sub;
		const payload = {
			to: String(req.body?.to || ''),
			subject: String(req.body?.subject || ''),
			body: String(req.body?.body || ''),
		};
		const status = getWebmailStatus(email.split('@')[1] || '');
		if (status.mode === 'disabled') {
			res.status(503).json({ ok: false, error: 'Mail services are not installed on this server.' });
			return;
		}
		const liveCreds = status.liveImapSmtp ? getMailboxCredentials(req.webmailSession!.credId, email) : null;
		if (status.liveImapSmtp && liveCreds) {
			const smtpRes = await smtpSendMessage(getWebmailConfig(), liveCreds.email, liveCreds.password, payload);
			if (!smtpRes.ok) {
				res.status(503).json(smtpRes);
				return;
			}
			const messages = await imapListMessages(getWebmailConfig(), liveCreds.email, liveCreds.password).catch(() => []);
			res.json({ ok: true, deliveredLocally: false, transport: 'smtp-live', messages });
			return;
		}
		const result = dbSendWebmailMessage(email, payload);
		if (!result.ok) {
			res.status(400).json(result);
			return;
		}
		res.json({ ok: true, deliveredLocally: result.deliveredLocally, messages: dbGetWebmailMessages(email) });
	});

	app.post('/api/webmail/draft', requireWebmailAuth, (req, res) => {
		const email = req.webmailSession!.sub;
		dbSaveWebmailDraft(email, {
			to: String(req.body?.to || ''),
			subject: String(req.body?.subject || ''),
			body: String(req.body?.body || ''),
		});
		res.json({ ok: true, messages: dbGetWebmailMessages(email) });
	});

	app.patch('/api/webmail/messages/:id', requireWebmailAuth, async (req, res) => {
		const email = req.webmailSession!.sub;
		const patch = {
			unread: typeof req.body?.unread === 'boolean' ? req.body.unread : undefined,
			folder: typeof req.body?.folder === 'string' ? req.body.folder : undefined,
		};
		const status = getWebmailStatus(email.split('@')[1] || '');
		const liveCreds = status.liveImapSmtp ? getMailboxCredentials(req.webmailSession!.credId, email) : null;
		if (status.liveImapSmtp && liveCreds) {
			await imapUpdateMessageFlags(getWebmailConfig(), liveCreds.email, liveCreds.password, req.params.id, patch);
			const messages = await imapListMessages(getWebmailConfig(), liveCreds.email, liveCreds.password).catch(() => []);
			res.json({ ok: true, messages });
			return;
		}
		dbUpdateWebmailMessage(email, req.params.id, patch);
		res.json({ ok: true, messages: dbGetWebmailMessages(email) });
	});

	app.delete('/api/webmail/messages/:id', requireWebmailAuth, async (req, res) => {
		const email = req.webmailSession!.sub;
		const status = getWebmailStatus(email.split('@')[1] || '');
		const liveCreds = status.liveImapSmtp ? getMailboxCredentials(req.webmailSession!.credId, email) : null;
		if (status.liveImapSmtp && liveCreds) {
			await imapDeleteMessage(getWebmailConfig(), liveCreds.email, liveCreds.password, req.params.id);
			const messages = await imapListMessages(getWebmailConfig(), liveCreds.email, liveCreds.password).catch(() => []);
			res.json({ ok: true, messages });
			return;
		}
		dbDeleteWebmailMessage(email, req.params.id);
		res.json({ ok: true, messages: dbGetWebmailMessages(email) });
	});

	// ============================================================
	// PROTECTED PANEL API ROUTES (RBAC + API KEY SCOPE ENFORCED)
	// ============================================================

	const panel = express.Router();
	panel.use(requirePanelAuth);

	panel.get('/state', requireApiScope('billing'), async (req, res) => {
		res.json({ ok: true, state: await getFullPanelStateAsync(getActor(req)) });
	});

	panel.get('/telemetry', requireAdmin, (_req, res) => {
		res.json({ ok: true, telemetry: readLiveTelemetry() });
	});

	panel.get('/cli-catalog', requireAdmin, (_req, res) => {
		res.json({ ok: true, commands: listRepoCliCommands() });
	});

	panel.get('/cli-inspect/:cmd', requireAdmin, (req, res) => {
		const result = inspectRepoCliCommand(req.params.cmd);
		if (!result.ok) {
			res.status(404).json(result);
			return;
		}
		res.json(result);
	});

	// --- Two-Factor Authentication (TOTP 2FA) ---
	panel.get('/auth/2fa/status', requireApiScope('admin'), (req, res) => {
		const actor = getActor(req);
		res.json({ ok: true, twoFactor: dbGetTwoFactorStatus(actor.username) });
	});

	panel.post('/auth/2fa/setup', requireApiScope('admin'), (req, res) => {
		const actor = getActor(req);
		const result = dbBeginTotpSetup(actor.username);
		if (!result.ok) {
			res.status(400).json(result);
			return;
		}
		res.json({
			ok: true,
			secret: result.secret,
			otpauthUri: result.otpauthUri,
			twoFactor: dbGetTwoFactorStatus(actor.username),
		});
	});

	panel.post('/auth/2fa/enable', requireApiScope('admin'), (req, res) => {
		const actor = getActor(req);
		const result = dbEnableTotp(actor.username, String(req.body?.code || ''));
		if (!result.ok) {
			res.status(400).json(result);
			return;
		}
		res.json({
			ok: true,
			recoveryCodes: result.recoveryCodes,
			twoFactor: dbGetTwoFactorStatus(actor.username),
			state: getFullPanelState(actor),
		});
	});

	panel.post('/auth/2fa/disable', requireApiScope('admin'), (req, res) => {
		const actor = getActor(req);
		const result = dbDisableTotp(actor.username, String(req.body?.code || ''));
		if (!result.ok) {
			res.status(400).json(result);
			return;
		}
		res.json({
			ok: true,
			twoFactor: dbGetTwoFactorStatus(actor.username),
			state: getFullPanelState(actor),
		});
	});

	// --- Domains (Tenant-Scoped + billing API scope + Atomic Host CLI) ---
	panel.post('/domains', requireApiScope('billing'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbAddDomain(req.body || {}, actor),
			(r) => [{ command: 'sp-add-web-domain', args: [r.owner, r.domain, r.ip] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.patch('/domains/:id', requireApiScope('billing'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbUpdateDomain(req.params.id, req.body || {}, actor),
			(r) => [
				{ command: 'sp-change-web-domain-tpl', args: [r.owner, r.domain, r.webTemplate] },
				{ command: 'sp-change-web-domain-backend-tpl', args: [r.owner, r.domain, `PHP-${r.phpVersion.replace('.', '_')}`] },
			],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.post('/domains/:id/ssl', requireApiScope('billing'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbToggleDomainSsl(req.params.id, actor),
			(r) => [
				{
					command: r.sslEnabled ? 'sp-add-letsencrypt-domain' : 'sp-delete-web-domain-ssl',
					args: [r.owner, r.domain],
				},
			],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.post('/domains/:id/toggle', requireApiScope('billing'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbToggleDomainStatus(req.params.id, actor),
			(r) => [
				{
					command: r.newStatus === 'suspended' ? 'sp-suspend-web-domain' : 'sp-unsuspend-web-domain',
					args: [r.owner, r.domain],
				},
			],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.delete('/domains/:id', requireApiScope('billing'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbDeleteDomain(req.params.id, actor),
			(r) => [{ command: 'sp-delete-web-domain', args: [r.owner, r.domain] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.post('/domains/:id/subdomains', requireApiScope('billing'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbAddSubdomain(req.params.id, String(req.body?.prefix || ''), actor),
			(r) => [{ command: 'sp-add-web-domain', args: [r.owner, r.fqdn] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, fqdn: result.fqdn, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.post('/quick-app', requireApiScope('billing'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbInstallQuickApp(String(req.body?.domain || ''), String(req.body?.appName || ''), actor),
			(r) => [{ command: 'sp-quick-install-app', args: ['install', r.owner, r.domain, r.appName] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: await getFullPanelStateAsync(actor) });
	});

	// --- Databases (Tenant-Scoped + billing API scope + Atomic Host CLI) ---
	panel.post('/databases', requireApiScope('billing'), async (req, res) => {
		const actor = getActor(req);
		const rawPassword = String(req.body?.password || '');
		const result = await runAtomicProvision(
			() => dbAddDatabase(req.body || {}, actor),
			(r) => [{ command: 'sp-add-database', args: [r.owner, r.name, r.user, rawPassword] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.patch('/databases/:id/password', requireApiScope('billing'), async (req, res) => {
		const actor = getActor(req);
		const rawPassword = String(req.body?.password || '');
		const result = await runAtomicProvision(
			() => dbChangeDatabasePassword(req.params.id, rawPassword, actor),
			(r) => [{ command: 'sp-change-database-password', args: [r.owner, r.name, rawPassword] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.delete('/databases/:id', requireApiScope('billing'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbDeleteDatabase(req.params.id, actor),
			(r) => [{ command: 'sp-delete-database', args: [r.owner, r.name] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	// --- Mail Domains (Tenant-Scoped + billing API scope + Atomic Host CLI) ---
	panel.post('/mail-domains', requireApiScope('billing'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbAddMailDomain(req.body || {}, actor),
			(r) => {
				const cmds: HostCliCommand[] = [
					{
						command: 'sp-add-mail-domain',
						args: [r.owner, r.domain, r.antiVirus ? 'yes' : 'no', r.spamFilter ? 'yes' : 'no'],
					},
				];
				if (r.dkim) {
					cmds.push({ command: 'sp-add-mail-domain-dkim', args: [r.owner, r.domain] });
				}
				return cmds;
			},
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.patch('/mail-domains/:id', requireApiScope('billing'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbUpdateMailDomain(req.params.id, req.body || {}, actor),
			(r) => [
				{ command: 'sp-change-mail-domain-catchall', args: [r.owner, r.domain, r.catchAll || 'none'] },
				{
					command: r.dkim ? 'sp-add-mail-domain-dkim' : 'sp-delete-mail-domain-dkim',
					args: [r.owner, r.domain],
				},
			],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.post('/mail-domains/:id/toggle', requireApiScope('billing'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbToggleMailDomainStatus(req.params.id, actor),
			(r) => [
				{
					command: r.newStatus === 'suspended' ? 'sp-suspend-mail-domain' : 'sp-unsuspend-mail-domain',
					args: [r.owner, r.domain],
				},
			],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.delete('/mail-domains/:id', requireApiScope('billing'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbDeleteMailDomain(req.params.id, actor),
			(r) => [{ command: 'sp-delete-mail-domain', args: [r.owner, r.domain] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.post('/mail-domains/bulk', requireApiScope('billing'), async (req, res) => {
		const actor = getActor(req);
		const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
		const action = String(req.body?.action || '');
		const cmdName =
			action === 'delete'
				? 'sp-delete-mail-domain'
				: action === 'suspend'
					? 'sp-suspend-mail-domain'
					: action === 'unsuspend'
						? 'sp-unsuspend-mail-domain'
						: '';
		const result = await runAtomicProvision(
			() => dbBulkMailDomains(ids, action, actor),
			(r) => (cmdName ? r.items.map((item) => ({ command: cmdName, args: [item.owner, item.domain] })) : []),
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	// --- Mail Accounts (Tenant-Scoped + billing API scope + Atomic Host CLI) ---
	panel.post('/mail-accounts', requireApiScope('billing'), async (req, res) => {
		const actor = getActor(req);
		const rawPassword = String(req.body?.password || '');
		const result = await runAtomicProvision(
			() => dbAddMailAccount(req.body || {}, actor),
			(r) => {
				const cmds: HostCliCommand[] = [
					{
						command: 'sp-add-mail-account',
						args: [r.owner, r.domain, r.localPart, rawPassword, r.unlimitedQuota ? 'unlimited' : String(r.quotaMb)],
					},
				];
				for (const alias of r.aliases) {
					cmds.push({ command: 'sp-add-mail-account-alias', args: [r.owner, r.domain, r.localPart, alias] });
				}
				for (const fwd of r.forwardTo) {
					cmds.push({ command: 'sp-add-mail-account-forward', args: [r.owner, r.domain, r.localPart, fwd] });
				}
				if (r.autoReply.enabled) {
					cmds.push({
						command: 'sp-add-mail-account-autoreply',
						args: [r.owner, r.domain, r.localPart, r.autoReply.message || r.autoReply.subject || 'Out of office'],
					});
				}
				return cmds;
			},
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({
			ok: true,
			email: result.email,
			credentialsDispatchedTo: result.credentialsDispatchedTo,
			...cliMeta(result.cli),
			state: getFullPanelState(actor),
		});
	});

	panel.patch('/mail-accounts/:id', requireApiScope('billing'), async (req, res) => {
		const actor = getActor(req);
		const rawPassword = String(req.body?.password || '');
		const result = await runAtomicProvision(
			() => dbUpdateMailAccount(req.params.id, req.body || {}, actor),
			(r) => {
				const cmds: HostCliCommand[] = [
					{
						command: 'sp-change-mail-account-quota',
						args: [r.owner, r.domain, r.localPart, r.unlimitedQuota ? 'unlimited' : String(r.quotaMb)],
					},
				];
				if (r.passwordChanged) {
					cmds.push({ command: 'sp-change-mail-account-password', args: [r.owner, r.domain, r.localPart, rawPassword] });
				}
				if (r.autoReply.enabled) {
					cmds.push({
						command: 'sp-add-mail-account-autoreply',
						args: [r.owner, r.domain, r.localPart, r.autoReply.message || r.autoReply.subject || 'Out of office'],
					});
				} else {
					cmds.push({ command: 'sp-delete-mail-account-autoreply', args: [r.owner, r.domain, r.localPart] });
				}
				return cmds;
			},
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.post('/mail-accounts/:id/toggle', requireApiScope('billing'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbToggleMailAccountStatus(req.params.id, actor),
			(r) => [
				{
					command: r.newStatus === 'suspended' ? 'sp-suspend-mail-account' : 'sp-unsuspend-mail-account',
					args: [r.owner, r.domain, r.localPart],
				},
			],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.post('/mail-accounts/:id/mark-read', requireApiScope('billing'), (req, res) => {
		const actor = getActor(req);
		const result = dbMarkMailAccountRead(req.params.id, actor);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, state: getFullPanelState(actor) });
	});

	panel.delete('/mail-accounts/:id', requireApiScope('billing'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbDeleteMailAccount(req.params.id, actor),
			(r) => [{ command: 'sp-delete-mail-account', args: [r.owner, r.domain, r.localPart] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.post('/mail-accounts/bulk', requireApiScope('billing'), async (req, res) => {
		const actor = getActor(req);
		const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
		const action = String(req.body?.action || '');
		const cmdName =
			action === 'delete'
				? 'sp-delete-mail-account'
				: action === 'suspend'
					? 'sp-suspend-mail-account'
					: action === 'unsuspend'
						? 'sp-unsuspend-mail-account'
						: '';
		const result = await runAtomicProvision(
			() => dbBulkMailAccounts(ids, action, actor),
			(r) => (cmdName ? r.items.map((item) => ({ command: cmdName, args: [item.owner, item.domain, item.localPart] })) : []),
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.delete('/mail-queue', requireAdmin, async (req, res) => {
		const result = await runAtomicProvision(
			() => dbFlushMailQueue(),
			() => [{ command: 'sp-delete-sys-mail-queue', args: ['all'] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: await getFullPanelStateAsync(getActor(req)) });
	});

	// --- Real File Manager (On-Disk strictly confined to /home/<username> or data/home/<username>) ---
	panel.get('/files', requireApiScope('admin'), (req, res) => {
		const actor = getActor(req);
		const dir = String(req.query.dir || `/home/${actor.username}`);
		const result = listRealDirectory(dir, actor.username);
		if (!result.ok) {
			res.status(result.statusCode || (result.error.includes('blocked') ? 403 : 400)).json({ ok: false, error: result.error });
			return;
		}
		res.json(result);
	});

	panel.get('/files/read', requireApiScope('admin'), (req, res) => {
		const actor = getActor(req);
		const target = String(req.query.path || '');
		const result = readRealFile(target, actor.username);
		if (!result.ok) {
			res.status(result.statusCode || (result.error.includes('blocked') ? 403 : 400)).json({ ok: false, error: result.error });
			return;
		}
		res.json(result);
	});

	panel.get('/files/download', requireApiScope('admin'), (req, res) => {
		const actor = getActor(req);
		const target = String(req.query.path || '');
		const result = resolveDownloadableFile(target, actor.username);
		if (!result.ok) {
			res.status(result.statusCode || (result.error.includes('blocked') ? 403 : 404)).json({ ok: false, error: result.error });
			return;
		}
		res.download(result.resolved, result.name);
	});

	const handleFileCreate = async (req: Request, res: Response): Promise<void> => {
		try {
			const actor = getActor(req);
			const targetDir = String(req.body?.dir || `/home/${actor.username}`);
			const entryType = req.body?.type === 'dir' ? 'dir' : 'file';
			const result = createRealEntry(
				targetDir,
				String(req.body?.name || ''),
				entryType,
				String(req.body?.content ?? ''),
				actor.username,
			);
			if (!result.ok) {
				res.status(result.statusCode).json({ ok: false, error: result.error });
				return;
			}
			await applyTargetUserOwnership(result.resolvedPath, result.safeUser, result.userHome, false);
			const listing = listRealDirectory(targetDir, actor.username);
			res.json({ ok: true, virtualPath: result.virtualPath, listing: listing.ok ? listing : null });
		} catch (err) {
			const detail = err instanceof Error ? err.message : 'Unexpected filesystem error creating entry.';
			res.status(500).json({ ok: false, error: detail });
		}
	};

	panel.post('/files/create', requireApiScope('admin'), handleFileCreate);

	panel.put('/files/save', requireApiScope('admin'), (req, res) => {
		const actor = getActor(req);
		const result = saveRealFile(String(req.body?.path || ''), String(req.body?.content ?? ''), actor.username);
		if (!result.ok) {
			res.status(result.statusCode || (result.error.includes('blocked') ? 403 : 400)).json({ ok: false, error: result.error });
			return;
		}
		res.json({ ok: true, virtualPath: result.virtualPath });
	});

	panel.post('/files/chmod', requireApiScope('admin'), (req, res) => {
		const actor = getActor(req);
		const result = chmodRealEntry(String(req.body?.path || ''), String(req.body?.mode || ''), actor.username);
		if (!result.ok) {
			res.status(result.statusCode || (result.error.includes('blocked') ? 403 : 400)).json({ ok: false, error: result.error });
			return;
		}
		res.json({ ok: true, permissions: result.permissions });
	});

	panel.post('/files/archive', requireApiScope('admin'), (req, res) => {
		const actor = getActor(req);
		const targetDir = String(req.body?.dir || `/home/${actor.username}`);
		const result = createArchiveInDir(targetDir, String(req.body?.name || 'archive'), actor.username);
		if (!result.ok) {
			res.status(result.statusCode || (result.error.includes('blocked') || result.error.includes('outside') ? 403 : 400)).json({ ok: false, error: result.error });
			return;
		}
		const listing = listRealDirectory(targetDir, actor.username);
		res.json({ ok: true, filename: result.filename, size: result.size, listing: listing.ok ? listing : null });
	});

	const handleFileUpload = (req: Request, res: Response): void => {
		const actor = getActor(req);
		const contentType = String(req.headers['content-type'] || '').toLowerCase();
		if (!contentType.startsWith('multipart/form-data')) {
			res.status(400).json({ ok: false, error: 'Upload request must use multipart/form-data.' });
			return;
		}

		const maxBytes = getMaxUploadSizeBytes();
		const maxUploadMb = getMaxUploadSizeMb();
		const contentLength = Number(req.headers['content-length'] || 0);
		if (Number.isFinite(contentLength) && contentLength > maxBytes + 2 * 1024 * 1024) {
			res.status(413).json({
				ok: false,
				error: `Upload exceeds maximum allowed size of ${maxUploadMb} MB.`,
				maxUploadMb,
			});
			return;
		}

		let requestedDir = typeof req.query.dir === 'string' && req.query.dir.trim()
			? req.query.dir.trim()
			: `/home/${actor.username}`;
		let dirValidation = typeof req.query.dir === 'string' && req.query.dir.trim()
			? resolveUploadDirectory(requestedDir, actor.username)
			: null;

		if (dirValidation && !dirValidation.ok) {
			res.status(dirValidation.statusCode).json({ ok: false, error: dirValidation.error });
			return;
		}

		let responded = false;
		let totalBytes = 0;
		const tempPaths = new Set<string>();
		const uploaded: Array<{ name: string; sizeBytes: number; size: string }> = [];
		const writePromises: Promise<void>[] = [];

		const cleanupTemps = (): void => {
			for (const tmp of tempPaths) {
				try {
					if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
				} catch {
					// ignore cleanup error
				}
			}
			tempPaths.clear();
		};

		const fail = (statusCode: number, error: string): void => {
			if (responded) return;
			responded = true;
			cleanupTemps();
			req.unpipe(bb);
			res.status(statusCode).json({ ok: false, error, maxUploadMb });
		};

		let bb: ReturnType<typeof Busboy>;
		try {
			bb = Busboy({
				headers: req.headers,
				limits: {
					fileSize: maxBytes,
					files: 20,
					fields: 10,
				},
			});
		} catch {
			res.status(400).json({ ok: false, error: 'Malformed multipart upload headers.' });
			return;
		}

		bb.on('field', (fieldName, value) => {
			if (fieldName === 'dir' && value.trim() && uploaded.length === 0 && writePromises.length === 0) {
				requestedDir = value.trim();
				dirValidation = resolveUploadDirectory(requestedDir, actor.username);
				if (!dirValidation.ok) {
					fail(dirValidation.statusCode, dirValidation.error);
				}
			}
		});

		bb.on('file', (_fieldName, fileStream, info) => {
			if (responded) {
				fileStream.resume();
				return;
			}
			if (!dirValidation) {
				dirValidation = resolveUploadDirectory(requestedDir, actor.username);
			}
			if (!dirValidation.ok) {
				fileStream.resume();
				fail(dirValidation.statusCode, dirValidation.error);
				return;
			}
			const validDir = dirValidation;
			const targetCheck = resolveUploadTargetFile(validDir.resolvedDir, validDir.userHome, info.filename);
			if (!targetCheck.ok) {
				fileStream.resume();
				fail(targetCheck.statusCode, targetCheck.error);
				return;
			}

			const tmpPath = path.join(
				validDir.resolvedDir,
				`.sp-upload-${crypto.randomBytes(8).toString('hex')}.tmp`,
			);
			tempPaths.add(tmpPath);

			let fileBytes = 0;
			let truncated = false;
			let writeStream: fs.WriteStream;
			try {
				writeStream = fs.createWriteStream(tmpPath, { mode: 0o644, flags: 'wx' });
			} catch (err) {
				const code = (err as NodeJS.ErrnoException)?.code;
				fileStream.resume();
				fail(
					code === 'EACCES' || code === 'EPERM' || code === 'EROFS' ? 403 : 500,
					code === 'EACCES' || code === 'EPERM' || code === 'EROFS'
						? 'Permission denied writing uploaded file to target directory.'
						: 'Could not open target file for writing.',
				);
				return;
			}

			const donePromise = new Promise<void>((resolve) => {
				let settled = false;
				const settle = (): void => {
					if (!settled) {
						settled = true;
						resolve();
					}
				};

				fileStream.on('data', (chunk: Buffer) => {
					fileBytes += chunk.length;
					totalBytes += chunk.length;
					if (totalBytes > maxBytes) {
						truncated = true;
						fileStream.unpipe(writeStream);
						fileStream.resume();
						writeStream.destroy();
						fail(413, `Upload exceeds maximum allowed size of ${maxUploadMb} MB.`);
					}
				});

				fileStream.on('limit', () => {
					truncated = true;
					fileStream.unpipe(writeStream);
					fileStream.resume();
					writeStream.destroy();
					fail(413, `File "${targetCheck.name}" exceeds maximum allowed upload size of ${maxUploadMb} MB.`);
				});

				writeStream.on('error', (err: NodeJS.ErrnoException) => {
					truncated = true;
					fileStream.unpipe(writeStream);
					fileStream.resume();
					const statusCode =
						err.code === 'EACCES' || err.code === 'EPERM' || err.code === 'EROFS'
							? 403
							: err.code === 'ENOSPC'
								? 507
								: 500;
					const msg =
						statusCode === 403
							? 'Permission denied writing uploaded file.'
							: statusCode === 507
								? 'Insufficient disk space for upload.'
								: 'Failed writing uploaded file to disk.';
					fail(statusCode, msg);
					settle();
				});

				writeStream.on('close', async () => {
					if (truncated || responded) {
						try {
							if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
						} catch {
							// ignore
						}
						tempPaths.delete(tmpPath);
						settle();
						return;
					}
					try {
						fs.renameSync(tmpPath, targetCheck.targetPath);
						tempPaths.delete(tmpPath);
						await applyTargetUserOwnership(targetCheck.targetPath, validDir.safeUser, validDir.userHome, false);
						uploaded.push({
							name: targetCheck.name,
							sizeBytes: fileBytes,
							size: formatBytes(fileBytes),
						});
					} catch (err) {
						const code = (err as NodeJS.ErrnoException)?.code;
						fail(
							code === 'EACCES' || code === 'EPERM' || code === 'EROFS' ? 403 : 500,
							code === 'EACCES' || code === 'EPERM' || code === 'EROFS'
								? 'Permission denied finalizing uploaded file.'
								: 'Failed finalizing uploaded file on disk.',
						);
					}
					settle();
				});

				fileStream.pipe(writeStream);
			});

			writePromises.push(donePromise);
		});

		bb.on('filesLimit', () => {
			fail(400, 'Too many files in a single upload batch (limit is 20 files).');
		});

		bb.on('error', () => {
			fail(400, 'Invalid multipart upload stream.');
		});

		bb.on('close', async () => {
			await Promise.all(writePromises);
			if (responded) return;
			if (uploaded.length === 0) {
				fail(400, 'No files were uploaded.');
				return;
			}
			responded = true;
			const finalDir = dirValidation && dirValidation.ok ? dirValidation.virtualDir : requestedDir;
			const listing = listRealDirectory(finalDir, actor.username);
			res.json({
				ok: true,
				dir: finalDir,
				maxUploadMb,
				uploaded,
				listing: listing.ok ? listing : null,
			});
		});

		req.on('aborted', () => {
			cleanupTemps();
		});

		req.pipe(bb);
	};

	const handleFileExtract = async (req: Request, res: Response): Promise<void> => {
		const actor = getActor(req);
		const archivePath = String(req.body?.path || '').trim();
		const targetDir = typeof req.body?.targetDir === 'string' && req.body.targetDir.trim()
			? req.body.targetDir.trim()
			: undefined;

		if (!archivePath) {
			res.status(400).json({ ok: false, error: 'Archive path is required.' });
			return;
		}

		const result = await extractRealArchive(archivePath, targetDir, actor.username);
		if (!result.ok) {
			res.status(result.statusCode).json({ ok: false, error: result.error });
			return;
		}

		const listingDir = String(req.body?.currentDir || result.destination);
		const listing = listRealDirectory(listingDir, actor.username);
		res.json({
			ok: true,
			archiveName: result.archiveName,
			destination: result.destination,
			extractedCount: result.extractedCount,
			listing: listing.ok ? listing : null,
		});
	};

	panel.post('/files/upload', requireApiScope('admin'), handleFileUpload);
	panel.post('/files/extract', requireApiScope('admin'), handleFileExtract);

	panel.delete('/files', requireApiScope('admin'), (req, res) => {
		const actor = getActor(req);
		const target = String(req.query.path || req.body?.path || '');
		const result = deleteRealEntry(target, actor.username);
		if (!result.ok) {
			res.status(result.statusCode || (result.error.includes('blocked') ? 403 : 400)).json({ ok: false, error: result.error });
			return;
		}
		res.json({ ok: true, deleted: result.name });
	});

	// --- FTP Accounts (Tenant-Scoped + billing API scope + Atomic Host CLI) ---
	panel.post('/ftp', requireApiScope('billing'), async (req, res) => {
		const actor = getActor(req);
		const rawPassword = String(req.body?.password || '');
		const result = await runAtomicProvision(
			() => dbAddFtpAccount(req.body || {}, actor),
			(r) => [{ command: 'sp-add-web-domain-ftp', args: [r.owner, r.domain, r.username, rawPassword, r.path] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.patch('/ftp/:id', requireApiScope('billing'), async (req, res) => {
		const actor = getActor(req);
		const rawPassword = String(req.body?.password || '');
		const result = await runAtomicProvision(
			() => dbUpdateFtpAccount(req.params.id, req.body || {}, actor),
			(r) =>
				r.passwordChanged
					? [{ command: 'sp-change-web-domain-ftp-password', args: [r.owner, r.domain, r.username, rawPassword] }]
					: [],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.delete('/ftp/:id', requireApiScope('billing'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbDeleteFtpAccount(req.params.id, actor),
			(r) => [{ command: 'sp-delete-web-domain-ftp', args: [r.owner, r.domain, r.username] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	// --- Real Backups (Tenant-Scoped + Atomic Host CLI & Disk Cleanup on Rollback) ---
	panel.post('/backups', requireApiScope('admin'), async (req, res) => {
		const actor = getActor(req);
		const label = String(req.body?.label || 'Manual Full Snapshot');
		const result = await runAtomicProvision(
			() => dbCreateRealBackup(label, actor),
			(r) => [{ command: 'sp-backup-user', args: [r.owner], timeoutMs: 60_000 }],
			{ onRollback: (r) => removeRealBackupArchive(r.filename) },
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({
			ok: true,
			backup: { id: result.id, filename: result.filename, size: result.size },
			...cliMeta(result.cli),
			state: getFullPanelState(actor),
		});
	});

	panel.get('/backups/:id/download', requireApiScope('admin'), (req, res) => {
		const actor = getActor(req);
		const row = dbGetBackupById(req.params.id, actor);
		if (!row) {
			res.status(404).json({ ok: false, error: 'Backup not found.' });
			return;
		}
		if (row.forbidden) {
			res.status(403).json({ ok: false, error: 'Access denied.' });
			return;
		}
		const filePath = resolveBackupDownloadPath(row.filename);
		if (!filePath) {
			res.status(404).json({ ok: false, error: 'Backup archive missing on disk.' });
			return;
		}
		res.download(filePath, row.filename);
	});

	panel.post('/backups/:id/restore', requireApiScope('admin'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbRestoreBackup(req.params.id, actor),
			(r) => [{ command: 'sp-restore-user', args: [r.owner, r.filename], timeoutMs: 60_000 }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, filename: result.filename, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.delete('/backups/:id', requireApiScope('admin'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbDeleteBackup(req.params.id, actor, { deferDiskDelete: true }),
			(r) => [{ command: 'sp-delete-user-backup', args: [r.owner, r.filename] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		// Only remove on-disk archive after both SQLite commit and host CLI succeeded
		removeRealBackupArchive(result.filename);
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	// --- DNS Records (Tenant-Scoped + dns-cluster API scope + Atomic Host CLI) & Redirects ---
	panel.post('/dns', requireApiScope('dns-cluster'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbAddDnsRecord(req.body || {}, actor),
			(r) => [{ command: 'sp-add-dns-record', args: [r.owner, r.domain, r.record, r.type, r.value, '', '', 'yes', String(r.ttl)] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.patch('/dns/:id', requireApiScope('dns-cluster'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbUpdateDnsRecord(req.params.id, req.body || {}, actor),
			(r) => [{ command: 'sp-change-dns-record', args: [r.owner, r.domain, r.id, r.value, '', String(r.ttl)] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.delete('/dns/:id', requireApiScope('dns-cluster'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbDeleteDnsRecord(req.params.id, actor),
			(r) => [{ command: 'sp-delete-dns-record', args: [r.owner, r.domain, r.id] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.post('/redirects', requireApiScope('billing'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbAddRedirect(req.body || {}, actor),
			(r) => [{ command: 'sp-add-web-domain-redirect', args: [r.owner, r.source, r.target, r.code] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.delete('/redirects/:id', requireApiScope('billing'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbDeleteRedirect(req.params.id, actor),
			(r) => [{ command: 'sp-delete-web-domain-redirect', args: [r.owner, r.source] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	// --- Users (Admin-Only, billing API scope allowed for WHMCS provisioning + Atomic Host CLI) ---
	panel.post('/users', requireApiScope('billing'), (req, res, next) => {
		if (req.panelSession?.role !== 'Administrator') {
			res.status(403).json({ ok: false, error: 'Administrator privileges are required to manage users.' });
			return;
		}
		next();
	}, async (req, res) => {
		const actor = getActor(req);
		const rawPassword = String(req.body?.password || '');
		const result = await runAtomicProvision(
			() => dbAddUser(req.body || {}),
			(r) => [{ command: 'sp-add-user', args: [r.username, rawPassword, r.email, r.pkg] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.post('/users/:id/toggle', requireAdmin, async (req, res) => {
		const result = await runAtomicProvision(
			() => dbToggleUserStatus(req.params.id),
			(r) =>
				!r.skipped && r.username
					? [{ command: r.newStatus === 'suspended' ? 'sp-suspend-user' : 'sp-unsuspend-user', args: [r.username] }]
					: [],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(getActor(req)) });
	});

	panel.delete('/users/:id', requireAdmin, async (req, res) => {
		const result = await runAtomicProvision(
			() => dbDeleteUser(req.params.id),
			(r) => (!r.skipped && r.username ? [{ command: 'sp-delete-user', args: [r.username] }] : []),
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(getActor(req)) });
	});

	// --- Cron Jobs (Tenant-Scoped + Atomic Host CLI) ---
	panel.post('/cron', requireApiScope('admin'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbAddCronJob(req.body || {}, actor),
			(r) => {
				const [min, hour, day, month, wday] = r.schedule.split(' ');
				return [{ command: 'sp-add-cron-job', args: [r.owner, min, hour, day, month, wday, r.command] }];
			},
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.post('/cron/:id/toggle', requireApiScope('admin'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbToggleCronJob(req.params.id, actor),
			(r) => [
				{
					command: r.newStatus === 'suspended' ? 'sp-suspend-cron-job' : 'sp-unsuspend-cron-job',
					args: [r.owner, r.id],
				},
			],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.delete('/cron/:id', requireApiScope('admin'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbDeleteCronJob(req.params.id, actor),
			(r) => [{ command: 'sp-delete-cron-job', args: [r.owner, r.id] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	// --- Security: Firewall Rules & Fail2Ban (Admin-Only), SSH Keys (Tenant-Scoped), Access Keys (Admin-Only) ---
	panel.post('/firewall/rules', requireAdmin, async (req, res) => {
		const result = await runAtomicProvision(
			() => dbAddFirewallRule(req.body || {}),
			(r) => [{ command: 'sp-add-firewall-rule', args: [r.action, r.source, r.port, r.protocol, r.comment] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(getActor(req)) });
	});

	panel.post('/firewall/rules/:id/toggle', requireAdmin, async (req, res) => {
		const result = await runAtomicProvision(
			() => dbToggleFirewallRule(req.params.id),
			(r) =>
				!r.skipped
					? [{ command: r.enabled ? 'sp-unsuspend-firewall-rule' : 'sp-suspend-firewall-rule', args: [r.id] }]
					: [],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: await getFullPanelStateAsync(getActor(req)) });
	});

	panel.delete('/firewall/rules/:id', requireAdmin, async (req, res) => {
		const result = await runAtomicProvision(
			() => dbDeleteFirewallRule(req.params.id),
			(r) => (!r.skipped ? [{ command: 'sp-delete-firewall-rule', args: [r.id] }] : []),
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: await getFullPanelStateAsync(getActor(req)) });
	});

	panel.post('/firewall/bans', requireAdmin, async (req, res) => {
		const result = await runAtomicProvision(
			() => dbAddFirewallBan(req.body || {}),
			(r) => [{ command: 'sp-add-firewall-ban', args: [r.ip, r.chain] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: await getFullPanelStateAsync(getActor(req)) });
	});

	panel.delete('/firewall/bans/:id', requireAdmin, async (req, res) => {
		const result = await runAtomicProvision(
			() => dbRemoveFirewallBan(req.params.id),
			(r) => (!r.skipped && r.ip && r.chain ? [{ command: 'sp-delete-firewall-ban', args: [r.ip, r.chain] }] : []),
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: await getFullPanelStateAsync(getActor(req)) });
	});

	panel.post('/ssh-keys', requireApiScope('admin'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbAddSshKey(req.body || {}, actor),
			(r) => [{ command: 'sp-add-user-ssh-key', args: [r.username, r.publicKey] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.delete('/ssh-keys/:id', requireApiScope('admin'), async (req, res) => {
		const actor = getActor(req);
		const result = await runAtomicProvision(
			() => dbDeleteSshKey(req.params.id, actor),
			(r) => [{ command: 'sp-delete-user-ssh-key', args: [r.username, r.id] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(actor) });
	});

	panel.post('/access-keys', requireAdmin, async (req, res) => {
		const result = await runAtomicProvision(
			() => dbAddAccessKey(req.body || {}),
			(r) => [{ command: 'sp-add-access-key', args: ['admin', r.permissions] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({
			ok: true,
			accessKey: result.accessKey,
			secretKey: result.secretKey,
			...cliMeta(result.cli),
			state: getFullPanelState(getActor(req)),
		});
	});

	panel.delete('/access-keys/:id', requireAdmin, async (req, res) => {
		const result = await runAtomicProvision(
			() => dbDeleteAccessKey(req.params.id),
			(r) => (!r.skipped && r.accessKey ? [{ command: 'sp-delete-access-key', args: [r.accessKey] }] : []),
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(getActor(req)) });
	});

	// --- Services & Server Configuration (Strictly Admin-Only + Atomic Host CLI) ---
	panel.post('/services/:id/restart', requireAdmin, async (req, res) => {
		const result = await runAtomicProvision(
			() => dbRestartService(req.params.id),
			(r) => (!r.skipped && r.serviceName ? [{ command: 'sp-restart-service', args: [r.serviceName] }] : []),
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: await getFullPanelStateAsync(getActor(req)) });
	});

	panel.post('/services/:id/toggle', requireAdmin, async (req, res) => {
		const desired = req.body?.desiredStatus ? String(req.body.desiredStatus) : undefined;
		const result = await runAtomicProvision(
			() => dbToggleService(req.params.id, desired),
			(r) =>
				!r.skipped && r.serviceName
					? [{ command: r.newStatus === 'running' ? 'sp-start-service' : 'sp-stop-service', args: [r.serviceName] }]
					: [],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: await getFullPanelStateAsync(getActor(req)) });
	});

	panel.post('/services/bulk', requireAdmin, async (req, res) => {
		const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
		const action = String(req.body?.action || '');
		const cmdName =
			action === 'restart'
				? 'sp-restart-service'
				: action === 'stop'
					? 'sp-stop-service'
					: action === 'start'
						? 'sp-start-service'
						: '';
		const result = await runAtomicProvision(
			() => dbBulkServices(ids, action),
			(r) => (cmdName ? r.services.map((svc) => ({ command: cmdName, args: [svc] })) : []),
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: await getFullPanelStateAsync(getActor(req)) });
	});

	panel.put('/services/:id/config', requireAdmin, async (req, res) => {
		const result = await runAtomicProvision(
			() => dbSaveServiceConfig(req.params.id, String(req.body?.config || '')),
			(r) => (!r.skipped && r.serviceName ? [{ command: 'sp-restart-service', args: [r.serviceName] }] : []),
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(getActor(req)) });
	});

	panel.put('/server/settings', requireAdmin, async (req, res) => {
		const result = await runAtomicProvision(
			() => dbUpdateServerSettings(req.body || {}),
			(r) => {
				const cmds: HostCliCommand[] = [];
				if (r.hostChanged) cmds.push({ command: 'sp-change-sys-hostname', args: [r.host] });
				cmds.push({ command: 'sp-change-sys-config-value', args: ['PANEL_PORT', String(r.panelPort)] });
				return cmds;
			},
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(getActor(req)) });
	});

	panel.post('/server/maintenance', requireAdmin, async (req, res) => {
		const action = String(req.body?.action || '');
		const maintenanceMap: Record<string, HostCliCommand> = {
			'clear-cache': { command: 'sp-purge-nginx-cache', args: [] },
			'reload-services': { command: 'sp-restart-web', args: [] },
			'sync-ssl': { command: 'sp-update-host-certificate', args: [] },
			'sync-dns-cluster': { command: 'sp-sync-dns-cluster', args: [] },
			'run-queue': { command: 'sp-update-sys-queue', args: [] },
		};
		const result = await runAtomicProvision(
			() => dbRunServerMaintenance(action),
			(r) => (maintenanceMap[r.action] ? [maintenanceMap[r.action]] : []),
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(getActor(req)) });
	});

	panel.post('/server/reboot', requireAdmin, async (req, res) => {
		const result = await runAtomicProvision(
			() => dbRebootServer(),
			() => [{ command: 'sp-restart-system', args: ['yes'] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(getActor(req)) });
	});

	panel.post('/ips', requireAdmin, async (req, res) => {
		const result = await runAtomicProvision(
			() => dbAddSystemIp(req.body || {}),
			(r) => [{ command: 'sp-add-sys-ip', args: [r.ip, r.netmask, r.iface] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(getActor(req)) });
	});

	panel.delete('/ips/:id', requireAdmin, async (req, res) => {
		const result = await runAtomicProvision(
			() => dbDeleteSystemIp(req.params.id),
			(r) => (!r.skipped && r.ip ? [{ command: 'sp-delete-sys-ip', args: [r.ip] }] : []),
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(getActor(req)) });
	});

	panel.post('/packages', requireAdmin, async (req, res) => {
		const result = await runAtomicProvision(
			() => dbAddPackage(req.body || {}),
			(r) => [{ command: 'sp-add-user-package', args: [r.name] }],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(getActor(req)) });
	});

	panel.delete('/packages/:id', requireAdmin, async (req, res) => {
		const result = await runAtomicProvision(
			() => dbDeletePackage(req.params.id),
			(r) => (!r.skipped && r.name ? [{ command: 'sp-delete-user-package', args: [r.name] }] : []),
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		res.json({ ok: true, ...cliMeta(result.cli), state: getFullPanelState(getActor(req)) });
	});

	panel.post('/updates/apply', requireAdmin, async (req, res) => {
		const pkgId = req.body?.pkgId ? String(req.body.pkgId) : null;
		const pkgName = req.body?.pkg ? String(req.body.pkg).trim() : null;
		const result = await runAtomicProvision(
			() => dbApplyUpdates(pkgId, pkgName),
			(r) => [
				{
					command: 'sp-update-sys',
					args: r.pkgName ? [r.pkgName] : [],
					timeoutMs: 120_000,
				},
			],
		);
		if (!result.ok) {
			sendMutationError(res, result);
			return;
		}
		invalidateHostUpdatesCache();
		res.json({ ok: true, ...cliMeta(result.cli), state: await getFullPanelStateAsync(getActor(req)) });
	});

	panel.post('/alerts/:id/ack', requireAdmin, (req, res) => {
		dbAckAlert(req.params.id);
		res.json({ ok: true, state: getFullPanelState(getActor(req)) });
	});

	app.use('/api/panel', panel);
	app.post('/api/files/create', requirePanelAuth, requireApiScope('admin'), handleFileCreate);
	app.post('/api/files/upload', requirePanelAuth, requireApiScope('admin'), handleFileUpload);
	app.post('/api/files/extract', requirePanelAuth, requireApiScope('admin'), handleFileExtract);

	// Ensure all unexpected /api errors return structured JSON rather than HTML 500 pages
	app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
		const status =
			typeof (err as { status?: unknown })?.status === 'number' &&
			(err as { status: number }).status >= 400 &&
			(err as { status: number }).status < 600
				? (err as { status: number }).status
				: 500;
		const message =
			err instanceof Error && err.message
				? err.message
				: 'Unexpected server error while processing API request.';
		if (!res.headersSent) {
			res.status(status).json({ ok: false, error: message });
		}
	});

	// ============================================================
	// FRONTEND SERVING (VitePress Middleware in Dev / Dist in Prod)
	// ============================================================

	const distDir = path.resolve(process.cwd(), 'docs', '.vitepress', 'dist');
	if (IS_PROD && fs.existsSync(distDir)) {
		app.use(express.static(distDir, { extensions: ['html'] }));
		app.use((req, res) => {
			const candidates = resolveConfinedStaticPath(distDir, req.path);
			for (const candidate of candidates) {
				if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
					res.sendFile(candidate);
					return;
				}
			}
			res.status(404).send('Not Found');
		});
	} else {
		const { createServer } = await import('vitepress');
		const viteServer = await createServer('docs', {
			middlewareMode: true,
			hmr: false,
			allowedHosts: true,
		} as Record<string, unknown>);
		app.use(viteServer.middlewares);
	}

	app.listen(PORT, '0.0.0.0', () => {
		console.log(`Silicon Panel server listening on http://0.0.0.0:${PORT} (${IS_PROD ? 'production' : 'development'})`);
	});
}

startServer().catch((err) => {
	console.error('Failed to start Silicon Panel server:', err);
	process.exit(1);
});
