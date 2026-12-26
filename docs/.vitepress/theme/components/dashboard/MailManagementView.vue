<!--
  docs/.vitepress/theme/components/dashboard/MailManagementView.vue
  SiliconPanel
  Created by MD MAINUL HASAN on 17/12/2026.
  Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.
  Website: https://siliconempire.co.uk/
  Privacy Policy: https://siliconempire.co.uk/privacy%20policy/
  Support: https://siliconempire.co.uk/support/
  License: GPLv3
-->
<template>
	<section class="sp-subview-stack" aria-label="Mail Accounts">
		<div v-if="mailStackNotInstalled" class="sp-card" role="status" data-testid="mail-not-installed-banner">
			<div class="sp-view-header">
				<div>
					<h2 class="sp-view-title" style="font-size: 15px;">Mail Stack Not Installed</h2>
					<p class="sp-view-sub">
						Exim4 and Dovecot are not installed on this server (e.g. <code class="sp-mono">--profile lowram</code> or <code class="sp-mono">--mail no</code>). Mail provisioning actions are disabled.
					</p>
				</div>
				<span class="sp-status-text sp-status-muted">Not installed</span>
			</div>
		</div>

		<!-- BLOCK 1: EMAIL DOMAINS (Top Block) -->
		<div class="sp-card">
			<div class="sp-view-header">
				<div>
					<h1 class="sp-view-title">Email Domains</h1>
					<p class="sp-view-sub">
						Exim4 SMTP &amp; Dovecot IMAP/POP3 mail domains with Anti-Virus, Spam Filter, DKIM, and TLS
					</p>
				</div>
				<button
					type="button"
					class="sp-btn sp-btn-primary"
					:disabled="mailStackNotInstalled"
					:title="mailStackNotInstalled ? 'Not installed on this server' : 'Add Mail Domain'"
					@click="openAddDomainModal"
				>
					<i class="fa-solid fa-circle-plus" aria-hidden="true"></i>
					<span>Add Mail Domain</span>
				</button>
			</div>

			<div v-if="mailError" class="sp-error-banner" style="margin-top: 12px;">
				{{ mailError }}
			</div>

			<div class="sp-mail-toolbar">
				<div class="sp-mail-toolbar-left">
					<label class="sp-mail-sort-label" for="sp-domain-sort">Sort by</label>
					<div class="sp-select-wrap">
						<select id="sp-domain-sort" v-model="domainSort" class="sp-input sp-mail-select-sm sp-select-has-caret" aria-label="Sort mail domains">
							<option value="name">Name</option>
							<option value="accounts">Accounts</option>
							<option value="disk">Disk</option>
						</select>
						<i class="fa-solid fa-chevron-down sp-select-caret" aria-hidden="true"></i>
					</div>

					<div class="sp-mail-bulk-group">
						<div class="sp-select-wrap">
							<select
								v-model="domainBulkAction"
								class="sp-input sp-mail-select-sm sp-select-has-caret"
								aria-label="Bulk mail domain action"
							>
								<option value="">Apply to selected</option>
								<option value="suspend">Suspend</option>
								<option value="unsuspend">Unsuspend</option>
								<option value="delete">Delete</option>
							</select>
							<i class="fa-solid fa-chevron-down sp-select-caret" aria-hidden="true"></i>
						</div>
						<button
							type="button"
							class="sp-btn sp-btn-ghost sp-btn-sm"
							:disabled="!selectedDomainIds.length || !domainBulkAction"
							aria-label="Execute bulk mail domain action"
							@click="runDomainBulkAction"
						>
							<i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
						</button>
					</div>
				</div>

				<div class="sp-mail-search-wrap">
					<input
						v-model="domainSearch"
						type="search"
						class="sp-input sp-mail-search"
						placeholder="Search mail domains..."
						aria-label="Search mail domains"
					/>
				</div>
			</div>

			<div class="sp-table-wrap">
				<table class="sp-table sp-mail-table" data-testid="mail-domains-table">
					<thead>
						<tr>
							<th style="width: 34px;">
								<input
									type="checkbox"
									class="sp-mail-checkbox"
									:checked="allDomainsSelected"
									aria-label="Select all mail domains"
									@change="toggleAllDomains($event.target.checked)"
								/>
							</th>
							<th>Name</th>
							<th style="text-align: center;">Accounts</th>
							<th style="text-align: right;">Disk</th>
							<th style="text-align: center;">Anti-Virus</th>
							<th style="text-align: center;">Spam Filter</th>
							<th style="text-align: center;">DKIM</th>
							<th style="text-align: center;">SSL</th>
						</tr>
					</thead>
					<tbody>
						<tr
							v-for="dom in filteredMailDomains"
							:key="dom.id"
							:class="{
								'is-domain-selected': selectedDomain === dom.domain,
								'is-row-suspended': dom.status === 'suspended',
							}"
						>
							<td>
								<input
									v-model="selectedDomainIds"
									type="checkbox"
									class="sp-mail-checkbox"
									:value="dom.id"
									:aria-label="`Select mail domain ${dom.domain}`"
								/>
							</td>
							<td>
								<div class="sp-domain-name-cell">
									<button
										type="button"
										class="sp-domain-select-btn sp-mono"
										@click="selectDomainForBottom(dom.domain)"
									>
										<span>{{ dom.domain }}</span>
										<span v-if="dom.status === 'suspended'" class="sp-suspended-tag">Suspended</span>
									</button>
									<div class="sp-row-icon-actions">
										<button
											type="button"
											class="sp-icon-action-btn"
											title="Add Mail Account"
											:aria-label="`Add mail account for ${dom.domain}`"
											@click="openAddAccountModal(dom.domain)"
										>
											<i class="fa-solid fa-circle-plus" aria-hidden="true"></i>
										</button>
										<button
											type="button"
											class="sp-icon-action-btn"
											title="Open Webmail"
											:aria-label="`Open webmail for ${dom.domain}`"
											@click="openDomainWebmail(dom)"
										>
											<i class="fa-solid fa-paper-plane" aria-hidden="true"></i>
										</button>
										<button
											type="button"
											class="sp-icon-action-btn"
											title="Edit Mail Domain"
											:aria-label="`Edit mail domain ${dom.domain}`"
											@click="openEditDomainModal(dom)"
										>
											<i class="fa-solid fa-pen" aria-hidden="true"></i>
										</button>
										<button
											type="button"
											class="sp-icon-action-btn"
											:title="dom.status === 'active' ? 'Suspend Domain' : 'Unsuspend Domain'"
											:aria-label="`${dom.status === 'active' ? 'Suspend' : 'Unsuspend'} mail domain ${dom.domain}`"
											@click="$emit('toggle-mail-domain-status', dom.id)"
										>
											<i :class="dom.status === 'active' ? 'fa-solid fa-pause' : 'fa-solid fa-play'" aria-hidden="true"></i>
										</button>
										<button
											type="button"
											class="sp-icon-action-btn is-danger"
											title="Delete Mail Domain"
											:aria-label="`Delete mail domain ${dom.domain}`"
											@click="handleDeleteDomainClick(dom)"
										>
											<i class="fa-solid fa-trash" aria-hidden="true"></i>
										</button>
									</div>
								</div>
							</td>
							<td class="sp-mono" style="text-align: center; font-weight: 600;">
								{{ domainStatsMap[dom.domain]?.accountCount ?? 0 }}
							</td>
							<td class="sp-mono" style="text-align: right; white-space: nowrap;">
								{{ formatMb(domainStatsMap[dom.domain]?.diskUsedMb ?? 0) }}
							</td>
							<td style="text-align: center;">
								<button
									type="button"
									class="sp-flag-btn"
									:aria-label="`Toggle Anti-Virus for ${dom.domain}`"
									:title="dom.antiVirus ? 'Anti-Virus Enabled' : 'Anti-Virus Disabled'"
									@click="quickToggleDomainFlag(dom, 'antiVirus')"
								>
									<i
										:class="dom.antiVirus ? 'fa-solid fa-circle-check sp-flag-on' : 'fa-solid fa-circle-minus sp-flag-off'"
										aria-hidden="true"
									></i>
								</button>
							</td>
							<td style="text-align: center;">
								<button
									type="button"
									class="sp-flag-btn"
									:aria-label="`Toggle Spam Filter for ${dom.domain}`"
									:title="dom.spamFilter ? 'Spam Filter Enabled' : 'Spam Filter Disabled'"
									@click="quickToggleDomainFlag(dom, 'spamFilter')"
								>
									<i
										:class="dom.spamFilter ? 'fa-solid fa-circle-check sp-flag-on' : 'fa-solid fa-circle-minus sp-flag-off'"
										aria-hidden="true"
									></i>
								</button>
							</td>
							<td style="text-align: center;">
								<button
									type="button"
									class="sp-flag-btn"
									:aria-label="`Toggle DKIM for ${dom.domain}`"
									:title="dom.dkim ? 'DKIM Enabled' : 'DKIM Disabled'"
									@click="quickToggleDomainFlag(dom, 'dkim')"
								>
									<i
										:class="dom.dkim ? 'fa-solid fa-circle-check sp-flag-on' : 'fa-solid fa-circle-minus sp-flag-off'"
										aria-hidden="true"
									></i>
								</button>
							</td>
							<td style="text-align: center;">
								<button
									type="button"
									class="sp-flag-btn"
									:aria-label="`Toggle SSL for ${dom.domain}`"
									:title="dom.ssl ? 'SSL Enabled' : 'SSL Disabled'"
									@click="quickToggleDomainFlag(dom, 'ssl')"
								>
									<i
										:class="dom.ssl ? 'fa-solid fa-circle-check sp-flag-on' : 'fa-solid fa-circle-xmark sp-flag-err'"
										aria-hidden="true"
									></i>
								</button>
							</td>
						</tr>
						<tr v-if="filteredMailDomains.length === 0">
							<td colspan="8" style="text-align: center; padding: 24px; color: var(--sp-text-secondary);">
								{{ domainSearch ? 'No mail domains match your filter.' : 'No mail domains configured yet.' }}
							</td>
						</tr>
					</tbody>
				</table>
			</div>

			<div class="sp-mail-table-footer sp-mono">
				{{ filteredMailDomains.length }} {{ filteredMailDomains.length === 1 ? 'mail domain' : 'mail domains' }}
			</div>
		</div>

		<!-- BLOCK 2: EMAIL ADDRESSES WITH DOMAIN SWITCHER (Bottom Block) -->
		<div class="sp-card">
			<div class="sp-view-header">
				<div class="sp-mail-bottom-heading">
					<div>
						<h2 class="sp-view-title">Email Addresses</h2>
						<p class="sp-view-sub">
							Switch domains below to manage mailboxes, webmail logins, unread messages, storage, aliases, forwarding, and auto-reply
						</p>
					</div>
				</div>
				<div class="sp-mail-bottom-actions">
					<button
						v-if="activeDomainObj"
						type="button"
						class="sp-btn sp-btn-ghost"
						@click="openEditDomainModal(activeDomainObj)"
					>
						<i class="fa-solid fa-pen" aria-hidden="true"></i>
						<span>Edit Mail Domain</span>
					</button>
					<button
						type="button"
						class="sp-btn sp-btn-primary"
						:disabled="mailStackNotInstalled || !state.mailDomains?.length"
						:title="mailStackNotInstalled ? 'Not installed on this server' : !state.mailDomains?.length ? 'Add a mail domain first' : 'Add Mail Account'"
						@click="openAddAccountModal(selectedDomain === 'all' ? defaultDomainName : selectedDomain)"
					>
						<i class="fa-solid fa-circle-plus" aria-hidden="true"></i>
						<span>Add Mail Account</span>
					</button>
				</div>
			</div>

			<div class="sp-mail-toolbar">
				<div class="sp-mail-toolbar-left">
					<div class="sp-domain-switcher-wrap">
						<label class="sp-mail-sort-label" for="sp-mail-domain-switcher">Domain</label>
						<div class="sp-select-wrap">
							<select
								id="sp-mail-domain-switcher"
								v-model="selectedDomain"
								class="sp-input sp-domain-switcher-select sp-mono sp-select-has-caret"
								aria-label="Switch mail domain"
								data-testid="mail-domain-switcher"
							>
								<option v-for="dom in state.mailDomains" :key="dom.id" :value="dom.domain">
									{{ dom.domain }} ({{ domainStatsMap[dom.domain]?.accountCount ?? 0 }})
								</option>
								<option value="all">All Mail Domains ({{ state.mailAccounts.length }})</option>
							</select>
							<i class="fa-solid fa-chevron-down sp-select-caret" aria-hidden="true"></i>
						</div>
					</div>

					<label class="sp-mail-sort-label" for="sp-account-sort">Sort by</label>
					<div class="sp-select-wrap">
						<select id="sp-account-sort" v-model="accountSort" class="sp-input sp-mail-select-sm sp-select-has-caret" aria-label="Sort mail accounts">
							<option value="name">Name</option>
							<option value="disk">Storage</option>
							<option value="unread">Unread</option>
						</select>
						<i class="fa-solid fa-chevron-down sp-select-caret" aria-hidden="true"></i>
					</div>

					<div class="sp-mail-bulk-group">
						<div class="sp-select-wrap">
							<select
								v-model="accountBulkAction"
								class="sp-input sp-mail-select-sm sp-select-has-caret"
								aria-label="Bulk mail account action"
							>
								<option value="">Apply to selected</option>
								<option value="suspend">Suspend</option>
								<option value="unsuspend">Unsuspend</option>
								<option value="delete">Delete</option>
							</select>
							<i class="fa-solid fa-chevron-down sp-select-caret" aria-hidden="true"></i>
						</div>
						<button
							type="button"
							class="sp-btn sp-btn-ghost sp-btn-sm"
							:disabled="!selectedAccountIds.length || !accountBulkAction"
							aria-label="Execute bulk mail account action"
							@click="runAccountBulkAction"
						>
							<i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
						</button>
					</div>
				</div>

				<div class="sp-mail-search-wrap">
					<input
						v-model="accountSearch"
						type="search"
						class="sp-input sp-mail-search"
						placeholder="Search email addresses..."
						aria-label="Search email addresses"
					/>
				</div>
			</div>

			<div class="sp-table-wrap">
				<table class="sp-table sp-mail-table" data-testid="mail-accounts-table">
					<thead>
						<tr>
							<th style="width: 34px;">
								<input
									type="checkbox"
									class="sp-mail-checkbox"
									:checked="allAccountsSelected"
									aria-label="Select all email addresses"
									@change="toggleAllAccounts($event.target.checked)"
								/>
							</th>
							<th>Email Address</th>
							<th>Actions</th>
							<th>Storage Used</th>
							<th>Aliases</th>
							<th>Forwarding</th>
							<th style="text-align: center;">Auto Reply</th>
						</tr>
					</thead>
					<tbody>
						<tr
							v-for="mail in filteredMailAccounts"
							:key="mail.id"
							:class="{ 'is-row-suspended': mail.status === 'suspended' }"
						>
							<td>
								<input
									v-model="selectedAccountIds"
									type="checkbox"
									class="sp-mail-checkbox"
									:value="mail.id"
									:aria-label="`Select mailbox ${mail.email}`"
								/>
							</td>
							<td>
								<div class="sp-email-primary sp-mono">
									<span>{{ mail.email }}</span>
									<span v-if="mail.status === 'suspended'" class="sp-suspended-tag">Suspended</span>
								</div>
							</td>
							<td>
								<div class="sp-account-actions">
									<!-- Login icon -->
									<button
										type="button"
										class="sp-icon-action-btn"
										title="Roundcube Webmail Login"
										:aria-label="`Login to Roundcube webmail for ${mail.email}`"
										@click="goToRoundcubeLogin(mail.email, mail.domain)"
									>
										<i class="fa-solid fa-key" aria-hidden="true"></i>
									</button>

									<!-- New message icon with red unread count circle -->
									<button
										type="button"
										class="sp-icon-action-btn sp-unread-btn"
										:title="mail.unreadCount > 0 ? `${mail.unreadCount} new message(s)` : 'No new messages'"
										:aria-label="`View messages for ${mail.email} (${mail.unreadCount} unread)`"
										@click="openInboxModal(mail, 'inbox')"
									>
										<i class="fa-solid fa-envelope" aria-hidden="true"></i>
										<span
											v-if="mail.unreadCount > 0"
											class="sp-unread-circle sp-mono"
											data-testid="unread-badge"
										>
											{{ mail.unreadCount }}
										</span>
									</button>

									<!-- Edit icon -->
									<button
										type="button"
										class="sp-icon-action-btn"
										title="Edit Mail Account"
										:aria-label="`Edit mailbox ${mail.email}`"
										@click="openEditAccountModal(mail)"
									>
										<i class="fa-solid fa-pen" aria-hidden="true"></i>
									</button>

									<!-- Suspend / Unsuspend icon -->
									<button
										type="button"
										class="sp-icon-action-btn"
										:title="mail.status === 'active' ? 'Suspend Mailbox' : 'Unsuspend Mailbox'"
										:aria-label="`${mail.status === 'active' ? 'Suspend' : 'Unsuspend'} mailbox ${mail.email}`"
										@click="$emit('toggle-mail-status', mail.id)"
									>
										<i :class="mail.status === 'active' ? 'fa-solid fa-pause' : 'fa-solid fa-play'" aria-hidden="true"></i>
									</button>

									<!-- Delete icon -->
									<button
										type="button"
										class="sp-icon-action-btn is-danger"
										title="Delete Mailbox"
										:aria-label="`Delete mailbox ${mail.email}`"
										@click="$emit('delete-mail', mail.id)"
									>
										<i class="fa-solid fa-trash" aria-hidden="true"></i>
									</button>
								</div>
							</td>
							<td>
								<div class="sp-storage-cell">
									<div class="sp-mono sp-storage-text">
										<strong>{{ formatMb(mail.usedMb) }}</strong>
										<span class="sp-storage-sep">/</span>
										<span>{{ mail.unlimitedQuota || !mail.quotaMb ? '∞' : formatMb(mail.quotaMb) }}</span>
									</div>
									<div class="sp-storage-bar" aria-hidden="true">
										<div
											class="sp-storage-bar-fill"
											:style="{ width: `${storagePercent(mail)}%` }"
										></div>
									</div>
								</div>
							</td>
							<td>
								<button
									type="button"
									class="sp-feature-cell-btn"
									:title="mail.aliases?.length ? mail.aliases.join(', ') : 'Configure aliases'"
									:aria-label="`Configure aliases for ${mail.email}`"
									@click="openEditAccountModal(mail, true)"
								>
									<template v-if="mail.aliases && mail.aliases.length">
										<span class="sp-mono sp-feature-val">{{ mail.aliases[0] }}</span>
										<span v-if="mail.aliases.length > 1" class="sp-mono sp-feature-extra">
											+{{ mail.aliases.length - 1 }}
										</span>
									</template>
									<i v-else class="fa-solid fa-circle-minus sp-flag-off" aria-hidden="true"></i>
								</button>
							</td>
							<td>
								<button
									type="button"
									class="sp-feature-cell-btn"
									:title="mail.forwardTo?.length ? mail.forwardTo.join(', ') : 'Configure forwarding'"
									:aria-label="`Configure forwarding for ${mail.email}`"
									@click="openEditAccountModal(mail, true)"
								>
									<template v-if="mail.forwardTo && mail.forwardTo.length">
										<span class="sp-mono sp-feature-val">{{ mail.forwardTo[0] }}</span>
										<span v-if="mail.forwardTo.length > 1" class="sp-mono sp-feature-extra">
											+{{ mail.forwardTo.length - 1 }}
										</span>
									</template>
									<i v-else class="fa-solid fa-circle-minus sp-flag-off" aria-hidden="true"></i>
								</button>
							</td>
							<td style="text-align: center;">
								<button
									type="button"
									class="sp-feature-cell-btn sp-feature-center"
									:title="mail.autoReply?.enabled ? (mail.autoReply.subject || 'Auto-Reply Active') : 'Configure Auto-Reply'"
									:aria-label="`Configure auto reply for ${mail.email}`"
									@click="openEditAccountModal(mail, true)"
								>
									<span v-if="mail.autoReply?.enabled" class="sp-autoreply-on">
										<i class="fa-solid fa-circle-check sp-flag-on" aria-hidden="true"></i>
										<span>On</span>
									</span>
									<i v-else class="fa-solid fa-circle-minus sp-flag-off" aria-hidden="true"></i>
								</button>
							</td>
						</tr>
						<tr v-if="filteredMailAccounts.length === 0">
							<td colspan="7" style="text-align: center; padding: 28px 16px;">
								<div style="color: var(--sp-text-secondary); margin-bottom: 10px;">
									No email accounts found{{ selectedDomain === 'all' ? '' : ` for ${selectedDomain}` }}.
								</div>
								<button
									v-if="!mailStackNotInstalled && state.mailDomains?.length"
									type="button"
									class="sp-btn sp-btn-primary sp-btn-sm"
									@click="openAddAccountModal(selectedDomain === 'all' ? defaultDomainName : selectedDomain)"
								>
									<i class="fa-solid fa-circle-plus" aria-hidden="true"></i>
									<span>Add First Mail Account</span>
								</button>
							</td>
						</tr>
					</tbody>
				</table>
			</div>

			<div class="sp-mail-table-footer sp-mono">
				{{ filteredMailAccounts.length }}
				{{ filteredMailAccounts.length === 1 ? 'mail account' : 'mail accounts' }}
				<span v-if="selectedDomain !== 'all'"> · {{ selectedDomain }}</span>
			</div>
		</div>

		<!-- MODAL 1: ADD / EDIT MAIL ACCOUNT (Split layout with Common Account Settings) -->
		<div
			v-if="accountModal.open"
			class="sp-modal-backdrop"
			role="dialog"
			aria-modal="true"
			:aria-label="accountModal.mode === 'add' ? 'Add Mail Account' : 'Edit Mail Account'"
			@click.self="accountModal.open = false"
		>
			<div class="sp-modal sp-modal-wide">
				<div class="sp-modal-header">
					<h2 class="sp-modal-title">
						{{ accountModal.mode === 'add' ? 'Add Mail Account' : `Edit Mail Account · ${accountForm.localPart}@${accountForm.domain}` }}
					</h2>
					<button
						type="button"
						class="sp-btn sp-btn-ghost sp-btn-sm"
						aria-label="Close mail account modal"
						@click="accountModal.open = false"
					>
						<i class="fa-solid fa-xmark" aria-hidden="true"></i>
					</button>
				</div>

				<div v-if="localFormError" class="sp-error-banner" style="margin-bottom: 14px;">
					{{ localFormError }}
				</div>

				<form class="sp-account-split" @submit.prevent="submitAccountForm">
					<!-- Left Form Column -->
					<div class="sp-form-grid">
						<div class="sp-field">
							<label for="sp-acc-domain">Domain</label>
							<select
								id="sp-acc-domain"
								v-model="accountForm.domain"
								class="sp-input sp-mono"
								:disabled="accountModal.mode === 'edit'"
							>
								<option v-for="dom in state.mailDomains" :key="dom.id" :value="dom.domain">
									{{ dom.domain }}
								</option>
							</select>
						</div>

						<div class="sp-field">
							<label for="sp-acc-local">Account</label>
							<input
								id="sp-acc-local"
								v-model="accountForm.localPart"
								class="sp-input sp-mono"
								type="text"
								placeholder="support"
								:disabled="accountModal.mode === 'edit'"
								required
							/>
						</div>

						<div class="sp-field">
							<div class="sp-label-with-action">
								<label for="sp-acc-pass">Password</label>
								<button
									type="button"
									class="sp-inline-gen-btn"
									aria-label="Generate strong password"
									@click="generateAccountPassword"
								>
									<i class="fa-solid fa-arrows-rotate" aria-hidden="true"></i>
									<span>Generate</span>
								</button>
							</div>
							<div class="sp-input-group">
								<input
									id="sp-acc-pass"
									v-model="accountForm.password"
									class="sp-input sp-mono sp-input-with-action"
									style="width: 100%; min-width: 0;"
									:type="showPassword ? 'text' : 'password'"
									:placeholder="accountModal.mode === 'edit' ? 'Leave blank to keep existing password' : 'Enter strong password'"
									:required="accountModal.mode === 'add'"
								/>
								<button
									type="button"
									class="sp-input-action-btn"
									:aria-label="showPassword ? 'Hide password' : 'Show password'"
									@click="showPassword = !showPassword"
								>
									<i :class="showPassword ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye'" aria-hidden="true"></i>
								</button>
							</div>
							<ul class="sp-pass-rules">
								<li :class="{ 'is-met': passwordChecks.length }">8 characters long</li>
								<li :class="{ 'is-met': passwordChecks.mixed }">1 uppercase &amp; 1 lowercase character</li>
								<li :class="{ 'is-met': passwordChecks.number }">1 number</li>
							</ul>
						</div>

						<div>
							<button
								type="button"
								class="sp-btn sp-btn-ghost sp-btn-sm"
								:aria-expanded="showAdvanced"
								@click="showAdvanced = !showAdvanced"
							>
								<i :class="showAdvanced ? 'fa-solid fa-chevron-up' : 'fa-solid fa-chevron-down'" aria-hidden="true"></i>
								<span>Advanced Options</span>
							</button>
						</div>

						<div v-if="showAdvanced" class="sp-advanced-box">
							<div class="sp-field">
								<div class="sp-label-with-action">
									<label for="sp-acc-quota">Quota (MB)</label>
									<label class="sp-checkbox-label" style="font-size: 12px;">
										<input v-model="accountForm.unlimitedQuota" type="checkbox" />
										<span>Unlimited (∞)</span>
									</label>
								</div>
								<input
									id="sp-acc-quota"
									v-model.number="accountForm.quotaMb"
									class="sp-input sp-mono"
									type="number"
									min="1"
									step="1"
									:disabled="accountForm.unlimitedQuota"
								/>
							</div>

							<div class="sp-field">
								<label for="sp-acc-aliases">Aliases (comma or line separated)</label>
								<textarea
									id="sp-acc-aliases"
									v-model="accountForm.aliasesText"
									class="sp-textarea sp-textarea-sm"
									placeholder="sales@example.com&#10;info"
								></textarea>
							</div>

							<div class="sp-field">
								<label for="sp-acc-forward">Forward To (destination addresses)</label>
								<textarea
									id="sp-acc-forward"
									v-model="accountForm.forwardText"
									class="sp-textarea sp-textarea-sm"
									placeholder="ops@example.com"
								></textarea>
								<label class="sp-checkbox-label" style="font-size: 12px; margin-top: 4px;">
									<input v-model="accountForm.doNotStoreForwarded" type="checkbox" />
									<span>Do not store forwarded mail locally</span>
								</label>
							</div>

							<div class="sp-field">
								<label class="sp-checkbox-label" style="font-size: 12.5px; font-weight: 600;">
									<input v-model="accountForm.autoReplyEnabled" type="checkbox" />
									<span>Enable Auto Reply</span>
								</label>
								<template v-if="accountForm.autoReplyEnabled">
									<input
										v-model="accountForm.autoReplySubject"
										class="sp-input"
										type="text"
										placeholder="Auto-Reply Subject (e.g. Out of Office)"
										aria-label="Auto reply subject"
									/>
									<textarea
										v-model="accountForm.autoReplyMessage"
										class="sp-textarea sp-textarea-sm"
										placeholder="Enter automatic reply message..."
										aria-label="Auto reply message"
									></textarea>
								</template>
							</div>

							<div class="sp-field">
								<label for="sp-acc-rate">Rate Limit (emails / hour)</label>
								<input
									id="sp-acc-rate"
									v-model.number="accountForm.rateLimit"
									class="sp-input sp-mono"
									type="number"
									min="1"
									step="1"
								/>
							</div>
						</div>

						<div class="sp-field">
							<label for="sp-acc-send-to">Email login credentials to (optional)</label>
							<input
								id="sp-acc-send-to"
								v-model="accountForm.sendCredentialsTo"
								class="sp-input"
								type="email"
								placeholder="recipient@example.com"
							/>
						</div>

						<div class="sp-sticky-form-actions">
							<button type="button" class="sp-btn sp-btn-ghost" @click="accountModal.open = false">Cancel</button>
							<button type="submit" class="sp-btn sp-btn-primary">
								{{ accountModal.mode === 'add' ? 'Save Account' : 'Update Account' }}
							</button>
						</div>
					</div>

					<!-- Right Column: Common Account Settings (Screenshot 3 parity) -->
					<aside class="sp-common-settings" aria-label="Common Account Settings">
						<h3 class="sp-common-title">Common Account Settings</h3>
						<p class="sp-common-sub">Connect to this account using credentials:</p>

						<div class="sp-copy-fields">
							<div class="sp-copy-field">
								<span class="sp-copy-label">Username</span>
								<div class="sp-copy-row">
									<input class="sp-input sp-mono sp-copy-input" :value="previewEmail" readonly aria-label="Mail username" />
									<button type="button" class="sp-btn sp-btn-ghost sp-btn-sm" aria-label="Copy username" @click="copyField(previewEmail, 'Username')">
										<i class="fa-regular fa-copy" aria-hidden="true"></i>
									</button>
								</div>
							</div>
							<div class="sp-copy-field">
								<span class="sp-copy-label">Password</span>
								<div class="sp-copy-row">
									<input
										class="sp-input sp-mono sp-copy-input"
										:value="accountForm.password || '••••••••'"
										readonly
										aria-label="Mail password preview"
									/>
									<button
										type="button"
										class="sp-btn sp-btn-ghost sp-btn-sm"
										aria-label="Copy password"
										:disabled="!accountForm.password"
										@click="copyField(accountForm.password, 'Password')"
									>
										<i class="fa-regular fa-copy" aria-hidden="true"></i>
									</button>
								</div>
							</div>
							<div class="sp-copy-field">
								<span class="sp-copy-label">Webmail</span>
								<div class="sp-copy-row">
									<input class="sp-input sp-mono sp-copy-input" :value="`https://webmail.${accountForm.domain}`" readonly aria-label="Webmail URL" />
									<button
										type="button"
										class="sp-btn sp-btn-ghost sp-btn-sm"
										aria-label="Copy webmail URL"
										@click="copyField(`https://webmail.${accountForm.domain}`, 'Webmail URL')"
									>
										<i class="fa-regular fa-copy" aria-hidden="true"></i>
									</button>
								</div>
							</div>
							<div class="sp-copy-field">
								<span class="sp-copy-label">Hostname</span>
								<div class="sp-copy-row">
									<input class="sp-input sp-mono sp-copy-input" :value="`mail.${accountForm.domain}`" readonly aria-label="Mail hostname" />
									<button
										type="button"
										class="sp-btn sp-btn-ghost sp-btn-sm"
										aria-label="Copy mail hostname"
										@click="copyField(`mail.${accountForm.domain}`, 'Hostname')"
									>
										<i class="fa-regular fa-copy" aria-hidden="true"></i>
									</button>
								</div>
							</div>
						</div>

						<div class="sp-proto-block">
							<h4>IMAP Settings</h4>
							<div class="sp-proto-row"><span>Authentication</span><span class="sp-mono">Normal password</span></div>
							<div class="sp-proto-row"><span>SSL/TLS</span><span class="sp-mono">Port 993</span></div>
							<div class="sp-proto-row"><span>STARTTLS</span><span class="sp-mono">Port 143</span></div>
						</div>

						<div class="sp-proto-block">
							<h4>POP3 Settings</h4>
							<div class="sp-proto-row"><span>Authentication</span><span class="sp-mono">Normal password</span></div>
							<div class="sp-proto-row"><span>SSL/TLS</span><span class="sp-mono">Port 995</span></div>
							<div class="sp-proto-row"><span>STARTTLS</span><span class="sp-mono">Port 110</span></div>
						</div>

						<div class="sp-proto-block">
							<h4>SMTP Settings</h4>
							<div class="sp-proto-row"><span>Authentication</span><span class="sp-mono">Normal password</span></div>
							<div class="sp-proto-row"><span>SSL/TLS</span><span class="sp-mono">Port 465</span></div>
							<div class="sp-proto-row"><span>STARTTLS</span><span class="sp-mono">Port 587</span></div>
						</div>

						<div v-if="copiedLabel" class="sp-copied-hint sp-mono">
							Copied {{ copiedLabel }} to clipboard
						</div>
					</aside>
				</form>
			</div>
		</div>

		<!-- MODAL 2: ADD / EDIT MAIL DOMAIN -->
		<div
			v-if="domainModal.open"
			class="sp-modal-backdrop"
			role="dialog"
			aria-modal="true"
			:aria-label="domainModal.mode === 'add' ? 'Add Mail Domain' : 'Edit Mail Domain'"
			@click.self="domainModal.open = false"
		>
			<div class="sp-modal">
				<div class="sp-modal-header">
					<h2 class="sp-modal-title">
						{{ domainModal.mode === 'add' ? 'Add Mail Domain' : `Edit Mail Domain · ${domainForm.domain}` }}
					</h2>
					<button
						type="button"
						class="sp-btn sp-btn-ghost sp-btn-sm"
						aria-label="Close mail domain modal"
						@click="domainModal.open = false"
					>
						<i class="fa-solid fa-xmark" aria-hidden="true"></i>
					</button>
				</div>

				<div v-if="localFormError" class="sp-error-banner" style="margin-bottom: 12px;">
					{{ localFormError }}
				</div>

				<form class="sp-form-grid" @submit.prevent="submitDomainForm">
					<div class="sp-field">
						<label for="sp-mdom-name">Domain</label>
						<input
							id="sp-mdom-name"
							v-model="domainForm.domain"
							class="sp-input sp-mono"
							type="text"
							placeholder="siliconempire.co.uk"
							:disabled="domainModal.mode === 'edit'"
							required
						/>
					</div>

					<div class="sp-domain-checks">
						<label class="sp-checkbox-label">
							<input v-model="domainForm.antiVirus" type="checkbox" />
							<span>Anti-Virus (ClamAV)</span>
						</label>
						<label class="sp-checkbox-label">
							<input v-model="domainForm.spamFilter" type="checkbox" />
							<span>Spam Filter (SpamAssassin)</span>
						</label>
						<label class="sp-checkbox-label">
							<input v-model="domainForm.dkim" type="checkbox" />
							<span>DKIM Support</span>
						</label>
						<label class="sp-checkbox-label">
							<input v-model="domainForm.ssl" type="checkbox" />
							<span>Enable SSL / Let's Encrypt</span>
						</label>
					</div>

					<div class="sp-settings-grid">
						<div class="sp-field">
							<label for="sp-mdom-webmail">Webmail Client</label>
							<select id="sp-mdom-webmail" v-model="domainForm.webmail" class="sp-input">
								<option value="Roundcube">Roundcube</option>
								<option value="SnappyMail">SnappyMail</option>
								<option value="Disabled">Disabled</option>
							</select>
						</div>
						<div class="sp-field">
							<label for="sp-mdom-rate">Rate Limit (emails / hr)</label>
							<input id="sp-mdom-rate" v-model.number="domainForm.rateLimit" class="sp-input sp-mono" type="number" min="1" step="1" />
						</div>
					</div>

					<div class="sp-field">
						<label for="sp-mdom-catchall">Catch-All Email (optional)</label>
						<input
							id="sp-mdom-catchall"
							v-model="domainForm.catchAll"
							class="sp-input sp-mono"
							type="email"
							placeholder="postmaster@example.com"
						/>
					</div>

					<div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px;">
						<button type="button" class="sp-btn sp-btn-ghost" @click="domainModal.open = false">Cancel</button>
						<button type="submit" class="sp-btn sp-btn-primary">
							{{ domainModal.mode === 'add' ? 'Add Domain' : 'Save Changes' }}
						</button>
					</div>
				</form>
			</div>
		</div>

		<!-- MODAL 3: WEBMAIL LOGIN & NEW MESSAGES INBOX -->
		<div
			v-if="inboxModal.open && activeInboxAccount"
			class="sp-modal-backdrop"
			role="dialog"
			aria-modal="true"
			:aria-label="inboxModal.mode === 'login' ? 'Webmail Login' : 'Mailbox Messages'"
			@click.self="inboxModal.open = false"
		>
			<div class="sp-modal">
				<div class="sp-modal-header">
					<div>
						<h2 class="sp-modal-title">
							{{ inboxModal.mode === 'login' ? 'Webmail Login' : 'New Messages' }}
						</h2>
						<p class="sp-view-sub sp-mono" style="margin-top: 2px;">{{ activeInboxAccount.email }}</p>
					</div>
					<button
						type="button"
						class="sp-btn sp-btn-ghost sp-btn-sm"
						aria-label="Close webmail modal"
						@click="inboxModal.open = false"
					>
						<i class="fa-solid fa-xmark" aria-hidden="true"></i>
					</button>
				</div>

				<div class="sp-form-grid">
					<div class="sp-webmail-meta">
						<div class="sp-proto-row">
							<span>Webmail Portal</span>
							<span class="sp-mono">https://webmail.{{ activeInboxAccount.domain }}</span>
						</div>
						<div class="sp-proto-row">
							<span>IMAP / SMTP Host</span>
							<span class="sp-mono">mail.{{ activeInboxAccount.domain }} (993 / 465)</span>
						</div>
						<div class="sp-proto-row">
							<span>Storage Used</span>
							<span class="sp-mono">
								{{ formatMb(activeInboxAccount.usedMb) }} /
								{{ activeInboxAccount.unlimitedQuota || !activeInboxAccount.quotaMb ? '∞' : formatMb(activeInboxAccount.quotaMb) }}
							</span>
						</div>
					</div>

					<div>
						<div class="sp-inbox-list-head">
							<span class="sp-section-kicker" style="margin: 0;">
								Recent Messages ({{ activeInboxAccount.unreadCount }} unread)
							</span>
							<button
								v-if="activeInboxAccount.unreadCount > 0"
								type="button"
								class="sp-btn sp-btn-ghost sp-btn-sm"
								@click="$emit('mark-mail-read', activeInboxAccount.id)"
							>
								Mark All Read
							</button>
						</div>

						<div v-if="activeInboxAccount.messages && activeInboxAccount.messages.length" class="sp-inbox-list">
							<div
								v-for="msg in activeInboxAccount.messages"
								:key="msg.id"
								class="sp-inbox-item"
								:class="{ 'is-unread': msg.unread }"
							>
								<div class="sp-inbox-row-top">
									<strong class="sp-inbox-subject">{{ msg.subject }}</strong>
									<span class="sp-mono sp-inbox-time">{{ msg.time }}</span>
								</div>
								<div class="sp-mono sp-inbox-from">{{ msg.from }}</div>
								<div class="sp-inbox-snippet">{{ msg.snippet }}</div>
							</div>
						</div>
						<div v-else class="sp-inbox-empty">
							No unread messages in this mailbox.
						</div>
					</div>

					<div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px;">
						<button type="button" class="sp-btn sp-btn-ghost" @click="inboxModal.open = false">Close</button>
						<button
							type="button"
							class="sp-btn sp-btn-primary"
							@click="launchWebmailSession(activeInboxAccount)"
						>
							<i class="fa-solid fa-key" aria-hidden="true"></i>
							<span>Launch Roundcube Webmail</span>
						</button>
					</div>
				</div>
			</div>
		</div>
	</section>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue';
