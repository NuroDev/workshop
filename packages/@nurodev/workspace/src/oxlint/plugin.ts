import { definePlugin } from 'vite-plus/lint/plugins';

import { preferImportAlias } from '#/oxlint/rules/prefer-import-alias.ts';

export default definePlugin({
	meta: {
		name: 'nurodev',
	},
	rules: {
		'prefer-import-alias': preferImportAlias,
	},
});
