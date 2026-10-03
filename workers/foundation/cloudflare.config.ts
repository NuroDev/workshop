import { bindings, defineConfig, exports } from 'cf/config';

import * as entrypoint from './src/worker' with { type: 'cf-worker' };

const WORKER_NAME = 'foundation';

export default defineConfig((ctx) => ({
	worker: {
		compatibilityDate: '2026-10-01',
		domains: ctx.isPreview ? [] : [`${WORKER_NAME}.nuro.dev`],
		entrypoint,
		env: {
			BETTER_AUTH_SECRET: bindings.secret(),
			BETTER_AUTH_URL: bindings.secret(),
			BLOB_ASSETS: bindings.r2({
				name: ctx.isPreview
					? `${WORKER_NAME}-preview-assets`
					: `${WORKER_NAME}-assets`,
			}),
			DATA_EXPORT_WORKFLOW: bindings.workflow({
				exportName: 'DataExportWorkflow',
				name: `${WORKER_NAME}-data-export`,
				worker: WORKER_NAME,
			}),
			DB: bindings.d1(
				ctx.isPreview
					? {
							id: '03d8d74e-90ab-4bf6-aca5-4d5f0e3e6a3a',
							name: `${WORKER_NAME}-preview-data`,
						}
					: {
							id: '65f20388-f5c2-49dc-b5dc-6d48e282958c',
							name: `${WORKER_NAME}-data`,
						},
			),
			EMAIL: bindings.sendEmail(),
			METADATA: bindings.versionMetadata(),
		},
		exports: {
			DataExportWorkflow: exports.workflow({
				name: `${WORKER_NAME}-data-export`,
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
		},
		previewUrls: true,
	},
}));