import { buildRoundcubeLoginUrl, computeMailDomainStats } from '../../lib/panelState.js';

const props = defineProps({
	state: { type: Object, required: true },
	mailError: { type: String, default: '' },
});

const emit = defineEmits([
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
]);

// Domain table state (Block 1)
const domainSearch = ref('');
const domainSort = ref('name');
const selectedDomainIds = ref([]);
const domainBulkAction = ref('');

// Mail stack detection on live hosts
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

// Selected domain for bottom email list switcher (Block 2)
const defaultDomainName = computed(() => props.state.mailDomains?.[0]?.domain || '');
const selectedDomain = ref(defaultDomainName.value || 'all');

watch(
	() => props.state.mailDomains,
	(list) => {
		if (!list?.length) {
			selectedDomain.value = 'all';
			return;
		}
		if (selectedDomain.value !== 'all' && !list.some((d) => d.domain === selectedDomain.value)) {
			selectedDomain.value = list[0].domain;
		}
	},
	{ deep: true },
);

const accountSearch = ref('');
const accountSort = ref('name');
const selectedAccountIds = ref([]);
const accountBulkAction = ref('');

const domainStatsMap = computed(() => {
	const map = {};
	for (const dom of props.state.mailDomains || []) {
		map[dom.domain] = computeMailDomainStats(props.state, dom.domain);
	}
	return map;
});

