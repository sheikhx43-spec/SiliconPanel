<!--
  docs/.vitepress/theme/components/dashboard/PanelActionModal.vue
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
		v-if="modalType"
		class="sp-modal-backdrop"
		role="dialog"
		aria-modal="true"
		:aria-label="modalTitle"
		@click.self="$emit('close')"
	>
		<div class="sp-modal" :class="{ 'sp-modal-wide': isWideModal }">
			<div class="sp-modal-header">
				<h2 class="sp-modal-title">{{ modalTitle }}</h2>
				<button type="button" class="sp-btn sp-btn-ghost sp-btn-sm" @click="$emit('close')" aria-label="Close modal">
					<i class="fa-solid fa-xmark" aria-hidden="true"></i>
				</button>
			</div>

			<div v-if="errorMsg" class="sp-error-banner" style="margin-bottom: 12px;">
				{{ errorMsg }}
			</div>

			<!-- NEW DOMAIN -->
			<form v-if="modalType === 'new-domain'" class="sp-form-grid" @submit.prevent="submitDomain">
				<div class="sp-field">
					<label for="dom-name">Domain Name</label>
					<input id="dom-name" v-model="form.domain" class="sp-input" type="text" placeholder="example.com" required />
				</div>
				<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
					<div class="sp-field">
						<label for="dom-php">PHP Runtime</label>
						<select id="dom-php" v-model="form.phpVersion" class="sp-input">
							<option value="8.3">PHP 8.3 (Default)</option>
							<option value="8.4">PHP 8.4</option>
							<option value="8.2">PHP 8.2</option>
						</select>
					</div>
					<div class="sp-field">
						<label for="dom-tpl">Web Template</label>
						<select id="dom-tpl" v-model="form.webTemplate" class="sp-input">
							<option value="default">default (NGINX + PHP-FPM)</option>
							<option value="hosting">hosting (FastCGI Cache)</option>
							<option value="php-fpm">php-fpm (Strict)</option>
							<option value="proxy-cache">proxy-cache (Static Edge)</option>
							<option value="nodejs">nodejs (Reverse Proxy)</option>
						</select>
					</div>
				</div>
				<div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px;">
					<button type="button" class="sp-btn sp-btn-ghost" @click="$emit('close')">Cancel</button>
					<button type="submit" class="sp-btn sp-btn-primary">Create Domain</button>
				</div>
			</form>

			<!-- EDIT DOMAIN -->
			<form v-else-if="modalType === 'edit-domain' && editingDomain" class="sp-form-grid" @submit.prevent="submitEditDomain">
				<div class="sp-field">
					<label>Domain</label>
					<input :value="editingDomain.domain" class="sp-input sp-mono" type="text" readonly />
				</div>
				<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
					<div class="sp-field">
						<label for="ed-dom-php">PHP Runtime</label>
						<select id="ed-dom-php" v-model="form.phpVersion" class="sp-input">
							<option value="8.4">PHP 8.4</option>
							<option value="8.3">PHP 8.3</option>
							<option value="8.2">PHP 8.2</option>
						</select>
					</div>
					<div class="sp-field">
						<label for="ed-dom-tpl">Web Template</label>
						<select id="ed-dom-tpl" v-model="form.webTemplate" class="sp-input">
							<option value="default">default</option>
							<option value="hosting">hosting</option>
							<option value="php-fpm">php-fpm</option>
							<option value="proxy-cache">proxy-cache</option>
							<option value="nodejs">nodejs</option>
						</select>
					</div>
				</div>
				<label class="sp-checkbox-label">
					<input v-model="form.domainSsl" type="checkbox" />
					<span>Enable SSL / Let's Encrypt TLS</span>
				</label>
				<div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px;">
					<button type="button" class="sp-btn sp-btn-ghost" @click="$emit('close')">Cancel</button>
					<button type="submit" class="sp-btn sp-btn-primary">Save Domain Settings</button>
				</div>
			</form>

			<!-- WEB TEMPLATES (v-change-web-domain-tpl) -->
			<form v-else-if="modalType === 'web-templates'" class="sp-form-grid" @submit.prevent="submitWebTemplate">
				<div class="sp-field">
					<label for="wt-domain">Target Web Domain</label>
					<select id="wt-domain" v-model="form.subParentId" class="sp-input sp-mono">
						<option v-for="d in state.domains" :key="d.id" :value="d.id">{{ d.domain }} ({{ d.webTemplate || 'default' }})</option>
					</select>
				</div>
				<div class="sp-field">
					<label for="wt-template">NGINX / Apache Web Template</label>
					<select id="wt-template" v-model="form.webTemplate" class="sp-input">
						<option value="default">default — Standard PHP-FPM Virtual Host</option>
						<option value="hosting">hosting — Optimized FastCGI Microcache</option>
						<option value="php-fpm">php-fpm — Direct PHP-FPM Socket</option>
						<option value="proxy-cache">proxy-cache — High-Traffic Static Edge</option>
						<option value="nodejs">nodejs — Upstream Reverse Proxy</option>
					</select>
				</div>
				<div class="sp-field">
					<label for="wt-php">PHP-FPM Backend Version</label>
					<select id="wt-php" v-model="form.phpVersion" class="sp-input">
						<option value="8.4">PHP 8.4</option>
						<option value="8.3">PHP 8.3 (Default)</option>
						<option value="8.2">PHP 8.2</option>
					</select>
				</div>
				<div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px;">
					<button type="button" class="sp-btn sp-btn-ghost" @click="$emit('close')">Cancel</button>
					<button type="submit" class="sp-btn sp-btn-primary">Apply Template</button>
				</div>
			</form>

			<!-- NEW DATABASE -->
			<form v-else-if="modalType === 'new-database'" class="sp-form-grid" @submit.prevent="submitDatabase">
				<div class="sp-field">
					<label for="db-name">Database Name</label>
					<input id="db-name" v-model="form.dbName" class="sp-input sp-mono" type="text" placeholder="admin_analytics_v2" required />
				</div>
				<div class="sp-field">
					<label for="db-user">Database User</label>
					<input id="db-user" v-model="form.dbUser" class="sp-input sp-mono" type="text" placeholder="admin_usr" required />
				</div>
				<div class="sp-field">
					<label for="db-pass">Database Password (optional)</label>
					<input id="db-pass" v-model="form.dbPassword" class="sp-input sp-mono" type="password" placeholder="Auto-generated if left blank" />
				</div>
				<div class="sp-field">
					<label for="db-engine">Engine</label>
					<select id="db-engine" v-model="form.dbEngine" class="sp-input">
						<option value="MariaDB 10.11">MariaDB 10.11</option>
						<option value="MySQL 8.0">MySQL 8.0</option>
						<option value="PostgreSQL 16">PostgreSQL 16</option>
					</select>
				</div>
				<div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px;">
					<button type="button" class="sp-btn sp-btn-ghost" @click="$emit('close')">Cancel</button>
					<button type="submit" class="sp-btn sp-btn-primary">Create Database</button>
				</div>
			</form>

			<!-- NEW MAIL -->
			<form v-else-if="modalType === 'new-mail'" class="sp-form-grid" @submit.prevent="submitMail">
				<div class="sp-field">
					<label for="mail-local">Account Name</label>
					<input id="mail-local" v-model="form.mailLocal" class="sp-input sp-mono" type="text" placeholder="support" required />
				</div>
				<div class="sp-field">
					<label for="mail-domain">Domain</label>
					<select id="mail-domain" v-model="form.mailDomain" class="sp-input sp-mono">
						<option v-for="d in (state.mailDomains || state.domains)" :key="d.id" :value="d.domain">{{ d.domain }}</option>
					</select>
				</div>
				<div class="sp-field">
					<label for="mail-pass">Mailbox Password (min 8 chars)</label>
					<input id="mail-pass" v-model="form.mailPassword" class="sp-input sp-mono" type="password" placeholder="Enter Roundcube login password" required />
				</div>
				<div class="sp-field">
					<label for="mail-quota">Quota (MB)</label>
					<input id="mail-quota" v-model.number="form.mailQuota" class="sp-input sp-mono" type="number" min="256" step="256" />
				</div>
				<div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px;">
					<button type="button" class="sp-btn sp-btn-ghost" @click="$emit('close')">Cancel</button>
					<button type="submit" class="sp-btn sp-btn-primary">Create Mailbox</button>
				</div>
			</form>

			<!-- NEW FILE / FOLDER -->
			<form v-else-if="modalType === 'new-file' || modalType === 'new-folder'" class="sp-form-grid" @submit.prevent="submitFileOrFolder">
				<div class="sp-field">
					<label for="fs-name">{{ modalType === 'new-folder' ? 'Folder Name' : 'File Name' }}</label>
					<input id="fs-name" v-model="form.fileName" class="sp-input sp-mono" type="text" :placeholder="modalType === 'new-folder' ? 'uploads' : 'config.json'" required />
				</div>
				<div v-if="modalType === 'new-file'" class="sp-field">
					<label for="fs-content">Initial Content</label>
					<textarea id="fs-content" v-model="form.fileContent" class="sp-textarea" placeholder="// File contents"></textarea>
				</div>
				<div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px;">
					<button type="button" class="sp-btn sp-btn-ghost" @click="$emit('close')">Cancel</button>
					<button type="submit" class="sp-btn sp-btn-primary">Create</button>
				</div>
			</form>

			<!-- EDIT FILE -->
			<form v-else-if="modalType === 'edit-file' && editingFile" class="sp-form-grid" @submit.prevent="submitEditFile">
				<div class="sp-field">
					<label for="edit-fs-content" class="sp-mono">{{ editingFile.path || editingFile.name }}</label>
					<textarea id="edit-fs-content" v-model="form.fileContent" class="sp-textarea"></textarea>
				</div>
				<div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px;">
					<button type="button" class="sp-btn sp-btn-ghost" @click="$emit('close')">Cancel</button>
					<button type="submit" class="sp-btn sp-btn-primary">Save Changes</button>
				</div>
			</form>

			<!-- NEW FIREWALL RULE -->
			<form v-else-if="modalType === 'new-firewall'" class="sp-form-grid" @submit.prevent="submitFirewall">
				<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
					<div class="sp-field">
						<label for="fw-action">Action</label>
						<select id="fw-action" v-model="form.fwAction" class="sp-input">
							<option value="ACCEPT">ACCEPT</option>
							<option value="DROP">DROP</option>
						</select>
					</div>
					<div class="sp-field">
						<label for="fw-proto">Protocol</label>
						<select id="fw-proto" v-model="form.fwProtocol" class="sp-input">
							<option value="TCP">TCP</option>
							<option value="UDP">UDP</option>
							<option value="ICMP">ICMP</option>
						</select>
					</div>
				</div>
				<div class="sp-field">
					<label for="fw-port">Port</label>
					<input id="fw-port" v-model="form.fwPort" class="sp-input sp-mono" type="text" placeholder="8080" required />
				</div>
				<div class="sp-field">
					<label for="fw-source">Source CIDR</label>
					<input id="fw-source" v-model="form.fwSource" class="sp-input sp-mono" type="text" placeholder="0.0.0.0/0" />
				</div>
				<div class="sp-field">
					<label for="fw-comment">Comment</label>
					<input id="fw-comment" v-model="form.fwComment" class="sp-input" type="text" placeholder="Node API Gateway" />
				</div>
				<div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px;">
					<button type="button" class="sp-btn sp-btn-ghost" @click="$emit('close')">Cancel</button>
					<button type="submit" class="sp-btn sp-btn-primary">Add Rule</button>
				</div>
			</form>

			<!-- APP INSTALLER -->
			<form v-else-if="modalType === 'app-installer'" class="sp-form-grid" @submit.prevent="submitAppInstaller">
				<div class="sp-field">
					<label for="app-name">Quick-Install Application</label>
					<select id="app-name" v-model="form.appName" class="sp-input">
						<option value="WordPress">WordPress (PHP 8.3 + FastCGI)</option>
						<option value="Laravel">Laravel (PHP 8.3)</option>
						<option value="NextCloud">NextCloud</option>
						<option value="Drupal">Drupal</option>
						<option value="PrestaShop">PrestaShop</option>
					</select>
				</div>
				<div class="sp-field">
					<label for="app-domain">Target Domain</label>
					<select id="app-domain" v-model="form.selectedDomain" class="sp-input sp-mono">
						<option v-for="d in state.domains" :key="d.id" :value="d.domain">{{ d.domain }}</option>
					</select>
				</div>
				<div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px;">
					<button type="button" class="sp-btn sp-btn-ghost" @click="$emit('close')">Cancel</button>
					<button type="submit" class="sp-btn sp-btn-primary">Install Application</button>
				</div>
			</form>

			<!-- SITE STATISTICS -->
			<div v-else-if="modalType === 'site-statistics'" class="sp-form-grid">
				<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px;">
					<div class="sp-feed-item" style="cursor: default; padding: 10px 12px;">
						<div class="sp-kpi-label">VISITORS TODAY</div>
						<div class="sp-mono" style="margin-top: 4px; font-size: 18px; font-weight: 700;">{{ siteStats.totalVisitors }}</div>
					</div>
					<div class="sp-feed-item" style="cursor: default; padding: 10px 12px;">
						<div class="sp-kpi-label">BANDWIDTH</div>
						<div class="sp-mono" style="margin-top: 4px; font-size: 18px; font-weight: 700;">{{ siteStats.totalBandwidthGb }} GB</div>
					</div>
					<div class="sp-feed-item" style="cursor: default; padding: 10px 12px;">
						<div class="sp-kpi-label">ACTIVE SITES</div>
						<div class="sp-mono" style="margin-top: 4px; font-size: 18px; font-weight: 700;">{{ siteStats.activeSites }}</div>
					</div>
				</div>
				<div class="sp-table-wrap">
					<table class="sp-table">
						<thead>
							<tr>
								<th>Domain</th>
								<th>Visits Today</th>
								<th>Bandwidth</th>
								<th>Disk</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="row in siteStats.rows" :key="row.id">
								<td class="sp-mono" style="font-weight: 600;">{{ row.domain }}</td>
								<td class="sp-mono">{{ row.visitorsToday }}</td>
								<td class="sp-mono">{{ row.bandwidthGb }} GB</td>
								<td class="sp-mono">{{ row.diskGb }} GB</td>
							</tr>
						</tbody>
					</table>
				</div>
				<div style="display: flex; justify-content: flex-end; gap: 8px;">
					<button type="button" class="sp-btn sp-btn-ghost" @click="$emit('open-telemetry')">
						Open Telemetry
					</button>
					<button type="button" class="sp-btn sp-btn-primary" @click="$emit('close')">Done</button>
				</div>
			</div>

			<!-- FTP ACCOUNTS (Full CRUD) -->
			<div v-else-if="modalType === 'ftp-accounts'" class="sp-form-grid">
				<div class="sp-table-wrap">
					<table class="sp-table" data-testid="ftp-accounts-table">
						<thead>
							<tr>
								<th>Username</th>
								<th>Domain</th>
								<th>Home Path</th>
								<th style="text-align: right;">Action</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="ftp in state.ftpAccounts" :key="ftp.id">
								<td class="sp-mono" style="font-weight: 600;">{{ ftp.username }}</td>
								<td class="sp-mono">{{ ftp.domain }}</td>
								<td class="sp-mono" style="font-size: 11.5px; word-break: break-all;">{{ ftp.path }}</td>
								<td style="text-align: right;">
									<button
										type="button"
										class="sp-btn sp-btn-ghost sp-btn-sm"
										@click="$emit('delete-ftp', ftp.id)"
										:aria-label="`Delete FTP account ${ftp.username}`"
									>
										Delete
									</button>
								</td>
							</tr>
							<tr v-if="!state.ftpAccounts.length">
								<td colspan="4" style="text-align: center; padding: 18px;">No FTP accounts configured.</td>
							</tr>
						</tbody>
					</table>
				</div>
				<form class="sp-form-grid" style="padding-top: 10px; border-top: 1px solid var(--sp-border);" @submit.prevent="submitFtp">
					<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
						<input v-model="form.ftpUsername" class="sp-input sp-mono" type="text" placeholder="admin_deploy" aria-label="FTP username" required />
						<select v-model="form.selectedDomain" class="sp-input sp-mono" aria-label="FTP domain">
							<option v-for="d in state.domains" :key="d.id" :value="d.domain">{{ d.domain }}</option>
						</select>
					</div>
					<div style="display: grid; grid-template-columns: 1.3fr 1fr; gap: 8px;">
						<input v-model="form.ftpPath" class="sp-input sp-mono" type="text" placeholder="/home/admin/web/..." aria-label="FTP home path" />
						<input v-model="form.ftpPassword" class="sp-input sp-mono" type="password" minlength="8" placeholder="FTP password (min 8 chars)" aria-label="FTP password" required />
					</div>
					<div style="display: flex; justify-content: flex-end; gap: 8px;">
						<button type="button" class="sp-btn sp-btn-ghost" @click="$emit('close')">Close</button>
						<button type="submit" class="sp-btn sp-btn-primary">Add FTP Account</button>
					</div>
				</form>
			</div>

			<!-- BACKUP MANAGER (Real .spb.gz Archives: Create, Download, Restore, Delete) -->
			<div v-else-if="modalType === 'backup-manager'" class="sp-form-grid">
				<div class="sp-table-wrap">
					<table class="sp-table" data-testid="backups-table">
						<thead>
							<tr>
								<th>Archive</th>
								<th>Size</th>
								<th>Created</th>
								<th style="text-align: right;">Actions</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="bkp in state.backups" :key="bkp.id">
								<td class="sp-mono" style="font-size: 11.5px;">{{ bkp.filename }}</td>
								<td class="sp-mono">{{ bkp.size }}</td>
								<td class="sp-mono" style="font-size: 11.5px;">{{ bkp.createdAt }}</td>
								<td style="text-align: right;">
									<div style="display: inline-flex; gap: 6px;">
										<a
											class="sp-btn sp-btn-ghost sp-btn-sm"
											style="text-decoration: none;"
											:href="`/api/panel/backups/${encodeURIComponent(bkp.id)}/download`"
											:download="bkp.filename"
											:aria-label="`Download backup ${bkp.filename}`"
										>
											Download
										</a>
										<button
											type="button"
											class="sp-btn sp-btn-ghost sp-btn-sm"
											@click="$emit('restore-backup', bkp.id)"
											:aria-label="`Restore backup ${bkp.filename}`"
										>
											Restore
										</button>
										<button
											type="button"
											class="sp-btn sp-btn-ghost sp-btn-sm"
											@click="$emit('delete-backup', bkp.id)"
											:aria-label="`Delete backup ${bkp.filename}`"
										>
											Delete
										</button>
									</div>
								</td>
							</tr>
							<tr v-if="!state.backups.length">
								<td colspan="4" style="text-align: center; padding: 18px;">No backup archives stored yet.</td>
							</tr>
						</tbody>
					</table>
				</div>
				<div style="display: flex; justify-content: flex-end; gap: 8px;">
					<button type="button" class="sp-btn sp-btn-ghost" @click="$emit('close')">Close</button>
					<button type="button" class="sp-btn sp-btn-primary" @click="$emit('create-backup')">
						Create Snapshot Now
					</button>
				</div>
			</div>

			<!-- USERS -->
			<div v-else-if="modalType === 'users'" class="sp-form-grid">
				<div class="sp-table-wrap">
					<table class="sp-table">
						<thead>
							<tr>
								<th>User</th>
								<th>Role</th>
								<th>Status</th>
								<th style="text-align: right;">Actions</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="usr in state.users" :key="usr.id">
								<td>
									<div class="sp-mono" style="font-weight: 600;">{{ usr.username }}</div>
									<div class="sp-mono" style="font-size: 11px; color: var(--sp-text-muted);">{{ usr.email }}</div>
								</td>
								<td class="sp-mono" style="font-size: 12px;">{{ usr.role }}</td>
								<td>
									<span class="sp-status-text" :class="usr.status === 'active' ? 'sp-status-ok' : 'sp-status-warn'">
										{{ usr.status === 'active' ? 'Active' : 'Suspended' }}
									</span>
								</td>
								<td style="text-align: right;">
									<div v-if="usr.username !== 'admin'" style="display: inline-flex; gap: 6px;">
										<button
											type="button"
											class="sp-btn sp-btn-ghost sp-btn-sm"
											@click="$emit('toggle-user', usr.id)"
											:aria-label="`${usr.status === 'active' ? 'Suspend' : 'Activate'} user ${usr.username}`"
										>
											{{ usr.status === 'active' ? 'Suspend' : 'Activate' }}
										</button>
										<button
											type="button"
											class="sp-btn sp-btn-ghost sp-btn-sm"
											@click="$emit('delete-user', usr.id)"
											:aria-label="`Delete user ${usr.username}`"
										>
											Delete
										</button>
									</div>
									<span v-else class="sp-mono" style="font-size: 11.5px; color: var(--sp-text-muted);">Root</span>
								</td>
							</tr>
						</tbody>
					</table>
				</div>
				<form class="sp-form-grid" @submit.prevent="submitUser" style="padding-top: 10px; border-top: 1px solid var(--sp-border);">
					<div style="display: grid; grid-template-columns: 1fr 1.2fr 115px; gap: 8px;">
						<input v-model="form.userUsername" class="sp-input" style="min-width: 0;" type="text" placeholder="username" aria-label="New username" required />
						<input v-model="form.userEmail" class="sp-input" style="min-width: 0;" type="email" placeholder="user@example.com" aria-label="New user email" required />
						<select v-model="form.userRole" class="sp-input" style="min-width: 0;" aria-label="New user role">
							<option value="User">User</option>
							<option value="Administrator">Admin</option>
						</select>
					</div>
					<input
						v-model="form.userPassword"
						class="sp-input sp-mono"
						type="password"
						placeholder="Login password (optional, min 8 chars to enable panel sign-in)"
						aria-label="New user password"
					/>
					<div style="display: flex; justify-content: flex-end; gap: 8px;">
						<button type="button" class="sp-btn sp-btn-ghost" @click="$emit('close')">Close</button>
						<button type="submit" class="sp-btn sp-btn-primary">Add User</button>
					</div>
				</form>
			</div>

			<!-- CRON JOBS -->
			<div v-else-if="modalType === 'cron-jobs'" class="sp-form-grid">
				<div class="sp-table-wrap">
					<table class="sp-table">
						<thead>
							<tr>
								<th>Schedule</th>
								<th>Command</th>
								<th>State</th>
								<th style="text-align: right;">Actions</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="job in state.cronJobs" :key="job.id">
								<td class="sp-mono" style="white-space: nowrap; font-weight: 600;">{{ job.schedule }}</td>
								<td>
									<div style="font-size: 12.5px; font-weight: 600;">{{ job.label }}</div>
									<div class="sp-mono" style="font-size: 11px; color: var(--sp-text-muted); word-break: break-all;">{{ job.command }}</div>
								</td>
								<td>
									<span class="sp-status-text" :class="job.status === 'active' ? 'sp-status-ok' : 'sp-status-warn'">
										{{ job.status === 'active' ? 'Active' : 'Paused' }}
									</span>
								</td>
								<td style="text-align: right;">
									<div style="display: inline-flex; gap: 6px;">
										<button
											type="button"
											class="sp-btn sp-btn-ghost sp-btn-sm"
											@click="$emit('toggle-cron', job.id)"
											:aria-label="`${job.status === 'active' ? 'Pause' : 'Resume'} cron job ${job.label}`"
										>
											{{ job.status === 'active' ? 'Pause' : 'Resume' }}
										</button>
										<button
											type="button"
											class="sp-btn sp-btn-ghost sp-btn-sm"
											@click="$emit('delete-cron', job.id)"
											:aria-label="`Delete cron job ${job.label}`"
										>
											Delete
										</button>
									</div>
								</td>
							</tr>
							<tr v-if="!(state.cronJobs && state.cronJobs.length)">
								<td colspan="4" style="text-align: center; padding: 18px;">No cron jobs scheduled yet.</td>
							</tr>
						</tbody>
					</table>
				</div>
				<form class="sp-form-grid" @submit.prevent="submitCron" style="padding-top: 10px; border-top: 1px solid var(--sp-border);">
					<div style="display: grid; grid-template-columns: 140px 1fr; gap: 8px;">
						<input v-model="form.cronSchedule" class="sp-input sp-mono" style="min-width: 0;" type="text" placeholder="*/5 * * * *" aria-label="Cron schedule" required />
						<input v-model="form.cronLabel" class="sp-input" style="min-width: 0;" type="text" placeholder="Task label (e.g. Queue Worker)" aria-label="Cron job label" />
					</div>
					<input v-model="form.cronCommand" class="sp-input sp-mono" style="min-width: 0;" type="text" placeholder="php /home/admin/web/example.com/artisan schedule:run" aria-label="Cron command" required />
					<div style="display: flex; justify-content: flex-end; gap: 8px;">
						<button type="button" class="sp-btn sp-btn-ghost" @click="$emit('close')">Close</button>
						<button type="submit" class="sp-btn sp-btn-primary">Add Cron Job</button>
					</div>
				</form>
			</div>

			<!-- SUBDOMAINS -->
			<form v-else-if="modalType === 'subdomains'" class="sp-form-grid" @submit.prevent="submitSubdomain">
				<div class="sp-field">
					<label for="sub-parent">Parent Domain</label>
					<select id="sub-parent" v-model="form.subParentId" class="sp-input sp-mono">
						<option v-for="d in state.domains" :key="d.id" :value="d.id">{{ d.domain }}</option>
					</select>
				</div>
				<div class="sp-field">
					<label for="sub-prefix">Subdomain Prefix</label>
					<input id="sub-prefix" v-model="form.subPrefix" class="sp-input sp-mono" type="text" placeholder="staging" required />
				</div>
				<div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px;">
					<button type="button" class="sp-btn sp-btn-ghost" @click="$emit('close')">Cancel</button>
					<button type="submit" class="sp-btn sp-btn-primary">Create Subdomain</button>
				</div>
			</form>

			<!-- DNS SETTINGS (Full CRUD) -->
			<div v-else-if="modalType === 'dns-settings'" class="sp-form-grid">
				<div class="sp-table-wrap">
					<table class="sp-table" data-testid="dns-records-table">
						<thead>
							<tr>
								<th>Record</th>
								<th>Type</th>
								<th>Value</th>
								<th style="text-align: right;">Action</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="rec in state.dnsRecords" :key="rec.id">
								<td class="sp-mono">{{ rec.record }}.{{ rec.domain }}</td>
								<td class="sp-mono">{{ rec.type }}</td>
								<td class="sp-mono" style="word-break: break-all;">{{ rec.value }}</td>
								<td style="text-align: right;">
									<button
										type="button"
										class="sp-btn sp-btn-ghost sp-btn-sm"
										@click="$emit('delete-dns', rec.id)"
										:aria-label="`Delete DNS record ${rec.record}.${rec.domain}`"
									>
										Delete
									</button>
								</td>
							</tr>
							<tr v-if="!(state.dnsRecords && state.dnsRecords.length)">
								<td colspan="4" style="text-align: center; padding: 18px;">No DNS records configured yet.</td>
							</tr>
						</tbody>
					</table>
				</div>
				<form class="sp-form-grid" @submit.prevent="submitDns" style="padding-top: 8px; border-top: 1px solid var(--sp-border);">
					<select v-model="form.selectedDomain" class="sp-input sp-mono" aria-label="DNS zone domain">
						<option v-for="d in state.domains" :key="d.id" :value="d.domain">{{ d.domain }}</option>
					</select>
					<div style="display: grid; grid-template-columns: 1fr 100px 1.3fr; gap: 8px;">
						<input v-model="form.dnsRecord" class="sp-input sp-mono" style="min-width: 0;" type="text" placeholder="cdn" aria-label="DNS host" required />
						<select v-model="form.dnsType" class="sp-input" style="min-width: 0;" aria-label="DNS record type">
							<option value="A">A</option>
							<option value="AAAA">AAAA</option>
							<option value="CNAME">CNAME</option>
							<option value="TXT">TXT</option>
							<option value="MX">MX</option>
							<option value="NS">NS</option>
						</select>
						<input v-model="form.dnsValue" class="sp-input sp-mono" style="min-width: 0;" type="text" placeholder="10.0.0.10" aria-label="DNS value" required />
					</div>
					<div style="display: flex; justify-content: flex-end; gap: 8px;">
						<button type="button" class="sp-btn sp-btn-ghost" @click="$emit('close')">Close</button>
						<button type="submit" class="sp-btn sp-btn-primary">Add Record</button>
					</div>
				</form>
			</div>

			<!-- REDIRECTS (Full CRUD) -->
			<div v-else-if="modalType === 'redirects'" class="sp-form-grid">
				<div class="sp-table-wrap">
					<table class="sp-table" data-testid="redirects-table">
						<thead>
							<tr>
								<th>Source</th>
								<th>Target</th>
								<th>Code</th>
								<th style="text-align: right;">Action</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="red in state.redirects" :key="red.id">
								<td class="sp-mono">{{ red.source }}</td>
								<td class="sp-mono">{{ red.target }}</td>
								<td class="sp-mono">{{ red.code }}</td>
								<td style="text-align: right;">
									<button
										type="button"
										class="sp-btn sp-btn-ghost sp-btn-sm"
										@click="$emit('delete-redirect', red.id)"
										:aria-label="`Delete redirect ${red.source}`"
									>
										Delete
									</button>
								</td>
							</tr>
							<tr v-if="!(state.redirects && state.redirects.length)">
								<td colspan="4" style="text-align: center; padding: 18px;">No URL redirects configured yet.</td>
							</tr>
						</tbody>
					</table>
				</div>
				<form class="sp-form-grid" @submit.prevent="submitRedirect" style="padding-top: 8px; border-top: 1px solid var(--sp-border);">
					<div class="sp-field">
						<label for="red-src">Source URL</label>
						<input id="red-src" v-model="form.redSource" class="sp-input sp-mono" type="text" placeholder="http://www.example.com" required />
					</div>
					<div style="display: grid; grid-template-columns: 1fr 110px; gap: 8px;">
						<div class="sp-field">
							<label for="red-tgt">Destination URL</label>
							<input id="red-tgt" v-model="form.redTarget" class="sp-input sp-mono" type="text" placeholder="https://example.com" required />
						</div>
						<div class="sp-field">
							<label for="red-code">HTTP Code</label>
							<select id="red-code" v-model="form.redCode" class="sp-input sp-mono">
								<option value="301">301</option>
								<option value="302">302</option>
							</select>
						</div>
					</div>
					<div style="display: flex; justify-content: flex-end; gap: 8px;">
						<button type="button" class="sp-btn sp-btn-ghost" @click="$emit('close')">Close</button>
						<button type="submit" class="sp-btn sp-btn-primary">Add Redirect</button>
					</div>
				</form>
			</div>

			<!-- ALERTS -->
			<div v-else-if="modalType === 'alerts'" class="sp-form-grid">
				<div v-for="alert in state.alerts" :key="alert.id" class="sp-feed-item" style="cursor: default;">
					<div style="display: flex; justify-content: space-between; align-items: center; gap: 10px;">
						<div class="sp-feed-title">{{ alert.title }}</div>
						<span class="sp-mono" style="font-size: 11px; color: var(--sp-text-muted);">{{ alert.time }}</span>
					</div>
					<div class="sp-feed-sub" style="margin-top: 5px;">{{ alert.detail }}</div>
					<div style="margin-top: 8px;">
						<button
							v-if="!alert.acknowledged"
							type="button"
							class="sp-btn sp-btn-ghost sp-btn-sm"
							@click="$emit('ack-alert', alert.id)"
						>
							Acknowledge
						</button>
						<span v-else class="sp-status-text sp-status-ok">Acknowledged</span>
					</div>
				</div>
				<div v-if="!(state.alerts && state.alerts.length)" class="sp-feed-item" style="cursor: default; text-align: center; color: var(--sp-text-muted);">
					No system alerts.
				</div>
				<div style="display: flex; justify-content: flex-end;">
					<button type="button" class="sp-btn sp-btn-primary" @click="$emit('close')">Close</button>
				</div>
			</div>

			<!-- ROOT ADMIN & SILICON EMPIRE CREDITS -->
			<div v-else-if="modalType === 'admin'" class="sp-form-grid">
				<div class="sp-feed-item" style="cursor: default; display: flex; align-items: center; gap: 12px;">
					<img
						:src="SILICON_LOGO_URL"
						alt="Silicon Panel logo"
						width="40"
						height="40"
						style="object-fit: contain; flex-shrink: 0;"
					/>
					<div>
						<div class="sp-feed-title">Silicon Panel · {{ sessionUser }}</div>
						<div class="sp-feed-sub" style="margin-top: 4px;">
							Node: {{ state.host }} ({{ state.os }})
						</div>
					</div>
				</div>
				<div class="sp-feed-item" style="cursor: default;">
					<div class="sp-feed-title">Product Identity &amp; Authorship</div>
					<p style="margin: 6px 0 0; font-size: 13px; color: var(--sp-text-secondary); line-height: 1.55;">
						<strong>Silicon Panel</strong> is developed and powered by <strong>Silicon Empire Ltd</strong>,
						authored by <strong>Md Mainul Hasan</strong> (GPLv3).
					</p>
				</div>
				<div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
					<button type="button" class="sp-btn sp-btn-ghost" @click="$emit('sign-out')">
						<i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i>
						<span>Sign Out</span>
					</button>
					<div style="display: flex; gap: 8px;">
						<a href="/docs/introduction/getting-started" class="sp-btn sp-btn-ghost" style="text-decoration: none;">
							Documentation
						</a>
						<button type="button" class="sp-btn sp-btn-primary" @click="$emit('close')">Done</button>
					</div>
				</div>
			</div>
		</div>
	</div>
