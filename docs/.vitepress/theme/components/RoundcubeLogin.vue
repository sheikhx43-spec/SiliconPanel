<!--
  docs/.vitepress/theme/components/RoundcubeLogin.vue
  SiliconPanel
  Created by MD MAINUL HASAN on 17/12/2026.
  Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.
  Website: https://siliconempire.co.uk/
  Privacy Policy: https://siliconempire.co.uk/privacy%20policy/
  Support: https://siliconempire.co.uk/support/
  License: GPLv3
-->
<template>
	<div
		class="sp-shell sp-login-shell"
		:class="theme === 'dark' ? 'sp-theme-dark' : 'sp-theme-light'"
		:data-theme="theme"
	>
		<header class="sp-topbar">
			<div class="sp-topbar-left">
				<a href="/?view=mail" class="sp-btn sp-btn-ghost sp-btn-sm rc-back-link">
					<i class="fa-solid fa-arrow-left" aria-hidden="true"></i>
					<span>Mail Accounts</span>
				</a>
				<div class="sp-address-pill" title="Roundcube Webmail Endpoint">
					<i class="fa-solid fa-lock" aria-hidden="true"></i>
					<span>{{ activeDomain ? `https://webmail.${activeDomain}/?_task=${signedInAccount ? 'mail' : 'login'}` : '/webmail' }}</span>
				</div>
			</div>

			<div class="sp-topbar-right">
				<button
					type="button"
					class="sp-theme-toggle"
					data-testid="webmail-theme-toggle"
					@click="toggleTheme"
					:aria-label="theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'"
				>
					<i :class="theme === 'dark' ? 'fa-solid fa-sun' : 'fa-solid fa-moon'" aria-hidden="true"></i>
					<span>{{ theme === 'dark' ? 'Light' : 'Dark' }}</span>
				</button>
			</div>
		</header>

		<!-- ROUNDCUBE LOGIN STAGE -->
		<main v-if="!signedInAccount" class="sp-login-stage">
			<section class="sp-login-card rc-login-card" aria-labelledby="rc-login-heading" data-testid="roundcube-login-card">
				<div class="sp-login-brand">
					<div class="rc-logo-mark" aria-hidden="true">
						<svg viewBox="0 0 64 64" width="52" height="52" fill="none" xmlns="http://www.w3.org/2000/svg">
							<circle cx="32" cy="32" r="28" fill="#0ea5e9" fill-opacity="0.14" stroke="#37beff" stroke-width="2" />
							<polygon points="32,12 50,22 32,32 14,22" fill="#37beff" />
							<polygon points="14,22 32,32 32,52 14,42" fill="#0284c7" />
							<polygon points="50,22 50,42 32,52 32,32" fill="#0369a1" />
						</svg>
					</div>
					<h1 id="rc-login-heading" class="sp-login-title">Roundcube Webmail</h1>
					<p class="sp-login-subtitle sp-mono">
						{{ webmailDisabled ? 'Webmail service is not installed on this server' : activeDomain ? `mail.${activeDomain} · IMAP TLS 993` : 'IMAP TLS 993' }}
					</p>
				</div>

				<div v-if="webmailDisabled" class="sp-error-banner sp-login-alert" role="status" data-testid="webmail-disabled-banner">
					<i class="fa-solid fa-circle-info" aria-hidden="true"></i>
					<span>Roundcube Webmail is disabled or not installed on this host.</span>
				</div>

				<div v-if="errorMessage" class="sp-error-banner sp-login-alert" role="alert">
					<i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i>
					<span>{{ errorMessage }}</span>
				</div>

				<form class="sp-login-form" novalidate @submit.prevent="handleRoundcubeLogin(false)">
					<div class="sp-field">
						<label for="rc-username">Username</label>
						<div class="sp-input-group">
							<i class="fa-solid fa-envelope sp-input-icon" aria-hidden="true"></i>
							<input
								id="rc-username"
								v-model="email"
								type="email"
								class="sp-input sp-input-with-icon sp-mono"
								placeholder="user@example.com"
								autocomplete="username"
								:disabled="webmailDisabled"
								required
							/>
						</div>
					</div>

					<div class="sp-field">
						<label for="rc-password">Password</label>
						<div class="sp-input-group">
							<i class="fa-solid fa-key sp-input-icon" aria-hidden="true"></i>
							<input
								id="rc-password"
								v-model="password"
								:type="showPassword ? 'text' : 'password'"
								class="sp-input sp-input-with-icon sp-input-with-action"
								placeholder="Enter mailbox password"
								autocomplete="current-password"
								required
							/>
							<button
								type="button"
								class="sp-input-action-btn"
								:aria-label="showPassword ? 'Hide password' : 'Show password'"
								@click="showPassword = !showPassword"
							>
								<i :class="showPassword ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye'" aria-hidden="true"></i>
							</button>
						</div>
					</div>

					<div class="sp-field">
						<label for="rc-language">Interface Language</label>
						<div class="rc-select-wrap">
							<select id="rc-language" v-model="language" class="sp-input rc-select">
								<option value="en_US">English (US)</option>
								<option value="en_GB">English (UK)</option>
								<option value="de_DE">Deutsch</option>
								<option value="fr_FR">Français</option>
							</select>
							<i class="fa-solid fa-chevron-down rc-select-caret" aria-hidden="true"></i>
						</div>
					</div>

					<button type="submit" class="sp-btn rc-login-btn sp-login-submit" :disabled="submitting || webmailDisabled">
						<i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i>
						<span>{{ submitting ? 'Signing in...' : 'Login' }}</span>
					</button>

					<button
						v-if="canAdminSso && !webmailDisabled && email.includes('@')"
						type="button"
						class="sp-btn sp-btn-ghost sp-login-submit"
						:disabled="submitting || webmailDisabled"
						@click="handleRoundcubeLogin(true)"
					>
						<i class="fa-solid fa-shield-halved" aria-hidden="true"></i>
						<span>Open Mailbox via Root Admin SSO</span>
					</button>
				</form>

				<div class="rc-conn-summary">
					<div class="rc-conn-row">
						<span>Backend Transport</span>
						<span class="sp-mono" data-testid="webmail-transport-mode">{{ transportModeLabel }}</span>
					</div>
					<div class="rc-conn-row">
						<span>Incoming (IMAP)</span>
						<span class="sp-mono">{{ webmailMeta.imapHost || (activeDomain ? `mail.${activeDomain}` : 'Not configured') }}:{{ webmailMeta.imapPort || 993 }}</span>
					</div>
					<div class="rc-conn-row">
						<span>Outgoing (SMTP)</span>
						<span class="sp-mono">{{ webmailMeta.smtpHost || (activeDomain ? `mail.${activeDomain}` : 'Not configured') }}:{{ webmailMeta.smtpPort || 465 }}</span>
					</div>
				</div>

				<a
					v-if="webmailMeta.roundcubeUrl"
					:href="webmailMeta.roundcubeUrl"
					rel="noopener noreferrer"
					class="sp-btn sp-btn-ghost sp-login-submit"
					style="margin-top: 10px; text-decoration: none;"
					data-testid="open-live-roundcube"
				>
					<i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i>
					<span>Launch Native Roundcube</span>
				</a>

				<div class="sp-login-card-footer">
					<a href="/?view=mail" class="sp-link-btn">
						<i class="fa-solid fa-arrow-left" aria-hidden="true"></i>
						<span>Back to Mail Accounts</span>
					</a>
					<span class="sp-mono rc-version">Roundcube 1.6</span>
				</div>
			</section>

			<footer class="sp-login-attribution" data-testid="webmail-legal-footer">
				<span>
					<strong>Roundcube Webmail</strong> · Powered by
					<a href="https://siliconempire.co.uk/" target="_blank" rel="noopener noreferrer">Silicon Empire</a>
					·
					<a href="https://siliconempire.co.uk/privacy%20policy/" target="_blank" rel="noopener noreferrer">Privacy Policy</a>
					·
					<a href="https://siliconempire.co.uk/support/" target="_blank" rel="noopener noreferrer">Support</a>
					· Zero Data Collection (No Telemetry)
				</span>
			</footer>
		</main>

		<!-- POST-LOGIN ROUNDCUBE WEBMAIL INBOX (PERSISTED IN SQLITE) -->
		<main v-else class="rc-inbox-shell" data-testid="roundcube-inbox">
			<div class="rc-inbox-header sp-card">
				<div class="rc-inbox-brand">
					<svg viewBox="0 0 64 64" width="28" height="28" fill="none" aria-hidden="true">
						<polygon points="32,10 52,21 32,32 12,21" fill="#37beff" />
						<polygon points="12,21 32,32 32,54 12,43" fill="#0284c7" />
						<polygon points="52,21 52,43 32,54 32,32" fill="#0369a1" />
					</svg>
					<div>
						<div class="rc-inbox-title">Roundcube Webmail</div>
						<div class="sp-mono rc-inbox-addr">{{ signedInAccount.email }}</div>
					</div>
				</div>
				<div class="rc-inbox-actions">
					<button type="button" class="sp-btn sp-btn-ghost sp-btn-sm" @click="refreshMessages">
						<i class="fa-solid fa-arrows-rotate" aria-hidden="true"></i>
						<span>Refresh</span>
					</button>
					<button type="button" class="sp-btn sp-btn-ghost sp-btn-sm" @click="composeOpen = !composeOpen">
						<i class="fa-solid fa-pen-to-square" aria-hidden="true"></i>
						<span>Compose</span>
					</button>
					<button type="button" class="sp-btn sp-btn-ghost sp-btn-sm" @click="handleLogout">
						<i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i>
						<span>Logout</span>
					</button>
				</div>
			</div>

			<div v-if="statusNotice" class="sp-toast" role="status" aria-live="polite">
				{{ statusNotice }}
			</div>

			<div class="rc-mail-workspace">
				<aside class="sp-card rc-folder-rail" aria-label="Mail folders">
					<button
						v-for="folder in folders"
						:key="folder.id"
						type="button"
						class="rc-folder-btn"
						:class="{ 'is-active': activeFolder === folder.id }"
						@click="switchFolder(folder.id)"
					>
						<span class="rc-folder-left">
							<i :class="folder.icon" aria-hidden="true"></i>
							<span>{{ folder.label }}</span>
						</span>
						<span v-if="folder.id === 'inbox' && unreadCount > 0" class="rc-folder-unread sp-mono">
							{{ unreadCount }}
						</span>
						<span v-else-if="folderCounts[folder.id] > 0" class="sp-mono rc-pane-count">
							{{ folderCounts[folder.id] }}
						</span>
					</button>
				</aside>

				<section class="sp-card rc-msg-list-pane" aria-label="Message list">
					<div class="rc-pane-head">
						<span class="sp-section-kicker" style="margin: 0;">{{ activeFolderLabel }}</span>
						<span class="sp-mono rc-pane-count">{{ visibleMessages.length }}</span>
					</div>
					<div v-if="visibleMessages.length" class="rc-msg-list">
						<button
							v-for="msg in visibleMessages"
							:key="msg.id"
							type="button"
							class="rc-msg-row"
							:class="{ 'is-selected': selectedMessageId === msg.id, 'is-unread': msg.unread }"
							@click="selectMessage(msg)"
						>
							<div class="rc-msg-row-top">
								<span class="rc-msg-subject">{{ msg.subject }}</span>
								<span class="sp-mono rc-msg-time">{{ msg.time }}</span>
							</div>
							<div class="sp-mono rc-msg-from">
								{{ msg.folder === 'sent' ? `To: ${msg.to}` : msg.from }}
							</div>
							<div class="rc-msg-snippet">{{ msg.snippet }}</div>
						</button>
					</div>
					<div v-else class="rc-empty-pane">
						No messages in {{ activeFolderLabel }}.
					</div>
				</section>

				<section class="sp-card rc-reader-pane" aria-label="Message viewer">
					<form v-if="composeOpen" class="sp-form-grid" @submit.prevent="sendCompose">
						<h2 class="sp-modal-title">New Message</h2>
						<div v-if="composeError" class="sp-error-banner">{{ composeError }}</div>
						<div class="sp-field">
							<label for="rc-compose-to">To</label>
							<input id="rc-compose-to" v-model="composeForm.to" class="sp-input sp-mono" type="email" placeholder="recipient@example.com" required />
						</div>
						<div class="sp-field">
							<label for="rc-compose-sub">Subject</label>
							<input id="rc-compose-sub" v-model="composeForm.subject" class="sp-input" type="text" placeholder="Subject line" required />
						</div>
						<div class="sp-field">
							<label for="rc-compose-body">Message</label>
							<textarea id="rc-compose-body" v-model="composeForm.body" class="sp-textarea" placeholder="Write your message..." required></textarea>
						</div>
						<div style="display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap;">
							<button type="button" class="sp-btn sp-btn-ghost" @click="composeOpen = false">Discard</button>
							<button type="button" class="sp-btn sp-btn-ghost" @click="saveDraft">Save Draft</button>
							<button type="submit" class="sp-btn rc-login-btn">Send Message</button>
						</div>
					</form>

					<template v-else-if="selectedMessage">
						<div class="rc-reader-head">
							<div>
								<h2 class="rc-reader-subject">{{ selectedMessage.subject }}</h2>
								<div class="sp-mono rc-reader-meta">
									From: {{ selectedMessage.from }} · To: {{ selectedMessage.to }} · {{ selectedMessage.time }}
								</div>
							</div>
							<div style="display: inline-flex; gap: 6px; flex-wrap: wrap;">
								<button
									v-if="selectedMessage.folder === 'inbox'"
									type="button"
									class="sp-btn sp-btn-ghost sp-btn-sm"
									@click="moveMessageFolder(selectedMessage.id, 'junk')"
								>
									Mark Junk
								</button>
								<button
									type="button"
									class="sp-btn sp-btn-ghost sp-btn-sm"
									aria-label="Delete message"
									@click="deleteMessage(selectedMessage.id)"
								>
									<i class="fa-solid fa-trash" aria-hidden="true"></i>
									<span>{{ selectedMessage.folder === 'trash' ? 'Delete Permanently' : 'Trash' }}</span>
								</button>
							</div>
						</div>
						<div class="rc-reader-body">
							<p style="white-space: pre-wrap;">{{ selectedMessage.body || selectedMessage.snippet }}</p>
						</div>
					</template>

					<div v-else class="rc-empty-pane">
						Select a message to read or click Compose to send a new email.
					</div>
				</section>
			</div>
		</main>
	</div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import '../styles/dashboard.css';
