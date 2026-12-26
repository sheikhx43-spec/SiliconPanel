<!--
  docs/.vitepress/theme/components/SiliconDashboard.vue
  SiliconPanel
  Created by MD MAINUL HASAN on 17/12/2026.
  Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.
  Website: https://siliconempire.co.uk/
  Privacy Policy: https://siliconempire.co.uk/privacy%20policy/
  Support: https://siliconempire.co.uk/support/
  License: GPLv3
-->
<template>
	<div class="sp-shell" :class="theme === 'dark' ? 'sp-theme-dark' : 'sp-theme-light'" :data-theme="theme">
		<!-- Top Window Bar -->
		<header class="sp-topbar">
			<div class="sp-topbar-left">
				<button
					v-if="authChecked && isAuthenticated"
					type="button"
					class="sp-mobile-menu-btn"
					@click="mobileNavOpen = !mobileNavOpen"
					:aria-expanded="mobileNavOpen"
					aria-label="Toggle navigation menu"
				>
					<i class="fa-solid fa-bars" aria-hidden="true"></i>
				</button>
				<div class="sp-address-pill" title="Active Silicon Panel Node">
					<i class="fa-solid fa-lock" aria-hidden="true"></i>
					<span>{{ displayPanelUrl }}</span>
				</div>
			</div>

			<div class="sp-topbar-right">
				<div
					class="sp-live-badge"
					:class="nodeStatusBadge.className"
					:aria-label="`Node status: ${nodeStatusBadge.label}`"
					:title="nodeStatusBadge.title"
					data-testid="node-status-badge"
				>
					<span class="sp-live-dot" aria-hidden="true"></span>
					<span>{{ nodeStatusBadge.label }}</span>
				</div>
				<button
					type="button"
					class="sp-theme-toggle"
					data-testid="theme-toggle"
					@click="toggleTheme"
					:aria-label="theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'"
				>
					<i :class="theme === 'dark' ? 'fa-solid fa-sun' : 'fa-solid fa-moon'" aria-hidden="true"></i>
					<span>{{ theme === 'dark' ? 'Light' : 'Dark' }}</span>
				</button>
			</div>
		</header>

		<!-- INLINE AUTH / FIRST-RUN ADMIN SETUP GATE -->
		<main v-if="!authChecked || !isAuthenticated" class="sp-login-stage">
			<section class="sp-login-card" aria-labelledby="sp-gate-heading" data-testid="auth-gate-card">
				<div class="sp-login-brand">
					<div class="sp-login-logo-wrap">
						<img
							:src="SILICON_LOGO_URL"
							alt="Silicon Panel logo"
							class="sp-login-logo"
							width="64"
							height="64"
						/>
					</div>
					<h1 id="sp-gate-heading" class="sp-login-title">Silicon Panel</h1>
					<p class="sp-login-subtitle">
						{{ !authChecked ? 'Connecting to Silicon Panel backend...' : setupRequired ? 'First-Run Root Admin Setup' : 'Sign in to Control Center' }}
					</p>
				</div>

				<div v-if="authError" class="sp-error-banner sp-login-alert" role="alert">
					<i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i>
					<span>{{ authError }}</span>
				</div>

				<form v-if="authChecked && setupRequired" class="sp-login-form" @submit.prevent="submitFirstRunSetup">
					<div class="sp-field">
						<label for="gate-setup-user">Root Admin Username</label>
						<div class="sp-input-group">
							<i class="fa-solid fa-user-shield sp-input-icon" aria-hidden="true"></i>
							<input id="gate-setup-user" value="admin" type="text" class="sp-input sp-input-with-icon sp-mono" readonly />
						</div>
					</div>
					<div class="sp-field">
						<label for="gate-setup-pass">Create Admin Password (min 8 chars)</label>
						<div class="sp-input-group">
							<i class="fa-solid fa-key sp-input-icon" aria-hidden="true"></i>
							<input
								id="gate-setup-pass"
								v-model="authForm.password"
								:type="authShowPassword ? 'text' : 'password'"
								class="sp-input sp-input-with-icon sp-input-with-action"
								placeholder="Choose a strong admin password"
								autocomplete="new-password"
								required
							/>
							<button
								type="button"
								class="sp-input-action-btn"
								:aria-label="authShowPassword ? 'Hide password' : 'Show password'"
								@click="authShowPassword = !authShowPassword"
							>
								<i :class="authShowPassword ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye'" aria-hidden="true"></i>
							</button>
						</div>
					</div>
					<div class="sp-field">
						<label for="gate-setup-confirm">Confirm Admin Password</label>
						<div class="sp-input-group">
							<i class="fa-solid fa-check-double sp-input-icon" aria-hidden="true"></i>
							<input
								id="gate-setup-confirm"
								v-model="authForm.confirm"
								:type="authShowPassword ? 'text' : 'password'"
								class="sp-input sp-input-with-icon"
								placeholder="Re-enter admin password"
								autocomplete="new-password"
								required
							/>
						</div>
					</div>
					<button type="submit" class="sp-btn sp-btn-primary sp-login-submit" :disabled="authBusy">
						<i class="fa-solid fa-shield-halved" aria-hidden="true"></i>
						<span>{{ authBusy ? 'Initializing...' : 'Claim Root Admin & Open Panel' }}</span>
					</button>
				</form>

				<form v-else-if="authChecked" class="sp-login-form" @submit.prevent="submitInlineLogin">
					<div class="sp-field">
						<label for="gate-user">Username</label>
						<div class="sp-input-group">
							<i class="fa-solid fa-user sp-input-icon" aria-hidden="true"></i>
							<input
								id="gate-user"
								v-model="authForm.username"
								type="text"
								class="sp-input sp-input-with-icon"
								placeholder="admin"
								autocomplete="username"
								required
							/>
						</div>
					</div>
					<div class="sp-field">
						<label for="gate-pass">Password</label>
						<div class="sp-input-group">
							<i class="fa-solid fa-key sp-input-icon" aria-hidden="true"></i>
							<input
								id="gate-pass"
								v-model="authForm.password"
								:type="authShowPassword ? 'text' : 'password'"
								class="sp-input sp-input-with-icon sp-input-with-action"
								placeholder="Enter your password"
								autocomplete="current-password"
								required
							/>
							<button
								type="button"
								class="sp-input-action-btn"
								:aria-label="authShowPassword ? 'Hide password' : 'Show password'"
								@click="authShowPassword = !authShowPassword"
							>
								<i :class="authShowPassword ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye'" aria-hidden="true"></i>
							</button>
						</div>
					</div>
					<div v-if="authRequires2fa" class="sp-field">
						<label for="gate-totp">Two-Factor Code (6-digit TOTP or Recovery Code)</label>
						<div class="sp-input-group">
							<i class="fa-solid fa-shield-halved sp-input-icon" aria-hidden="true"></i>
							<input
								id="gate-totp"
								v-model="authForm.totpCode"
								type="text"
								inputmode="numeric"
								class="sp-input sp-input-with-icon sp-mono"
								data-testid="gate-totp-input"
								placeholder="123456 or XXXX-XXXX"
								autocomplete="one-time-code"
								required
							/>
						</div>
					</div>
					<button type="submit" class="sp-btn sp-btn-primary sp-login-submit" :disabled="authBusy">
						<i class="fa-solid fa-arrow-right-to-bracket" aria-hidden="true"></i>
						<span>{{ authBusy ? 'Signing in...' : authRequires2fa ? 'Verify 2FA & Sign In' : 'Sign in to Silicon Panel' }}</span>
					</button>
				</form>

				<div class="sp-login-card-footer">
					<a href="/docs/introduction/getting-started" class="sp-link-btn">Documentation</a>
					<a href="/install" class="sp-link-btn">Install Builder</a>
				</div>
			</section>

			<footer class="sp-login-attribution" data-testid="panel-legal-footer">
				<span>
					<strong>Silicon Panel</strong> · Powered by
					<a href="https://siliconempire.co.uk/" target="_blank" rel="noopener noreferrer">Silicon Empire</a>
					·
					<a href="https://siliconempire.co.uk/privacy%20policy/" target="_blank" rel="noopener noreferrer">Privacy Policy</a>
					·
					<a href="https://siliconempire.co.uk/support/" target="_blank" rel="noopener noreferrer">Support</a>
					· Zero Data Collection (No Telemetry)
				</span>
			</footer>
		</main>

		<!-- AUTHENTICATED LIVE WORKSPACE -->
		<div v-else class="sp-workspace">
			<div
				v-if="mobileNavOpen"
				class="sp-sidebar-backdrop"
				@click="mobileNavOpen = false"
				aria-hidden="true"
			></div>

			<aside class="sp-sidebar" :class="{ 'is-open': mobileNavOpen }" aria-label="Silicon Panel Navigation">
				<div>
					<div class="sp-brand-block">
						<img
							:src="SILICON_LOGO_URL"
							alt="Silicon Panel logo"
							class="sp-brand-logo"
							width="26"
							height="26"
						/>
						<span class="sp-brand-name">Silicon Panel</span>
					</div>

					<nav class="sp-nav-list">
						<button
							v-for="item in visibleNavItems"
							:key="item.id"
							type="button"
							class="sp-nav-item"
							:class="{ 'is-active': activeView === item.id }"
							:data-testid="`nav-${item.id}`"
							@click="selectView(item.id)"
						>
							<i :class="item.icon" aria-hidden="true"></i>
							<span>{{ item.label }}</span>
						</button>
					</nav>
				</div>

				<div class="sp-sidebar-footer">
					<a href="/docs/introduction/getting-started" class="sp-nav-item">
						<i class="fa-solid fa-book" aria-hidden="true"></i>
						<span>Documentation</span>
					</a>
					<a href="/install" class="sp-nav-item">
						<i class="fa-solid fa-terminal" aria-hidden="true"></i>
						<span>Install Builder</span>
					</a>
					<button type="button" class="sp-nav-item" @click="handleSignOut">
						<i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i>
						<span>Sign Out</span>
					</button>
					<div class="sp-sidebar-credit" data-testid="sidebar-legal-footer">
						<strong>
							<a href="https://siliconempire.co.uk/" target="_blank" rel="noopener noreferrer" style="color: inherit; text-decoration: none;">Powered by Silicon Empire</a>
						</strong>
						<span>
							<a href="https://siliconempire.co.uk/privacy%20policy/" target="_blank" rel="noopener noreferrer" style="color: inherit;">Privacy</a>
							·
							<a href="https://siliconempire.co.uk/support/" target="_blank" rel="noopener noreferrer" style="color: inherit;">Support</a>
							· Zero Telemetry
						</span>
					</div>
				</div>
			</aside>

			<main class="sp-main">
				<DashboardOverview
					v-if="activeView === 'dashboard'"
					:state="state"
					:kpis="kpis"
					:session-user="sessionUser"
					:is-admin="isAdmin"
					@navigate="selectView"
					@open-modal="openModal"
					@open-home-files="openHomeFiles"
				/>
				<PanelSubViews
					v-else
					:active-view="activeView"
					:state="state"
					:real-files="realFiles"
					:current-dir="currentDir"
					:user-home-dir="userHomeDir"
					:is-admin="isAdmin"
					:server-settings-error="serverSettingsError"
					:network-error="networkError"
					:ban-error="banError"
					:mail-error="mailError"
					:security-error="securityError"
					:server-initial-tab="serverInitialTab"
					:last-created-access-key="lastCreatedAccessKey"
					:two-factor-status="twoFactorStatus"
					:two-factor-setup="twoFactorSetup"
					:twoFactorRecoveryCodes="twoFactorRecoveryCodes"
					:twoFactorError="twoFactorError"
					:file-upload-state="fileUploadState"
					:extracting-file-path="extractingFilePath"
					@navigate="selectView"
					@open-modal="openModal"
					@change-dir="handleChangeDir"
					@edit-file="handleOpenEditFile"
					@chmod-file="handleChmodFile"
					@archive-dir="handleArchiveDir"
					@upload-files="handleUploadFiles"
					@extract-file="handleExtractArchive"
					@clear-file-error="fileUploadState.error = ''"
					@delete-file="handleDeleteFile"
					@change-db-password="handleChangeDbPassword"
					@delete-database="handleDeleteDatabase"
					@edit-domain="handleOpenEditDomain"
					@toggle-domain-ssl="handleToggleDomainSsl"
					@toggle-domain-status="handleToggleDomainStatus"
					@delete-domain="handleDeleteDomain"
					@add-mail-domain="handleAddMailDomain"
					@update-mail-domain="handleUpdateMailDomain"
					@toggle-mail-domain-status="handleToggleMailDomainStatus"
					@delete-mail-domain="handleDeleteMailDomain"
					@bulk-mail-domains="handleBulkMailDomains"
					@add-mail-account="handleAddMailFromView"
					@update-mail-account="handleUpdateMailAccount"
					@toggle-mail-status="handleToggleMailStatus"
					@delete-mail="handleDeleteMail"
					@bulk-mail-accounts="handleBulkMailAccounts"
					@mark-mail-read="handleMarkMailRead"
					@webmail-login="handleWebmailLogin"
					@restart-service="handleRestartService"
					@toggle-service="handleToggleService"
					@bulk-services="handleBulkServices"
					@save-service-config="handleSaveServiceConfig"
					@toggle-firewall="handleToggleFirewall"
					@delete-firewall="handleDeleteFirewall"
					@add-ban="handleAddBan"
					@remove-ban="handleRemoveBan"
					@add-ssh-key="handleAddSshKey"
					@delete-ssh-key="handleDeleteSshKey"
					@add-access-key="handleAddAccessKey"
					@delete-access-key="handleDeleteAccessKey"
					@flush-mail-queue="handleFlushMailQueue"
					@update-server-settings="handleUpdateServerSettings"
					@server-maintenance="handleServerMaintenance"
					@reboot-server="handleRebootServer"
					@add-ip="handleAddIp"
					@delete-ip="handleDeleteIp"
					@add-package="handleAddPackage"
					@delete-package="handleDeletePackage"
					@apply-updates="handleApplyUpdates"
					@refresh-telemetry="refreshLiveTelemetry"
					@begin-2fa-setup="handleBegin2faSetup"
					@enable-2fa="handleEnable2fa"
					@disable-2fa="handleDisable2fa"
					@clear-2fa-recovery="twoFactorRecoveryCodes = []"
				/>

				<footer class="sp-footer" data-testid="workspace-legal-footer">
					<span>
						<strong>SILICON PANEL</strong> · Powered by
						<a href="https://siliconempire.co.uk/" target="_blank" rel="noopener noreferrer">Silicon Empire</a>
						· Zero Data Collection (No Telemetry) · GPLv3
					</span>
					<span style="display: inline-flex; gap: 14px; flex-wrap: wrap;">
						<a href="https://siliconempire.co.uk/privacy%20policy/" target="_blank" rel="noopener noreferrer">Privacy Policy</a>
						<a href="https://siliconempire.co.uk/support/" target="_blank" rel="noopener noreferrer">Support</a>
						<a href="/install">Install CLI</a>
						<a href="/docs/introduction/getting-started">Docs</a>
					</span>
				</footer>
			</main>
		</div>

		<PanelActionModal
			:modal-type="modalType"
			:state="state"
			:editing-file="editingFile"
			:editing-domain="editingDomain"
			:error-msg="modalError"
			:session-user="sessionUser"
			@close="closeModal"
			@sign-out="handleSignOut"
			@open-telemetry="handleOpenTelemetryFromModal"
			@submit-domain="handleAddDomain"
			@submit-edit-domain="handleEditDomain"
			@submit-web-template="handleWebTemplate"
			@submit-database="handleAddDatabase"
			@submit-mail="handleAddMail"
			@submit-file="handleAddFile"
			@submit-edit-file="handleEditFile"
			@submit-firewall="handleAddFirewall"
			@submit-app-installer="handleAppInstaller"
			@submit-ftp="handleAddFtp"
			@delete-ftp="handleDeleteFtp"
			@create-backup="handleCreateBackup"
			@restore-backup="handleRestoreBackup"
			@delete-backup="handleDeleteBackup"
			@submit-subdomain="handleAddSubdomain"
			@submit-dns="handleAddDns"
			@delete-dns="handleDeleteDns"
			@submit-redirect="handleAddRedirect"
			@delete-redirect="handleDeleteRedirect"
			@ack-alert="handleAckAlert"
			@submit-user="handleAddUser"
			@toggle-user="handleToggleUser"
			@delete-user="handleDeleteUser"
			@submit-cron="handleAddCron"
			@toggle-cron="handleToggleCron"
			@delete-cron="handleDeleteCron"
		/>

		<div v-if="toastMessage" class="sp-toast" role="status" aria-live="polite">
			{{ toastMessage }}
		</div>
	</div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue';