</template>

<script setup>
import { computed, reactive, watch } from 'vue';
import { computeSiteStats, SILICON_LOGO_URL } from '../../lib/panelState.js';

const props = defineProps({
	modalType: { type: String, default: null },
	state: { type: Object, required: true },
	editingFile: { type: Object, default: null },
	editingDomain: { type: Object, default: null },
	errorMsg: { type: String, default: '' },
	sessionUser: { type: String, default: 'Root Admin' },
});

const emit = defineEmits([
	'close',
	'sign-out',
	'open-telemetry',
	'submit-domain',
	'submit-edit-domain',
	'submit-web-template',
	'submit-database',
	'submit-mail',
	'submit-file',
	'submit-edit-file',
	'submit-firewall',
	'submit-app-installer',
	'submit-ftp',
	'delete-ftp',
	'create-backup',
	'restore-backup',
	'delete-backup',
	'submit-subdomain',
	'submit-dns',
	'delete-dns',
	'submit-redirect',
	'delete-redirect',
	'ack-alert',
	'submit-user',
	'toggle-user',
	'delete-user',
	'submit-cron',
	'toggle-cron',
	'delete-cron',
]);

const siteStats = computed(() => computeSiteStats(props.state));

const form = reactive({
	domain: '',
	phpVersion: '8.3',
	webTemplate: 'default',
	domainSsl: true,
	dbName: '',
	dbUser: '',
	dbPassword: '',
	dbEngine: 'MariaDB 10.11',
	mailLocal: '',
	mailDomain: '',
	mailPassword: '',
	mailQuota: 2048,
	fileName: '',
	fileContent: '',
	fwAction: 'ACCEPT',
	fwProtocol: 'TCP',
	fwPort: '',
	fwSource: '0.0.0.0/0',
	fwComment: '',
	selectedDomain: '',
	appName: 'WordPress',
	ftpUsername: '',
	ftpPath: '',
	ftpPassword: '',
	subParentId: '',
	subPrefix: '',
	dnsRecord: '',
	dnsType: 'A',
	dnsValue: '',
	redSource: '',
	redTarget: '',
	redCode: '301',
	userUsername: '',
	userEmail: '',
	userPassword: '',
	userRole: 'User',
	cronSchedule: '*/15 * * * *',
	cronLabel: '',
	cronCommand: '',
});