import {
	apiWebmailDeleteMsg,
	apiWebmailLogin,
	apiWebmailLogout,
	apiWebmailMessages,
	apiWebmailSaveDraft,
	apiWebmailSend,
	apiWebmailSession,
	apiWebmailUpdateMsg,
	setWebmailToken,
} from '../lib/panelApi.js';
import { resolveTheme, THEME_STORAGE_KEY } from '../lib/panelState.js';

const theme = ref('dark');
const email = ref('');
const domainParam = ref('');
const password = ref('');
const language = ref('en_US');
const showPassword = ref(false);
const errorMessage = ref('');
const composeError = ref('');
const submitting = ref(false);
const canAdminSso = ref(false);
const signedInAccount = ref(null);
const webmailMeta = ref({
	mode: 'managed-sandbox',
	liveImapSmtp: false,
	roundcubeUrl: null,
	imapHost: '',
	imapPort: 993,
	smtpHost: '',
	smtpPort: 465,
});

const webmailDisabled = computed(() => webmailMeta.value.mode === 'disabled');

const transportModeLabel = computed(() => {
	if (webmailMeta.value.mode === 'disabled') return 'Not Installed / Disabled';
	if (webmailMeta.value.mode === 'roundcube-live') return 'Live Roundcube + IMAP/SMTP';
	if (webmailMeta.value.mode === 'imap-smtp-live') return 'Live IMAP/SMTP (Dovecot/Exim4)';
	return 'Preview Mode (Local SQLite)';
});

