<!--
  docs/.vitepress/theme/components/dashboard/ServerManagementView.vue
  SiliconPanel
  Created by MD MAINUL HASAN on 17/12/2026.
  Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.
  Website: https://siliconempire.co.uk/
  Privacy Policy: https://siliconempire.co.uk/privacy%20policy/
  Support: https://siliconempire.co.uk/support/
  License: GPLv3
-->
<template>
	<section class="sp-subview-stack" aria-label="Server Management">
		<!-- Server Action Toolbar -->
		<div class="sp-card sp-server-toolbar">
			<div class="sp-server-tabs" role="tablist" aria-label="Server management tools">
				<button
					type="button"
					role="tab"
					class="sp-btn sp-btn-ghost sp-btn-sm"
					:class="{ 'is-tab-active': activeTab === 'services' }"
					:aria-selected="activeTab === 'services'"
					@click="activeTab = 'services'"
				>
					<i class="fa-solid fa-server" aria-hidden="true"></i> Services
				</button>
				<button
					type="button"
					role="tab"
					class="sp-btn sp-btn-ghost sp-btn-sm"
					:class="{ 'is-tab-active': activeTab === 'configure' }"
					:aria-selected="activeTab === 'configure'"
					@click="activeTab = 'configure'"
				>
					<i class="fa-solid fa-gear" aria-hidden="true"></i> Configure
				</button>
				<button
					type="button"
					role="tab"
					class="sp-btn sp-btn-ghost sp-btn-sm"
					:class="{ 'is-tab-active': activeTab === 'network' }"
					:aria-selected="activeTab === 'network'"
					@click="activeTab = 'network'"
				>
					<i class="fa-solid fa-layer-group" aria-hidden="true"></i> IPs &amp; Packages
				</button>
				<button
					type="button"
					role="tab"
					class="sp-btn sp-btn-ghost sp-btn-sm"
					:class="{ 'is-tab-active': activeTab === 'access-keys' }"
					:aria-selected="activeTab === 'access-keys'"
					@click="activeTab = 'access-keys'"
				>
					<i class="fa-solid fa-key" aria-hidden="true"></i> API Keys
				</button>
				<button
					type="button"
					role="tab"
					class="sp-btn sp-btn-ghost sp-btn-sm"
					:class="{ 'is-tab-active': activeTab === 'mail-queue' }"
					:aria-selected="activeTab === 'mail-queue'"
					@click="activeTab = 'mail-queue'"
				>
					<i class="fa-solid fa-envelopes-bulk" aria-hidden="true"></i>
					<span>Mail Queue</span>
					<span v-if="mailQueueCount > 0" class="sp-count-dot sp-mono">{{ mailQueueCount }}</span>
				</button>
				<button
					type="button"
					role="tab"
					class="sp-btn sp-btn-ghost sp-btn-sm"
					:class="{ 'is-tab-active': activeTab === 'monitor' }"
					:aria-selected="activeTab === 'monitor'"
					@click="activeTab = 'monitor'"
				>
					<i class="fa-solid fa-chart-area" aria-hidden="true"></i> Task Monitor
				</button>
				<button
					type="button"
					role="tab"
					class="sp-btn sp-btn-ghost sp-btn-sm"
					:class="{ 'is-tab-active': activeTab === 'cli' }"
					:aria-selected="activeTab === 'cli'"
					@click="openCliTab"
				>
					<i class="fa-solid fa-terminal" aria-hidden="true"></i> Repo CLI
				</button>
				<button
					type="button"
					role="tab"
					class="sp-btn sp-btn-ghost sp-btn-sm"
					:class="{ 'is-tab-active': activeTab === 'updates' }"
					:aria-selected="activeTab === 'updates'"
					@click="activeTab = 'updates'"
				>
					<i class="fa-solid fa-arrows-rotate" aria-hidden="true"></i>
					<span>Updates</span>
					<span v-if="pendingUpdatesCount > 0" class="sp-count-dot sp-mono">{{ pendingUpdatesCount }}</span>
				</button>
				<button
					type="button"
					class="sp-btn sp-btn-ghost sp-btn-sm"
					@click="$emit('navigate', 'security')"
				>
					<i class="fa-solid fa-shield-halved" aria-hidden="true"></i> Firewall
				</button>
				<button
					type="button"
					role="tab"
					class="sp-btn sp-btn-ghost sp-btn-sm"
					:class="{ 'is-tab-active': activeTab === 'logs' }"
					:aria-selected="activeTab === 'logs'"
					@click="activeTab = 'logs'"
				>
					<i class="fa-solid fa-binoculars" aria-hidden="true"></i> Logs
				</button>
				<button
					type="button"
					class="sp-btn sp-btn-ghost sp-btn-sm"
					@click="confirmReboot = !confirmReboot"
				>
					<i class="fa-solid fa-power-off" aria-hidden="true"></i> Restart
				</button>
			</div>

			<div v-if="activeTab === 'services'" class="sp-bulk-bar">
				<select
					v-model="bulkAction"
					class="sp-input sp-input-sm"
					aria-label="Bulk service action"
				>
					<option value="">Apply to selected</option>
					<option value="restart">Restart</option>
					<option value="stop">Stop</option>
					<option value="start">Start</option>
				</select>
				<button
					type="button"
					class="sp-btn sp-btn-ghost sp-btn-sm"
					:disabled="!bulkAction || selectedServices.length === 0"
					aria-label="Execute bulk service action"
					@click="executeBulkAction"
				>
					<i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
				</button>
			</div>
		</div>

		<!-- Safe Reboot Confirmation Banner -->
		<div v-if="confirmReboot" class="sp-card sp-reboot-banner" role="alert">
			<div>
				<div style="font-weight: 700; font-size: 13.5px;">Confirm Server Reboot ({{ state.host }})</div>
				<div class="sp-view-sub" style="margin-top: 2px;">
					Executes <code class="sp-mono">sp-restart-system</code> and restarts all core services cleanly.
				</div>
			</div>
			<div style="display: flex; gap: 8px;">
				<button type="button" class="sp-btn sp-btn-ghost sp-btn-sm" @click="confirmReboot = false">Cancel</button>
				<button type="button" class="sp-btn sp-btn-primary sp-btn-sm" @click="handleConfirmReboot">
					Confirm Restart
				</button>
			</div>
		</div>

		<!-- Server Identity & System Metadata Banner -->
		<div class="sp-card sp-server-identity">
			<div class="sp-server-icon-badge" aria-hidden="true">
				<i class="fa-solid fa-server"></i>
			</div>
			<div class="sp-server-identity-body">
				<h1 class="sp-server-hostname sp-mono">{{ state.host }}</h1>
				<div class="sp-server-meta-grid">
					<div>
						<div class="sp-meta-label">Silicon Panel</div>
						<div class="sp-meta-val sp-mono">{{ state.panelVersion }}</div>
					</div>
					<div>
						<div class="sp-meta-label">Operating System</div>
						<div class="sp-meta-val sp-mono">{{ state.os }}</div>
					</div>
					<div>
						<div class="sp-meta-label">Load Average (1m / 5m / 15m)</div>
						<div class="sp-meta-val sp-mono">{{ state.loadAverage }}</div>
					</div>
					<div>
						<div class="sp-meta-label">Uptime</div>
						<div class="sp-meta-val sp-mono">{{ state.uptime }}</div>
					</div>
				</div>
			</div>
		</div>

		<!-- TAB 1: SERVICES (Default View) -->
		<div v-if="activeTab === 'services'" class="sp-subview-stack">
			<div v-if="editingService" class="sp-card">
				<div class="sp-view-header">
					<div>
						<h2 class="sp-view-title" style="font-size: 15.5px;">
							Configure Service: <span class="sp-mono">{{ editingService.name }}</span>
						</h2>
						<p class="sp-view-sub sp-mono">{{ editingService.configFile }}</p>
					</div>
					<button
						type="button"
						class="sp-btn sp-btn-ghost sp-btn-sm"
						@click="editingService = null"
						aria-label="Close service config editor"
					>
						Close
					</button>
				</div>
				<form class="sp-form-grid" style="margin-top: 12px;" @submit.prevent="saveServiceConfig">
					<textarea
						v-model="serviceConfigDraft"
						class="sp-textarea"
						aria-label="Service configuration file contents"
					></textarea>
					<div style="display: flex; justify-content: flex-end; gap: 8px;">
						<button type="button" class="sp-btn sp-btn-ghost sp-btn-sm" @click="editingService = null">Cancel</button>
						<button type="submit" class="sp-btn sp-btn-primary sp-btn-sm">Save &amp; Reload Service</button>
					</div>
				</form>
			</div>

			<div class="sp-card">
				<div class="sp-table-wrap">
					<table class="sp-table">
						<thead>
							<tr>
								<th style="width: 36px;">
									<input
										type="checkbox"
										:checked="allServicesSelected"
										@change="toggleAllServices"
										aria-label="Select all services"
									/>
								</th>
								<th>Service</th>
								<th>Description</th>
								<th>Status</th>
								<th>Uptime</th>
								<th>CPU</th>
								<th>Memory</th>
								<th style="text-align: right;">Actions</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="svc in state.services" :key="svc.id">
								<td>
									<input
										type="checkbox"
										:value="svc.id"
										v-model="selectedServices"
										:disabled="svc.status === 'not-installed'"
										:title="svc.status === 'not-installed' ? 'Not installed on this server' : undefined"
										:aria-label="`Select service ${svc.name}`"
									/>
								</td>
								<td class="sp-mono" style="font-weight: 600;">
									<span class="sp-service-name-cell">
										<span
											class="sp-svc-dot"
											:class="serviceDotClass(svc.status)"
											:title="serviceStatusLabel(svc.status)"
										></span>
										<span>{{ svc.name }}</span>
									</span>
								</td>
								<td style="color: var(--sp-text-secondary);">{{ svc.label }}</td>
								<td>
									<span class="sp-status-text" :class="serviceBadgeClass(svc.status)">
										{{ serviceStatusLabel(svc.status) }}
									</span>
								</td>
								<td class="sp-mono">{{ svc.uptime }}</td>
								<td class="sp-mono">{{ svc.cpu }}</td>
								<td class="sp-mono">{{ svc.memory }}</td>
								<td style="text-align: right;">
									<div style="display: inline-flex; gap: 6px;">
										<button
											type="button"
											class="sp-btn sp-btn-ghost sp-btn-sm"
											:disabled="svc.status === 'not-installed'"
											:title="svc.status === 'not-installed' ? 'Not installed on this server' : `Configure ${svc.name}`"
											@click="openServiceConfig(svc)"
											:aria-label="`Configure ${svc.name}`"
										>
											Configure
										</button>
										<button
											type="button"
											class="sp-btn sp-btn-ghost sp-btn-sm"
											:disabled="svc.status === 'not-installed'"
											:title="svc.status === 'not-installed' ? 'Not installed on this server' : `Restart ${svc.name}`"
											@click="$emit('restart-service', svc.id)"
											:aria-label="`Restart ${svc.name}`"
										>
											Restart
										</button>
										<button
											type="button"
											class="sp-btn sp-btn-ghost sp-btn-sm"
											:disabled="svc.status === 'not-installed'"
											:title="svc.status === 'not-installed' ? 'Not installed on this server' : `${svc.status === 'running' ? 'Stop' : 'Start'} ${svc.name}`"
											@click="$emit('toggle-service', svc.id)"
											:aria-label="`${svc.status === 'running' ? 'Stop' : 'Start'} ${svc.name}`"
										>
											{{ svc.status === 'running' ? 'Stop' : 'Start' }}
										</button>
									</div>
								</td>
							</tr>
							<tr v-if="!(state.services && state.services.length)">
								<td colspan="8" style="text-align: center; padding: 24px;">No managed services detected.</td>
							</tr>
						</tbody>
					</table>
				</div>
			</div>
		</div>

		<!-- TAB 2: CONFIGURE SERVER -->
		<form v-else-if="activeTab === 'configure'" class="sp-subview-stack" @submit.prevent="submitServerSettings">
			<div v-if="serverSettingsError" class="sp-error-banner">
				{{ serverSettingsError }}
			</div>

			<div class="sp-card">
				<div class="sp-view-header" style="margin-bottom: 14px;">
					<div>
						<h2 class="sp-section-kicker" style="margin-bottom: 2px;">BASIC OPTIONS &amp; CONTROL PANEL</h2>
						<p class="sp-view-sub">Hostname, timezone, panel port, release channel, and host TLS</p>
					</div>
					<button
						type="button"
						class="sp-btn sp-btn-ghost sp-btn-sm"
						@click="$emit('server-maintenance', 'sync-ssl')"
					>
						<i class="fa-solid fa-lock" aria-hidden="true"></i> Sync Panel SSL
					</button>
				</div>
				<div class="sp-settings-grid">
					<div class="sp-field">
						<label for="srv-host">Server Hostname</label>
						<input id="srv-host" v-model="serverForm.host" class="sp-input sp-mono" type="text" required />
					</div>
					<div class="sp-field">
						<label for="srv-port">Control Panel Port</label>
						<input id="srv-port" v-model="serverForm.panelPort" class="sp-input sp-mono" type="number" min="1024" max="65535" required />
					</div>
					<div class="sp-field">
						<label for="srv-tz">System Timezone</label>
						<select id="srv-tz" v-model="serverForm.timezone" class="sp-input">
							<option value="UTC">UTC</option>
							<option value="Asia/Dhaka">Asia/Dhaka (BST)</option>
							<option value="America/New_York">America/New_York (EST/EDT)</option>
							<option value="Europe/London">Europe/London (GMT/BST)</option>
							<option value="Asia/Singapore">Asia/Singapore (SGT)</option>
						</select>
					</div>
					<div class="sp-field">
						<label for="srv-lang">Default System Language</label>
						<select id="srv-lang" v-model="serverForm.language" class="sp-input">
							<option value="en">English (en)</option>
							<option value="bn">Bengali (bn)</option>
							<option value="de">Deutsch (de)</option>
							<option value="es">Español (es)</option>
							<option value="fr">Français (fr)</option>
						</select>
					</div>
					<div class="sp-field">
						<label for="srv-branch">Release Branch</label>
						<select id="srv-branch" v-model="serverForm.releaseBranch" class="sp-input">
							<option value="stable">Stable (Recommended)</option>
							<option value="beta">Beta</option>
						</select>
					</div>
					<div class="sp-field" style="justify-content: flex-end;">
						<div class="sp-settings-toggles">
							<label class="sp-checkbox-label">
								<input v-model="serverForm.autoUpdates" type="checkbox" />
								<span>Automatic Updates</span>
							</label>
							<label class="sp-checkbox-label">
								<input v-model="serverForm.demoMode" type="checkbox" />
								<span>Demo Mode</span>
							</label>
						</div>
					</div>
				</div>
			</div>

			<div class="sp-card">
				<div class="sp-view-header" style="margin-bottom: 14px;">
					<div>
						<h2 class="sp-section-kicker" style="margin-bottom: 2px;">WEB SERVER, PHP &amp; DNS CLUSTER</h2>
						<p class="sp-view-sub">Multi-PHP CLI version, FastCGI cache purge, and secondary DNS cluster</p>
					</div>
					<div style="display: flex; gap: 8px; flex-wrap: wrap;">
						<button
							type="button"
							class="sp-btn sp-btn-ghost sp-btn-sm"
							@click="$emit('server-maintenance', 'clear-cache')"
						>
							<i class="fa-solid fa-broom" aria-hidden="true"></i> Purge FastCGI Cache
						</button>
						<button
							type="button"
							class="sp-btn sp-btn-ghost sp-btn-sm"
							@click="$emit('server-maintenance', 'sync-dns-cluster')"
						>
							<i class="fa-solid fa-diagram-project" aria-hidden="true"></i> Sync DNS Cluster
						</button>
					</div>
				</div>
				<div class="sp-settings-grid">
					<div class="sp-field">
						<label for="srv-php">Default System PHP CLI</label>
						<select id="srv-php" v-model="serverForm.phpCli" class="sp-input">
							<option value="8.4">PHP 8.4</option>
							<option value="8.3">PHP 8.3 (Recommended)</option>
							<option value="8.2">PHP 8.2</option>
						</select>
					</div>
					<div class="sp-field">
						<label for="srv-dns-host">Remote DNS Cluster Host</label>
						<input id="srv-dns-host" v-model="serverForm.dnsClusterHost" class="sp-input sp-mono" type="text" placeholder="ns2.example.com" />
					</div>
				</div>
				<div class="sp-settings-toggles" style="margin-top: 10px;">
					<label class="sp-checkbox-label">
						<input v-model="serverForm.dnsClusterEnabled" type="checkbox" />
						<span>Enable Remote DNS Cluster Sync</span>
					</label>
				</div>
			</div>

			<div class="sp-card">
				<h2 class="sp-section-kicker" style="margin-bottom: 12px;">MAIL, DATABASES &amp; BACKUPS</h2>
				<div class="sp-settings-grid">
					<div class="sp-field">
						<label for="srv-webmail">Default Webmail Client</label>
						<select id="srv-webmail" v-model="serverForm.webmail" class="sp-input">
							<option value="Roundcube">Roundcube</option>
							<option value="SnappyMail">SnappyMail</option>
							<option value="Disabled">Disabled</option>
						</select>
					</div>
					<div class="sp-field">
						<label for="srv-smtp-relay">Global SMTP Relay Host</label>
						<input id="srv-smtp-relay" v-model="serverForm.smtpRelayHost" class="sp-input sp-mono" type="text" placeholder="smtp.example.com:587" />
					</div>
					<div class="sp-field">
						<label for="srv-db-alias">phpMyAdmin URL Alias</label>
						<input id="srv-db-alias" v-model="serverForm.dbAlias" class="sp-input sp-mono" type="text" placeholder="phpmyadmin" />
					</div>
					<div class="sp-field">
						<label for="srv-bkp-comp">Backup Compression &amp; Retention</label>
						<div style="display: grid; grid-template-columns: 1fr 110px; gap: 8px;">
							<select id="srv-bkp-comp" v-model="serverForm.backupCompression" class="sp-input" style="min-width: 0;">
								<option value="zstd">Zstandard (zstd)</option>
								<option value="gzip">Gzip (tar.gz)</option>
							</select>
							<input v-model="serverForm.backupRetention" class="sp-input sp-mono" style="min-width: 0;" type="number" min="1" max="30" aria-label="Backup retention count" />
						</div>
					</div>
					<div class="sp-field">
						<label for="srv-remote-bkp">Remote Backup Backend</label>
						<select id="srv-remote-bkp" v-model="serverForm.remoteBackupType" class="sp-input">
							<option value="sftp">SFTP Remote Host</option>
							<option value="restic">Restic (S3 / B2 / Rclone)</option>
							<option value="ftp">FTP Remote Host</option>
							<option value="local">Local Storage Only</option>
						</select>
					</div>
					<div class="sp-field">
						<label for="srv-remote-bkp-host">Remote Backup Endpoint</label>
						<input id="srv-remote-bkp-host" v-model="serverForm.remoteBackupHost" class="sp-input sp-mono" type="text" placeholder="backup.example.com" />
					</div>
				</div>
				<div class="sp-settings-toggles" style="margin-top: 12px;">
					<label class="sp-checkbox-label">
						<input v-model="serverForm.smtpRelayEnabled" type="checkbox" />
						<span>Enable Global SMTP Relay</span>
					</label>
					<label class="sp-checkbox-label">
						<input v-model="serverForm.clamavEnabled" type="checkbox" />
						<span>ClamAV Antivirus</span>
					</label>
					<label class="sp-checkbox-label">
						<input v-model="serverForm.spamassassinEnabled" type="checkbox" />
						<span>SpamAssassin Filter</span>
					</label>
					<label class="sp-checkbox-label">
						<input v-model="serverForm.pmaSso" type="checkbox" />
						<span>phpMyAdmin Single Sign-On</span>
					</label>
				</div>
			</div>

			<div class="sp-card">
				<h2 class="sp-section-kicker" style="margin-bottom: 12px;">SECURITY, PLUGINS, JAILS &amp; REST API</h2>
				<div class="sp-settings-grid">
					<div class="sp-field">
						<label for="srv-term-port">Web Terminal Port</label>
						<input id="srv-term-port" v-model="serverForm.webTerminalPort" class="sp-input sp-mono" type="number" min="1024" max="65535" />
					</div>
					<div class="sp-field">
						<label for="srv-api-ips">Allowed REST API IPs</label>
						<input id="srv-api-ips" v-model="serverForm.apiAllowedIps" class="sp-input sp-mono" type="text" placeholder="127.0.0.1" />
					</div>
				</div>
				<div class="sp-settings-toggles" style="margin-top: 12px;">
					<label class="sp-checkbox-label">
						<input v-model="serverForm.fileManagerEnabled" type="checkbox" />
						<span>File Manager Plugin</span>
					</label>
					<label class="sp-checkbox-label">
						<input v-model="serverForm.webTerminalEnabled" type="checkbox" />
						<span>Web Terminal</span>
					</label>
					<label class="sp-checkbox-label">
						<input v-model="serverForm.sshJail" type="checkbox" />
						<span>SSH Chroot Jail</span>
					</label>
					<label class="sp-checkbox-label">
						<input v-model="serverForm.sftpJail" type="checkbox" />
						<span>SFTP Jail</span>
					</label>
					<label class="sp-checkbox-label">
						<input v-model="serverForm.systemQuota" type="checkbox" />
						<span>Filesystem Disk Quotas</span>
					</label>
					<label class="sp-checkbox-label">
						<input v-model="serverForm.cgroupsEnabled" type="checkbox" />
						<span>cgroups Resource Limits</span>
					</label>
					<label class="sp-checkbox-label">
						<input v-model="serverForm.apiEnabled" type="checkbox" />
						<span>REST API Enabled</span>
					</label>
				</div>

				<div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--sp-border);">
					<button type="button" class="sp-btn sp-btn-ghost" @click="resetServerForm">Reset</button>
					<button type="submit" class="sp-btn sp-btn-primary">Save Server Configuration</button>
				</div>
			</div>
		</form>

		<!-- TAB 3: IPS & HOSTING PACKAGES -->
		<div v-else-if="activeTab === 'network'" class="sp-subview-stack">
			<div class="sp-card">
				<div class="sp-view-header">
					<div>
						<h2 class="sp-view-title" style="font-size: 16px;">IP Addresses</h2>
						<p class="sp-view-sub">Network interfaces, NAT mappings, and dedicated/shared allocation</p>
					</div>
				</div>
				<div v-if="networkError" class="sp-error-banner" style="margin-top: 12px;">{{ networkError }}</div>
				<div class="sp-table-wrap" style="margin-top: 12px;">
					<table class="sp-table">
						<thead>
							<tr>
								<th>IP Address</th>
								<th>Interface</th>
								<th>Netmask</th>
								<th>NAT IP</th>
								<th>Status</th>
								<th>Owner</th>
								<th style="text-align: right;">Actions</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="ipItem in state.systemIps" :key="ipItem.id">
								<td class="sp-mono" style="font-weight: 600;">{{ ipItem.ip }}</td>
								<td class="sp-mono">{{ ipItem.iface }}</td>
								<td class="sp-mono">{{ ipItem.netmask }}</td>
								<td class="sp-mono">{{ ipItem.nat || '—' }}</td>
								<td><span class="sp-status-text sp-status-ok">{{ ipItem.status }}</span></td>
								<td class="sp-mono">{{ ipItem.owner }}</td>
								<td style="text-align: right;">
									<button
										v-if="state.systemIps.length > 1"
										type="button"
										class="sp-btn sp-btn-ghost sp-btn-sm"
										@click="$emit('delete-ip', ipItem.id)"
										:aria-label="`Delete IP ${ipItem.ip}`"
									>
										Delete
									</button>
									<span v-else class="sp-mono" style="font-size: 11.5px; color: var(--sp-text-muted);">Primary</span>
								</td>
							</tr>
						</tbody>
					</table>
				</div>
				<form class="sp-inline-form" @submit.prevent="submitNewIp">
					<input v-model="ipForm.ip" class="sp-input sp-mono" type="text" placeholder="10.0.0.10" aria-label="New IP address" required />
					<input v-model="ipForm.iface" class="sp-input sp-mono" type="text" placeholder="eth0" aria-label="Network interface" />
					<select v-model="ipForm.status" class="sp-input" aria-label="IP allocation type">
						<option value="shared">Shared</option>
						<option value="dedicated">Dedicated</option>
					</select>
					<button type="submit" class="sp-btn sp-btn-primary">Add IP Address</button>
				</form>
			</div>

			<div class="sp-card">
				<div class="sp-view-header">
					<div>
						<h2 class="sp-view-title" style="font-size: 16px;">Hosting Packages</h2>
						<p class="sp-view-sub">Resource quotas for users, web domains, mail accounts, databases, and backups</p>
					</div>
				</div>
				<div class="sp-table-wrap" style="margin-top: 12px;">
					<table class="sp-table">
						<thead>
							<tr>
								<th>Package</th>
								<th>Web Domains</th>
								<th>Mail Accounts</th>
								<th>Databases</th>
								<th>Disk Quota</th>
								<th>Bandwidth</th>
								<th>Backups</th>
								<th style="text-align: right;">Actions</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="pkg in state.userPackages" :key="pkg.id">
								<td class="sp-mono" style="font-weight: 600;">{{ pkg.name }}</td>
								<td class="sp-mono">{{ pkg.webDomains }}</td>
								<td class="sp-mono">{{ pkg.mailAccounts }}</td>
								<td class="sp-mono">{{ pkg.databases }}</td>
								<td class="sp-mono">{{ pkg.diskQuota }}</td>
								<td class="sp-mono">{{ pkg.bandwidth }}</td>
								<td class="sp-mono">{{ pkg.backups }}</td>
								<td style="text-align: right;">
									<button
										v-if="pkg.name !== 'default'"
										type="button"
										class="sp-btn sp-btn-ghost sp-btn-sm"
										@click="$emit('delete-package', pkg.id)"
										:aria-label="`Delete package ${pkg.name}`"
									>
										Delete
									</button>
									<span v-else class="sp-mono" style="font-size: 11.5px; color: var(--sp-text-muted);">System</span>
								</td>
							</tr>
						</tbody>
					</table>
				</div>
				<form class="sp-inline-form" @submit.prevent="submitNewPackage">
					<input v-model="pkgForm.name" class="sp-input sp-mono" type="text" placeholder="enterprise" aria-label="New package name" required />
					<input v-model="pkgForm.diskQuota" class="sp-input sp-mono" type="text" placeholder="100 GB" aria-label="Package disk quota" />
					<input v-model="pkgForm.bandwidth" class="sp-input sp-mono" type="text" placeholder="1 TB" aria-label="Package bandwidth" />
					<button type="submit" class="sp-btn sp-btn-primary">Add Package</button>
				</form>
			</div>
		</div>

		<!-- TAB 4: API ACCESS KEYS (v-add-access-key / v-delete-access-key) -->
		<div v-else-if="activeTab === 'access-keys'" class="sp-subview-stack">
			<div v-if="lastCreatedAccessKey" class="sp-card sp-reboot-banner" role="status" data-testid="new-access-key-banner">
				<div>
					<div style="font-weight: 700; font-size: 13.5px;">New API Access Key Created (Save Secret Now)</div>
					<div class="sp-mono" style="font-size: 12px; margin-top: 6px;">
						Access Key: <strong>{{ lastCreatedAccessKey.accessKey }}</strong><br />
						Secret Key: <strong>{{ lastCreatedAccessKey.secretKey }}</strong>
					</div>
				</div>
			</div>

			<div class="sp-card">
				<div class="sp-view-header">
					<div>
						<h2 class="sp-view-title" style="font-size: 16px;">REST API Access Keys</h2>
						<p class="sp-view-sub">Manage automation credentials (<code class="sp-mono">v-add-access-key</code>) — secrets are stored as scrypt hashes</p>
					</div>
				</div>
				<div v-if="networkError" class="sp-error-banner" style="margin-top: 12px;">{{ networkError }}</div>
				<div class="sp-table-wrap" style="margin-top: 12px;">
					<table class="sp-table" data-testid="access-keys-table">
						<thead>
							<tr>
								<th>Access Key</th>
								<th>Permissions</th>
								<th>Comment</th>
								<th>Created</th>
								<th style="text-align: right;">Action</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="ak in (state.accessKeys || [])" :key="ak.id">
								<td class="sp-mono" style="font-weight: 600;">{{ ak.accessKey }}</td>
								<td class="sp-mono">{{ ak.permissions }}</td>
								<td>{{ ak.comment || '—' }}</td>
								<td class="sp-mono">{{ ak.createdAt }}</td>
								<td style="text-align: right;">
									<button
										type="button"
										class="sp-btn sp-btn-ghost sp-btn-sm"
										@click="$emit('delete-access-key', ak.id)"
										:aria-label="`Revoke API key ${ak.accessKey}`"
									>
										Revoke
									</button>
								</td>
							</tr>
							<tr v-if="!(state.accessKeys && state.accessKeys.length)">
								<td colspan="5" style="text-align: center; padding: 20px;">No API access keys created yet.</td>
							</tr>
						</tbody>
					</table>
				</div>
				<form class="sp-inline-form" @submit.prevent="submitNewAccessKey">
					<select v-model="accessKeyForm.permissions" class="sp-input" aria-label="API key permissions">
						<option value="billing">billing (Domains, Mail, DB)</option>
						<option value="dns-cluster">dns-cluster (DNS Sync Only)</option>
						<option value="admin">admin (Full Control)</option>
					</select>
					<input v-model="accessKeyForm.comment" class="sp-input" type="text" placeholder="Comment (e.g. WHMCS Billing Integration)" aria-label="API key comment" />
					<button type="submit" class="sp-btn sp-btn-primary">Generate Access Key</button>
				</form>
			</div>
		</div>

		<!-- TAB 5: MAIL QUEUE (v-delete-sys-mail-queue) -->
		<div v-else-if="activeTab === 'mail-queue'" class="sp-card">
			<div class="sp-view-header">
				<div>
					<h2 class="sp-view-title" style="font-size: 16px;">Exim4 Mail Queue &amp; Delivery Log</h2>
					<p class="sp-view-sub">Outbound SMTP relays, local mailbox deliveries, and credential notices</p>
				</div>
				<button
					type="button"
					class="sp-btn sp-btn-ghost sp-btn-sm"
					:disabled="mailQueueCount === 0"
					@click="$emit('flush-mail-queue')"
				>
					<i class="fa-solid fa-broom" aria-hidden="true"></i> Flush Queue
				</button>
			</div>
			<div class="sp-table-wrap" style="margin-top: 14px;">
				<table class="sp-table" data-testid="mail-queue-table">
					<thead>
						<tr>
							<th>From</th>
							<th>Recipient</th>
							<th>Subject</th>
							<th>Status</th>
							<th style="text-align: right;">Time</th>
						</tr>
					</thead>
					<tbody>
						<tr v-for="q in (state.mailQueue || [])" :key="q.id">
							<td class="sp-mono">{{ q.sender }}</td>
							<td class="sp-mono">{{ q.recipient }}</td>
							<td>{{ q.subject }}</td>
							<td>
								<span class="sp-status-text" :class="q.status === 'delivered-local' ? 'sp-status-ok' : 'sp-status-warn'">
									{{ q.status }}
								</span>
							</td>
							<td class="sp-mono" style="text-align: right;">{{ q.createdAt }}</td>
						</tr>
						<tr v-if="!(state.mailQueue && state.mailQueue.length)">
							<td colspan="5" style="text-align: center; padding: 24px;">Mail queue is empty.</td>
						</tr>
					</tbody>
				</table>
			</div>
		</div>

		<!-- TAB 6: TASK MONITOR & DIAGNOSTICS -->
		<div v-else-if="activeTab === 'monitor'" class="sp-subview-stack">
			<div class="sp-card">
				<div class="sp-view-header">
					<div>
						<h2 class="sp-view-title" style="font-size: 16px;">Task Monitor &amp; System Diagnostics</h2>
						<p class="sp-view-sub">Live inspection for CPU, Memory, Disk, Network, Web, DNS, Mail, and Database stacks</p>
					</div>
					<button
						type="button"
						class="sp-btn sp-btn-ghost sp-btn-sm"
						@click="$emit('server-maintenance', 'run-queue')"
					>
						<i class="fa-solid fa-play" aria-hidden="true"></i> Run System Queue
					</button>
				</div>

				<div class="sp-segmented" style="margin-top: 14px;" role="group" aria-label="Diagnostic subsystem">
					<button
						v-for="sub in diagnosticTabs"
						:key="sub.id"
						type="button"
						class="sp-seg-btn"
						:class="{ 'is-active': diagnosticTab === sub.id }"
						@click="diagnosticTab = sub.id"
					>
						{{ sub.label }}
					</button>
				</div>

				<pre class="sp-diag-console sp-mono">{{ diagnosticOutput }}</pre>
			</div>
		</div>

		<!-- TAB 7: REPO CLI CATALOG & INSPECTOR (bin/v-*) -->
		<div v-else-if="activeTab === 'cli'" class="sp-subview-stack">
			<div class="sp-card">
				<div class="sp-view-header">
					<div>
						<h2 class="sp-view-title" style="font-size: 16px;">Silicon Panel Repository CLI Scripts</h2>
						<p class="sp-view-sub">
							{{ cliCommands.length }} live <code class="sp-mono">bin/v-*</code> scripts indexed from the repository · Host CLI Bridge:
							<strong>{{ state.hostCliAvailable ? 'Enabled (Linux Host)' : 'SQLite + Workspace Mode' }}</strong>
						</p>
					</div>
					<div style="display: flex; gap: 8px; align-items: center;">
						<select v-model="cliCategory" class="sp-input sp-input-sm" aria-label="Filter CLI category">
							<option value="all">All Categories</option>
							<option v-for="cat in cliCategories" :key="cat" :value="cat">{{ cat }}</option>
						</select>
						<input
							v-model="cliSearch"
							type="search"
							class="sp-input"
							placeholder="Search v-* commands..."
							aria-label="Search CLI commands"
						/>
					</div>
				</div>

				<div v-if="inspectedCli" style="margin-top: 14px;">
					<div style="display: flex; justify-content: space-between; align-items: center;">
						<strong class="sp-mono" style="font-size: 13px;">{{ inspectedCli.name }} — {{ inspectedCli.relativePath }}</strong>
						<button type="button" class="sp-btn sp-btn-ghost sp-btn-sm" @click="inspectedCli = null">Close Inspector</button>
					</div>
					<pre class="sp-diag-console sp-mono">{{ inspectedCli.header }}</pre>
				</div>

				<div class="sp-table-wrap" style="margin-top: 14px; max-height: 420px; overflow-y: auto;">
					<table class="sp-table" data-testid="repo-cli-table">
						<thead>
							<tr>
								<th>Command</th>
								<th>Category</th>
								<th>Summary</th>
								<th style="text-align: right;">Action</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="cmd in filteredCliCommands" :key="cmd.name">
								<td class="sp-mono" style="font-weight: 600;">{{ cmd.name }}</td>
								<td class="sp-mono">{{ cmd.category }}</td>
								<td style="color: var(--sp-text-secondary);">{{ cmd.summary }}</td>
								<td style="text-align: right;">
									<button
										type="button"
										class="sp-btn sp-btn-ghost sp-btn-sm"
										@click="inspectCommand(cmd.name)"
									>
										Inspect
									</button>
								</td>
							</tr>
							<tr v-if="cliLoading">
								<td colspan="4" style="text-align: center; padding: 20px;">Indexing repository bin/v-* scripts...</td>
							</tr>
						</tbody>
					</table>
				</div>
			</div>
		</div>

		<!-- TAB 8: UPDATES -->
		<div v-else-if="activeTab === 'updates'" class="sp-card">
			<div class="sp-view-header">
				<div>
					<h2 class="sp-view-title" style="font-size: 16px;">System &amp; Package Updates</h2>
					<p class="sp-view-sub">
						{{ pendingUpdatesCount > 0 ? `${pendingUpdatesCount} package update(s) available` : 'All Silicon Panel and OS packages are up to date' }}
					</p>
				</div>
				<button
					type="button"
					class="sp-btn sp-btn-primary"
					:disabled="pendingUpdatesCount === 0"
					@click="$emit('apply-updates', null)"
				>
					<i class="fa-solid fa-download" aria-hidden="true"></i> Update All
				</button>
			</div>

			<div class="sp-table-wrap" style="margin-top: 14px;">
				<table class="sp-table">
					<thead>
						<tr>
							<th>Package</th>
							<th>Description</th>
							<th>Installed</th>
							<th>Available</th>
							<th>Status</th>
							<th style="text-align: right;">Action</th>
						</tr>
					</thead>
					<tbody>
						<tr v-for="upd in state.systemUpdates" :key="upd.id">
							<td class="sp-mono" style="font-weight: 600;">{{ upd.pkg }}</td>
							<td>{{ upd.description }}</td>
							<td class="sp-mono">{{ upd.current }}</td>
							<td class="sp-mono">{{ upd.latest }}</td>
							<td>
								<span
									class="sp-status-text"
									:class="upd.status === 'up-to-date' ? 'sp-status-ok' : 'sp-status-warn'"
								>
									{{ upd.status === 'up-to-date' ? 'Up to date' : 'Update Available' }}
								</span>
							</td>
							<td style="text-align: right;">
								<button
									v-if="upd.status === 'update-available'"
									type="button"
									class="sp-btn sp-btn-ghost sp-btn-sm"
									@click="$emit('apply-updates', { pkgId: upd.id, pkg: upd.pkg })"
									:aria-label="`Update ${upd.pkg}`"
								>
									Update
								</button>
								<span v-else class="sp-mono" style="font-size: 11.5px; color: var(--sp-text-muted);">Current</span>
							</td>
						</tr>
						<tr v-if="!(state.systemUpdates && state.systemUpdates.length)">
							<td colspan="6" style="text-align: center; padding: 24px; color: var(--sp-text-secondary);">
								All system packages are up to date.
							</td>
						</tr>
					</tbody>
				</table>
			</div>
		</div>

		<!-- TAB 9: SYSTEM & AUTH LOGS -->
		<div v-else-if="activeTab === 'logs'" class="sp-subview-stack">
			<div class="sp-card">
				<div class="sp-view-header">
					<div>
						<h2 class="sp-view-title" style="font-size: 16px;">System Action &amp; Audit Logs</h2>
						<p class="sp-view-sub">Recorded Silicon Panel CLI and administrative actions</p>
					</div>
					<input
						v-model="logQuery"
						type="search"
						class="sp-input"
						placeholder="Filter logs..."
						aria-label="Filter system logs"
					/>
				</div>
				<div class="sp-table-wrap" style="margin-top: 12px;">
					<table class="sp-table">
						<thead>
							<tr>
								<th>Event</th>
								<th style="text-align: right;">Time</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="entry in filteredLogs" :key="entry.id">
								<td class="sp-mono">{{ entry.message }}</td>
								<td class="sp-mono" style="text-align: right; color: var(--sp-text-muted);">{{ entry.time }}</td>
							</tr>
							<tr v-if="filteredLogs.length === 0">
								<td colspan="2" style="text-align: center; padding: 20px;">No log entries match "{{ logQuery }}".</td>
							</tr>
						</tbody>
					</table>
				</div>
			</div>

			<div class="sp-card">
				<h2 class="sp-view-title" style="font-size: 16px;">Authentication &amp; Login History</h2>
				<div class="sp-table-wrap" style="margin-top: 12px;">
					<table class="sp-table">
						<thead>
							<tr>
								<th>User</th>
								<th>IP Address</th>
								<th>Method</th>
								<th>Result</th>
								<th style="text-align: right;">Time</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="item in state.authLogs" :key="item.id">
								<td class="sp-mono" style="font-weight: 600;">{{ item.user }}</td>
								<td class="sp-mono">{{ item.ip }}</td>
								<td>{{ item.agent }}</td>
								<td>
									<span
										class="sp-status-text"
										:class="item.status === 'success' ? 'sp-status-ok' : 'sp-status-err'"
									>
										{{ item.status === 'success' ? 'Success' : 'Failed' }}
									</span>
								</td>
								<td class="sp-mono" style="text-align: right; color: var(--sp-text-muted);">{{ item.time }}</td>
							</tr>
						</tbody>
					</table>
				</div>
			</div>
		</div>
	</section>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue';
