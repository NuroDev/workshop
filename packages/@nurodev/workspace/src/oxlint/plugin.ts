import { definePlugin } from 'vite-plus/lint/plugins';

import { requireTodoOwner } from '#/oxlint/rules/require-todo-owner.ts';

export default definePlugin({
	meta: {
		name: 'nurodev',
	},
	rules: {
		'require-todo-owner': requireTodoOwner,
	},
});
