<!--
  docs/.vitepress/theme/components/dashboard/PanelSubViews.vue
  SiliconPanel
  Created by MD MAINUL HASAN on 17/12/2026.
  Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.
  Website: https://siliconempire.co.uk/
  Privacy Policy: https://siliconempire.co.uk/privacy%20policy/
  Support: https://siliconempire.co.uk/support/
  License: GPLv3
-->
<template>
	<div class="sp-subview">
		<!-- FILE MANAGER (Real On-Disk Workspace confined to /home/<user>) -->
		<section
			v-if="activeView === 'files'"
			class="sp-card"
			:class="{ 'sp-dropzone-active': isDraggingFiles }"
			aria-label="File Manager"
			@dragenter.prevent="handleDragEnter"
			@dragover.prevent="handleDragOver"
			@dragleave.prevent="handleDragLeave"
			@drop.prevent="handleFileDrop"
		>
			<div class="sp-view-header">
				<div>
					<h1 class="sp-view-title">File Manager</h1>
					<p class="sp-view-sub sp-mono" data-testid="file-manager-path">{{ activeDir }}</p>
				</div>
				<div style="display: flex; gap: 8px; flex-wrap: wrap;">
					<input
						ref="uploadInputRef"
						type="file"
						multiple
						class="sp-sr-only"
						data-testid="file-upload-input"
						aria-label="Select files to upload"
						@change="handleFileInputChange"
					/>
					<button
						type="button"
						class="sp-btn sp-btn-ghost"
						:disabled="activeDir === homeRoot"
						@click="$emit('change-dir', homeRoot)"
					>
						<i class="fa-solid fa-house" aria-hidden="true"></i> Home
					</button>
					<button
						v-if="activeDir !== homeRoot"
						type="button"
						class="sp-btn sp-btn-ghost"
						@click="goUpDirectory"
					>
						<i class="fa-solid fa-arrow-up" aria-hidden="true"></i> Up
					</button>
					<button type="button" class="sp-btn sp-btn-ghost" @click="triggerArchiveDir">
						<i class="fa-solid fa-file-zipper" aria-hidden="true"></i> Archive Folder
					</button>
					<button
						type="button"
						class="sp-btn sp-btn-ghost"
						data-testid="toolbar-extract-btn"
						:disabled="Boolean(extractingFilePath)"
						@click="openToolbarExtractModal"
					>
						<i class="fa-solid fa-box-open" aria-hidden="true"></i> Extract / Unzip
					</button>
					<button type="button" class="sp-btn sp-btn-ghost" @click="$emit('open-modal', 'new-folder')">
						<i class="fa-solid fa-folder-plus" aria-hidden="true"></i> New Folder
					</button>
					<button type="button" class="sp-btn sp-btn-primary" @click="$emit('open-modal', 'new-file')">
						<i class="fa-solid fa-file-circle-plus" aria-hidden="true"></i> New File
					</button>
					<button
						type="button"
						class="sp-btn sp-btn-primary"
						data-testid="file-upload-btn"
						:disabled="fileUploadState.active"
						@click="triggerUploadPicker"
					>
						<i class="fa-solid fa-cloud-arrow-up" aria-hidden="true"></i>
						{{ fileUploadState.active ? `Uploading ${fileUploadState.percent}%` : 'Upload' }}
					</button>
				</div>
			</div>

			<!-- Drag-and-Drop Overlay Banner -->
			<div v-if="isDraggingFiles" class="sp-dropzone-banner" data-testid="file-dropzone-banner">
				<i class="fa-solid fa-cloud-arrow-up" aria-hidden="true"></i>
				<span>Drop files here to upload directly into <strong class="sp-mono">{{ activeDir }}</strong></span>
			</div>

			<!-- Live Streaming Upload Progress Indicator -->
			<div
				v-if="fileUploadState.active"
				class="sp-upload-progress"
				data-testid="file-upload-progress"
				role="progressbar"
				:aria-valuenow="fileUploadState.percent"
				aria-valuemin="0"
				aria-valuemax="100"
			>
				<div class="sp-upload-progress-head">
					<span class="sp-mono" style="font-size: 12.5px;">
						Uploading <strong>{{ fileUploadState.label }}</strong> into {{ activeDir }}
					</span>
					<span class="sp-mono" style="font-size: 12px; color: var(--sp-text-secondary);">
						{{ fileUploadState.percent }}%
						<template v-if="fileUploadState.totalBytes > 0">
							({{ formatUploadSize(fileUploadState.loadedBytes) }} / {{ formatUploadSize(fileUploadState.totalBytes) }})
						</template>
					</span>
				</div>
				<div class="sp-upload-progress-track">
					<div class="sp-upload-progress-fill" :style="{ width: `${fileUploadState.percent}%` }"></div>
				</div>
			</div>

			<!-- File Manager Upload / Extract Error Banner -->
			<div
				v-if="fileUploadState.error"
				class="sp-error-banner"
				style="margin-top: 12px; display: flex; align-items: center; justify-content: space-between; gap: 10px;"
				data-testid="file-manager-error"
				role="alert"
			>
				<span>{{ fileUploadState.error }}</span>
				<button type="button" class="sp-btn sp-btn-ghost sp-btn-sm" @click="$emit('clear-file-error')">
					Dismiss
				</button>
			</div>

			<!-- Inline Chmod Bar -->
			<form
				v-if="chmodTarget"
				class="sp-inline-bar"
				style="margin-top: 14px;"
				@submit.prevent="submitChmod"
			>
				<span class="sp-mono" style="font-size: 12.5px;">
					chmod <strong style="color: var(--sp-text);">{{ chmodTarget.name }}</strong>:
				</span>
				<input
					v-model="chmodMode"
					type="text"
					class="sp-input sp-mono"
					style="width: 110px;"
					placeholder="0644"
					aria-label="Octal permissions mode"
					required
				/>
				<button type="submit" class="sp-btn sp-btn-primary sp-btn-sm">Apply Mode</button>
				<button type="button" class="sp-btn sp-btn-ghost sp-btn-sm" @click="chmodTarget = null">Cancel</button>
			</form>

			<!-- Inline Extract Archive Bar -->
			<form
				v-if="extractTarget"
				class="sp-inline-bar"
				style="margin-top: 14px; flex-wrap: wrap;"
				data-testid="extract-inline-bar"
				@submit.prevent="submitExtract"
			>
				<span class="sp-mono" style="font-size: 12.5px;">
					Extract <strong style="color: var(--sp-text);">{{ extractTarget.name }}</strong> to:
				</span>
				<input
					v-model="extractDestDir"
					type="text"
					class="sp-input sp-mono"
					style="flex: 1; min-width: 240px;"
					:placeholder="activeDir"
					aria-label="Extraction destination directory"
					data-testid="extract-dest-input"
					required
				/>
				<button
					type="submit"
					class="sp-btn sp-btn-primary sp-btn-sm"
					data-testid="extract-confirm-btn"
					:disabled="Boolean(extractingFilePath)"
				>
					{{ extractingFilePath ? 'Extracting...' : 'Extract Here' }}
				</button>
				<button type="button" class="sp-btn sp-btn-ghost sp-btn-sm" @click="extractTarget = null">Cancel</button>
			</form>

			<div class="sp-table-wrap" style="margin-top: 16px;">
				<table class="sp-table" data-testid="file-manager-table">
					<thead>
						<tr>
							<th>Name</th>
							<th>Permissions</th>
							<th>Size</th>
							<th>Modified</th>
							<th style="text-align: right;">Actions</th>
						</tr>
					</thead>
					<tbody>
						<tr v-for="file in realFiles" :key="file.path">
							<td class="sp-mono">
								<button
									v-if="file.type === 'dir'"
									type="button"
									class="sp-link-btn sp-mono"
									style="font-size: 13px; color: var(--sp-text);"
									@click="openFolder(file.path)"
								>
									<i class="fa-solid fa-folder" style="margin-right: 4px;" aria-hidden="true"></i>
									<span>{{ file.name }}/</span>
								</button>
								<span v-else>
									<i
										:class="isExtractableArchive(file.name) ? 'fa-regular fa-file-zipper' : 'fa-regular fa-file-code'"
										style="margin-right: 8px;"
										aria-hidden="true"
									></i>
									{{ file.name }}
								</span>
							</td>
							<td class="sp-mono">{{ file.permissions }}</td>
							<td class="sp-mono">{{ file.size }}</td>
							<td class="sp-mono">{{ file.modified }}</td>
							<td style="text-align: right;">
								<div style="display: inline-flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end;">
									<button
										v-if="file.type === 'dir'"
										type="button"
										class="sp-btn sp-btn-ghost sp-btn-sm"
										@click="openFolder(file.path)"
										:aria-label="`Open directory ${file.name}`"
									>
										Open
									</button>
									<button
										v-if="file.type === 'file' && isExtractableArchive(file.name)"
										type="button"
										class="sp-btn sp-btn-ghost sp-btn-sm"
										data-testid="extract-archive-btn"
										:disabled="extractingFilePath === file.path"
										@click="openExtract(file)"
										:aria-label="`Extract ${file.name}`"
									>
										{{ extractingFilePath === file.path ? 'Extracting...' : 'Extract' }}
									</button>
									<button
										v-if="file.type === 'file'"
										type="button"
										class="sp-btn sp-btn-ghost sp-btn-sm"
										@click="$emit('edit-file', file)"
										:aria-label="`Edit ${file.name}`"
									>
										Edit
									</button>
									<a
										v-if="file.type === 'file'"
										class="sp-btn sp-btn-ghost sp-btn-sm"
										style="text-decoration: none;"
										:href="`/api/panel/files/download?path=${encodeURIComponent(file.path)}`"
										:download="file.name"
										:aria-label="`Download ${file.name}`"
									>
										Download
									</a>
									<button
										type="button"
										class="sp-btn sp-btn-ghost sp-btn-sm"
										@click="openChmod(file)"
										:aria-label="`Chmod ${file.name}`"
									>
										Chmod
									</button>
									<button
										type="button"
										class="sp-btn sp-btn-ghost sp-btn-sm"
										@click="$emit('delete-file', file.path)"
										:aria-label="`Delete ${file.name}`"
									>
										Delete
									</button>
								</div>
							</td>
						</tr>
						<tr v-if="realFiles.length === 0">
							<td colspan="5" style="text-align: center; padding: 24px;">
								This directory is empty. Create a file/folder or drag &amp; drop files here to upload.
							</td>
						</tr>
					</tbody>
				</table>
			</div>

			<!-- Extract / Unzip Modal (Toolbar Picker) -->
			<div
				v-if="showExtractModal"
				class="sp-modal-backdrop"
				role="dialog"
				aria-modal="true"
				aria-labelledby="sp-extract-modal-title"
				data-testid="extract-modal"
				@click.self="closeToolbarExtractModal"
			>
				<div class="sp-modal">
					<div class="sp-modal-header">
						<h2 id="sp-extract-modal-title" class="sp-modal-title">Extract / Unzip Archive</h2>
						<button
							type="button"
							class="sp-icon-btn"
							aria-label="Close extract dialog"
							@click="closeToolbarExtractModal"
						>
							<i class="fa-solid fa-xmark" aria-hidden="true"></i>
						</button>
					</div>
					<form class="sp-form-grid" @submit.prevent="submitToolbarExtract">
						<div v-if="extractableArchives.length > 0" class="sp-field">
							<label for="sp-extract-select">Archives in {{ activeDir }}</label>
							<select
								id="sp-extract-select"
								v-model="extractModalSource"
								class="sp-input sp-mono"
								data-testid="extract-modal-select"
							>
								<option v-for="arch in extractableArchives" :key="arch.path" :value="arch.path">
									{{ arch.name }} ({{ arch.size }})
								</option>
							</select>
						</div>
						<p v-else class="sp-view-sub" style="margin: 0; font-size: 12.5px;">
							No <code>.zip</code>, <code>.tar</code>, <code>.tar.gz</code>, or <code>.tgz</code> archives found in
							<span class="sp-mono">{{ activeDir }}</span>. Upload an archive or enter its path below.
						</p>
						<div class="sp-field">
							<label for="sp-extract-source">Archive Path (.zip, .tar, .tar.gz, .tgz)</label>
							<input
								id="sp-extract-source"
								v-model="extractModalSource"
								type="text"
								class="sp-input sp-mono"
								:placeholder="`${activeDir}/archive.zip`"
								data-testid="extract-modal-source-input"
								required
							/>
						</div>
						<div class="sp-field">
							<label for="sp-extract-dest">Extract Into Directory</label>
							<input
								id="sp-extract-dest"
								v-model="extractModalDest"
								type="text"
								class="sp-input sp-mono"
								:placeholder="activeDir"
								data-testid="extract-modal-dest-input"
								required
							/>
						</div>
						<p class="sp-view-sub" style="margin: 0; font-size: 12px;">
							Archives are pre-scanned for Zip-Slip path traversal and symbolic links before extraction.
						</p>
						<div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px;">
							<button type="button" class="sp-btn sp-btn-ghost" @click="closeToolbarExtractModal">
								Cancel
							</button>
							<button
								type="submit"
								class="sp-btn sp-btn-primary"
								data-testid="extract-modal-confirm-btn"
								:disabled="Boolean(extractingFilePath) || !extractModalSource.trim()"
							>
								{{ extractingFilePath ? 'Extracting...' : 'Extract Archive' }}
							</button>
						</div>
					</form>
				</div>
			</div>
		</section>

		<!-- DATABASES -->
		<section v-else-if="activeView === 'databases'" class="sp-card" aria-label="MySQL Databases">
			<div class="sp-view-header">
				<div>
					<h1 class="sp-view-title">MySQL &amp; MariaDB Databases</h1>
					<p class="sp-view-sub">Manage databases, credentials, and host bindings ({{ state.databases.length }} active)</p>
				</div>
				<button type="button" class="sp-btn sp-btn-primary" @click="$emit('open-modal', 'new-database')">
					<i class="fa-solid fa-plus" aria-hidden="true"></i> Create Database
				</button>
			</div>

			<div class="sp-toolbar" style="margin-top: 16px;">
				<input
					v-model="dbQuery"
					type="search"
					class="sp-input"
					placeholder="Filter databases..."
					aria-label="Filter databases"
				/>
			</div>

			<!-- Inline Rotate DB Password Form -->
			<form
				v-if="rotatingDb"
				class="sp-inline-bar"
				style="margin-bottom: 12px;"
				@submit.prevent="submitDbPassword"
			>
				<span class="sp-mono" style="font-size: 12.5px;">
					New password for <strong>{{ rotatingDb.name }}</strong>:
				</span>
				<input
					v-model="newDbPassword"
					type="password"
					class="sp-input sp-mono"
					style="flex: 1; min-width: 180px;"
					placeholder="Min 8 characters"
					aria-label="New database password"
					required
				/>
				<button type="submit" class="sp-btn sp-btn-primary sp-btn-sm">Rotate Password</button>
				<button type="button" class="sp-btn sp-btn-ghost sp-btn-sm" @click="rotatingDb = null">Cancel</button>
			</form>

			<div class="sp-table-wrap">
				<table class="sp-table">
					<thead>
						<tr>
							<th>Database Name</th>
							<th>DB User</th>
							<th>Host</th>
							<th>Engine</th>
							<th>Size</th>
							<th style="text-align: right;">Actions</th>
						</tr>
					</thead>
					<tbody>
						<tr v-for="db in filteredDatabases" :key="db.id">
							<td class="sp-mono">{{ db.name }}</td>
							<td class="sp-mono">{{ db.user }}</td>
							<td class="sp-mono">{{ db.host }}</td>
							<td>{{ db.engine }}</td>
							<td class="sp-mono">{{ db.sizeMb }} MB</td>
							<td style="text-align: right;">
								<div style="display: inline-flex; gap: 6px;">
									<button
										type="button"
										class="sp-btn sp-btn-ghost sp-btn-sm"
										@click="openRotateDbPassword(db)"
										:aria-label="`Change password for database ${db.name}`"
									>
										Password
									</button>
									<button
										type="button"
										class="sp-btn sp-btn-ghost sp-btn-sm"
										@click="$emit('delete-database', db.id)"
										:aria-label="`Delete database ${db.name}`"
									>
										Delete
									</button>
								</div>
							</td>
						</tr>
						<tr v-if="filteredDatabases.length === 0">
							<td colspan="6" style="text-align: center; padding: 24px;">
								{{ dbQuery ? `No databases match "${dbQuery}".` : 'No databases created yet.' }}
							</td>
						</tr>
					</tbody>
				</table>
			</div>
		</section>

		<!-- DOMAINS -->
		<section v-else-if="activeView === 'domains'" class="sp-card" aria-label="Web Domains">
			<div class="sp-view-header">
				<div>
					<h1 class="sp-view-title">Web Domains</h1>
					<p class="sp-view-sub">NGINX + PHP-FPM virtual hosts, templates, and Let's Encrypt SSL certificates</p>
				</div>
				<button type="button" class="sp-btn sp-btn-primary" @click="$emit('open-modal', 'new-domain')">
					<i class="fa-solid fa-plus" aria-hidden="true"></i> Add Domain
				</button>
			</div>

			<div class="sp-toolbar" style="margin-top: 16px;">
				<input
					v-model="domainQuery"
					type="search"
					class="sp-input"
					placeholder="Search domains..."
					aria-label="Search domains"
				/>
				<div class="sp-segmented" role="group" aria-label="Domain status filter">
					<button
						type="button"
						class="sp-seg-btn"
						:class="{ 'is-active': domainFilter === 'all' }"
						@click="domainFilter = 'all'"
					>
						All
					</button>
					<button
						type="button"
						class="sp-seg-btn"
						:class="{ 'is-active': domainFilter === 'active' }"
						@click="domainFilter = 'active'"
					>
						Active
					</button>
					<button
						type="button"
						class="sp-seg-btn"
						:class="{ 'is-active': domainFilter === 'suspended' }"
						@click="domainFilter = 'suspended'"
					>
						Suspended
					</button>
				</div>
			</div>

			<div class="sp-table-wrap">
				<table class="sp-table">
					<thead>
						<tr>
							<th>Domain</th>
							<th>IP Address</th>
							<th>Runtime &amp; Template</th>
							<th>SSL</th>
							<th>Status</th>
							<th style="text-align: right;">Actions</th>
						</tr>
					</thead>
					<tbody>
						<tr v-for="dom in filteredDomains" :key="dom.id">
							<td>
								<div class="sp-mono" style="font-weight: 600;">{{ dom.domain }}</div>
								<div v-if="dom.subdomains.length" class="sp-mono" style="font-size: 11px; opacity: 0.75;">
									Subdomains: {{ dom.subdomains.join(', ') }}
								</div>
							</td>
							<td class="sp-mono">{{ dom.ip }}</td>
							<td class="sp-mono">PHP {{ dom.phpVersion }} · {{ dom.webTemplate || 'default' }}</td>
							<td>
								<button
									type="button"
									class="sp-btn sp-btn-ghost sp-btn-sm"
									@click="$emit('toggle-domain-ssl', dom.id)"
									:aria-label="`Toggle SSL for ${dom.domain}`"
								>
									{{ dom.ssl ? 'TLS Active' : 'Enable TLS' }}
								</button>
							</td>
							<td>
								<span
									class="sp-status-text"
									:class="dom.status === 'active' ? 'sp-status-ok' : 'sp-status-warn'"
								>
									{{ dom.status === 'active' ? 'Active' : 'Suspended' }}
								</span>
							</td>
							<td style="text-align: right;">
								<div style="display: inline-flex; gap: 6px;">
									<button
										type="button"
										class="sp-btn sp-btn-ghost sp-btn-sm"
										@click="$emit('edit-domain', dom)"
										:aria-label="`Edit ${dom.domain}`"
									>
										Edit
									</button>
									<button
										type="button"
										class="sp-btn sp-btn-ghost sp-btn-sm"
										@click="$emit('toggle-domain-status', dom.id)"
										:aria-label="`${dom.status === 'active' ? 'Suspend' : 'Unsuspend'} ${dom.domain}`"
									>
										{{ dom.status === 'active' ? 'Suspend' : 'Activate' }}
									</button>
									<button
										type="button"
										class="sp-btn sp-btn-ghost sp-btn-sm"
										@click="$emit('delete-domain', dom.id)"
										:aria-label="`Delete domain ${dom.domain}`"
									>
										Delete
									</button>
								</div>
							</td>
						</tr>
						<tr v-if="filteredDomains.length === 0">
							<td colspan="6" style="text-align: center; padding: 24px;">
								{{ domainQuery || domainFilter !== 'all' ? 'No domains match the current filter.' : 'No web domains configured yet.' }}
							</td>
						</tr>
					</tbody>
				</table>
			</div>
		</section>

		<!-- MAIL ACCOUNTS -->
		<MailManagementView
			v-else-if="activeView === 'mail'"
			:state="state"
			:mail-error="mailError"
			@add-mail-domain="$emit('add-mail-domain', $event)"
			@update-mail-domain="$emit('update-mail-domain', $event)"
			@toggle-mail-domain-status="$emit('toggle-mail-domain-status', $event)"
			@delete-mail-domain="$emit('delete-mail-domain', $event)"
			@bulk-mail-domains="$emit('bulk-mail-domains', $event)"
			@add-mail-account="$emit('add-mail-account', $event)"
			@update-mail-account="$emit('update-mail-account', $event)"
			@toggle-mail-status="$emit('toggle-mail-status', $event)"
			@delete-mail="$emit('delete-mail', $event)"
			@bulk-mail-accounts="$emit('bulk-mail-accounts', $event)"
			@mark-mail-read="$emit('mark-mail-read', $event)"
			@webmail-login="$emit('webmail-login', $event)"
		/>

		<!-- TELEMETRY (Real OS Metrics + Accurate Service States) -->
		<section v-else-if="activeView === 'telemetry'" class="sp-subview-stack">
			<div class="sp-kpi-grid">
				<article class="sp-kpi-card">
					<div class="sp-kpi-label">CPU UTILIZATION</div>
					<div class="sp-kpi-value">{{ state.cpuUsagePct }}%</div>
					<div class="sp-kpi-bottom">
						<div class="sp-progress-track">
							<div class="sp-progress-fill" :style="{ width: `${Math.min(100, state.cpuUsagePct || 0)}%` }"></div>
						</div>
						<div class="sp-mono" style="font-size: 11px; margin-top: 6px; color: var(--sp-text-muted);">
							{{ state.cpuCores || 1 }} cores · Load {{ state.loadAverage }}
						</div>
					</div>
				</article>
				<article class="sp-kpi-card">
					<div class="sp-kpi-label">MEMORY FOOTPRINT</div>
					<div class="sp-kpi-value">
						{{ Number(state.memoryUsedGb || 0).toFixed(1) }}<span class="sp-kpi-unit">/ {{ Number(state.memoryTotalGb || 1).toFixed(1) }} GB</span>
					</div>
					<div class="sp-kpi-bottom">
						<div class="sp-progress-track">
							<div class="sp-progress-fill" :style="{ width: `${memoryPct}%` }"></div>
						</div>
						<div class="sp-mono" style="font-size: 11px; margin-top: 6px; color: var(--sp-text-muted);">
							Uptime: {{ state.uptime }}
						</div>
					</div>
				</article>
				<article class="sp-kpi-card">
					<div class="sp-kpi-label">DISK STORAGE</div>
					<div class="sp-kpi-value">
						{{ Number(state.diskUsedGb || 0).toFixed(1) }}<span class="sp-kpi-unit">/ {{ Number(state.diskTotalGb || 1).toFixed(1) }} GB</span>
					</div>
					<div class="sp-kpi-bottom">
						<div class="sp-progress-track">
							<div class="sp-progress-fill" :style="{ width: `${diskPct}%` }"></div>
						</div>
						<div class="sp-mono" style="font-size: 11px; margin-top: 6px; color: var(--sp-text-muted);">
							{{ diskPct }}% used on /
						</div>
					</div>
				</article>
				<article class="sp-kpi-card" data-testid="telemetry-host-env">
					<div class="sp-kpi-label">HOST ENVIRONMENT</div>
					<div class="sp-kpi-value" style="font-size: 16px;">{{ state.os }}</div>
					<div class="sp-kpi-bottom sp-mono" style="font-size: 11px; color: var(--sp-text-muted);">
						<div>{{ state.kernel || 'Linux' }} · {{ state.cpuModel || 'Host CPU' }}</div>
						<div style="margin-top: 6px;" data-testid="host-cli-bridge-status">
							<span
								class="sp-status-text"
								:class="state.hostCliMode === 'live' && state.hostCliAvailable ? 'sp-status-ok' : state.hostCliMode === 'disconnected' ? 'sp-status-err' : 'sp-status-warn'"
							>
								{{
									state.hostCliMode === 'live' && state.hostCliAvailable
										? `CLI Bridge Live (${state.hostBinDir || '/usr/local/siliconpanel/bin'})`
										: state.hostCliMode === 'disconnected'
											? 'CLI Bridge Disconnected'
											: state.hostCliMode === 'disabled'
												? 'CLI Bridge Disabled (SQLite Only)'
												: 'CLI Bridge: Preview Mode'
								}}
							</span>
						</div>
					</div>
				</article>
			</div>

			<div class="sp-card">
				<div class="sp-view-header">
					<div>
						<h1 class="sp-view-title">System Services</h1>
						<p class="sp-view-sub">Core daemons managed via Silicon Panel (live systemd status)</p>
					</div>
					<button type="button" class="sp-btn sp-btn-ghost sp-btn-sm" @click="$emit('refresh-telemetry')">
						<i class="fa-solid fa-arrows-rotate" aria-hidden="true"></i> Refresh Metrics
					</button>
				</div>
				<div class="sp-table-wrap" style="margin-top: 14px;">
					<table class="sp-table" data-testid="telemetry-services-table">
						<thead>
							<tr>
								<th>Service</th>
								<th>Description</th>
								<th>CPU</th>
								<th>Memory</th>
								<th>State</th>
								<th style="text-align: right;">Control</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="svc in state.services" :key="svc.id">
								<td class="sp-mono" style="font-weight: 600;">{{ svc.name }}</td>
								<td>{{ svc.label }}</td>
								<td class="sp-mono">{{ svc.cpu }}</td>
								<td class="sp-mono">{{ svc.memory }}</td>
								<td>
									<span
										class="sp-status-text"
										:class="svc.status === 'running' ? 'sp-status-ok' : svc.status === 'failed' ? 'sp-status-err' : svc.status === 'not-installed' ? 'sp-status-muted' : 'sp-status-warn'"
									>
										{{ svc.status === 'running' ? 'Running' : svc.status === 'failed' ? 'Failed' : svc.status === 'not-installed' ? 'Not installed' : 'Stopped' }}
									</span>
								</td>
								<td style="text-align: right;">
									<div style="display: inline-flex; gap: 6px;">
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
								<td colspan="6" style="text-align: center; padding: 20px;">No managed services detected.</td>
							</tr>
						</tbody>
					</table>
				</div>
			</div>

			<div v-if="state.liveNetworkInterfaces?.length" class="sp-card">
				<div class="sp-view-header">
					<div>
						<h2 class="sp-view-title" style="font-size: 16px;">Live Host Network Interfaces</h2>
						<p class="sp-view-sub">Detected directly from the host OS via Node networkInterfaces()</p>
					</div>
				</div>
				<div class="sp-table-wrap" style="margin-top: 12px;">
					<table class="sp-table">
						<thead>
							<tr>
								<th>Interface</th>
								<th>IPv4 Address</th>
								<th>Netmask</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="nic in state.liveNetworkInterfaces" :key="`${nic.iface}-${nic.ip || nic.address}`">
								<td class="sp-mono" style="font-weight: 600;">{{ nic.iface }}</td>
								<td class="sp-mono">{{ nic.ip || nic.address }}</td>
								<td class="sp-mono">{{ nic.netmask }}</td>
							</tr>
						</tbody>
					</table>
				</div>
			</div>
		</section>

		<!-- SECURITY (Two-Factor Auth + Firewall + Fail2Ban + SSH Keys) -->
		<section v-else-if="activeView === 'security'" class="sp-subview-stack" aria-label="Security and Firewall">
			<!-- TWO-FACTOR AUTHENTICATION (RFC 6238 TOTP) -->
			<div class="sp-card" data-testid="two-factor-card">
				<div class="sp-view-header">
					<div>
						<h1 class="sp-view-title">Two-Factor Authentication (TOTP 2FA)</h1>
						<p class="sp-view-sub">Protect your account with a 6-digit authenticator app code and one-time recovery codes</p>
					</div>
					<div style="display: inline-flex; align-items: center; gap: 10px;">
						<span
							class="sp-status-text"
							:class="twoFactorStatus.enabled ? 'sp-status-ok' : 'sp-status-warn'"
							data-testid="two-factor-status"
						>
							{{ twoFactorStatus.enabled ? `Active (${twoFactorStatus.recoveryCodesRemaining} recovery codes left)` : 'Not Enabled' }}
						</span>
						<button
							v-if="!twoFactorStatus.enabled && !twoFactorSetup"
							type="button"
							class="sp-btn sp-btn-primary"
							data-testid="btn-begin-2fa-setup"
							@click="$emit('begin-2fa-setup')"
						>
							<i class="fa-solid fa-shield-halved" aria-hidden="true"></i> Enable 2FA
						</button>
					</div>
				</div>

				<div v-if="twoFactorError" class="sp-error-banner" style="margin-top: 12px;" role="alert">
					{{ twoFactorError }}
				</div>

				<!-- Enrollment Step -->
				<div v-if="!twoFactorStatus.enabled && twoFactorSetup" style="margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--sp-border); display: flex; flex-direction: column; gap: 12px;">
					<p class="sp-view-sub">
						Add this secret key to your authenticator app (Google Authenticator, Authy, 1Password, Bitwarden), then enter the 6-digit code below to activate 2FA:
					</p>
					<div class="sp-inline-bar" style="flex-direction: column; align-items: flex-start; gap: 6px;">
						<div style="font-size: 12px; color: var(--sp-text-muted);">Manual Secret Key (Base32)</div>
						<code class="sp-mono" data-testid="totp-setup-secret" style="font-size: 14px; font-weight: 600; word-break: break-all;">{{ twoFactorSetup.secret }}</code>
						<div style="font-size: 12px; color: var(--sp-text-muted); margin-top: 4px;">otpauth:// Provisioning URI</div>
						<code class="sp-mono" data-testid="totp-setup-uri" style="font-size: 11.5px; word-break: break-all; color: var(--sp-text-secondary);">{{ twoFactorSetup.otpauthUri }}</code>
					</div>
					<form data-testid="totp-enable-form" style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center;" @submit.prevent="submitEnable2fa">
						<input
							v-model="totpEnableCode"
							type="text"
							inputmode="numeric"
							class="sp-input sp-mono"
							style="width: 220px;"
							data-testid="totp-enable-code"
							placeholder="Enter 6-digit code"
							aria-label="6-digit authenticator verification code"
							required
						/>
						<button type="submit" class="sp-btn sp-btn-primary">Verify &amp; Activate 2FA</button>
					</form>
				</div>

				<!-- One-time Recovery Codes Notice -->
				<div v-if="twoFactorRecoveryCodes && twoFactorRecoveryCodes.length" data-testid="totp-recovery-codes" style="margin-top: 14px; padding: 14px; border-radius: 8px; border: 1px solid var(--sp-border); background-color: var(--sp-surface-inner);">
					<div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px;">
						<strong>Save Your One-Time Recovery Codes (Shown Once)</strong>
						<button type="button" class="sp-btn sp-btn-ghost sp-btn-sm" @click="$emit('clear-2fa-recovery')">Dismiss</button>
					</div>
					<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 8px;">
						<code v-for="rc in twoFactorRecoveryCodes" :key="rc" class="sp-mono" style="padding: 6px 8px; border-radius: 6px; border: 1px solid var(--sp-border); text-align: center; font-weight: 600;">{{ rc }}</code>
					</div>
				</div>

				<!-- Disable 2FA Form -->
				<form
					v-if="twoFactorStatus.enabled"
					data-testid="totp-disable-form"
					style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--sp-border);"
					@submit.prevent="submitDisable2fa"
				>
					<input
						v-model="totpDisableCode"
						type="text"
						class="sp-input sp-mono"
						style="width: 280px;"
						data-testid="totp-disable-code"
						placeholder="6-digit TOTP or recovery code"
						aria-label="Code to disable two-factor authentication"
						required
					/>
					<button type="submit" class="sp-btn sp-btn-ghost">Disable 2FA</button>
				</form>
			</div>

			<div v-if="isAdmin" class="sp-card">
				<div class="sp-view-header">
					<div>
						<h2 class="sp-view-title">Firewall Rules</h2>
						<p class="sp-view-sub" data-testid="firewall-status-summary">{{ firewallSummaryText }}</p>
					</div>
					<button type="button" class="sp-btn sp-btn-primary" @click="$emit('open-modal', 'new-firewall')">
						<i class="fa-solid fa-plus" aria-hidden="true"></i> Add Firewall Rule
					</button>
				</div>

				<div class="sp-table-wrap" style="margin-top: 16px;">
					<table class="sp-table">
						<thead>
							<tr>
								<th>Action</th>
								<th>Protocol</th>
								<th>Port</th>
								<th>Source CIDR</th>
								<th>Comment</th>
								<th>State</th>
								<th style="text-align: right;">Control</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="rule in state.firewallRules" :key="rule.id">
								<td class="sp-mono">{{ rule.action }}</td>
								<td class="sp-mono">{{ rule.protocol }}</td>
								<td class="sp-mono">{{ rule.port }}</td>
								<td class="sp-mono">{{ rule.source }}</td>
								<td>{{ rule.comment }}</td>
								<td>
									<span class="sp-status-text" :class="rule.enabled ? 'sp-status-ok' : 'sp-status-warn'">
										{{ rule.enabled ? 'Active' : 'Suspended' }}
									</span>
								</td>
								<td style="text-align: right;">
									<div style="display: inline-flex; gap: 6px;">
										<button
											type="button"
											class="sp-btn sp-btn-ghost sp-btn-sm"
											@click="$emit('toggle-firewall', rule.id)"
											:aria-label="`${rule.enabled ? 'Suspend' : 'Enable'} firewall rule for port ${rule.port}`"
										>
											{{ rule.enabled ? 'Suspend' : 'Enable' }}
										</button>
										<button
											type="button"
											class="sp-btn sp-btn-ghost sp-btn-sm"
											@click="$emit('delete-firewall', rule.id)"
											:aria-label="`Delete firewall rule for port ${rule.port}`"
										>
											Delete
										</button>
									</div>
								</td>
							</tr>
							<tr v-if="!(state.firewallRules && state.firewallRules.length)">
								<td colspan="7" style="text-align: center; padding: 20px;">No firewall rules configured yet.</td>
							</tr>
						</tbody>
					</table>
				</div>
			</div>

			<div v-if="isAdmin" class="sp-card">
				<div class="sp-view-header">
					<div>
						<h2 class="sp-view-title" style="font-size: 16px;">Fail2Ban Banned IPs</h2>
						<p class="sp-view-sub" data-testid="fail2ban-status-summary">{{ fail2banSummaryText }}</p>
					</div>
				</div>
				<div v-if="banError" class="sp-error-banner" style="margin-top: 12px;">{{ banError }}</div>
				<div class="sp-table-wrap" style="margin-top: 12px;">
					<table class="sp-table">
						<thead>
							<tr>
								<th>IP Address</th>
								<th>Chain</th>
								<th>Reason</th>
								<th>Banned</th>
								<th style="text-align: right;">Action</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="ban in state.firewallBans" :key="ban.id">
								<td class="sp-mono" style="font-weight: 600;">{{ ban.ip }}</td>
								<td class="sp-mono">{{ ban.chain }}</td>
								<td>{{ ban.reason }}</td>
								<td class="sp-mono">{{ ban.bannedAt }}</td>
								<td style="text-align: right;">
									<button
										type="button"
										class="sp-btn sp-btn-ghost sp-btn-sm"
										@click="$emit('remove-ban', ban.id)"
										:aria-label="`Unban IP ${ban.ip}`"
									>
										Unban
									</button>
								</td>
							</tr>
							<tr v-if="state.firewallBans.length === 0">
								<td colspan="5" style="text-align: center; padding: 20px;">No currently banned IPs.</td>
							</tr>
						</tbody>
					</table>
				</div>
				<form style="display: flex; gap: 8px; flex-wrap: wrap; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--sp-border);" @submit.prevent="submitBanIp">
					<input v-model="banForm.ip" class="sp-input sp-mono" style="flex: 1; min-width: 150px;" type="text" placeholder="203.0.113.99" aria-label="IP address to ban" required />
					<select v-model="banForm.chain" class="sp-input" style="min-width: 120px;" aria-label="Firewall jail chain">
						<option value="SSH">SSH</option>
						<option value="MAIL">MAIL</option>
						<option value="WEB">WEB</option>
						<option value="FTP">FTP</option>
					</select>
					<input v-model="banForm.reason" class="sp-input" style="flex: 1.3; min-width: 160px;" type="text" placeholder="Reason (e.g. Brute force)" aria-label="Ban reason" />
					<button type="submit" class="sp-btn sp-btn-primary">Ban IP</button>
				</form>
			</div>

			<!-- AUTHORIZED SSH KEYS (v-add-user-ssh-key / v-delete-user-ssh-key) -->
			<div class="sp-card">
				<div class="sp-view-header">
					<div>
						<h2 class="sp-view-title" style="font-size: 16px;">Authorized SSH Keys</h2>
						<p class="sp-view-sub">Manage SSH public keys for passwordless access (<code class="sp-mono">v-add-user-ssh-key</code>)</p>
					</div>
				</div>
				<div v-if="securityError" class="sp-error-banner" style="margin-top: 12px;">{{ securityError }}</div>
				<div class="sp-table-wrap" style="margin-top: 12px;">
					<table class="sp-table" data-testid="ssh-keys-table">
						<thead>
							<tr>
								<th>Label</th>
								<th>Key Type</th>
								<th>Fingerprint / Preview</th>
								<th>Added</th>
								<th style="text-align: right;">Action</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="k in (state.sshKeys || [])" :key="k.id">
								<td class="sp-mono" style="font-weight: 600;">{{ k.label }}</td>
								<td class="sp-mono">{{ k.keyType }}</td>
								<td class="sp-mono" style="font-size: 11.5px; color: var(--sp-text-secondary);">{{ k.fingerprint }}</td>
								<td class="sp-mono">{{ k.createdAt }}</td>
								<td style="text-align: right;">
									<button
										type="button"
										class="sp-btn sp-btn-ghost sp-btn-sm"
										@click="$emit('delete-ssh-key', k.id)"
										:aria-label="`Revoke SSH key ${k.label}`"
									>
										Revoke
									</button>
								</td>
							</tr>
							<tr v-if="!(state.sshKeys && state.sshKeys.length)">
								<td colspan="5" style="text-align: center; padding: 20px;">No authorized SSH keys configured yet.</td>
							</tr>
						</tbody>
					</table>
				</div>
				<form class="sp-form-grid" style="margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--sp-border);" @submit.prevent="submitSshKey">
					<div style="display: grid; grid-template-columns: 220px 1fr; gap: 8px;">
						<input
							v-model="sshForm.label"
							class="sp-input"
							type="text"
							placeholder="Key label (e.g. MacBook Pro)"
							aria-label="SSH key label"
							required
						/>
						<input
							v-model="sshForm.publicKey"
							class="sp-input sp-mono"
							type="text"
							placeholder="ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAA... admin@workstation"
							aria-label="SSH public key"
							required
						/>
					</div>
					<div style="display: flex; justify-content: flex-end;">
						<button type="submit" class="sp-btn sp-btn-primary">Authorize SSH Key</button>
					</div>
				</form>
			</div>
		</section>

		<!-- SERVER MANAGEMENT -->
		<ServerManagementView
			v-else-if="activeView === 'server'"
			:state="state"
			:server-settings-error="serverSettingsError"
			:network-error="networkError"
			:initial-tab="serverInitialTab"
			:last-created-access-key="lastCreatedAccessKey"
			@navigate="$emit('navigate', $event)"
			@open-modal="$emit('open-modal', $event)"
			@restart-service="$emit('restart-service', $event)"
			@toggle-service="$emit('toggle-service', $event)"
			@bulk-services="$emit('bulk-services', $event)"
			@save-service-config="$emit('save-service-config', $event)"
			@update-server-settings="$emit('update-server-settings', $event)"
			@server-maintenance="$emit('server-maintenance', $event)"
			@reboot-server="$emit('reboot-server')"
			@add-ip="$emit('add-ip', $event)"
			@delete-ip="$emit('delete-ip', $event)"
			@add-package="$emit('add-package', $event)"
			@delete-package="$emit('delete-package', $event)"
			@apply-updates="$emit('apply-updates', $event)"
			@add-access-key="$emit('add-access-key', $event)"
			@delete-access-key="$emit('delete-access-key', $event)"
			@flush-mail-queue="$emit('flush-mail-queue')"
		/>
	</div>