const activeDomainObj = computed(() =>
	(props.state.mailDomains || []).find((d) => d.domain === selectedDomain.value) || null,
);

const filteredMailDomains = computed(() => {
	const q = domainSearch.value.trim().toLowerCase();
	const list = (props.state.mailDomains || []).filter(
		(d) => !q || d.domain.toLowerCase().includes(q),
	);
	return [...list].sort((a, b) => {
		if (domainSort.value === 'accounts') {
			return (domainStatsMap.value[b.domain]?.accountCount || 0) - (domainStatsMap.value[a.domain]?.accountCount || 0);
		}
		if (domainSort.value === 'disk') {
			return (domainStatsMap.value[b.domain]?.diskUsedMb || 0) - (domainStatsMap.value[a.domain]?.diskUsedMb || 0);
		}
		return a.domain.localeCompare(b.domain);
	});
});

const allDomainsSelected = computed(
	() =>
		filteredMailDomains.value.length > 0 &&
		filteredMailDomains.value.every((d) => selectedDomainIds.value.includes(d.id)),
);

function toggleAllDomains(checked) {
	selectedDomainIds.value = checked ? filteredMailDomains.value.map((d) => d.id) : [];
}

function runDomainBulkAction() {
	if (!selectedDomainIds.value.length || !domainBulkAction.value) return;
	emit('bulk-mail-domains', {
		ids: [...selectedDomainIds.value],
		action: domainBulkAction.value,
	});
	selectedDomainIds.value = [];
	domainBulkAction.value = '';
}