const activeFolder = ref('inbox');
const selectedMessageId = ref(null);
const composeOpen = ref(false);
const allMessages = ref([]);
const statusNotice = ref('');
let noticeTimer = null;
const composeForm = reactive({ to: '', subject: '', body: '' });

const folders = [
	{ id: 'inbox', label: 'Inbox', icon: 'fa-solid fa-inbox' },
	{ id: 'sent', label: 'Sent', icon: 'fa-solid fa-paper-plane' },
	{ id: 'drafts', label: 'Drafts', icon: 'fa-regular fa-file-lines' },
	{ id: 'junk', label: 'Junk', icon: 'fa-solid fa-ban' },
	{ id: 'trash', label: 'Trash', icon: 'fa-solid fa-trash' },
];

function notify(msg) {
	statusNotice.value = msg;
	if (noticeTimer) clearTimeout(noticeTimer);
	noticeTimer = setTimeout(() => {
		statusNotice.value = '';
	}, 2600);
}

const activeDomain = computed(() => {
	const trimmed = email.value.trim().toLowerCase();
	if (trimmed.includes('@')) {
		const dom = trimmed.split('@')[1];
		if (dom) return dom;
	}
	return domainParam.value || '';
});

const activeFolderLabel = computed(
	() => folders.find((f) => f.id === activeFolder.value)?.label || 'Inbox',
);