</template>

<script setup>
import { computed, reactive, ref } from 'vue';
import { HOME_DIRECTORY } from '../../lib/panelState.js';
import MailManagementView from './MailManagementView.vue';
import ServerManagementView from './ServerManagementView.vue';

const props = defineProps({
	activeView: { type: String, required: true },
	state: { type: Object, required: true },
	realFiles: { type: Array, default: () => [] },
	currentDir: { type: String, default: HOME_DIRECTORY },
	userHomeDir: { type: String, default: HOME_DIRECTORY },
	isAdmin: { type: Boolean, default: true },
	serverSettingsError: { type: String, default: '' },
	networkError: { type: String, default: '' },
	banError: { type: String, default: '' },
	mailError: { type: String, default: '' },
	securityError: { type: String, default: '' },
	serverInitialTab: { type: String, default: 'services' },
	lastCreatedAccessKey: { type: Object, default: null },
	twoFactorStatus: { type: Object, default: () => ({ enabled: false, recoveryCodesRemaining: 0 }) },
	twoFactorSetup: { type: Object, default: null },
	twoFactorRecoveryCodes: { type: Array, default: () => [] },
	twoFactorError: { type: String, default: '' },
	fileUploadState: {
		type: Object,
		default: () => ({ active: false, percent: 0, label: '', loadedBytes: 0, totalBytes: 0, error: '' }),
	},
	extractingFilePath: { type: String, default: '' },
});

