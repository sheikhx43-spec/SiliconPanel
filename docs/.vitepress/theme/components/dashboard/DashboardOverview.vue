<!--
  docs/.vitepress/theme/components/dashboard/DashboardOverview.vue
  SiliconPanel
  Created by MD MAINUL HASAN on 17/12/2026.
  Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.
  Website: https://siliconempire.co.uk/
  Privacy Policy: https://siliconempire.co.uk/privacy%20policy/
  Support: https://siliconempire.co.uk/support/
  License: GPLv3
-->
<template>
	<div class="sp-overview">
		<!-- System Command Center Banner -->
		<section class="sp-card sp-command-center" aria-label="System Command Center">
			<div>
				<h1 class="sp-command-title">System Command Center</h1>
				<p class="sp-command-host">Host: {{ state.host }} ({{ state.os }})</p>
			</div>
			<div class="sp-command-actions">
				<button
					v-if="isAdmin"
					type="button"
					class="sp-header-pill-btn"
					@click="$emit('open-modal', 'alerts')"
					:aria-label="`${kpis.unreadAlertsCount} Alerts`"
				>
					<i class="fa-solid fa-bell" aria-hidden="true"></i>
					<span class="sp-tabular">{{ kpis.unreadAlertsCount }} Alerts</span>
				</button>
				<span v-if="isAdmin" class="sp-v-divider" aria-hidden="true"></span>
				<button
					type="button"
					class="sp-header-pill-btn"
					@click="$emit('open-modal', 'admin')"
					aria-label="Account profile and security settings"
				>
					<i class="fa-solid fa-circle-user" aria-hidden="true"></i>
					<span>{{ sessionUser }}</span>
				</button>
			</div>
		</section>

		<!-- 4-Column KPI Grid (100% Live OS + SQLite State) -->
		<section class="sp-kpi-grid" aria-label="Node resource summary">
			<article class="sp-kpi-card" data-testid="kpi-domains">
				<div class="sp-kpi-top">
					<div>
						<div class="sp-kpi-label">ACTIVE DOMAINS</div>
						<div class="sp-kpi-value">{{ kpis.activeDomains }}</div>
					</div>
					<span class="sp-kpi-icon-box" aria-hidden="true">
						<i class="fa-solid fa-globe"></i>
					</span>
				</div>
				<div class="sp-kpi-bottom">
					<button type="button" class="sp-link-btn" @click="$emit('navigate', 'domains')">
						View Domains <span aria-hidden="true">&rarr;</span>
					</button>
				</div>
			</article>

			<article class="sp-kpi-card" data-testid="kpi-disk">
				<div class="sp-kpi-top">
					<div>
						<div class="sp-kpi-label">DISK USAGE</div>
						<div class="sp-kpi-value">
							{{ state.diskUsedGb ?? kpis.diskUsedGb }} <span class="sp-kpi-unit">/ {{ state.diskTotalGb ?? kpis.diskTotalGb }} GB</span>
						</div>
					</div>
					<span class="sp-kpi-icon-box" aria-hidden="true">
						<i class="fa-solid fa-hard-drive"></i>
					</span>
				</div>
				<div class="sp-kpi-bottom">
					<div class="sp-progress-track" role="progressbar" :aria-valuenow="state.diskPercent ?? kpis.diskPercent" aria-valuemin="0" aria-valuemax="100" aria-label="Disk usage percentage">
						<div class="sp-progress-fill" :style="{ width: `${state.diskPercent ?? kpis.diskPercent}%` }"></div>
					</div>
				</div>
			</article>

			<article class="sp-kpi-card" data-testid="kpi-databases">
				<div class="sp-kpi-top">
					<div>
						<div class="sp-kpi-label">MYSQL DATABASES</div>
						<div class="sp-kpi-value">{{ kpis.databasesCount }}</div>
					</div>
					<span class="sp-kpi-icon-box" aria-hidden="true">
						<i class="fa-solid fa-database"></i>
					</span>
				</div>
				<div class="sp-kpi-bottom">
					<button type="button" class="sp-link-btn" @click="$emit('navigate', 'databases')">
						Manage DBs <span aria-hidden="true">&rarr;</span>
					</button>
				</div>
			</article>

			<article class="sp-kpi-card" data-testid="kpi-memory">
				<div class="sp-kpi-top">
					<div>
						<div class="sp-kpi-label">MEMORY USAGE</div>
						<div class="sp-kpi-value">
							{{ memoryUsedLabel }} <span class="sp-kpi-unit">/ {{ memoryTotalLabel }} GB</span>
						</div>
					</div>
					<span class="sp-kpi-icon-box" aria-hidden="true">
						<i class="fa-solid fa-memory"></i>
					</span>
				</div>
				<div class="sp-kpi-bottom">
					<div class="sp-progress-track" role="progressbar" :aria-valuenow="memoryPercent" aria-valuemin="0" aria-valuemax="100" aria-label="Memory usage percentage">
						<div class="sp-progress-fill" :style="{ width: `${memoryPercent}%` }"></div>
					</div>
				</div>
			</article>
		</section>

		<!-- Middle 2-Column Grid -->
		<section class="sp-middle-grid" aria-label="Control panel tools and live system metrics">
			<div class="sp-col-stack">
				<div class="sp-card">
					<h2 class="sp-section-kicker">WEBSITE MANAGEMENT</h2>
					<div class="sp-tools-grid">
						<button type="button" class="sp-tool-tile" @click="$emit('open-modal', 'web-templates')">
							<i class="fa-solid fa-layer-group" aria-hidden="true"></i>
							<span>Web Templates</span>
						</button>
						<button type="button" class="sp-tool-tile" @click="$emit('open-modal', 'app-installer')">
							<i class="fa-solid fa-briefcase" aria-hidden="true"></i>
							<span>App Installer</span>
						</button>
						<button v-if="isAdmin" type="button" class="sp-tool-tile" @click="$emit('navigate', 'server-configure')">
							<i class="fa-solid fa-sliders" aria-hidden="true"></i>
							<span>Server Settings</span>
						</button>
						<button v-if="isAdmin" type="button" class="sp-tool-tile" @click="$emit('open-modal', 'users')">
							<i class="fa-solid fa-users" aria-hidden="true"></i>
							<span>Users</span>
						</button>
						<button type="button" class="sp-tool-tile" @click="$emit('navigate', 'databases')">
							<i class="fa-solid fa-database" aria-hidden="true"></i>
							<span>Databases</span>
						</button>
						<button type="button" class="sp-tool-tile" @click="$emit('open-modal', 'cron-jobs')">
							<i class="fa-solid fa-clock" aria-hidden="true"></i>
							<span>Cron Jobs</span>
						</button>
					</div>
				</div>

				<div class="sp-card">
					<h2 class="sp-section-kicker">DOMAIN &amp; MAIL TOOLS</h2>
					<div class="sp-tools-grid">
						<button
							type="button"
							class="sp-tool-tile"
							:title="mailStackNotInstalled ? 'Mail services (Exim4 / Dovecot) are not installed on this server' : 'Manage email domains and mailboxes'"
							@click="$emit('navigate', 'mail')"
						>
							<i class="fa-solid fa-at" aria-hidden="true"></i>
							<span>Email Accounts</span>
						</button>
						<button type="button" class="sp-tool-tile" @click="$emit('open-modal', 'subdomains')">
							<i class="fa-solid fa-diagram-project" aria-hidden="true"></i>
							<span>Subdomains</span>
						</button>
						<button type="button" class="sp-tool-tile" @click="$emit('open-modal', 'dns-settings')">
							<i class="fa-solid fa-network-wired" aria-hidden="true"></i>
							<span>DNS Settings</span>
						</button>
						<button type="button" class="sp-tool-tile" @click="$emit('open-modal', 'redirects')">
							<i class="fa-solid fa-shuffle" aria-hidden="true"></i>
							<span>Redirects</span>
						</button>
					</div>
				</div>

				<div class="sp-card">
					<h2 class="sp-section-kicker">FILE MANAGEMENT</h2>
					<div class="sp-tools-grid sp-tools-grid-3">
						<button type="button" class="sp-tool-tile" @click="$emit('open-home-files')">
							<i class="fa-solid fa-folder-open" aria-hidden="true"></i>
							<span>File Manager</span>
						</button>
						<button type="button" class="sp-tool-tile" @click="$emit('open-modal', 'ftp-accounts')">
							<i class="fa-solid fa-file-lines" aria-hidden="true"></i>
							<span>FTP Accounts</span>
						</button>
						<button type="button" class="sp-tool-tile" @click="$emit('open-modal', 'backup-manager')">
							<i class="fa-solid fa-shield-halved" aria-hidden="true"></i>
							<span>Backup Manager</span>
						</button>
					</div>
				</div>
			</div>

			<div class="sp-col-stack">
				<div class="sp-card">
					<h2 class="sp-section-kicker">LIVE SERVER METRICS</h2>
					<div class="sp-telemetry-list">
						<div class="sp-telemetry-row">
							<span class="sp-telemetry-label">CPU Usage</span>
							<span class="sp-telemetry-val sp-mono">{{ state.cpuUsagePct }}%</span>
						</div>
						<div class="sp-telemetry-row">
							<span class="sp-telemetry-label">Load Average (1/5/15m)</span>
							<span class="sp-telemetry-val sp-mono">{{ state.loadAverage || '0.00 / 0.00 / 0.00' }}</span>
						</div>
						<div class="sp-telemetry-row">
							<span class="sp-telemetry-label">System Uptime</span>
							<span class="sp-telemetry-val sp-mono">{{ state.uptime || '—' }}</span>
						</div>
						<div class="sp-telemetry-row">
							<span class="sp-telemetry-label">Memory Footprint</span>
							<span class="sp-telemetry-val sp-mono">{{ memoryUsedLabel }} GB / {{ memoryTotalLabel }} GB</span>
						</div>
						<div class="sp-telemetry-row">
							<span class="sp-telemetry-label">Databases</span>
							<span class="sp-telemetry-val sp-mono">{{ kpis.databasesCount }} DBs ({{ kpis.databaseUsedMb }} MB)</span>
						</div>
						<div class="sp-telemetry-row">
							<span class="sp-telemetry-label">Mailboxes</span>
							<span class="sp-telemetry-val sp-mono">{{ kpis.mailAccountsCount }} Accts ({{ kpis.mailUsedMb }} MB)</span>
						</div>
					</div>
				</div>

				<div class="sp-card">
					<h2 class="sp-section-kicker">SYSTEM STATUS</h2>
					<div class="sp-telemetry-list">
						<div class="sp-telemetry-row">
							<span class="sp-telemetry-label">Provisioning Mode</span>
							<span class="sp-telemetry-val sp-mono">{{ cliModeLabel }}</span>
						</div>
						<div v-if="isAdmin" class="sp-telemetry-row">
							<span class="sp-telemetry-label">Active Services</span>
							<span class="sp-telemetry-val sp-mono">
								{{ activeServicesCount }} / {{ installedServicesCount }} Installed
							</span>
						</div>
						<div class="sp-telemetry-row">
							<span class="sp-telemetry-label">Panel Version</span>
							<span class="sp-telemetry-val sp-mono">{{ state.panelVersion || 'v1.0.0' }}</span>
						</div>
						<div class="sp-telemetry-row">
							<span class="sp-telemetry-label">Privacy Guarantee</span>
							<span class="sp-telemetry-val">Zero Telemetry (Local Only)</span>
						</div>
					</div>
				</div>

				<section v-if="isAdmin" class="sp-card" aria-label="Audit Log">
					<h2 class="sp-section-kicker">AUDIT LOG</h2>
					<div v-if="state.auditLog && state.auditLog.length" class="sp-audit-list">
						<div v-for="entry in state.auditLog.slice(0, 4)" :key="entry.id" class="sp-audit-row">
							<div class="sp-audit-msg" :title="entry.message">
								<i :class="iconClass(entry.icon)" aria-hidden="true"></i>
								<span>{{ entry.message }}</span>
							</div>
							<span class="sp-audit-time">{{ entry.time }}</span>
						</div>
					</div>
					<div v-else class="sp-audit-row" style="color: var(--sp-text-muted); font-size: 12.5px;">
						No administrative events recorded yet.
					</div>
				</section>
			</div>
		</section>
	</div>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
	state: { type: Object, required: true },
	kpis: { type: Object, required: true },
	sessionUser: { type: String, default: 'Root Admin' },
	isAdmin: { type: Boolean, default: true },
});

