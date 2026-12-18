import { definePlugin } from 'vite-plus/lint/plugins';

import { requireDisableReason } from '#/oxlint/rules/oxlint/require-disable-reason.ts';
import { requireTodoOwner } from '#/oxlint/rules/require-todo-owner.ts';

export default definePlugin({
	meta: {
		name: 'nurodev',
	},
	rules: {
		'oxlint/require-disable-reason': requireDisableReason,
		'require-todo-owner': requireTodoOwner,
	},
});