const emit = defineEmits([
	'navigate',
	'open-modal',
	'change-dir',
	'edit-file',
	'chmod-file',
	'archive-dir',
	'upload-files',
	'extract-file',
	'clear-file-error',
	'delete-file',
	'change-db-password',
	'delete-database',
	'edit-domain',
	'toggle-domain-ssl',
	'toggle-domain-status',
	'delete-domain',
	'add-mail-domain',
	'update-mail-domain',
	'toggle-mail-domain-status',
	'delete-mail-domain',
	'bulk-mail-domains',
	'add-mail-account',
	'update-mail-account',
	'toggle-mail-status',
	'delete-mail',
	'bulk-mail-accounts',
	'mark-mail-read',
	'webmail-login',
	'restart-service',
	'toggle-service',
	'bulk-services',
	'save-service-config',
	'toggle-firewall',
	'delete-firewall',
	'add-ban',
	'remove-ban',
	'add-ssh-key',
	'delete-ssh-key',
	'add-access-key',
	'delete-access-key',
	'flush-mail-queue',
	'update-server-settings',
	'server-maintenance',
	'reboot-server',
	'add-ip',
	'delete-ip',
	'add-package',
	'delete-package',
	'apply-updates',
	'refresh-telemetry',
	'begin-2fa-setup',
	'enable-2fa',
	'disable-2fa',
	'clear-2fa-recovery',
]);

