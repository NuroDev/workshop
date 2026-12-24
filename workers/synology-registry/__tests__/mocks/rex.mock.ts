import { http, HttpResponse } from 'msw/http';

import { server } from '#/tests/mocks/server.mock.ts';

export const RELEASE_URL = 'https://blob.superlogical.com/api/releases/rex/stable';

export const DOWNLOAD_URL = 'https://blob.superlogical.com/download/rex/stable/fd6318a2';

/**
 * Serves a stable Rex release with a Linux `.tar.gz` for each of `archives`, beside a
 * macOS build that the registry must ignore. `sha256` replaces the hash the release
 * lists.
 */
export async function mockRex(options: {
	archives: Partial<Record<'amd64' | 'arm64', Uint8Array<ArrayBuffer>>>;
	sha256?: string;
	version?: string;
}): Promise<{ downloads: number }> {
	const { archives, sha256, version = '1.0.1' } = options;
	const calls = {
		downloads: 0,
	};

	const linux = await Promise.all(
		Object.entries(archives).map(async ([arch, body]) => ({
			arch,
			body,
			contentType: 'application/gzip',
			downloadUrl: `${DOWNLOAD_URL}/rex-linux-${arch}.tar.gz`,
			filename: `rex-linux-${arch}.tar.gz`,
			os: 'linux',
			sha256:
				sha256 ??
				new Uint8Array(await crypto.subtle.digest('SHA-256', body)).toHex(),
			size: body.length,
		})),
	);

	server.use(
		http.get(RELEASE_URL, () =>
			HttpResponse.json({
				artifacts: [
					{
						arch: 'arm64',
						contentType: 'application/zip',
						downloadUrl: `${DOWNLOAD_URL}/rex-darwin-arm64.zip`,
						filename: 'rex-darwin-arm64.zip',
						os: 'darwin',
						sha256: '0'.repeat(64),
						size: 1,
					},
					...linux.map(({ body: _body, ...artifact }) => artifact),
				],
				channel: 'stable',
				commit: 'fd6318a2a8b1aeb29f554dc25d55aaaa8febbdb0',
				createdAt: '2026-12-03T16:50:04.649Z',
				product: 'rex',
				schemaVersion: 1,
				version,
			}),
		),
		...linux.map((artifact) =>
			http.get(artifact.downloadUrl, () => {
				calls.downloads += 1;
				return new HttpResponse(artifact.body);
			}),
		),
	);

	return calls;
}