defineEmits(['navigate', 'open-modal', 'open-home-files']);

const memoryUsedLabel = computed(() => Number(props.state.memoryUsedGb || 0).toFixed(1));
const memoryTotalLabel = computed(() => Math.max(0.1, Number(props.state.memoryTotalGb || 1)).toFixed(1));
const memoryPercent = computed(() => {
	const total = Math.max(0.1, Number(props.state.memoryTotalGb || 1));
	const used = Math.max(0, Number(props.state.memoryUsedGb || 0));
	return Math.min(100, Math.max(1, Math.round((used / total) * 100)));
});

const installedServicesCount = computed(
	() => (props.state.services || []).filter((s) => s.status !== 'not-installed').length,
);
const activeServicesCount = computed(
	() => (props.state.services || []).filter((s) => s.status === 'running').length,
);

const mailStackNotInstalled = computed(() => {
	const services = props.state.services || [];
	const exim = services.find((s) => s.name === 'exim4');
	const dovecot = services.find((s) => s.name === 'dovecot');
	return Boolean(
		props.state.hostCliMode === 'live' &&
		exim?.status === 'not-installed' &&
		dovecot?.status === 'not-installed',
	);
});

const cliModeLabel = computed(() => {
	const mode = props.state.hostCliMode || props.state.liveTelemetry?.hostCliMode;
	if (mode === 'live' && props.state.hostCliAvailable) {
		return `Live Host CLI (${props.state.hostBinDir || '/usr/local/siliconpanel/bin'})`;
	}
	if (mode === 'disconnected') return 'Disconnected (Host CLI Unreachable)';
	if (mode === 'disabled') return 'CLI Disabled (Local SQLite)';
	return 'Preview Mode (Local SQLite)';
});

function iconClass(icon) {
	if (icon === 'user-plus') return 'fa-solid fa-user-plus';
	if (icon === 'globe') return 'fa-solid fa-globe';
	if (icon === 'database') return 'fa-solid fa-database';
	if (icon === 'shield') return 'fa-solid fa-shield-halved';
	return 'fa-regular fa-file-lines';
}
</script>

<style scoped>
.sp-overview {
	display: flex;
	flex-direction: column;
	gap: 12px;
}
</style>