const dbQuery = ref('');
const domainQuery = ref('');
const domainFilter = ref('all');

const chmodTarget = ref(null);
const chmodMode = ref('0644');
const extractTarget = ref(null);
const extractDestDir = ref('');
const showExtractModal = ref(false);
const extractModalSource = ref('');
const extractModalDest = ref('');
const uploadInputRef = ref(null);
const isDraggingFiles = ref(false);
let dragCounter = 0;

const rotatingDb = ref(null);
const newDbPassword = ref('');

const totpEnableCode = ref('');
const totpDisableCode = ref('');

const banForm = reactive({
	ip: '',
	chain: 'SSH',
	reason: '',
});

const sshForm = reactive({
	label: '',
	publicKey: '',
});

const homeRoot = computed(() => props.userHomeDir || HOME_DIRECTORY);
const activeDir = computed(() => props.currentDir || homeRoot.value);
const extractableArchives = computed(() =>
	(props.realFiles || []).filter((f) => f.type === 'file' && isExtractableArchive(f.name)),
);

const memoryPct = computed(() => {
	const total = Number(props.state.memoryTotalGb) || 1;
	const used = Number(props.state.memoryUsedGb) || 0;
	return Math.min(100, Math.max(0, Math.round((used / total) * 100)));
});

const diskPct = computed(() => {
	if (typeof props.state.diskPercent === 'number') return props.state.diskPercent;
	const total = Number(props.state.diskTotalGb) || 1;
	const used = Number(props.state.diskUsedGb) || 0;
	return Math.min(100, Math.max(0, Math.round((used / total) * 100)));
});

