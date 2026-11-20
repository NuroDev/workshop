import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

import { expect, it } from 'vite-plus/test';

const resolveFrom = (parent: string, specifier: string) =>
	createRequire(parent).resolve(specifier);

const cirrus = resolveFrom(import.meta.url, '@getcirrus/pds');

it.each([
	['@atproto/space', resolveFrom(cirrus, '@atproto/space')],
	[
		'@atproto/oauth-scopes',
		resolveFrom(
			resolveFrom(cirrus, '@getcirrus/oauth-provider'),
			'@atproto/oauth-scopes',
		),
	],
])('links %s against the @atproto alpha releases it resolves', async (_name, entry) => {
	await expect(import(pathToFileURL(entry).href)).resolves.toBeTypeOf('object');
});