const folderCounts = computed(() => {
	const counts = { inbox: 0, sent: 0, drafts: 0, junk: 0, trash: 0 };
	for (const m of allMessages.value) {
		if (counts[m.folder] !== undefined) counts[m.folder] += 1;
	}
	return counts;
});

const visibleMessages = computed(() =>
	allMessages.value.filter((m) => m.folder === activeFolder.value),
);

const unreadCount = computed(
	() => allMessages.value.filter((m) => m.folder === 'inbox' && m.unread).length,
);

const selectedMessage = computed(
	() => visibleMessages.value.find((m) => m.id === selectedMessageId.value) || null,
);

onMounted(async () => {
	try {
		const saved = localStorage.getItem(THEME_STORAGE_KEY);
		theme.value = resolveTheme(saved);
	} catch {
		theme.value = 'dark';
	}
	syncDocumentTheme(theme.value);

	let qEmail = '';
	if (typeof window !== 'undefined') {
		const params = new URLSearchParams(window.location.search);
		qEmail = (params.get('email') || '').trim().toLowerCase();
		const qDomain = params.get('domain');
		if (qEmail) email.value = qEmail;
		if (qDomain) domainParam.value = qDomain;
	}

	const sess = await apiWebmailSession();
	if (sess.ok) {
		canAdminSso.value = Boolean(sess.canAdminSso);
		if (sess.webmail) webmailMeta.value = sess.webmail;
		if (sess.authenticated && sess.account && (!qEmail || sess.account.email === qEmail)) {
			signedInAccount.value = sess.account;
			allMessages.value = sess.messages || [];
			selectedMessageId.value = visibleMessages.value[0]?.id || null;
		}
	}
});