const firewallSummaryText = computed(() => {
	const backend = props.state.firewallBackend || 'none';
	const status = props.state.firewallStatus || 'unknown';
	if (props.state.hostCliMode !== 'live') {
		return 'Preview mode · Rules are stored locally in SQLite until host CLI is enabled';
	}
	if (status === 'active') {
		return `Firewall Active (${backend}) · ${(props.state.firewallRules || []).length} rule(s) loaded from host`;
	}
	if (status === 'inactive') {
		return `Firewall Inactive (${backend}) · Enable UFW/iptables on host to enforce rules`;
	}
	return 'Firewall backend not detected on this host';
});

const fail2banSummaryText = computed(() => {
	if (props.state.hostCliMode !== 'live') {
		return 'Preview mode · Ban list stored locally until Fail2Ban host integration is enabled';
	}
	const f2b = props.state.fail2banStatus || 'not-installed';
	const jails = props.state.fail2banJails || [];
	if (f2b === 'active') {
		return jails.length
			? `Fail2Ban Active · Active jails: ${jails.join(', ')}`
			: 'Fail2Ban Active · No active jails configured';
	}
	if (f2b === 'inactive') {
		return 'Fail2Ban is installed but currently stopped';
	}
	return 'Fail2Ban is not installed on this server';
});