import { apiGetCliCatalog, apiInspectCli } from '../../lib/panelApi.js';

const props = defineProps({
	state: { type: Object, required: true },
	serverSettingsError: { type: String, default: '' },
	networkError: { type: String, default: '' },
	initialTab: { type: String, default: 'services' },
	lastCreatedAccessKey: { type: Object, default: null },
});

const emit = defineEmits([
	'navigate',
	'open-modal',
	'restart-service',
	'toggle-service',
	'bulk-services',
	'save-service-config',
	'update-server-settings',
	'server-maintenance',
	'reboot-server',
	'add-ip',
	'delete-ip',
	'add-package',
	'delete-package',
	'apply-updates',
	'add-access-key',
	'delete-access-key',
	'flush-mail-queue',
]);

const activeTab = ref(props.initialTab || 'services');
const confirmReboot = ref(false);
const selectedServices = ref([]);
const bulkAction = ref('');
const editingService = ref(null);
const serviceConfigDraft = ref('');
const diagnosticTab = ref('cpu');
const logQuery = ref('');

const cliCommands = ref([]);
const cliLoading = ref(false);
const cliSearch = ref('');
const cliCategory = ref('all');
const inspectedCli = ref(null);

watch(
	() => props.initialTab,
	(next) => {
		if (next) activeTab.value = next;
	},
);