function selectDomainForBottom(domainName) {
	selectedDomain.value = domainName;
	selectedAccountIds.value = [];
}

function quickToggleDomainFlag(dom, flagKey) {
	emit('update-mail-domain', {
		id: dom.id,
		payload: { [flagKey]: !dom[flagKey] },
	});
}

function handleDeleteDomainClick(dom) {
	emit('delete-mail-domain', dom.id);
}

const filteredMailAccounts = computed(() => {
	const q = accountSearch.value.trim().toLowerCase();
	const list = (props.state.mailAccounts || []).filter((m) => {
		const matchesDomain = selectedDomain.value === 'all' || m.domain === selectedDomain.value;
		const matchesText =
			!q ||
			m.email.toLowerCase().includes(q) ||
			(m.aliases || []).some((a) => a.toLowerCase().includes(q)) ||
			(m.forwardTo || []).some((f) => f.toLowerCase().includes(q));
		return matchesDomain && matchesText;
	});
	return [...list].sort((a, b) => {
		if (accountSort.value === 'disk') return (Number(b.usedMb) || 0) - (Number(a.usedMb) || 0);
		if (accountSort.value === 'unread') return (Number(b.unreadCount) || 0) - (Number(a.unreadCount) || 0);
		return a.email.localeCompare(b.email);
	});
});