import '../styles/dashboard.css';
import {
	apiAckAlert,
	apiAddAccessKey,
	apiAddBan,
	apiAddCron,
	apiAddDatabase,
	apiAddDns,
	apiAddDomain,
	apiAddFirewallRule,
	apiAddFtp,
	apiAddIp,
	apiAddMailAccount,
	apiAddMailDomain,
	apiAddPackage,
	apiAddRedirect,
	apiAddSshKey,
	apiAddSubdomain,
	apiAddUser,
	apiApplyUpdates,
	apiArchiveDir,
	apiBulkMailAccounts,
	apiBulkMailDomains,
	apiBulkServices,
	apiChangeDatabasePassword,
	apiChmodFile,
	apiCreateBackup,
	apiCreateFileEntry,
	apiDeleteAccessKey,
	apiDeleteBackup,
	apiDeleteCron,
	apiDeleteDatabase,
	apiDeleteDns,
	apiDeleteDomain,
	apiDeleteFileEntry,
	apiDeleteFirewallRule,
	apiDeleteFtp,
	apiDeleteIp,
	apiDeleteMailAccount,
	apiDeleteMailDomain,
	apiDeletePackage,
	apiDeleteRedirect,
	apiDeleteSshKey,
	apiDeleteUser,
	apiDisable2fa,
	apiEnable2fa,
	apiExtractArchive,
	apiFlushMailQueue,
	apiGet2faStatus,
	apiGetAuthStatus,
	apiGetPanelState,
	apiGetTelemetry,
	apiInstallQuickApp,
	apiListFiles,
	apiLogin,
	apiLogout,
	apiMarkMailRead,
	apiReadFile,
	apiRebootServer,
	apiRemoveBan,
	apiRestartService,
	apiRestoreBackup,
	apiRunMaintenance,
	apiSaveFile,
	apiSaveServiceConfig,
	apiSetup2fa,
	apiSetupAdmin,
	apiToggleCron,
	apiToggleDomainSsl,
	apiToggleDomainStatus,
	apiToggleFirewallRule,
	apiToggleMailAccountStatus,
	apiToggleMailDomainStatus,
	apiToggleService,
	apiToggleUser,
	apiUpdateDomain,
	apiUpdateMailAccount,
	apiUpdateMailDomain,
	apiUpdateServerSettings,
	apiUploadFiles,
	setPanelToken,
} from '../lib/panelApi.js';
import {
	computeKpis,
	createInitialPanelState,
	HOME_DIRECTORY,
	resolveTheme,
	SILICON_LOGO_URL,
	THEME_STORAGE_KEY,
} from '../lib/panelState.js';
import DashboardOverview from './dashboard/DashboardOverview.vue';
import PanelActionModal from './dashboard/PanelActionModal.vue';
import PanelSubViews from './dashboard/PanelSubViews.vue';