function submitEnable2fa() {
	if (!totpEnableCode.value.trim()) return;
	emit('enable-2fa', totpEnableCode.value.trim());
	totpEnableCode.value = '';
}

function submitDisable2fa() {
	if (!totpDisableCode.value.trim()) return;
	emit('disable-2fa', totpDisableCode.value.trim());
	totpDisableCode.value = '';
}

function openFolder(dirPath) {
	chmodTarget.value = null;
	extractTarget.value = null;
	emit('change-dir', dirPath);
}

function goUpDirectory() {
	chmodTarget.value = null;
	extractTarget.value = null;
	if (activeDir.value === homeRoot.value) return;
	const parts = activeDir.value.split('/').filter(Boolean);
	parts.pop();
	const parent = `/${parts.join('/')}`;
	emit('change-dir', parent.startsWith(homeRoot.value) ? parent : homeRoot.value);
}

function openChmod(file) {
	extractTarget.value = null;
	chmodTarget.value = file;
	chmodMode.value = file.permissions || '0644';
}

function submitChmod() {
	if (!chmodTarget.value) return;
	emit('chmod-file', { path: chmodTarget.value.path, mode: chmodMode.value.trim() });
	chmodTarget.value = null;
}

function isExtractableArchive(filename) {
	const lower = String(filename || '').trim().toLowerCase();
	return lower.endsWith('.zip') || lower.endsWith('.tar') || lower.endsWith('.tar.gz') || lower.endsWith('.tgz');
}

