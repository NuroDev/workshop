# @verdaccio/vitest-plugin

Local npm registries for Vitest tests. `createRegistry()` returns an instance that you start and stop with Vitest hooks. Each registry is offline, uses an available localhost port, and removes its temporary storage when closed.

## Setup

From the repository root, run `pnpm install`, then `pnpm --filter @verdaccio/vitest-plugin test`. This workspace uses Node.js 24. `addPackage` also needs an `npm` executable to create package tarballs.

```ts
import { execFileSync } from 'node:child_process';

import { afterAll, beforeAll, expect, test } from 'vitest';

import { createRegistry } from '@verdaccio/vitest-plugin';

const registry = createRegistry();

beforeAll(() => registry.listen());
afterAll(() => registry.close());

test('resolves a mock package', async () => {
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

Use `registry.url` with any npm-compatible client after `listen()` resolves. `addPackage` accepts `manifest` for package fields such as `dependencies`, and `files` for tarball contents. Use `beforeEach` and `afterEach` instead if every test needs a fresh registry. Existing package-manager lockfiles can contain fixed tarball URLs, so use a fresh temporary project when testing installs.

After publishing versions, use `setDistTag(name, tag, version)`, `getDistTags(name)`, and `removeDistTag(name, tag)` to control which version a tag resolves to. `removePackage(name)` unpublishes every version of that package. These methods require a listening registry and reject when Verdaccio returns an error.