async function openCliTab() {
	activeTab.value = 'cli';
	if (cliCommands.value.length > 0) return;
	cliLoading.value = true;
	const res = await apiGetCliCatalog();
	cliLoading.value = false;
	if (res.ok && Array.isArray(res.commands)) {
		cliCommands.value = res.commands;
	}
}

async function inspectCommand(cmdName) {
	const res = await apiInspectCli(cmdName);
	if (res.ok) {
		inspectedCli.value = {
			name: res.name,
			category: res.category,
			relativePath: `bin/${res.name}`,
			header: res.header,
		};
	}
}

const cliCategories = computed(() => {
	const set = new Set(cliCommands.value.map((c) => c.category));
	return [...set].sort();
});

const filteredCliCommands = computed(() => {
	const q = cliSearch.value.trim().toLowerCase();
	return cliCommands.value.filter((c) => {
		const catOk = cliCategory.value === 'all' || c.category === cliCategory.value;
		const textOk =
			!q ||
			c.name.toLowerCase().includes(q) ||
			c.summary.toLowerCase().includes(q) ||
			c.category.toLowerCase().includes(q);
		return catOk && textOk;
	});
});

const diagnosticTabs = [
	{ id: 'cpu', label: 'CPU' },
	{ id: 'mem', label: 'Memory' },
	{ id: 'disk', label: 'Disk' },
	{ id: 'net', label: 'Network' },
	{ id: 'web', label: 'Web' },
	{ id: 'dns', label: 'DNS' },
	{ id: 'mail', label: 'Mail' },
	{ id: 'db', label: 'DB' },
];