const allAccountsSelected = computed(
	() =>
		filteredMailAccounts.value.length > 0 &&
		filteredMailAccounts.value.every((m) => selectedAccountIds.value.includes(m.id)),
);

function toggleAllAccounts(checked) {
	selectedAccountIds.value = checked ? filteredMailAccounts.value.map((m) => m.id) : [];
}

function runAccountBulkAction() {
	if (!selectedAccountIds.value.length || !accountBulkAction.value) return;
	emit('bulk-mail-accounts', {
		ids: [...selectedAccountIds.value],
		action: accountBulkAction.value,
	});
	selectedAccountIds.value = [];
	accountBulkAction.value = '';
}

function formatMb(val) {
	const num = Number(val) || 0;
	return `${num % 1 === 0 ? num.toFixed(0) : num.toFixed(2)} MB`;
}

function storagePercent(mail) {
	if (mail.unlimitedQuota || !mail.quotaMb) {
		return Math.min(100, Math.max(4, Math.round(((Number(mail.usedMb) || 0) / 1024) * 100)));
	}
	return Math.min(100, Math.max(2, Math.round(((Number(mail.usedMb) || 0) / mail.quotaMb) * 100)));
}

// Modals state
const localFormError = ref('');
const copiedLabel = ref('');
let copyTimer = null;

