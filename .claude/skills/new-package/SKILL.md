---
name: new-package
description: Scaffold a new shared package with tsdown build setup in the packages/ directory.
disable-model-invocation: true
---

# Scaffold a New Package

Create a new shared library package following the monorepo conventions.

`$ARGUMENTS` should be the package name (e.g., `@workers/my-lib` or `my-lib`). If empty, ask the user.

## Steps

1. Determine the directory:
    - Scoped `@discord/<name>` → `packages/@discord/<name>/`
    - Scoped `@vlr-gg/<name>` → `packages/@vlr-gg/<name>/`
    - Scoped `@workers/<name>` → `packages/@workers/<name>/`
    - Unscoped `<name>` → `packages/<name>/`

2. Create this structure:

    ```
    packages/<path>/
    ├── src/
    │   └── index.ts
    ├── __tests__/
    │   └── index.test.ts
    ├── package.json
    ├── tsconfig.json
    ├── tsdown.config.ts
    ├── vitest.config.ts
    └── CLAUDE.md
    ```

3. **package.json**:

    ```json
    {
    	"name": "<full-package-name>",
    	"private": true,
    	"type": "module",
    	"files": ["dist"],
    	"exports": {
    		".": "./dist/index.mjs"
    	},
    	"scripts": {
    		"build": "tsdown",
    		"dev": "tsdown --watch",
    		"test": "vitest run",
    		"test:coverage": "vitest run --coverage",
    		"test:watch": "vitest",
    		"typecheck": "tsc --noEmit"
    	},
    	"devDependencies": {
    		"tsdown": "catalog:",
    		"typescript": "catalog:",
    		"vitest": "catalog:"
    	}
    }
    ```

4. **tsconfig.json**:

    ```json
    {
    	"extends": "<relative-path-to-root>/tsconfig.json",
    	"compilerOptions": {
    		"paths": { "~/*": ["./src/*"] }
    	},
    	"include": ["src", "__tests__"]
    }
    ```

    Use the correct relative path (e.g., `../../tsconfig.json` for `packages/<name>/`, `../../../tsconfig.json` for `packages/@org/<name>/`).

5. **tsdown.config.ts**:

    ```typescript
    import { defineConfig } from 'tsdown';

    const watch = process.argv.includes('--watch');

    export default defineConfig({
    	clean: !watch,
    	dts: true,
    	entry: { index: 'src/index.ts' },
    	exports: true,
    	format: 'esm',
    });
    ```

6. **vitest.config.ts**:

    ```typescript
    import path from 'node:path';

    import { defineConfig } from 'vitest/config';

    export default defineConfig({
    	resolve: {
    		alias: {
    			'~': path.resolve(__dirname, './src'),
    		},
    	},
    	test: {
    		include: ['__tests__/**/*.test.ts'],
    		name: '<package-name>',
    	},
    });
    ```

7. **src/index.ts** — empty export:

    ```typescript
    export {};
    ```

8. \***\*tests**/index.test.ts\*\* — placeholder:

    ```typescript
    import { describe, expect, it } from 'vitest';

    describe('<package-name>', () => {
    	it('should work', () => {
    		expect(true).toBe(true);
    	});
    });
    ```

9. Run `bun install` to link the new workspace.

10. Run `bun run build --filter=<package-name>` to verify the build works.

11. Create a minimal `CLAUDE.md` describing the package's purpose.