const pendingUpdatesCount = computed(
	() => props.state.systemUpdates.filter((u) => u.status === 'update-available').length,
);

const mailQueueCount = computed(() => (props.state.mailQueue || []).length);

const installedServices = computed(() =>
	(props.state.services || []).filter((s) => s.status !== 'not-installed'),
);

const allServicesSelected = computed(
	() =>
		installedServices.value.length > 0 &&
		selectedServices.value.length === installedServices.value.length,
);

function serviceDotClass(status) {
	if (status === 'running') return 'is-up';
	if (status === 'not-installed') return 'is-muted';
	return 'is-down';
}

function serviceBadgeClass(status) {
	if (status === 'running') return 'sp-status-ok';
	if (status === 'failed') return 'sp-status-err';
	if (status === 'not-installed') return 'sp-status-muted';
	return 'sp-status-warn';
}

function serviceStatusLabel(status) {
	if (status === 'running') return 'Running';
	if (status === 'failed') return 'Failed';
	if (status === 'not-installed') return 'Not installed';
	return 'Stopped';
}

function toggleAllServices(event) {
	if (event.target.checked) {
		selectedServices.value = installedServices.value.map((s) => s.id);
	} else {
		selectedServices.value = [];
	}
}

function executeBulkAction() {
	if (!bulkAction.value || selectedServices.value.length === 0) return;
	emit('bulk-services', { ids: [...selectedServices.value], action: bulkAction.value });
	selectedServices.value = [];
	bulkAction.value = '';
}