function copyField(text, label) {
	if (!text) return;
	if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
		navigator.clipboard.writeText(text).catch(() => {});
	}
	copiedLabel.value = label;
	if (copyTimer) clearTimeout(copyTimer);
	copyTimer = setTimeout(() => {
		copiedLabel.value = '';
	}, 2000);
}

// Add / Edit Mail Account Modal
const accountModal = reactive({
	open: false,
	mode: 'add',
	editingId: null,
});

const showPassword = ref(false);
const showAdvanced = ref(false);

const accountForm = reactive({
	domain: '',
	localPart: '',
	password: '',
	quotaMb: 2048,
	unlimitedQuota: false,
	aliasesText: '',
	forwardText: '',
	doNotStoreForwarded: false,
	autoReplyEnabled: false,
	autoReplySubject: '',
	autoReplyMessage: '',
	rateLimit: 200,
	sendCredentialsTo: '',
});

const previewEmail = computed(() => {
	const local = accountForm.localPart.trim() || 'account';
	return `${local}@${accountForm.domain}`;
});

const passwordChecks = computed(() => {
	const pwd = accountForm.password || '';
	return {
		length: pwd.length >= 8,
		mixed: /[a-z]/.test(pwd) && /[A-Z]/.test(pwd),
		number: /\d/.test(pwd),
	};
});

function generateAccountPassword() {
	const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
	let out = 'Sp7';
	for (let i = 0; i < 11; i += 1) {
		out += chars[Math.floor(Math.random() * chars.length)];
	}
	accountForm.password = out;
	showPassword.value = true;
}

function openAddAccountModal(targetDomain) {
	localFormError.value = '';
	copiedLabel.value = '';
	accountModal.mode = 'add';
	accountModal.editingId = null;
	accountForm.domain = targetDomain || defaultDomainName.value;
	accountForm.localPart = '';
	accountForm.password = '';
	accountForm.quotaMb = 2048;
	accountForm.unlimitedQuota = false;
	accountForm.aliasesText = '';
	accountForm.forwardText = '';
	accountForm.doNotStoreForwarded = false;
	accountForm.autoReplyEnabled = false;
	accountForm.autoReplySubject = '';
	accountForm.autoReplyMessage = '';
	accountForm.rateLimit = 200;
	accountForm.sendCredentialsTo = '';
	showPassword.value = false;
	showAdvanced.value = false;
	accountModal.open = true;
}

function openEditAccountModal(mail, expandAdvanced = true) {
	localFormError.value = '';
	copiedLabel.value = '';
	const [localPart] = mail.email.split('@');
	accountModal.mode = 'edit';
	accountModal.editingId = mail.id;
	accountForm.domain = mail.domain;
	accountForm.localPart = localPart;
	accountForm.password = '';
	accountForm.quotaMb = mail.quotaMb || 2048;
	accountForm.unlimitedQuota = Boolean(mail.unlimitedQuota || !mail.quotaMb);
	accountForm.aliasesText = (mail.aliases || []).join('\n');
	accountForm.forwardText = (mail.forwardTo || []).join('\n');
	accountForm.doNotStoreForwarded = Boolean(mail.doNotStoreForwarded);
	accountForm.autoReplyEnabled = Boolean(mail.autoReply?.enabled);
	accountForm.autoReplySubject = mail.autoReply?.subject || '';
	accountForm.autoReplyMessage = mail.autoReply?.message || '';
	accountForm.rateLimit = mail.rateLimit || 200;
	accountForm.sendCredentialsTo = '';
	showPassword.value = false;
	showAdvanced.value = expandAdvanced;
	accountModal.open = true;
}

