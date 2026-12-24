<!--
  docs/.vitepress/theme/components/FeatureList.vue
  SiliconPanel
  Created by MD MAINUL HASAN on 17/12/2026.
  Copyright (c) 2026 Silicon Empire Ltd. All rights reserved.
-->
<script setup>
defineProps({
	items: {
		type: Array,
		required: true,
	},
});

function safeHref(url) {
	if (typeof url !== 'string') return '';
	const trimmed = url.trim();
	return trimmed.startsWith('https://') || trimmed.startsWith('/') ? trimmed : '';
}
</script>

<template>
	<ul class="FeatureList">
		<li v-for="(item, idx) in items" :key="item.id || idx">
			<span>{{ item.text }}</span>
			<template v-if="item.linkLabel && safeHref(item.linkHref)">
				{{ ' ' }}
				<a :href="safeHref(item.linkHref)" target="_blank" rel="noopener noreferrer">{{ item.linkLabel }}</a>
			</template>
			<FeatureList v-if="item.items" :items="item.items" />
		</li>
	</ul>
</template>

<style scoped>
.FeatureList {
	margin: 0.55em 0;
	padding-left: 1em;
	list-style: disc;
	line-height: 1.5;

	& ul {
		padding-left: 1em;
		list-style: disc;
	}

	& li {
		margin-top: 0.5em;
	}

	@media (min-width: 640px) {
		font-size: 1.15rem;
	}
}
</style>
