import type { TestServerOptions } from '@cloudflare/test-server';
import { compatibilityDate } from '@nurodev/workspace/cloudflare';
import { bindings } from 'cf/config';

const MOCK_WORKER_NAME = 'mock-presence';

/**
 * The site's Worker, with a presence Worker that answers as the test decides.
 *
 * @param answer The body of that Worker's `fetch` handler, as JavaScript
 */
export function mockPresenceWorkers(answer: string): TestServerOptions['workers'] {
	return [
		{
			envOverrides: {
				PRESENCE: bindings.worker({
					worker: MOCK_WORKER_NAME,
				}),
			},
			projectDir: new URL('../../', import.meta.url),
		},
		{
			miniflareConfig: {
				compatibilityDate,
				manifest: {
					mainModule: 'index.mjs',
					modules: {
						'index.mjs': {
							contents: `export default { async fetch() { ${answer} } };`,
							type: 'esm',
						},
					},
				},
				name: MOCK_WORKER_NAME,
			},
		},
	];
}