const navItems = [
	{ id: 'dashboard', label: 'Dashboard', icon: 'fa-solid fa-chart-line' },
	{ id: 'files', label: 'File Manager', icon: 'fa-solid fa-folder' },
	{ id: 'databases', label: 'Databases', icon: 'fa-solid fa-database' },
	{ id: 'domains', label: 'Domains', icon: 'fa-solid fa-globe' },
	{ id: 'mail', label: 'Mail Accounts', icon: 'fa-solid fa-envelope' },
	{ id: 'server', label: 'Server Management', icon: 'fa-solid fa-server' },
	{ id: 'telemetry', label: 'Telemetry', icon: 'fa-solid fa-gauge-high' },
	{ id: 'security', label: 'Security', icon: 'fa-solid fa-shield-halved' },
];

const theme = ref('dark');
const authChecked = ref(false);
const isAuthenticated = ref(false);
const setupRequired = ref(false);
const authBusy = ref(false);
const authError = ref('');
const authShowPassword = ref(false);
const authRequires2fa = ref(false);
const authForm = reactive({ username: 'admin', password: '', confirm: '', totpCode: '' });

const sessionUser = ref('Root Admin');
const sessionUsername = ref('admin');
const sessionRole = ref('Administrator');
const activeView = ref('dashboard');
const serverInitialTab = ref('services');
const mobileNavOpen = ref(false);
const state = ref(createInitialPanelState());
const currentDir = ref(HOME_DIRECTORY);
const realFiles = ref([]);
const modalType = ref(null);
const modalError = ref('');
const serverSettingsError = ref('');
const networkError = ref('');
const banError = ref('');
const mailError = ref('');
const securityError = ref('');
const twoFactorStatus = ref({ enabled: false, recoveryCodesRemaining: 0 });
const twoFactorSetup = ref(null);
const twoFactorRecoveryCodes = ref([]);
const twoFactorError = ref('');
const editingFile = ref(null);
const editingDomain = ref(null);
const lastCreatedAccessKey = ref(null);
const toastMessage = ref('');
const fileUploadState = ref({
	active: false,
	percent: 0,
	label: '',
	loadedBytes: 0,
	totalBytes: 0,
	error: '',
});
const extractingFilePath = ref('');
let toastTimer = null;
let telemetryTimer = null;

