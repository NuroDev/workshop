# @verdaccio/vitest-plugin

Isolated local npm registries for Vitest tests. Each test that uses the `registry` fixture gets a Verdaccio server on an available localhost port. Registries are offline and removed after the test.

## Setup

From the repository root, run `pnpm install`, then `pnpm --filter @verdaccio/vitest-plugin test`. This workspace uses Node.js 24. `addPackage` also needs an `npm` executable to create package tarballs.

```ts
import { execFileSync } from 'node:child_process';

import { expect } from 'vitest';
import { test } from '@verdaccio/vitest-plugin';

test('resolves a mock package', async ({ registry }) => {
	await registry.addPackage({
		name: 'example',
		version: '1.0.0',
		files: { 'index.js': 'module.exports = 42;\n' },
	});

	const version = execFileSync(
		'npm',
		['view', 'example', 'version', `--registry=${registry.url}`],
		{ encoding: 'utf8' },
	);
	expect(version.trim()).toBe('1.0.0');
});
```

Use `registry.url` with any npm-compatible client. `addPackage` accepts `manifest` for package fields such as `dependencies`, and `files` for tarball contents. `startRegistry()` is also available for manual lifecycle control. Existing package-manager lockfiles can contain fixed tarball URLs, so use a fresh temporary project when testing installs.