function submitAccountForm() {
	localFormError.value = '';
	if (accountModal.mode === 'add') {
		if (!accountForm.localPart.trim()) {
			localFormError.value = 'Enter an account name before saving.';
			return;
		}
		if (accountForm.password.length < 8) {
			localFormError.value = 'Password must be at least 8 characters long.';
			return;
		}
		emit('add-mail-account', {
			localPart: accountForm.localPart,
			domain: accountForm.domain,
			password: accountForm.password,
			quotaMb: accountForm.quotaMb,
			unlimitedQuota: accountForm.unlimitedQuota,
			aliases: accountForm.aliasesText,
			forwardTo: accountForm.forwardText,
			doNotStoreForwarded: accountForm.doNotStoreForwarded,
			autoReplyEnabled: accountForm.autoReplyEnabled,
			autoReplySubject: accountForm.autoReplySubject,
			autoReplyMessage: accountForm.autoReplyMessage,
			rateLimit: accountForm.rateLimit,
			sendCredentialsTo: accountForm.sendCredentialsTo.trim() || undefined,
		});
		selectedDomain.value = accountForm.domain;
		accountModal.open = false;
		return;
	}

	emit('update-mail-account', {
		id: accountModal.editingId,
		payload: {
			password: accountForm.password || undefined,
			quotaMb: accountForm.quotaMb,
			unlimitedQuota: accountForm.unlimitedQuota,
			aliases: accountForm.aliasesText,
			forwardTo: accountForm.forwardText,
			doNotStoreForwarded: accountForm.doNotStoreForwarded,
			autoReplyEnabled: accountForm.autoReplyEnabled,
			autoReplySubject: accountForm.autoReplySubject,
			autoReplyMessage: accountForm.autoReplyMessage,
			rateLimit: accountForm.rateLimit,
		},
	});
	accountModal.open = false;
}

// Add / Edit Mail Domain Modal
const domainModal = reactive({
	open: false,
	mode: 'add',
	editingId: null,
});

const domainForm = reactive({
	domain: '',
	antiVirus: true,
	spamFilter: true,
	dkim: true,
	ssl: true,
	webmail: 'Roundcube',
	catchAll: '',
	rateLimit: 200,
});

function openAddDomainModal() {
	localFormError.value = '';
	domainModal.mode = 'add';
	domainModal.editingId = null;
	domainForm.domain = '';
	domainForm.antiVirus = true;
	domainForm.spamFilter = true;
	domainForm.dkim = true;
	domainForm.ssl = true;
	domainForm.webmail = 'Roundcube';
	domainForm.catchAll = '';
	domainForm.rateLimit = 200;
	domainModal.open = true;
}

function openEditDomainModal(dom) {
	localFormError.value = '';
	domainModal.mode = 'edit';
	domainModal.editingId = dom.id;
	domainForm.domain = dom.domain;
	domainForm.antiVirus = Boolean(dom.antiVirus);
	domainForm.spamFilter = Boolean(dom.spamFilter);
	domainForm.dkim = Boolean(dom.dkim);
	domainForm.ssl = Boolean(dom.ssl);
	domainForm.webmail = dom.webmail || 'Roundcube';
	domainForm.catchAll = dom.catchAll || '';
	domainForm.rateLimit = dom.rateLimit || 200;
	domainModal.open = true;
}

function submitDomainForm() {
	localFormError.value = '';
	if (domainModal.mode === 'add') {
		const clean = domainForm.domain.trim().toLowerCase();
		if (!clean.includes('.')) {
			localFormError.value = 'Enter a valid mail domain name (e.g. siliconempire.co.uk).';
			return;
		}
		emit('add-mail-domain', { ...domainForm, domain: clean });
		selectedDomain.value = clean;
		domainModal.open = false;
		return;
	}
	emit('update-mail-domain', {
		id: domainModal.editingId,
		payload: {
			antiVirus: domainForm.antiVirus,
			spamFilter: domainForm.spamFilter,
			dkim: domainForm.dkim,
			ssl: domainForm.ssl,
			webmail: domainForm.webmail,
			catchAll: domainForm.catchAll,
			rateLimit: domainForm.rateLimit,
		},
	});
	domainModal.open = false;
}

// Webmail Login & Inbox Modal
const inboxModal = reactive({
	open: false,
	mode: 'inbox',
	accountId: null,
});

const activeInboxAccount = computed(() =>
	(props.state.mailAccounts || []).find((m) => m.id === inboxModal.accountId) || null,
);

function openInboxModal(mail, mode = 'inbox') {
	inboxModal.accountId = mail.id;
	inboxModal.mode = mode;
	inboxModal.open = true;
}

function goToRoundcubeLogin(email = '', domain = '') {
	const url = buildRoundcubeLoginUrl(email, domain);
	emit('webmail-login', email || `webmail.${domain}`);
	if (typeof window !== 'undefined') {
		window.location.assign(url);
	}
}

function openDomainWebmail(dom) {
	const firstAccount = (props.state.mailAccounts || []).find((m) => m.domain === dom.domain);
	goToRoundcubeLogin(firstAccount ? firstAccount.email : '', dom.domain);
}

function launchWebmailSession(mail) {
	inboxModal.open = false;
	goToRoundcubeLogin(mail.email, mail.domain);
}
</script>

<style scoped>
.sp-mail-toolbar {
	margin-top: 14px;
	margin-bottom: 12px;
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
	flex-wrap: wrap;
}

.sp-mail-toolbar-left {
	display: flex;
	align-items: center;
	gap: 10px;
	flex-wrap: wrap;
}

.sp-domain-switcher-wrap {
	display: inline-flex;
	align-items: center;
	gap: 8px;
}

.sp-select-wrap {
	position: relative;
	display: inline-flex;
	align-items: center;
}

.sp-select-has-caret {
	appearance: none;
	-webkit-appearance: none;
	padding-right: 32px !important;
	cursor: pointer;
}

.sp-select-caret {
	position: absolute;
	right: 11px;
	font-size: 11px;
	color: var(--sp-text-secondary);
	pointer-events: none;
}

.sp-domain-switcher-select {
	min-width: 242px;
	height: 34px;
	font-weight: 600;
}

.sp-mail-sort-label {
	font-family: var(--sp-font-mono);
	font-size: 11px;
	font-weight: 600;
	letter-spacing: 0.06em;
	text-transform: uppercase;
	color: var(--sp-text-muted);
	white-space: nowrap;
}

.sp-mail-select-sm {
	min-width: 138px;
	height: 32px;
	padding: 0 10px;
	font-size: 12.5px;
}

.sp-mail-bulk-group {
	display: inline-flex;
	align-items: center;
	gap: 6px;
}

.sp-mail-search-wrap {
	flex: 0 1 240px;
}

.sp-mail-search {
	width: 100%;
	min-width: 180px;
	height: 32px;
	font-size: 12.5px;
}

.sp-mail-checkbox {
	width: 15px;
	height: 15px;
	accent-color: #005ce6;
	cursor: pointer;
	margin: 0;
}

.sp-mail-table tbody tr.is-domain-selected {
	background-color: var(--sp-surface-inner);
}

.sp-mail-table tbody tr.is-row-suspended td {
	opacity: 0.65;
}

.sp-domain-name-cell {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
	min-width: 240px;
}

.sp-domain-select-btn {
	background: transparent;
	border: none;
	padding: 0;
	color: var(--sp-text);
	font-size: 13px;
	font-weight: 600;
	cursor: pointer;
	display: inline-flex;
	align-items: center;
	gap: 8px;
	text-align: left;
}

.sp-domain-select-btn:hover {
	text-decoration: underline;
}

.sp-email-primary {
	font-size: 13px;
	font-weight: 600;
	color: var(--sp-text);
	display: inline-flex;
	align-items: center;
	gap: 8px;
}

.sp-suspended-tag {
	font-family: var(--sp-font-mono);
	font-size: 11px;
	font-weight: 600;
	color: var(--sp-badge-warn-text);
}

.sp-row-icon-actions,
.sp-account-actions {
	display: inline-flex;
	align-items: center;
	gap: 4px;
	flex-shrink: 0;
}