function openExtract(file) {
	chmodTarget.value = null;
	showExtractModal.value = false;
	extractTarget.value = file;
	extractDestDir.value = activeDir.value;
}

function submitExtract() {
	if (!extractTarget.value) return;
	const rawDest = String(extractDestDir.value || '').trim();
	const targetDir = rawDest.startsWith('/') ? rawDest : `${activeDir.value.replace(/\/$/, '')}/${rawDest}`;
	emit('extract-file', { path: extractTarget.value.path, targetDir });
	extractTarget.value = null;
}

function openToolbarExtractModal() {
	chmodTarget.value = null;
	extractTarget.value = null;
	const firstArchive = extractableArchives.value[0];
	extractModalSource.value = firstArchive ? firstArchive.path : '';
	extractModalDest.value = activeDir.value;
	showExtractModal.value = true;
}

function closeToolbarExtractModal() {
	showExtractModal.value = false;
}

function submitToolbarExtract() {
	const rawSrc = String(extractModalSource.value || '').trim();
	if (!rawSrc) return;
	const sourcePath = rawSrc.startsWith('/') ? rawSrc : `${activeDir.value.replace(/\/$/, '')}/${rawSrc}`;
	const rawDest = String(extractModalDest.value || '').trim();
	const targetDir = rawDest
		? rawDest.startsWith('/')
			? rawDest
			: `${activeDir.value.replace(/\/$/, '')}/${rawDest}`
		: activeDir.value;
	showExtractModal.value = false;
	emit('extract-file', { path: sourcePath, targetDir });
}