const isAdmin = computed(() => sessionRole.value === 'Administrator');
const userHomeDir = computed(() => `/home/${sessionUsername.value || 'admin'}`);
const visibleNavItems = computed(() =>
	navItems.filter((item) => isAdmin.value || (item.id !== 'server' && item.id !== 'telemetry')),
);
const kpis = computed(() => computeKpis(state.value));

const displayPanelUrl = computed(() => {
	if (state.value.panelUrl) return state.value.panelUrl;
	if (typeof window !== 'undefined' && window.location?.origin) return window.location.origin;
	return `https://${state.value.host || 'localhost'}:8443`;
});

const nodeStatusBadge = computed(() => {
	const mode = state.value.hostCliMode || 'preview';
	if (mode === 'live' && state.value.hostCliAvailable) {
		return {
			label: 'LIVE NODE',
			className: '',
			title: `Host CLI bridge verified (${state.value.hostBinDir || '/usr/local/siliconpanel/bin'})`,
		};
	}
	if (mode === 'disconnected') {
		return {
			label: 'DISCONNECTED',
			className: 'sp-badge-disconnected',
			title: `Host CLI enabled, but binaries were not found in ${state.value.hostBinDir || '/usr/local/siliconpanel/bin'}`,
		};
	}
	return {
		label: 'PREVIEW MODE',
		className: 'sp-badge-preview',
		title: 'Host CLI provisioning is disabled; running with local SQLite state',
	};
});

async function loadTwoFactorStatus() {
	const res = await apiGet2faStatus();
	if (res.ok) {
		twoFactorStatus.value = {
			enabled: Boolean(res.enabled),
			recoveryCodesRemaining: Number(res.recoveryCodesRemaining || 0),
		};
	}
}