function openServiceConfig(svc) {
	editingService.value = svc;
	serviceConfigDraft.value = svc.config || '';
}

function saveServiceConfig() {
	if (!editingService.value) return;
	emit('save-service-config', { id: editingService.value.id, config: serviceConfigDraft.value });
	editingService.value = null;
}

function handleConfirmReboot() {
	confirmReboot.value = false;
	emit('reboot-server');
}

const serverForm = reactive({
	host: props.state.host,
	...props.state.serverSettings,
});

function resetServerForm() {
	Object.assign(serverForm, {
		host: props.state.host,
		...props.state.serverSettings,
	});
}

watch(
	() => [props.state.host, props.state.serverSettings],
	() => {
		resetServerForm();
	},
);

function submitServerSettings() {
	emit('update-server-settings', { ...serverForm });
}

const ipForm = reactive({
	ip: '',
	iface: 'eth0',
	status: 'shared',
});

function submitNewIp() {
	emit('add-ip', { ...ipForm });
	ipForm.ip = '';
}

const pkgForm = reactive({
	name: '',
	diskQuota: '100 GB',
	bandwidth: '1 TB',
});

function submitNewPackage() {
	emit('add-package', { ...pkgForm });
	pkgForm.name = '';
}

const accessKeyForm = reactive({
	permissions: 'billing',
	comment: '',
});