function triggerUploadPicker() {
	if (uploadInputRef.value) {
		uploadInputRef.value.value = '';
		uploadInputRef.value.click();
	}
}

function handleFileInputChange(evt) {
	const files = evt.target?.files;
	if (files && files.length > 0) {
		emit('upload-files', Array.from(files));
	}
	if (evt.target) evt.target.value = '';
}

function handleDragEnter(evt) {
	if (evt.dataTransfer && Array.from(evt.dataTransfer.types || []).includes('Files')) {
		dragCounter += 1;
		isDraggingFiles.value = true;
	}
}

function handleDragOver(evt) {
	if (evt.dataTransfer) {
		evt.dataTransfer.dropEffect = 'copy';
	}
}

function handleDragLeave() {
	dragCounter = Math.max(0, dragCounter - 1);
	if (dragCounter === 0) {
		isDraggingFiles.value = false;
	}
}

function handleFileDrop(evt) {
	dragCounter = 0;
	isDraggingFiles.value = false;
	const files = evt.dataTransfer?.files;
	if (files && files.length > 0) {
		emit('upload-files', Array.from(files));
	}
}

function formatUploadSize(bytes) {
	const n = Number(bytes) || 0;
	if (n < 1024) return `${n} B`;
	if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
	return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function triggerArchiveDir() {
	const folderLabel = activeDir.value.split('/').filter(Boolean).pop() || 'home';
	emit('archive-dir', `${folderLabel}-archive`);
}

function openRotateDbPassword(db) {
	rotatingDb.value = db;
	newDbPassword.value = '';
}

function submitDbPassword() {
	if (!rotatingDb.value || !newDbPassword.value) return;
	emit('change-db-password', { id: rotatingDb.value.id, password: newDbPassword.value });
	rotatingDb.value = null;
	newDbPassword.value = '';
}

function submitBanIp() {
	emit('add-ban', { ...banForm });
	banForm.ip = '';
	banForm.reason = '';
}

function submitSshKey() {
	emit('add-ssh-key', { ...sshForm });
	sshForm.label = '';
	sshForm.publicKey = '';
}

const filteredDatabases = computed(() => {
	const q = dbQuery.value.trim().toLowerCase();
	if (!q) return props.state.databases;
	return props.state.databases.filter(
		(d) => d.name.toLowerCase().includes(q) || d.user.toLowerCase().includes(q),
	);
});

const filteredDomains = computed(() => {
	const q = domainQuery.value.trim().toLowerCase();
	return props.state.domains.filter((d) => {
		const matchesText = !q || d.domain.toLowerCase().includes(q) || d.ip.includes(q);
		const matchesStatus = domainFilter.value === 'all' || d.status === domainFilter.value;
		return matchesText && matchesStatus;
	});
});
</script>

<style scoped>
.sp-subview,
.sp-subview-stack {
	display: flex;
	flex-direction: column;
	gap: 18px;
}

.sp-inline-bar {
	display: flex;
	align-items: center;
	gap: 8px;
	flex-wrap: wrap;
	padding: 10px 12px;
	border-radius: 8px;
	background-color: var(--sp-surface-inner);
	border: 1px solid var(--sp-border);
}
</style>
