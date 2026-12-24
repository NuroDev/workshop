import { defineRepositoryTests, defineWorkerTests } from '#/testing/index.ts';

const root = new URL('../../../../', import.meta.url);

await defineRepositoryTests({
	root,
	workspaces: '{packages,workers}/**',
});

await defineWorkerTests({
	root,
	workers: 'workers/*',
});
