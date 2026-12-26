<!--
  docs/.vitepress/theme/components/SiliconLogin.vue
  SiliconPanel
  Created by MD MAINUL HASAN on 17/12/2026.
  Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.
  Website: https://siliconempire.co.uk/
  Privacy Policy: https://siliconempire.co.uk/privacy%20policy/
  Support: https://siliconempire.co.uk/support/
  License: GPLv3
-->
<template>
	<div class="sp-shell sp-login-shell" :class="theme === 'dark' ? 'sp-theme-dark' : 'sp-theme-light'" :data-theme="theme">
		<header class="sp-topbar">
			<div class="sp-topbar-left">
				<div class="sp-address-pill" title="Silicon Panel Secure Login Endpoint">
					<i class="fa-solid fa-lock" aria-hidden="true"></i>
					<span>{{ loginEndpointUrl }}</span>
				</div>
			</div>

			<div class="sp-topbar-right">
				<div
					class="sp-live-badge"
					:class="nodeStatusBadge.className"
					:aria-label="`Node status: ${nodeStatusBadge.label}`"
					data-testid="login-node-status-badge"
				>
					<span class="sp-live-dot" aria-hidden="true"></span>
					<span>{{ nodeStatusBadge.label }}</span>
				</div>
				<button
					type="button"
					class="sp-theme-toggle"
					data-testid="login-theme-toggle"
					@click="toggleTheme"
					:aria-label="theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'"
				>
					<i :class="theme === 'dark' ? 'fa-solid fa-sun' : 'fa-solid fa-moon'" aria-hidden="true"></i>
					<span>{{ theme === 'dark' ? 'Light' : 'Dark' }}</span>
				</button>
			</div>
		</header>

		<main class="sp-login-stage">
			<section class="sp-login-card" aria-labelledby="sp-login-heading">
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
					<h1 id="sp-login-heading" class="sp-login-title">Silicon Panel</h1>
					<p class="sp-login-subtitle">
						{{ setupRequired ? 'First-Run Root Admin Setup' : 'Sign in to Silicon Panel Control Center' }}
					</p>
				</div>

				<div v-if="errorMessage" class="sp-error-banner sp-login-alert" role="alert">
					<i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i>
					<span>{{ errorMessage }}</span>
				</div>

				<div v-if="loadingStatus" class="sp-login-subtitle" style="text-align: center; padding: 16px 0;">
					Checking server authentication state...
				</div>

				<!-- FIRST-RUN ADMIN PASSWORD CLAIM -->
				<form v-else-if="setupRequired" class="sp-login-form" novalidate @submit.prevent="handleSetup">
					<div class="sp-field">
						<label for="sp-setup-user">Root Admin Username</label>
						<div class="sp-input-group">
							<i class="fa-solid fa-user-shield sp-input-icon" aria-hidden="true"></i>
							<input id="sp-setup-user" value="admin" type="text" class="sp-input sp-input-with-icon sp-mono" readonly />
						</div>
					</div>
					<div class="sp-field">
						<label for="sp-setup-pass">Create Admin Password (min 8 characters)</label>
						<div class="sp-input-group">
							<i class="fa-solid fa-key sp-input-icon" aria-hidden="true"></i>
							<input
								id="sp-setup-pass"
								v-model="password"
								:type="showPassword ? 'text' : 'password'"
								class="sp-input sp-input-with-icon sp-input-with-action"
								placeholder="Enter a strong root password"
								autocomplete="new-password"
								required
							/>
							<button
								type="button"
								class="sp-input-action-btn"
								@click="showPassword = !showPassword"
								:aria-label="showPassword ? 'Hide password' : 'Show password'"
							>
								<i :class="showPassword ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye'" aria-hidden="true"></i>
							</button>
						</div>
					</div>
					<div class="sp-field">
						<label for="sp-setup-confirm">Confirm Admin Password</label>
						<div class="sp-input-group">
							<i class="fa-solid fa-check-double sp-input-icon" aria-hidden="true"></i>
							<input
								id="sp-setup-confirm"
								v-model="confirmPassword"
								:type="showPassword ? 'text' : 'password'"
								class="sp-input sp-input-with-icon"
								placeholder="Re-enter root password"
								autocomplete="new-password"
								required
							/>
						</div>
					</div>
					<button type="submit" class="sp-btn sp-btn-primary sp-login-submit" :disabled="submitting">
						<i class="fa-solid fa-shield-halved" aria-hidden="true"></i>
						<span>{{ submitting ? 'Securing Node...' : 'Claim Root Admin & Enter Panel' }}</span>
					</button>
				</form>

				<!-- STANDARD SERVER-VERIFIED SIGN IN -->
				<form v-else class="sp-login-form" novalidate @submit.prevent="handleLogin">
					<div class="sp-field">
						<label for="sp-login-username">Username</label>
						<div class="sp-input-group">
							<i class="fa-solid fa-user sp-input-icon" aria-hidden="true"></i>
							<input
								id="sp-login-username"
								v-model="username"
								type="text"
								class="sp-input sp-input-with-icon"
								placeholder="admin"
								autocomplete="username"
								required
							/>
						</div>
					</div>

					<div class="sp-field">
						<label for="sp-login-password">Password</label>
						<div class="sp-input-group">
							<i class="fa-solid fa-key sp-input-icon" aria-hidden="true"></i>
							<input
								id="sp-login-password"
								v-model="password"
								:type="showPassword ? 'text' : 'password'"
								class="sp-input sp-input-with-icon sp-input-with-action"
								placeholder="Enter your password"
								autocomplete="current-password"
								required
							/>
							<button
								type="button"
								class="sp-input-action-btn"
								@click="showPassword = !showPassword"
								:aria-label="showPassword ? 'Hide password' : 'Show password'"
							>
								<i :class="showPassword ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye'" aria-hidden="true"></i>
							</button>
						</div>
					</div>

					<div v-if="requires2fa" class="sp-field">
						<label for="sp-login-totp">Two-Factor Code (6-digit TOTP or Recovery Code)</label>
						<div class="sp-input-group">
							<i class="fa-solid fa-shield-halved sp-input-icon" aria-hidden="true"></i>
							<input
								id="sp-login-totp"
								v-model="totpCode"
								type="text"
								inputmode="numeric"
								class="sp-input sp-input-with-icon sp-mono"
								data-testid="login-totp-input"
								placeholder="123456 or XXXX-XXXX"
								autocomplete="one-time-code"
								required
							/>
						</div>
					</div>

					<button type="submit" class="sp-btn sp-btn-primary sp-login-submit" :disabled="submitting">
						<i class="fa-solid fa-arrow-right-to-bracket" aria-hidden="true"></i>
						<span>{{ submitting ? 'Authenticating...' : requires2fa ? 'Verify 2FA & Sign In' : 'Sign in to Silicon Panel' }}</span>
					</button>
				</form>

				<div class="sp-login-help">
					<button
						type="button"
						class="sp-link-btn"
						:aria-expanded="showRecoveryHelp"
						@click="showRecoveryHelp = !showRecoveryHelp"
					>
						<i class="fa-solid fa-terminal" aria-hidden="true"></i>
						<span>Need CLI password reset?</span>
					</button>
					<div v-if="showRecoveryHelp" class="sp-login-recovery-box">
						<p>Reset a panel account password on your Linux host or configure <code>SILICON_ADMIN_PASSWORD</code> in server environment variables:</p>
						<code>sp-change-user-password admin 'NewSecurePassword'</code>
					</div>
				</div>

				<div class="sp-login-card-footer">
					<a href="/" class="sp-link-btn">
						<i class="fa-solid fa-chart-line" aria-hidden="true"></i>
						<span>Control Center</span>
					</a>
					<a href="/docs/introduction/getting-started" class="sp-link-btn">
						<span>Documentation</span>
					</a>
				</div>
			</section>

			<footer class="sp-login-attribution" data-testid="login-legal-footer">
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
	</div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import '../styles/dashboard.css';