function submitNewAccessKey() {
	emit('add-access-key', { ...accessKeyForm });
	accessKeyForm.comment = '';
}

const filteredLogs = computed(() => {
	const q = logQuery.value.trim().toLowerCase();
	if (!q) return props.state.auditLog;
	return props.state.auditLog.filter((item) => item.message.toLowerCase().includes(q));
});

const diagnosticOutput = computed(() => {
	const s = props.state;
	if (diagnosticTab.value === 'cpu') {
		return [
			`HOST: ${s.host}  KERNEL: ${s.kernel || 'Linux'}`,
			`LOAD AVERAGE: ${s.loadAverage}   CPU UTILIZATION: ${s.cpuUsagePct}%   UPTIME: ${s.uptime}`,
			`MODEL: ${s.cpuModel || 'Host CPU'} (${s.cpuCores || 1} cores)`,
			`ACTIVE DAEMONS: ${s.services.filter((x) => x.status === 'running').length} / ${s.services.length} running`,
		].join('\n');
	}
	if (diagnosticTab.value === 'mem') {
		const free = Math.max(0, (Number(s.memoryTotalGb) || 0) - (Number(s.memoryUsedGb) || 0)).toFixed(2);
		return [
			`MEM TOTAL: ${Number(s.memoryTotalGb || 0).toFixed(2)} GB   USED: ${Number(s.memoryUsedGb || 0).toFixed(2)} GB   AVAILABLE: ${free} GB`,
			`HOST OS: ${s.os}   SAMPLED: ${s.telemetrySampledAt || 'live'}`,
		].join('\n');
	}
	if (diagnosticTab.value === 'disk') {
		const avail = Math.max(0, (Number(s.diskTotalGb) || 0) - (Number(s.diskUsedGb) || 0)).toFixed(1);
		return [
			'MOUNT   SIZE      USED      AVAIL     USE%',
			`/       ${Number(s.diskTotalGb || 0).toFixed(1)}G    ${Number(s.diskUsedGb || 0).toFixed(1)}G    ${avail}G    ${s.diskPercent || 0}%`,
			`SYSTEM QUOTAS: ${s.serverSettings.systemQuota ? 'ENABLED' : 'DISABLED'}   BACKUP COMPRESSION: ${s.serverSettings.backupCompression}`,
		].join('\n');
	}
	if (diagnosticTab.value === 'net') {
		const liveNics = (s.liveNetworkInterfaces || []).map((n) => `${n.iface} (${n.ip || n.address}/${n.netmask})`).join(', ');
		return [
			`CONFIGURED PANEL IPS: ${s.systemIps.map((i) => `${i.iface} (${i.ip}/${i.netmask})`).join(', ') || 'none'}`,
			`LIVE HOST INTERFACES: ${liveNics || 'loopback only'}`,
			`ACTIVE FIREWALL RULES: ${s.firewallRules.filter((r) => r.enabled).length}   BANNED IPS: ${s.firewallBans.length}`,
		].join('\n');
	}
	if (diagnosticTab.value === 'web') {
		return [
			`NGINX PROXY + APACHE2 BACKEND · DEFAULT PHP CLI: ${s.serverSettings.phpCli}`,
			`ACTIVE WEB DOMAINS: ${s.domains.filter((d) => d.status === 'active').length}   TODAY VISITORS: ${s.visitorsToday}`,
			...s.domains.map((d) => `  - ${d.domain} [PHP ${d.phpVersion} | ${d.webTemplate || 'default'}] TLS:${d.ssl ? 'ON' : 'OFF'} IP:${d.ip}`),
		].join('\n');
	}
	if (diagnosticTab.value === 'dns') {
		return [
			`BIND9 AUTHORITATIVE SERVER · REMOTE CLUSTER: ${s.serverSettings.dnsClusterEnabled ? s.serverSettings.dnsClusterHost : 'STANDALONE'}`,
			`ZONES: ${s.domains.length}   RECORDS: ${s.dnsRecords.length}`,
			...s.dnsRecords.map((r) => `  - ${r.record}.${r.domain}  ${r.type}  ${r.value} (TTL ${r.ttl})`),
		].join('\n');
	}
	if (diagnosticTab.value === 'mail') {
		return [
			`EXIM4 + DOVECOT · WEBMAIL: ${s.serverSettings.webmail}`,
			`CLAMAV: ${s.serverSettings.clamavEnabled ? 'ACTIVE' : 'OFF'}   SPAMASSASSIN: ${s.serverSettings.spamassassinEnabled ? 'ACTIVE' : 'OFF'}   SMTP RELAY: ${s.serverSettings.smtpRelayEnabled ? s.serverSettings.smtpRelayHost : 'DIRECT'}`,
			`MAILBOXES: ${s.mailAccounts.length} active · MAIL QUEUE: ${(s.mailQueue || []).length} entries`,
		].join('\n');
	}
	return [
		`MARIADB 10.11 SERVER · PHPMYADMIN SSO: ${s.serverSettings.pmaSso ? 'ENABLED' : 'DISABLED'} (/${s.serverSettings.dbAlias})`,
		`DATABASES: ${s.databases.length} active`,
		...s.databases.map((db) => `  - ${db.name} (${db.user}@${db.host}) ${db.sizeMb} MB`),
	].join('\n');
});
</script>