async function hydrateAuthenticatedPanel() {
	const res = await apiGetPanelState();
	if (res.ok && res.state) {
		state.value = res.state;
		if (res.state.currentUser) {
			sessionUsername.value = res.state.currentUser.username || sessionUsername.value;
			sessionRole.value = res.state.currentUser.role || sessionRole.value;
			twoFactorStatus.value = {
				enabled: Boolean(res.state.currentUser.twoFactorEnabled),
				recoveryCodesRemaining: Number(res.state.currentUser.recoveryCodesRemaining || 0),
			};
		}
	}
	if (!isAdmin.value && (activeView.value === 'server' || activeView.value === 'telemetry')) {
		activeView.value = 'dashboard';
	}
	currentDir.value = userHomeDir.value;
	await loadDirectory(userHomeDir.value);
	await loadTwoFactorStatus();
	if (telemetryTimer) clearInterval(telemetryTimer);
	if (isAdmin.value) {
		telemetryTimer = setInterval(refreshLiveTelemetry, 30000);
	}
}

async function loadDirectory(dir) {
	const res = await apiListFiles(dir || userHomeDir.value);
	if (res.ok) {
		currentDir.value = res.dir;
		realFiles.value = res.entries || [];
	}
}

async function refreshLiveTelemetry() {
	if (!isAuthenticated.value || !isAdmin.value) return;
	const res = await apiGetTelemetry();
	if (res.ok && res.telemetry) {
		const t = res.telemetry;
		state.value = {
			...state.value,
			os: t.osLabel,
			kernel: t.kernel,
			cpuModel: t.cpuModel,
			cpuCores: t.cpuCores,
			cpuUsagePct: t.cpuUsagePct,
			loadAverage: t.loadAverage,
			uptime: t.uptime,
			memoryUsedGb: t.memoryUsedGb,
			memoryTotalGb: t.memoryTotalGb,
			diskUsedGb: t.diskUsedGb,
			diskTotalGb: t.diskTotalGb,
			diskPercent: t.diskPercent,
			liveNetworkInterfaces: t.networkInterfaces,
			hostCliAvailable: t.hostCliAvailable,
			hostCliMode: t.hostCliMode,
			hostBinDir: t.hostBinDir,
			telemetrySampledAt: t.sampledAt,
		};
	}
}

onMounted(async () => {
	try {
		const saved = localStorage.getItem(THEME_STORAGE_KEY);
		theme.value = resolveTheme(saved);
	} catch {
		theme.value = 'dark';
	}
	syncDocumentTheme(theme.value);

	if (typeof window !== 'undefined') {
		const requestedView = new URLSearchParams(window.location.search).get('view');
		if (requestedView && navItems.some((item) => item.id === requestedView)) {
			activeView.value = requestedView;
		}
	}

	const status = await apiGetAuthStatus();
	authChecked.value = true;
	if (status.ok) {
		state.value = {
			...state.value,
			...(status.hostname ? { host: status.hostname } : {}),
			...(status.panelVersion ? { panelVersion: status.panelVersion } : {}),
			hostCliMode: status.hostCliMode || 'preview',
			hostCliAvailable: Boolean(status.hostCliAvailable),
		};
		setupRequired.value = Boolean(status.setupRequired);
		if (status.authenticated && status.user) {
			isAuthenticated.value = true;
			sessionUser.value = status.user.displayName || status.user.username;
			sessionUsername.value = status.user.username || 'admin';
			sessionRole.value = status.user.role || 'Administrator';
			await hydrateAuthenticatedPanel();
		}
	}
});

onUnmounted(() => {
	if (telemetryTimer) clearInterval(telemetryTimer);
});

async function submitFirstRunSetup() {
	authError.value = '';
	if (authForm.password.length < 8) {
		authError.value = 'Choose an admin password with at least 8 characters.';
		return;
	}
	if (authForm.password !== authForm.confirm) {
		authError.value = 'Passwords do not match.';
		return;
	}
	authBusy.value = true;
	const res = await apiSetupAdmin(authForm.password);
	authBusy.value = false;
	if (!res.ok) {
		authError.value = res.error || 'Setup failed.';
		return;
	}
	if (res.token) setPanelToken(res.token);
	isAuthenticated.value = true;
	setupRequired.value = false;
	sessionUser.value = res.user?.displayName || 'Root Admin';
	sessionUsername.value = res.user?.username || 'admin';
	sessionRole.value = res.user?.role || 'Administrator';
	authForm.password = '';
	authForm.confirm = '';
	authForm.totpCode = '';
	authRequires2fa.value = false;
	await hydrateAuthenticatedPanel();
	showToast('Root Admin secured — Welcome to Silicon Panel');
}

async function submitInlineLogin() {
	authError.value = '';
	authBusy.value = true;
	const res = await apiLogin(authForm.username.trim(), authForm.password, authForm.totpCode.trim());
	authBusy.value = false;
	if (!res.ok) {
		if (res.requires2fa) {
			authRequires2fa.value = true;
		}
		authError.value = res.error || 'Invalid credentials.';
		return;
	}
	if (res.token) setPanelToken(res.token);
	isAuthenticated.value = true;
	sessionUser.value = res.user?.displayName || res.user?.username || 'Root Admin';
	sessionUsername.value = res.user?.username || authForm.username.trim();
	sessionRole.value = res.user?.role || 'User';
	authForm.password = '';
	authForm.totpCode = '';
	authRequires2fa.value = false;
	activeView.value = 'dashboard';
	await hydrateAuthenticatedPanel();
	showToast(`Signed in as ${sessionUser.value}`);
}

async function handleSignOut() {
	await apiLogout();
	setPanelToken('');
	isAuthenticated.value = false;
	authRequires2fa.value = false;
	authForm.totpCode = '';
	authError.value = '';
	twoFactorSetup.value = null;
	twoFactorRecoveryCodes.value = [];
	twoFactorError.value = '';
	sessionUsername.value = 'admin';
	sessionRole.value = 'Administrator';
	activeView.value = 'dashboard';
	closeModal();
	if (telemetryTimer) clearInterval(telemetryTimer);
	showToast('Signed out');
}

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
	showToast(`Switched to ${next} theme`);
}

