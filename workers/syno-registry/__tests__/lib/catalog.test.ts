import { Result, TaggedError } from 'better-result';
import { http, HttpResponse } from 'msw/http';
import { describe, it } from 'vite-plus/test';

import { buildCatalog } from '#/lib/catalog.ts';
import type { Device, RegistryPackage } from '#/lib/package.ts';
import { createOrigin } from '#/tests/helpers.ts';
import { server } from '#/tests/mocks/server.ts';

const DEVICE = {
	family: 'x86_64',
	major: 7,
	platform: 'apollolake',
} as const satisfies Device;

class UpstreamError extends TaggedError('UpstreamError')<{ message: string }> {}

function createPackage(
	id: string,
	findRelease: RegistryPackage['findRelease'],
): RegistryPackage {
	return {
		findRelease,
		icon: {
			body: '',
			contentType: 'image/png',
			filename: 'logo.png',
		},
		id,
		info: {
			desc: `The ${id} package`,
			distributor: id,
			distributor_url: 'https://example.com',
			dname: id,
			maintainer: id,
			maintainer_url: 'https://example.com',
			package: id,
		},
	};
}

function createAvailable(id: string): RegistryPackage {
	const url = `https://${id}.example.com/app.spk`;
	server.use(http.get(url, () => HttpResponse.text(id)));

	return createPackage(id, async () =>
		Result.ok({
			url,
			version: '1.0.0-1',
		}),
	);
}

describe('buildCatalog', () => {
	it('keeps the order of the packages while it resolves them in parallel', async ({
		expect,
	}) => {
		const alpha = createAvailable('alpha');
		const beta = createAvailable('beta');
		const betaAsked = Promise.withResolvers<null>();

		const catalog = await buildCatalog({
			device: DEVICE,
			origin: createOrigin(),
			packages: [
				createPackage('alpha', async (device) => {
					await betaAsked.promise;
					return alpha.findRelease(device);
				}),
				createPackage('beta', async (device) => {
					betaAsked.resolve(null);
					return beta.findRelease(device);
				}),
			],
		});

		const packages = catalog
			.unwrapOr({
				packages: [],
			})
			.packages.map((entry) => entry.package);
		expect(packages).toEqual(['alpha', 'beta']);
	});

	it('caches the digest of each package on its own, even when the filenames match', async ({
		expect,
	}) => {
		const origin = createOrigin();
		const alpha = createAvailable('alpha');
		const beta = createAvailable('beta');

		// The second catalog finds the digest of `alpha` already in the cache.
		await buildCatalog({
			device: DEVICE,
			origin,
			packages: [alpha],
		});
		const catalog = await buildCatalog({
			device: DEVICE,
			origin,
			packages: [alpha, beta],
		});

		const digests = catalog
			.unwrapOr({
				packages: [],
			})
			.packages.map(({ md5, size }) => ({
				md5,
				size,
			}));
		expect(digests).toEqual([
			{
				md5: '2c1743a391305fbf367df8e4f069f9f9',
				size: 5,
			},
			{
				md5: '987bcab01b929eb2c07877b224215c92',
				size: 4,
			},
		]);
	});

	it('points the thumbnail at the icon of the package', async ({ expect }) => {
		const catalog = await buildCatalog({
			device: DEVICE,
			origin: 'https://registry.test',
			packages: [createAvailable('alpha')],
		});

		const thumbnails = catalog
			.unwrapOr({
				packages: [],
			})
			.packages.map((entry) => entry.thumbnail);
		expect(thumbnails).toEqual([['https://registry.test/alpha/logo.png']]);
	});

	it('leaves out a package with no build for the device', async ({ expect }) => {
		const catalog = await buildCatalog({
			device: DEVICE,
			origin: createOrigin(),
			packages: [
				createPackage('alpha', async () => Result.ok(null)),
				createAvailable('beta'),
			],
		});

		const packages = catalog
			.unwrapOr({
				packages: [],
			})
			.packages.map((entry) => entry.package);
		expect(packages).toEqual(['beta']);
	});

	it('fails as a whole when one package fails', async ({ expect }) => {
		const catalog = await buildCatalog({
			device: DEVICE,
			origin: createOrigin(),
			packages: [
				createAvailable('alpha'),
				createPackage('beta', async () =>
					Result.err(
						new UpstreamError({
							message: 'beta is down',
						}),
					),
				),
			],
		});

		const error = catalog.match({
			err: (failure) => failure,
			ok: () => null,
		});
		expect(error).toMatchObject({
			_tag: 'CatalogError',
			message: 'beta is down',
			packageId: 'beta',
		});
	});
});