function syncDocumentTheme(mode) {
	if (typeof document !== 'undefined') {
		document.documentElement.classList.toggle('dark', mode === 'dark');
	}
}

function toggleTheme() {
	const next = theme.value === 'dark' ? 'light' : 'dark';
	theme.value = next;
	syncDocumentTheme(next);
	try {
		localStorage.setItem(THEME_STORAGE_KEY, next);
	} catch {
		// ignore
	}
}

async function handleRoundcubeLogin(sso = false) {
	errorMessage.value = '';
	if (webmailDisabled.value) {
		errorMessage.value = 'Roundcube Webmail is not installed on this server.';
		return;
	}
	if (!email.value.trim().includes('@')) {
		errorMessage.value = 'Enter a valid email address (e.g. user@example.com).';
		return;
	}
	if (!sso && !password.value) {
		errorMessage.value = 'Enter your mailbox password.';
		return;
	}
	submitting.value = true;
	const res = await apiWebmailLogin({
		email: email.value.trim().toLowerCase(),
		password: password.value,
		sso,
	});
	submitting.value = false;
	if (!res.ok) {
		errorMessage.value = res.error || 'Webmail authentication failed.';
		return;
	}
	if (res.token) setWebmailToken(res.token);
	if (res.webmail) webmailMeta.value = res.webmail;
	signedInAccount.value = res.account;
	allMessages.value = res.messages || [];
	activeFolder.value = 'inbox';
	selectedMessageId.value = visibleMessages.value[0]?.id || null;
}

