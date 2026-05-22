---
name: new-worker
description: Scaffold a new Cloudflare Worker in the workers/ directory with standard boilerplate.
disable-model-invocation: true
---

# Scaffold a New Worker

Create a new Cloudflare Worker at `workers/$ARGUMENTS/` following the monorepo conventions.

If `$ARGUMENTS` is empty, ask the user for the worker name.

## Steps

1. Create `workers/<name>/` with this structure:

    ```
    workers/<name>/
    ├── src/
    │   └── index.ts
    ├── __tests__/
    │   └── tsconfig.json
    ├── package.json
    ├── tsconfig.json
    ├── vitest.config.ts
    ├── wrangler.jsonc
    └── CLAUDE.md
    ```

2. **package.json** — use this template:

    ```json
    {
    	"name": "@workers/<name>",
    	"private": true,
    	"type": "module",
    	"scripts": {
    		"cf-typegen": "wrangler types",
    		"deploy": "wrangler deploy",
    		"dev": "wrangler dev",
    		"test": "vitest run",
    		"test:watch": "vitest",
    		"typecheck": "tsc --noEmit -p tsconfig.json && tsc --noEmit -p __tests__/tsconfig.json"
    	},
    	"dependencies": {
    		"hono": "catalog:"
    	},
    	"devDependencies": {
    		"@cloudflare/vitest-pool-workers": "catalog:",
    		"@cloudflare/workers-types": "catalog:",
    		"vitest": "catalog:",
    		"wrangler": "catalog:"
    	}
    }
    ```

3. **tsconfig.json**:

    ```json
    {
    	"extends": "../../tsconfig.json",
    	"compilerOptions": {
    		"paths": { "~/*": ["./src/*"] }
    	},
    	"include": ["src", "worker-configuration.d.ts"]
    }
    ```

4. **wrangler.jsonc** — minimal config:

    ```jsonc
    {
    	"$schema": "node_modules/wrangler/config-schema.json",
    	"name": "<name>",
    	"main": "src/index.ts",
    	"compatibility_date": "<today's date YYYY-MM-DD>",
    	"compatibility_flags": ["nodejs_compat"],
    }
    ```

5. **src/index.ts** — Hono app:

    ```typescript
    import { Hono } from 'hono';

    const app = new Hono<{ Bindings: Env }>();

    app.get('/', (c) => c.text('OK'));

    export default app;
    ```

6. **vitest.config.ts** — worker test config using Cloudflare pool:

    ```typescript
    import path from 'node:path';

    import { cloudflareTest } from '@cloudflare/vitest-pool-workers';
    import { defineConfig } from 'vitest/config';

    export default defineConfig({
    	plugins: [
    		cloudflareTest({
    			wrangler: {
    				configPath: './wrangler.jsonc',
    			},
    		}),
    	],
    	resolve: {
    		alias: {
    			'@': path.resolve(__dirname, '__tests__'),
    			'~': path.resolve(__dirname, 'src'),
    		},
    	},
    	test: {
    		include: ['__tests__/**/*.test.ts'],
    		name: '<name>',
    	},
    });
    ```

7. Run `pnpm install` to link the new workspace.

8. Run `pnpm exec wrangler types` in the new worker directory to generate `worker-configuration.d.ts`.

9. Create a minimal `CLAUDE.md` describing the worker's purpose.