import { apiGetAuthStatus, apiLogin, apiSetupAdmin, setPanelToken } from '../lib/panelApi.js';
import { resolveTheme, SILICON_LOGO_URL, THEME_STORAGE_KEY } from '../lib/panelState.js';

const theme = ref('dark');
const loadingStatus = ref(true);
const setupRequired = ref(false);
const hostCliMode = ref('preview');
const hostCliAvailable = ref(false);
const loginEndpointUrl = ref('/login/');
const username = ref('admin');
const password = ref('');
const confirmPassword = ref('');
const totpCode = ref('');
const requires2fa = ref(false);
const showPassword = ref(false);
const showRecoveryHelp = ref(false);
const errorMessage = ref('');
const submitting = ref(false);

const nodeStatusBadge = computed(() => {
	if (hostCliMode.value === 'live' && hostCliAvailable.value) {
		return { label: 'LIVE NODE', className: '' };
	}
	if (hostCliMode.value === 'disconnected') {
		return { label: 'DISCONNECTED', className: 'sp-badge-disconnected' };
	}
	return { label: 'PREVIEW MODE', className: 'sp-badge-preview' };
});

onMounted(async () => {
	if (typeof window !== 'undefined' && window.location?.origin) {
		loginEndpointUrl.value = `${window.location.origin}/login/`;
	}
	try {
		const saved = localStorage.getItem(THEME_STORAGE_KEY);
		theme.value = resolveTheme(saved);
	} catch {
		theme.value = 'dark';
	}
	syncDocumentTheme(theme.value);

	const res = await apiGetAuthStatus();
	loadingStatus.value = false;
	if (res.ok) {
		hostCliMode.value = res.hostCliMode || 'preview';
		hostCliAvailable.value = Boolean(res.hostCliAvailable);
		if (res.authenticated && typeof window !== 'undefined') {
			window.location.assign('/');
			return;
		}
		setupRequired.value = Boolean(res.setupRequired);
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
		// ignore storage restriction
	}
}

async function handleSetup() {
	errorMessage.value = '';
	if (password.value.length < 8) {
		errorMessage.value = 'Password must be at least 8 characters.';
		return;
	}
	if (password.value !== confirmPassword.value) {
		errorMessage.value = 'Passwords do not match.';
		return;
	}
	submitting.value = true;
	const res = await apiSetupAdmin(password.value);
	submitting.value = false;
	if (!res.ok) {
		errorMessage.value = res.error || 'Could not complete first-run setup.';
		return;
	}
	if (res.token) setPanelToken(res.token);
	if (typeof window !== 'undefined') {
		window.location.assign('/');
	}
}

async function handleLogin() {
	errorMessage.value = '';
	if (!username.value.trim() || !password.value) {
		errorMessage.value = 'Enter both username and password.';
		return;
	}
	submitting.value = true;
	const res = await apiLogin(username.value.trim(), password.value, totpCode.value.trim());
	submitting.value = false;
	if (!res.ok) {
		if (res.requires2fa) {
			requires2fa.value = true;
		}
		errorMessage.value = res.error || 'Invalid credentials.';
		return;
	}
	if (res.token) setPanelToken(res.token);
	if (typeof window !== 'undefined') {
		window.location.assign('/');
	}
}
</script>