<style scoped>
.sp-subview-stack {
	display: flex;
	flex-direction: column;
	gap: 14px;
}

.sp-server-toolbar {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
	flex-wrap: wrap;
	padding: 10px 14px;
}

.sp-server-tabs {
	display: flex;
	align-items: center;
	gap: 6px;
	flex-wrap: wrap;
}

.sp-server-tabs .is-tab-active {
	background-color: var(--sp-nav-active-bg);
	color: var(--sp-nav-active-text);
	border-color: var(--sp-border-strong);
}

.sp-count-dot {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	min-width: 18px;
	height: 18px;
	padding: 0 5px;
	border-radius: 999px;
	background-color: var(--sp-badge-warn-bg);
	color: var(--sp-badge-warn-text);
	font-size: 10.5px;
	font-weight: 700;
}

.sp-bulk-bar {
	display: inline-flex;
	align-items: center;
	gap: 6px;
}

.sp-input-sm {
	height: 29px;
	min-width: 150px;
	font-size: 12px;
	padding: 0 10px;
}

.sp-reboot-banner {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
	flex-wrap: wrap;
	border-color: var(--sp-badge-warn-text);
}

.sp-server-identity {
	display: flex;
	align-items: center;
	gap: 18px;
	padding: 16px 20px;
}

.sp-server-icon-badge {
	width: 52px;
	height: 52px;
	border-radius: 12px;
	background-color: var(--sp-surface-inner);
	border: 1px solid var(--sp-border);
	display: inline-flex;
	align-items: center;
	justify-content: center;
	font-size: 22px;
	color: var(--sp-text-secondary);
	flex-shrink: 0;
}