watch(
	() => [props.modalType, props.editingFile, props.editingDomain],
	() => {
		form.domain = '';
		form.phpVersion = props.editingDomain?.phpVersion || '8.3';
		form.webTemplate = props.editingDomain?.webTemplate || 'default';
		form.domainSsl = props.editingDomain ? Boolean(props.editingDomain.ssl) : true;
		form.dbName = '';
		form.dbUser = '';
		form.dbPassword = '';
		form.mailLocal = '';
		form.mailPassword = '';
		form.fileName = '';
		form.fileContent = props.editingFile ? props.editingFile.content : '';
		form.fwAction = 'ACCEPT';
		form.fwProtocol = 'TCP';
		form.fwPort = '';
		form.fwSource = '0.0.0.0/0';
		form.fwComment = '';
		form.ftpUsername = '';
		form.ftpPath = '';
		form.ftpPassword = '';
		form.subPrefix = '';
		form.dnsRecord = '';
		form.dnsValue = '';
		form.redSource = '';
		form.redTarget = '';
		form.redCode = '301';
		form.userUsername = '';
		form.userEmail = '';
		form.userPassword = '';
		form.userRole = 'User';
		form.cronSchedule = '*/15 * * * *';
		form.cronLabel = '';
		form.cronCommand = '';
		if (props.state.domains.length) {
			form.mailDomain = props.state.mailDomains?.[0]?.domain || props.state.domains[0].domain;
			form.selectedDomain = props.state.domains[0].domain;
			form.subParentId = props.state.domains[0].id;
		}
	},
);

