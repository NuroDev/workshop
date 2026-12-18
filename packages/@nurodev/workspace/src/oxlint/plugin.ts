import { definePlugin } from 'vite-plus/lint/plugins';

import { requireDisableReason } from '#/oxlint/rules/oxlint/require-disable-reason.ts';
import { requireGroupPrefix } from '#/oxlint/rules/oxlint/require-group-prefix.ts';
import { requireRuleOffReason } from '#/oxlint/rules/oxlint/require-rule-off-reason.ts';
import { requireTodoOwner } from '#/oxlint/rules/require-todo-owner.ts';

export default definePlugin({
	meta: {
		name: 'nurodev',
	},
	rules: {
		'oxlint/require-disable-reason': requireDisableReason,
		'oxlint/require-group-prefix': requireGroupPrefix,
		'oxlint/require-rule-off-reason': requireRuleOffReason,
		'require-todo-owner': requireTodoOwner,
	},
});
