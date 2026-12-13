import { definePlugin } from 'vite-plus/lint/plugins';

import { noObjectSpread } from '#/oxlint/rules/no-object-spread.ts';
import { preferImportAlias } from '#/oxlint/rules/prefer-import-alias.ts';
import { preferSatisfies } from '#/oxlint/rules/prefer-satisfies.ts';

export default definePlugin({
	meta: {
		name: 'nurodev',
	},
	rules: {
		'no-object-spread': noObjectSpread,
		'prefer-import-alias': preferImportAlias,
		'prefer-satisfies': preferSatisfies,
	},
});
