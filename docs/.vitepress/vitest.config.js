import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		environment: 'jsdom',
		exclude: ['**/node_modules/**', '**/theme/lib/**', 'server/**'],
	},
	plugins: [vue()],
});