.sp-server-identity-body {
	flex: 1;
	min-width: 0;
}

.sp-server-hostname {
	margin: 0 0 8px;
	font-size: 20px;
	font-weight: 700;
	color: var(--sp-text);
	letter-spacing: -0.01em;
}

.sp-server-meta-grid {
	display: grid;
	grid-template-columns: repeat(4, minmax(0, 1fr));
	gap: 12px;
}

.sp-meta-label {
	font-size: 11.5px;
	color: var(--sp-text-muted);
}

.sp-meta-val {
	margin-top: 2px;
	font-size: 13px;
	font-weight: 600;
	color: var(--sp-text);
}

.sp-service-name-cell {
	display: inline-flex;
	align-items: center;
	gap: 9px;
}

.sp-svc-dot {
	width: 9px;
	height: 9px;
	border-radius: 999px;
	flex-shrink: 0;
}

.sp-svc-dot.is-up {
	background-color: #22c55e;
}

.sp-svc-dot.is-down {
	background-color: #ef4444;
}

.sp-svc-dot.is-muted {
	background-color: #64748b;
}

.sp-inline-form {
	display: flex;
	gap: 8px;
	flex-wrap: wrap;
	margin-top: 14px;
	padding-top: 12px;
	border-top: 1px solid var(--sp-border);
}

.sp-inline-form .sp-input {
	flex: 1;
	min-width: 140px;
}

.sp-diag-console {
	margin: 14px 0 0;
	padding: 14px 16px;
	border-radius: 8px;
	background-color: var(--sp-surface-inner);
	border: 1px solid var(--sp-border);
	color: var(--sp-text);
	font-size: 12.5px;
	line-height: 1.65;
	overflow-x: auto;
	white-space: pre-wrap;
}

@media (max-width: 1180px) {
	.sp-server-meta-grid {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
}

@media (max-width: 720px) {
	.sp-server-identity {
		flex-direction: column;
		align-items: flex-start;
	}
}
</style>