function selectView(viewId) {
	if (!isAdmin.value && (viewId === 'server' || viewId === 'server-configure' || viewId === 'telemetry')) {
		showToast('Administrator privileges required.');
		return;
	}
	if (viewId === 'server-configure') {
		serverInitialTab.value = 'configure';
		activeView.value = 'server';
	} else {
		if (viewId === 'server') serverInitialTab.value = 'services';
		if (viewId === 'files') loadDirectory(currentDir.value || userHomeDir.value);
		if (viewId === 'telemetry') refreshLiveTelemetry();
		if (viewId === 'security') loadTwoFactorStatus();
		activeView.value = viewId;
	}
	serverSettingsError.value = '';
	networkError.value = '';
	banError.value = '';
	mailError.value = '';
	securityError.value = '';
	twoFactorError.value = '';
	mobileNavOpen.value = false;
}

function openHomeFiles() {
	activeView.value = 'files';
	mobileNavOpen.value = false;
	loadDirectory(userHomeDir.value);
}

function handleChangeDir(dir) {
	loadDirectory(dir);
}

function handleOpenTelemetryFromModal() {
	closeModal();
	selectView('telemetry');
}

function openModal(type) {
	modalError.value = '';
	editingFile.value = null;
	editingDomain.value = null;
	modalType.value = type;
}

function closeModal() {
	modalType.value = null;
	modalError.value = '';
	editingFile.value = null;
	editingDomain.value = null;
}

function showToast(msg) {
	toastMessage.value = msg;
	if (toastTimer) clearTimeout(toastTimer);
	toastTimer = setTimeout(() => {
		toastMessage.value = '';
	}, 2800);
}

function applyResponseState(res, successMsg, errorRef = null) {
	if (!res.ok) {
		if (res.status === 401) {
			isAuthenticated.value = false;
			authError.value = 'Session expired. Please sign in again.';
			return false;
		}
		if (errorRef) errorRef.value = res.error || 'Operation failed.';
		else showToast(res.error || 'Operation failed.');
		return false;
	}
	if (errorRef) errorRef.value = '';
	if (res.state) state.value = res.state;
	if (successMsg) showToast(successMsg);
	return true;
}

// --- Domains ---
async function handleAddDomain(payload) {
	const res = await apiAddDomain(payload);
	if (applyResponseState(res, `Domain ${payload.domain} created`, modalError)) closeModal();
}
function handleOpenEditDomain(dom) {
	modalError.value = '';
	editingDomain.value = dom;
	modalType.value = 'edit-domain';
}
async function handleEditDomain({ id, phpVersion, webTemplate, ssl }) {
	const res = await apiUpdateDomain(id, { phpVersion, webTemplate, ssl });
	if (applyResponseState(res, 'Domain settings updated', modalError)) closeModal();
}
async function handleWebTemplate({ domainId, phpVersion, webTemplate }) {
	const res = await apiUpdateDomain(domainId, { phpVersion, webTemplate });
	if (applyResponseState(res, `Web template (${webTemplate}) applied`, modalError)) closeModal();
}
async function handleToggleDomainStatus(id) {
	applyResponseState(await apiToggleDomainStatus(id), 'Domain status updated');
}
async function handleToggleDomainSsl(id) {
	applyResponseState(await apiToggleDomainSsl(id), 'SSL certificate setting updated');
}
async function handleDeleteDomain(id) {
	applyResponseState(await apiDeleteDomain(id), 'Domain removed');
}

// --- Databases ---
async function handleAddDatabase(payload) {
	const res = await apiAddDatabase(payload);
	if (applyResponseState(res, `Database ${payload.name} created`, modalError)) closeModal();
}
async function handleChangeDbPassword({ id, password }) {
	const res = await apiChangeDatabasePassword(id, password);
	applyResponseState(res, 'Database password rotated');
}
async function handleDeleteDatabase(id) {
	applyResponseState(await apiDeleteDatabase(id), 'Database deleted');
}

// --- Mail Domains & Accounts ---
async function handleAddMail(payload) {
	const res = await apiAddMailAccount(payload);
	if (applyResponseState(res, `Mailbox ${payload.localPart}@${payload.domain} created`, modalError)) closeModal();
}
async function handleAddMailFromView(payload) {
	const res = await apiAddMailAccount(payload);
	const msg = res.credentialsDispatchedTo
		? `Mailbox ${res.email} created & notice sent to ${res.credentialsDispatchedTo}`
		: `Mailbox ${payload.localPart}@${payload.domain} created`;
	applyResponseState(res, msg, mailError);
}
async function handleUpdateMailAccount({ id, payload }) {
	applyResponseState(await apiUpdateMailAccount(id, payload), 'Mail account updated', mailError);
}
async function handleToggleMailStatus(id) {
	applyResponseState(await apiToggleMailAccountStatus(id), 'Mailbox status updated');
}
async function handleBulkMailAccounts({ ids, action }) {
	applyResponseState(await apiBulkMailAccounts({ ids, action }), `Applied ${action} to ${ids.length} mailbox(es)`);
}
async function handleMarkMailRead(id) {
	applyResponseState(await apiMarkMailRead(id), 'All messages marked as read');
}
function handleWebmailLogin(target) {
	showToast(`Opening Roundcube Webmail for ${target}`);
}
async function handleAddMailDomain(payload) {
	applyResponseState(await apiAddMailDomain(payload), `Mail domain ${payload.domain} added`, mailError);
}
async function handleUpdateMailDomain({ id, payload }) {
	applyResponseState(await apiUpdateMailDomain(id, payload), 'Mail domain updated', mailError);
}
async function handleToggleMailDomainStatus(id) {
	applyResponseState(await apiToggleMailDomainStatus(id), 'Mail domain status updated');
}
async function handleDeleteMailDomain(id) {
	applyResponseState(await apiDeleteMailDomain(id), 'Mail domain removed');
}
async function handleBulkMailDomains({ ids, action }) {
	applyResponseState(await apiBulkMailDomains({ ids, action }), `Applied ${action} to ${ids.length} mail domain(s)`);
}
async function handleDeleteMail(id) {
	applyResponseState(await apiDeleteMailAccount(id), 'Mailbox deleted');
}
async function handleFlushMailQueue() {
	applyResponseState(await apiFlushMailQueue(), 'Mail queue flushed');
}

