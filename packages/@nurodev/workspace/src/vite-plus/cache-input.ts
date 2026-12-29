import type { Task } from '#/vite-plus/tasks.ts';

export type TaskInput = NonNullable<Exclude<Task['cache'], boolean | undefined>['input']>;

// Vite+ tracks a tool cache as an input when a task reads it without writing it. A fresh
// checkout has no such file, so the task would miss its cache there.
export const INPUT_WITHOUT_TOOL_CACHES = [
	{
		auto: true,
	},
	'!**/*.tsbuildinfo',
	'!node_modules/.astro/**',
	'!node_modules/.mf/**',
	{
		base: 'workspace',
		pattern: '!node_modules/.cache/**',
	},
] satisfies TaskInput;