.sp-icon-action-btn {
	position: relative;
	width: 30px;
	height: 30px;
	border-radius: 6px;
	border: 1px solid transparent;
	background: transparent;
	color: var(--sp-text-secondary);
	font-size: 13px;
	cursor: pointer;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.sp-icon-action-btn:hover {
	background-color: var(--sp-surface-hover);
	border-color: var(--sp-border-strong);
	color: var(--sp-text);
}

.sp-icon-action-btn.is-danger:hover {
	color: var(--sp-badge-err-text);
}

.sp-icon-action-btn:focus-visible,
.sp-flag-btn:focus-visible,
.sp-feature-cell-btn:focus-visible {
	outline: 2px solid #38bdf8;
	outline-offset: 2px;
}

.sp-unread-btn {
	margin-right: 4px;
}

.sp-unread-circle {
	position: absolute;
	top: -3px;
	right: -4px;
	min-width: 17px;
	height: 17px;
	padding: 0 4px;
	border-radius: 999px;
	background-color: #dc2626;
	color: #ffffff;
	font-size: 10px;
	font-weight: 700;
	line-height: 1;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	border: 1.5px solid var(--sp-surface);
	pointer-events: none;
}

.sp-flag-btn {
	background: transparent;
	border: none;
	width: 28px;
	height: 28px;
	border-radius: 6px;
	cursor: pointer;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	font-size: 14px;
	transition: background-color 0.15s ease;
}

.sp-flag-btn:hover {
	background-color: var(--sp-surface-hover);
}

.sp-flag-on {
	color: #22c55e;
}

.sp-flag-off {
	color: var(--sp-text-muted);
	opacity: 0.65;
}

.sp-flag-err {
	color: #ef4444;
}

.sp-storage-cell {
	display: flex;
	flex-direction: column;
	gap: 5px;
	min-width: 125px;
}

.sp-storage-text {
	font-size: 12px;
	white-space: nowrap;
	color: var(--sp-text-secondary);
}

.sp-storage-text strong {
	color: var(--sp-text);
	font-weight: 600;
}

.sp-storage-sep {
	margin: 0 4px;
	color: var(--sp-text-muted);
}

.sp-storage-bar {
	width: 100%;
	height: 4px;
	border-radius: 999px;
	background-color: var(--sp-progress-track);
	overflow: hidden;
}

.sp-storage-bar-fill {
	height: 100%;
	border-radius: 999px;
	background-color: var(--sp-progress-fill);
}

.sp-feature-cell-btn {
	background: transparent;
	border: 1px solid transparent;
	border-radius: 6px;
	padding: 4px 7px;
	color: var(--sp-text-secondary);
	font-size: 12px;
	cursor: pointer;
	display: inline-flex;
	align-items: center;
	gap: 5px;
	max-width: 190px;
	transition: background-color 0.15s ease, border-color 0.15s ease;
}

.sp-feature-cell-btn:hover {
	background-color: var(--sp-surface-hover);
	border-color: var(--sp-border);
	color: var(--sp-text);
}

.sp-feature-center {
	justify-content: center;
}

.sp-feature-val {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	color: var(--sp-text);
}

.sp-feature-extra {
	color: var(--sp-text-muted);
	font-size: 11px;
	flex-shrink: 0;
}

.sp-autoreply-on {
	display: inline-flex;
	align-items: center;
	gap: 5px;
	font-family: var(--sp-font-mono);
	font-size: 11.5px;
	font-weight: 600;
	color: var(--sp-badge-ok-text);
}

.sp-mail-table-footer {
	margin-top: 10px;
	padding-top: 10px;
	border-top: 1px solid var(--sp-border);
	font-size: 12px;
	color: var(--sp-text-muted);
}

.sp-mail-bottom-actions {
	display: flex;
	align-items: center;
	gap: 8px;
	flex-wrap: wrap;
}

/* Split Modal for Add/Edit Mail Account */
.sp-modal-wide {
	max-width: 820px;
}

.sp-sticky-form-actions {
	position: sticky;
	bottom: -20px;
	display: flex;
	justify-content: flex-end;
	gap: 8px;
	margin-top: 6px;
	padding: 12px 0 4px;
	background-color: var(--sp-surface);
	border-top: 1px solid var(--sp-border);
}

.sp-account-split {
	display: grid;
	grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.9fr);
	gap: 20px;
	align-items: start;
}

.sp-label-with-action {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
}

.sp-inline-gen-btn {
	background: transparent;
	border: none;
	padding: 0;
	color: var(--sp-live-text);
	font-size: 12px;
	font-weight: 600;
	cursor: pointer;
	display: inline-flex;
	align-items: center;
	gap: 5px;
}

.sp-inline-gen-btn:hover {
	text-decoration: underline;
}

.sp-pass-rules {
	margin: 4px 0 0;
	padding-left: 18px;
	font-size: 11.5px;
	color: var(--sp-text-muted);
	display: flex;
	flex-direction: column;
	gap: 2px;
}

.sp-pass-rules li.is-met {
	color: var(--sp-badge-ok-text);
}

.sp-advanced-box {
	padding: 12px;
	border-radius: 8px;
	background-color: var(--sp-surface-inner);
	border: 1px solid var(--sp-border);
	display: flex;
	flex-direction: column;
	gap: 12px;
}

.sp-textarea-sm {
	min-height: 64px;
}

.sp-common-settings {
	padding: 14px 16px;
	border-radius: 10px;
	background-color: var(--sp-surface-inner);
	border: 1px solid var(--sp-border);
	display: flex;
	flex-direction: column;
	gap: 12px;
}

.sp-common-title {
	margin: 0;
	font-size: 14px;
	font-weight: 700;
	color: var(--sp-text);
}

.sp-common-sub {
	margin: -6px 0 0;
	font-size: 12px;
	color: var(--sp-text-secondary);
}

.sp-copy-fields {
	display: flex;
	flex-direction: column;
	gap: 8px;
}

.sp-copy-field {
	display: flex;
	flex-direction: column;
	gap: 3px;
}

.sp-copy-label {
	font-size: 11.5px;
	font-weight: 600;
	color: var(--sp-text-secondary);
}

.sp-copy-row {
	display: flex;
	align-items: center;
	gap: 6px;
}

.sp-copy-input {
	flex: 1;
	min-width: 0;
	height: 30px;
	font-size: 12px;
}

.sp-proto-block {
	padding-top: 8px;
	border-top: 1px solid var(--sp-border);
	display: flex;
	flex-direction: column;
	gap: 4px;
}

.sp-proto-block h4 {
	margin: 0 0 3px;
	font-size: 12.5px;
	font-weight: 700;
	color: var(--sp-text);
}

.sp-proto-row {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 10px;
	font-size: 12px;
	color: var(--sp-text-secondary);
}

.sp-copied-hint {
	font-size: 11.5px;
	color: var(--sp-badge-ok-text);
}

.sp-domain-checks {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: 10px;
	padding: 10px 12px;
	border-radius: 8px;
	background-color: var(--sp-surface-inner);
	border: 1px solid var(--sp-border);
}

.sp-webmail-meta {
	padding: 10px 12px;
	border-radius: 8px;
	background-color: var(--sp-surface-inner);
	border: 1px solid var(--sp-border);
	display: flex;
	flex-direction: column;
	gap: 6px;
}

.sp-inbox-list-head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 10px;
	margin-bottom: 8px;
}

.sp-inbox-list {
	display: flex;
	flex-direction: column;
	gap: 8px;
}

.sp-inbox-item {
	padding: 10px 12px;
	border-radius: 8px;
	background-color: var(--sp-surface-inner);
	border: 1px solid var(--sp-border);
}

.sp-inbox-item.is-unread {
	border-color: var(--sp-border-strong);
}

.sp-inbox-row-top {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 10px;
}

.sp-inbox-subject {
	font-size: 13px;
	color: var(--sp-text);
}

.sp-inbox-time {
	font-size: 11px;
	color: var(--sp-text-muted);
	white-space: nowrap;
}

.sp-inbox-from {
	margin-top: 2px;
	font-size: 11.5px;
	color: var(--sp-text-secondary);
}

.sp-inbox-snippet {
	margin-top: 4px;
	font-size: 12px;
	color: var(--sp-text-muted);
	line-height: 1.45;
}

.sp-inbox-empty {
	padding: 18px;
	text-align: center;
	border-radius: 8px;
	background-color: var(--sp-surface-inner);
	border: 1px solid var(--sp-border);
	font-size: 12.5px;
	color: var(--sp-text-secondary);
}

@media (max-width: 820px) {
	.sp-account-split {
		grid-template-columns: 1fr;
	}
	.sp-domain-checks {
		grid-template-columns: 1fr;
	}
}
</style>
