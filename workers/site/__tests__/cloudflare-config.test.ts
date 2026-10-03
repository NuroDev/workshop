import { expect, it, vi } from 'vite-plus/test';

import config from '../cloudflare.config';

vi.mock('../src/worker', () => ({}));

it.each([
	{ environment: 'production', isPreview: false, mode: undefined },
	{ environment: 'production', isPreview: false, mode: 'production' },
	{ environment: 'development', isPreview: false, mode: 'development' },
	{ environment: 'preview', isPreview: true, mode: 'production' },
])(
	'sets the Discord Gateway environment to $environment for $mode (preview: $isPreview)',
	({ environment, isPreview, mode }) => {
		expect(config({ isPreview, mode }).worker.env.ENVIRONMENT.value).toBe(
			environment,
		);
	},
);