// --- Real File Manager ---
async function handleAddFile(payload) {
	const res = await apiCreateFileEntry({ dir: currentDir.value, ...payload });
	if (!res.ok) {
		modalError.value = res.error || 'Could not create entry.';
		return;
	}
	if (res.listing) realFiles.value = res.listing.entries || [];
	else await loadDirectory(currentDir.value);
	closeModal();
	showToast(`${payload.type === 'dir' ? 'Directory' : 'File'} ${payload.name} created on disk`);
}
async function handleOpenEditFile(file) {
	const res = await apiReadFile(file.path);
	if (!res.ok) {
		showToast(res.error || 'Could not read file.');
		return;
	}
	modalError.value = '';
	editingFile.value = { ...file, content: res.content };
	modalType.value = 'edit-file';
}
async function handleEditFile({ path: filePath, content }) {
	const res = await apiSaveFile(filePath, content);
	if (!res.ok) {
		modalError.value = res.error || 'Could not save file.';
		return;
	}
	await loadDirectory(currentDir.value);
	closeModal();
	showToast('File saved to disk');
}
async function handleChmodFile({ path: filePath, mode }) {
	const res = await apiChmodFile(filePath, mode);
	if (!res.ok) {
		showToast(res.error || 'Invalid chmod mode.');
		return;
	}
	await loadDirectory(currentDir.value);
	showToast(`Permissions updated to ${res.permissions}`);
}
async function handleArchiveDir(name) {
	const res = await apiArchiveDir(currentDir.value, name);
	if (!res.ok) {
		showToast(res.error || 'Archive failed.');
		return;
	}
	if (res.listing) realFiles.value = res.listing.entries || [];
	else await loadDirectory(currentDir.value);
	showToast(`Archive created: ${res.filename} (${res.size})`);
}
async function handleUploadFiles(files) {
	const list = Array.from(files || []);
	if (!list.length) return;
	const label = list.length === 1 ? list[0].name : `${list.length} files`;
	fileUploadState.value = {
		active: true,
		percent: 0,
		label,
		loadedBytes: 0,
		totalBytes: list.reduce((sum, f) => sum + (f.size || 0), 0),
		error: '',
	};
	const res = await apiUploadFiles(currentDir.value, list, ({ loaded, total, percent }) => {
		fileUploadState.value = {
			...fileUploadState.value,
			percent,
			loadedBytes: loaded,
			totalBytes: total || fileUploadState.value.totalBytes,
		};
	});
	if (!res.ok) {
		fileUploadState.value = {
			active: false,
			percent: 0,
			label: '',
			loadedBytes: 0,
			totalBytes: 0,
			error: res.error || 'File upload failed.',
		};
		showToast(res.error || 'File upload failed.');
		return;
	}
	fileUploadState.value = {
		active: false,
		percent: 100,
		label: '',
		loadedBytes: 0,
		totalBytes: 0,
		error: '',
	};
	if (res.listing) realFiles.value = res.listing.entries || [];
	else await loadDirectory(currentDir.value);
	const count = Array.isArray(res.uploaded) ? res.uploaded.length : list.length;
	showToast(`Uploaded ${count} file${count === 1 ? '' : 's'} to ${currentDir.value}`);
}
async function handleExtractArchive({ path: filePath, targetDir }) {
	fileUploadState.value = { ...fileUploadState.value, error: '' };
	extractingFilePath.value = filePath;
	const res = await apiExtractArchive(filePath, targetDir || '', currentDir.value);
	extractingFilePath.value = '';
	if (!res.ok) {
		fileUploadState.value = { ...fileUploadState.value, error: res.error || 'Extraction failed.' };
		showToast(res.error || 'Extraction failed.');
		return;
	}
	if (res.listing) realFiles.value = res.listing.entries || [];
	else await loadDirectory(currentDir.value);
	showToast(`Extracted ${res.archiveName} (${res.extractedCount} entries) into ${res.destination}`);
}
async function handleDeleteFile(filePath) {
	const res = await apiDeleteFileEntry(filePath);
	if (!res.ok) {
		showToast(res.error || 'Delete failed.');
		return;
	}
	await loadDirectory(currentDir.value);
	showToast(`Deleted ${res.deleted}`);
}

// --- FTP Accounts ---
async function handleAddFtp(payload) {
	applyResponseState(await apiAddFtp(payload), `FTP account ${payload.username} created`, modalError);
}
async function handleDeleteFtp(id) {
	applyResponseState(await apiDeleteFtp(id), 'FTP account deleted');
}

// --- Real Backups ---
async function handleCreateBackup() {
	const res = await apiCreateBackup('Manual Full Snapshot');
	applyResponseState(res, res.backup ? `Backup created: ${res.backup.filename} (${res.backup.size})` : 'Backup created');
}
async function handleRestoreBackup(id) {
	const res = await apiRestoreBackup(id);
	if (applyResponseState(res, res.filename ? `Restored backup ${res.filename}` : 'Backup restored')) {
		await loadDirectory(currentDir.value);
	}
}
async function handleDeleteBackup(id) {
	applyResponseState(await apiDeleteBackup(id), 'Backup archive removed from disk');
}

// --- Subdomains, Quick Apps, DNS, Redirects ---
async function handleAddSubdomain(payload) {
	const res = await apiAddSubdomain(payload.domainId, payload.prefix);
	if (applyResponseState(res, `Subdomain ${res.fqdn || payload.prefix} created`, modalError)) closeModal();
}
async function handleAppInstaller({ appName, domain }) {
	const res = await apiInstallQuickApp({ appName, domain });
	if (applyResponseState(res, `${appName} deployed on ${domain}`, modalError)) closeModal();
}
async function handleAddDns(payload) {
	applyResponseState(await apiAddDns(payload), `DNS ${payload.type} record added`, modalError);
}
async function handleDeleteDns(id) {
	applyResponseState(await apiDeleteDns(id), 'DNS record deleted');
}
async function handleAddRedirect(payload) {
	applyResponseState(await apiAddRedirect(payload), 'Redirect rule added', modalError);
}
async function handleDeleteRedirect(id) {
	applyResponseState(await apiDeleteRedirect(id), 'Redirect rule deleted');
}

