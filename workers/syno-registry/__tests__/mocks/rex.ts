import { http, HttpResponse } from 'msw/http';

import { server } from '#/tests/mocks/server.ts';

export const REX_RELEASE_URL = 'https://blob.superlogical.com/api/releases/rex/stable';

export const REX_COMMIT = 'fd6318a2a8b1aeb29f554dc25d55aaaa8febbdb0';

const DOWNLOAD_BASE_URL = 'https://blob.superlogical.com/download/rex/stable';

async function sha256(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', bytes);
	return [...new Uint8Array(digest)]
		.map((byte) => byte.toString(16).padStart(2, '0'))
		.join('');
}

/**
 * Serves a Rex stable release in the shape of
 * `https://blob.superlogical.com/api/releases/rex/stable`, with a Linux
 * `.tar.gz` artifact for each of `artifacts` and a macOS one that the
 * registry must ignore. `sha256` overrides the hash the release advertises.
 */
export async function useRexRelease(options: {
	artifacts: Partial<Record<'amd64' | 'arm64', Uint8Array<ArrayBuffer>>>;
	commit?: string;
	sha256?: string;
	version?: string;
}): Promise<void> {
	const commit = options.commit ?? REX_COMMIT;
	const linux = await Promise.all(
		Object.entries(options.artifacts).map(async ([arch, body]) => ({
			arch,
			body,
			contentType: 'application/gzip',
			downloadUrl: `${DOWNLOAD_BASE_URL}/${commit}/rex-linux-${arch}.tar.gz`,
			filename: `rex-linux-${arch}.tar.gz`,
			os: 'linux',
			sha256: options.sha256 ?? (await sha256(body)),
			size: body.length,
		})),
	);

	server.use(
		http.get(REX_RELEASE_URL, () =>
			HttpResponse.json({
				artifacts: [
					{
						arch: 'arm64',
						contentType: 'application/zip',
						downloadUrl: `${DOWNLOAD_BASE_URL}/${commit}/rex-darwin-arm64.zip`,
						filename: 'rex-darwin-arm64.zip',
						os: 'darwin',
						sha256: '0'.repeat(64),
						size: 1,
					},
					...linux.map(({ body: _body, ...artifact }) => artifact),
				],
				channel: 'stable',
				commit,
				createdAt: '2026-12-03T16:50:04.649Z',
				product: 'rex',
				schemaVersion: 1,
				version: options.version ?? '1.0.1',
			}),
		),
		...linux.map((artifact) =>
			http.get(artifact.downloadUrl, () => new HttpResponse(artifact.body)),
		),
	);
}