async function refreshMessages() {
	const res = await apiWebmailMessages();
	if (res.ok) {
		allMessages.value = res.messages || [];
		notify('Mailbox synced');
	}
}

function switchFolder(folderId) {
	activeFolder.value = folderId;
	composeOpen.value = false;
	selectedMessageId.value = visibleMessages.value[0]?.id || null;
}

async function selectMessage(msg) {
	composeOpen.value = false;
	selectedMessageId.value = msg.id;
	if (msg.unread) {
		const res = await apiWebmailUpdateMsg(msg.id, { unread: false });
		if (res.ok) allMessages.value = res.messages || [];
	}
}

async function moveMessageFolder(id, folder) {
	const res = await apiWebmailUpdateMsg(id, { folder, unread: false });
	if (res.ok) {
		allMessages.value = res.messages || [];
		selectedMessageId.value = visibleMessages.value[0]?.id || null;
		notify(`Moved to ${folder}`);
	}
}

async function deleteMessage(id) {
	const res = await apiWebmailDeleteMsg(id);
	if (res.ok) {
		allMessages.value = res.messages || [];
		selectedMessageId.value = visibleMessages.value[0]?.id || null;
		notify('Message removed');
	}
}

async function saveDraft() {
	const res = await apiWebmailSaveDraft({ ...composeForm });
	if (res.ok) {
		allMessages.value = res.messages || [];
		composeOpen.value = false;
		activeFolder.value = 'drafts';
		selectedMessageId.value = visibleMessages.value[0]?.id || null;
		notify('Saved to Drafts');
	}
}

async function sendCompose() {
	composeError.value = '';
	const res = await apiWebmailSend({ ...composeForm });
	if (!res.ok) {
		composeError.value = res.error || 'Could not send message.';
		return;
	}
	allMessages.value = res.messages || [];
	composeForm.to = '';
	composeForm.subject = '';
	composeForm.body = '';
	composeOpen.value = false;
	activeFolder.value = 'sent';
	selectedMessageId.value = visibleMessages.value[0]?.id || null;
	notify(res.deliveredLocally ? 'Delivered directly to local mailbox' : 'Queued in Exim4 SMTP outbox');
}

async function handleLogout() {
	await apiWebmailLogout();
	setWebmailToken('');
	signedInAccount.value = null;
	password.value = '';
	composeOpen.value = false;
}
</script>

<style scoped>
.rc-back-link {
	text-decoration: none;
}

.rc-login-card {
	max-width: 430px;
}

.rc-logo-mark {
	width: 70px;
	height: 70px;
	border-radius: 16px;
	background-color: var(--sp-surface-inner);
	border: 1px solid var(--sp-border);
	display: flex;
	align-items: center;
	justify-content: center;
	margin-bottom: 14px;
}

.rc-select-wrap {
	position: relative;
	display: flex;
	align-items: center;
}

.rc-select {
	width: 100%;
	appearance: none;
	-webkit-appearance: none;
	padding-right: 32px;
	cursor: pointer;
}

.rc-select-caret {
	position: absolute;
	right: 12px;
	font-size: 11px;
	color: var(--sp-text-secondary);
	pointer-events: none;
}

.rc-login-btn {
	background-color: #0284c7;
	color: #ffffff;
	border-color: #0284c7;
}

.rc-login-btn:hover {
	background-color: #0369a1;
	border-color: #0369a1;
}

.rc-conn-summary {
	margin-top: 16px;
	padding: 10px 12px;
	border-radius: 8px;
	background-color: var(--sp-surface-inner);
	border: 1px solid var(--sp-border);
	display: flex;
	flex-direction: column;
	gap: 5px;
}

.rc-conn-row {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 10px;
	font-size: 12px;
	color: var(--sp-text-secondary);
}

.rc-version {
	font-size: 11.5px;
	color: var(--sp-text-muted);
}

.rc-inbox-shell {
	flex: 1;
	padding: 16px 22px 22px;
	display: flex;
	flex-direction: column;
	gap: 14px;
}

.rc-inbox-header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 14px;
	flex-wrap: wrap;
}