// --- Firewall, Fail2Ban, SSH Keys, Access Keys ---
async function handleAddFirewall(payload) {
	const res = await apiAddFirewallRule(payload);
	if (applyResponseState(res, `Firewall rule added for port ${payload.port}`, modalError)) closeModal();
}
async function handleToggleFirewall(id) {
	applyResponseState(await apiToggleFirewallRule(id), 'Firewall rule updated');
}
async function handleDeleteFirewall(id) {
	applyResponseState(await apiDeleteFirewallRule(id), 'Firewall rule deleted');
}
async function handleAddBan(payload) {
	applyResponseState(await apiAddBan(payload), `IP ${payload.ip} banned`, banError);
}
async function handleRemoveBan(id) {
	applyResponseState(await apiRemoveBan(id), 'IP unbanned from Fail2Ban jail');
}
async function handleAddSshKey(payload) {
	applyResponseState(await apiAddSshKey(payload), 'SSH public key authorized', securityError);
}
async function handleDeleteSshKey(id) {
	applyResponseState(await apiDeleteSshKey(id), 'SSH key revoked');
}
async function handleAddAccessKey(payload) {
	const res = await apiAddAccessKey(payload);
	if (applyResponseState(res, `API access key ${res.accessKey} created`, networkError)) {
		lastCreatedAccessKey.value = { accessKey: res.accessKey, secretKey: res.secretKey };
	}
}
async function handleDeleteAccessKey(id) {
	applyResponseState(await apiDeleteAccessKey(id), 'API access key revoked');
}

// --- Services, Server Settings, IPs, Packages, Updates, Users, Cron, Alerts ---
async function handleRestartService(id) {
	applyResponseState(await apiRestartService(id), 'Service restarted');
}
async function handleToggleService(id) {
	applyResponseState(await apiToggleService(id), 'Service state updated');
}
async function handleBulkServices(payload) {
	applyResponseState(await apiBulkServices(payload), `Applied ${payload.action} to ${payload.ids.length} service(s)`);
}
async function handleSaveServiceConfig({ id, config }) {
	applyResponseState(await apiSaveServiceConfig(id, config), 'Service configuration saved & reloaded');
}
async function handleUpdateServerSettings(payload) {
	applyResponseState(await apiUpdateServerSettings(payload), 'Server configuration saved', serverSettingsError);
}
async function handleServerMaintenance(action) {
	applyResponseState(await apiRunMaintenance(action), `Server maintenance (${action}) completed`);
}
async function handleRebootServer() {
	applyResponseState(await apiRebootServer(), 'Server restart initiated');
}
async function handleAddIp(payload) {
	applyResponseState(await apiAddIp(payload), `IP ${payload.ip} added`, networkError);
}
async function handleDeleteIp(id) {
	applyResponseState(await apiDeleteIp(id), 'System IP removed');
}
async function handleAddPackage(payload) {
	applyResponseState(await apiAddPackage(payload), `Package ${payload.name} created`, networkError);
}
async function handleDeletePackage(id) {
	applyResponseState(await apiDeletePackage(id), 'Hosting package removed');
}
async function handleApplyUpdates(target) {
	const pkgId = target && typeof target === 'object' ? target.pkgId : target;
	const pkg = target && typeof target === 'object' ? target.pkg : null;
	applyResponseState(
		await apiApplyUpdates(pkgId, pkg),
		pkg ? `Package ${pkg} updated` : pkgId ? 'Package updated' : 'All system updates applied',
	);
}
async function handleAckAlert(id) {
	applyResponseState(await apiAckAlert(id), 'Alert acknowledged');
}
async function handleAddUser(payload) {
	applyResponseState(await apiAddUser(payload), `User ${payload.username} created`, modalError);
}
async function handleToggleUser(id) {
	applyResponseState(await apiToggleUser(id), 'User status updated');
}
async function handleDeleteUser(id) {
	applyResponseState(await apiDeleteUser(id), 'User removed');
}
async function handleAddCron(payload) {
	applyResponseState(await apiAddCron(payload), `Cron job scheduled (${payload.schedule})`, modalError);
}
async function handleToggleCron(id) {
	applyResponseState(await apiToggleCron(id), 'Cron job updated');
}
async function handleDeleteCron(id) {
	applyResponseState(await apiDeleteCron(id), 'Cron job deleted');
}

// --- Two-Factor Authentication (TOTP 2FA) ---
async function handleBegin2faSetup() {
	twoFactorError.value = '';
	const res = await apiSetup2fa();
	if (!res.ok) {
		twoFactorError.value = res.error || 'Could not start 2FA setup.';
		return;
	}
	twoFactorSetup.value = { secret: res.secret, otpauthUri: res.otpauthUri };
}

async function handleEnable2fa(code) {
	twoFactorError.value = '';
	const res = await apiEnable2fa(code);
	if (!res.ok) {
		twoFactorError.value = res.error || 'Invalid verification code.';
		return;
	}
	twoFactorSetup.value = null;
	twoFactorRecoveryCodes.value = res.recoveryCodes || [];
	twoFactorStatus.value = {
		enabled: true,
		recoveryCodesRemaining: (res.recoveryCodes || []).length,
	};
	showToast('Two-Factor Authentication enabled');
}

async function handleDisable2fa(code) {
	twoFactorError.value = '';
	const res = await apiDisable2fa(code);
	if (!res.ok) {
		twoFactorError.value = res.error || 'Could not disable 2FA.';
		return;
	}
	twoFactorStatus.value = { enabled: false, recoveryCodesRemaining: 0 };
	twoFactorSetup.value = null;
	twoFactorRecoveryCodes.value = [];
	showToast('Two-Factor Authentication disabled');
}
</script>
