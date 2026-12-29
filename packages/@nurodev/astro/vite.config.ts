import * as vp from '@nurodev/workspace/vite-plus';
import { defineConfig } from 'vite-plus';

export default defineConfig({
	run: {
		tasks: {
			'task:test': vp.task.test(),
			'task:test:coverage': vp.task.test({
				coverage: true,
			}),
			'task:test:watch': vp.task.test({
				watch: true,
			}),
			'task:typecheck': vp.task.typecheck(),
		},
	},
	test: vp.test({
		isolate: false,
	}),
});