.rc-inbox-brand {
	display: flex;
	align-items: center;
	gap: 12px;
}

.rc-inbox-title {
	font-size: 15px;
	font-weight: 700;
	color: var(--sp-text);
}

.rc-inbox-addr {
	font-size: 12px;
	color: var(--sp-text-secondary);
}

.rc-inbox-actions {
	display: flex;
	align-items: center;
	gap: 8px;
}

.rc-mail-workspace {
	display: grid;
	grid-template-columns: 200px minmax(260px, 0.95fr) minmax(320px, 1.35fr);
	gap: 14px;
	flex: 1;
	min-height: 520px;
}

.rc-folder-rail {
	display: flex;
	flex-direction: column;
	gap: 4px;
	padding: 10px;
}

.rc-folder-btn {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
	width: 100%;
	padding: 8px 10px;
	border-radius: 7px;
	border: none;
	background: transparent;
	color: var(--sp-text-secondary);
	font-size: 13px;
	font-weight: 500;
	cursor: pointer;
	text-align: left;
}

.rc-folder-btn:hover {
	background-color: var(--sp-surface-hover);
	color: var(--sp-text);
}

.rc-folder-btn.is-active {
	background-color: var(--sp-nav-active-bg);
	color: var(--sp-nav-active-text);
	font-weight: 600;
}

.rc-folder-left {
	display: inline-flex;
	align-items: center;
	gap: 9px;
}

.rc-folder-unread {
	min-width: 20px;
	height: 20px;
	padding: 0 5px;
	border-radius: 999px;
	background-color: #dc2626;
	color: #ffffff;
	font-size: 11px;
	font-weight: 700;
	display: inline-flex;
	align-items: center;
	justify-content: center;
}

.rc-pane-head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding-bottom: 10px;
	margin-bottom: 10px;
	border-bottom: 1px solid var(--sp-border);
}

.rc-pane-count {
	font-size: 12px;
	color: var(--sp-text-muted);
}

.rc-msg-list {
	display: flex;
	flex-direction: column;
	gap: 6px;
}

.rc-msg-row {
	width: 100%;
	text-align: left;
	padding: 10px 12px;
	border-radius: 8px;
	border: 1px solid var(--sp-border);
	background-color: var(--sp-surface-inner);
	cursor: pointer;
	transition: background-color 0.15s ease, border-color 0.15s ease;
}

.rc-msg-row:hover {
	background-color: var(--sp-surface-hover);
}

.rc-msg-row.is-selected {
	border-color: #37beff;
	background-color: var(--sp-surface-hover);
}

.rc-msg-row.is-unread .rc-msg-subject {
	font-weight: 800;
}

.rc-msg-row-top {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
}

.rc-msg-subject {
	font-size: 13px;
	font-weight: 600;
	color: var(--sp-text);
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.rc-msg-time {
	font-size: 11px;
	color: var(--sp-text-muted);
	white-space: nowrap;
}

.rc-msg-from {
	margin-top: 2px;
	font-size: 11.5px;
	color: var(--sp-text-secondary);
}

.rc-msg-snippet {
	margin-top: 4px;
	font-size: 12px;
	color: var(--sp-text-muted);
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.rc-reader-head {
	display: flex;
	align-items: flex-start;
	justify-content: space-between;
	gap: 12px;
	padding-bottom: 14px;
	margin-bottom: 14px;
	border-bottom: 1px solid var(--sp-border);
}

.rc-reader-subject {
	margin: 0;
	font-size: 17px;
	font-weight: 700;
	color: var(--sp-text);
}

.rc-reader-meta {
	margin-top: 4px;
	font-size: 12px;
	color: var(--sp-text-secondary);
}

.rc-reader-body {
	font-size: 14px;
	line-height: 1.65;
	color: var(--sp-text-secondary);
}

.rc-reader-body p {
	margin: 0 0 12px;
}

.rc-empty-pane {
	padding: 28px 16px;
	text-align: center;
	font-size: 13px;
	color: var(--sp-text-muted);
}

@media (max-width: 960px) {
	.rc-mail-workspace {
		grid-template-columns: 1fr;
	}
}
</style>
