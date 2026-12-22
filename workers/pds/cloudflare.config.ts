import { compatibilityDate } from '@nurodev/workspace/cloudflare';
import { bindings, defineConfig, exports } from 'cf/config';

import * as entrypoint from '#/index.ts' with { type: 'cf-worker' };

const WORKER_NAME = 'pds';
const ROOT_DOMAIN = 'nuro.dev';
const HOSTNAME = `nuro.${WORKER_NAME}.${ROOT_DOMAIN}`;

// AT Protocol PDS on Cloudflare Workers
// Run `pnpm pds init` to configure, or `pnpm pds init --production` to deploy secrets
export default defineConfig((ctx) => ({
	worker: {
		compatibilityDate,
		compatibilityFlags: ['nodejs_compat'],
		domains: ctx.isPreview ? [] : [HOSTNAME],
		entrypoint,
		env: {
			ACCOUNT: bindings.durableObject({
				exportName: 'AccountDurableObject',
				worker: 'pds',
			}),
			AUTH_TOKEN: bindings.secret(),
			BLOBS: bindings.r2({
				name: ctx.isPreview ? 'pds-preview-blobs' : 'pds-blobs',
			}),
			// Pins Durable Object placement. Changing it after go-live strands the account data.
			DATA_LOCATION: bindings.text('eu'),
			// The permanent identity of the account. Never change it.
			DID: bindings.text('did:plc:qrn3aabiuek2nu2nb4nxtorp'),
			EMAIL: bindings.text('ben@nuro.dev'),
			HANDLE: bindings.text(ROOT_DOMAIN),
			INITIAL_ACTIVE: bindings.text('false'),
			JWT_SECRET: bindings.secret(),
			PASSWORD_HASH: bindings.secret(),
			PDS_HOSTNAME: bindings.text(ctx.isPreview ? 'preview.invalid' : HOSTNAME),
			SIGNING_KEY: bindings.secret(),
			SIGNING_KEY_PUBLIC: bindings.text(
				'zQ3shhD8yw515d6KjtRVd82xLdPv9kyyRADLtNL5TnXJ5PH5z',
			),
		},
		exports: {
			AccountDurableObject: exports.durableObject({
				storage: 'sqlite',
			}),
		},
		name: WORKER_NAME,
		observability: {
			enabled: true,
			issues: {
				enabled: true,
			},
			logs: {
				enabled: true,
			},
			traces: {
				enabled: true,
			},
		},
	},
}));