const wideModalTypes = new Set([
	'ftp-accounts',
	'backup-manager',
	'dns-settings',
	'redirects',
	'users',
	'cron-jobs',
	'site-statistics',
]);

const isWideModal = computed(() => wideModalTypes.has(props.modalType));

const modalTitle = computed(() => {
	const map = {
		'new-domain': 'Add Web Domain',
		'edit-domain': 'Edit Web Domain',
		'web-templates': 'Web Domain Templates',
		'new-database': 'Create MySQL Database',
		'new-mail': 'Configure Mail Account',
		'new-file': 'Create New File',
		'new-folder': 'Create New Directory',
		'edit-file': 'Edit File on Disk',
		'new-firewall': 'Add Firewall Rule',
		'app-installer': 'One-Click App Installer',
		'site-statistics': 'Site Statistics',
		'ftp-accounts': 'FTP Accounts',
		'backup-manager': 'Backup Manager',
		users: 'Panel Users',
		'cron-jobs': 'Cron Jobs',
		subdomains: 'Create Subdomain',
		'dns-settings': 'DNS Zone Settings',
		redirects: 'URL Redirects',
		alerts: 'System Alerts',
		admin: 'Root Admin · SILICON PANEL',
	};
	return map[props.modalType] || '';
});

function submitDomain() {
	emit('submit-domain', {
		domain: form.domain,
		phpVersion: form.phpVersion,
		webTemplate: form.webTemplate,
	});
}
function submitEditDomain() {
	if (!props.editingDomain) return;
	emit('submit-edit-domain', {
		id: props.editingDomain.id,
		phpVersion: form.phpVersion,
		webTemplate: form.webTemplate,
		ssl: form.domainSsl,
	});
}
function submitWebTemplate() {
	emit('submit-web-template', {
		domainId: form.subParentId,
		phpVersion: form.phpVersion,
		webTemplate: form.webTemplate,
	});
}
function submitDatabase() {
	emit('submit-database', {
		name: form.dbName,
		user: form.dbUser,
		password: form.dbPassword || undefined,
		engine: form.dbEngine,
	});
}
function submitMail() {
	emit('submit-mail', {
		localPart: form.mailLocal,
		domain: form.mailDomain,
		password: form.mailPassword,
		quotaMb: form.mailQuota,
	});
}
function submitFileOrFolder() {
	emit('submit-file', {
		name: form.fileName,
		type: props.modalType === 'new-folder' ? 'dir' : 'file',
		content: form.fileContent,
	});
}
function submitEditFile() {
	emit('submit-edit-file', {
		path: props.editingFile.path,
		content: form.fileContent,
	});
}
function submitFirewall() {
	emit('submit-firewall', {
		action: form.fwAction,
		protocol: form.fwProtocol,
		port: form.fwPort,
		source: form.fwSource || '0.0.0.0/0',
		comment: form.fwComment,
	});
}
function submitAppInstaller() {
	emit('submit-app-installer', { appName: form.appName, domain: form.selectedDomain });
}
function submitFtp() {
	emit('submit-ftp', {
		username: form.ftpUsername,
		domain: form.selectedDomain,
		path: form.ftpPath || `/home/admin/web/${form.selectedDomain}/public_html`,
		password: form.ftpPassword || undefined,
	});
	form.ftpUsername = '';
	form.ftpPath = '';
	form.ftpPassword = '';
}
function submitSubdomain() {
	emit('submit-subdomain', { domainId: form.subParentId, prefix: form.subPrefix });
}
function submitDns() {
	emit('submit-dns', {
		domain: form.selectedDomain,
		record: form.dnsRecord,
		type: form.dnsType,
		value: form.dnsValue,
	});
	form.dnsRecord = '';
	form.dnsValue = '';
}
function submitRedirect() {
	emit('submit-redirect', {
		source: form.redSource,
		target: form.redTarget,
		code: form.redCode,
	});
	form.redSource = '';
	form.redTarget = '';
}
function submitUser() {
	emit('submit-user', {
		username: form.userUsername,
		email: form.userEmail,
		role: form.userRole,
		password: form.userPassword || undefined,
	});
	form.userUsername = '';
	form.userEmail = '';
	form.userPassword = '';
}
function submitCron() {
	emit('submit-cron', {
		schedule: form.cronSchedule,
		label: form.cronLabel,
		command: form.cronCommand,
	});
	form.cronLabel = '';
	form.cronCommand = '';
}
</script>

<style scoped>
.sp-modal-wide {
	width: min(820px, 100%);
	max-width: 820px;
}
</style>
