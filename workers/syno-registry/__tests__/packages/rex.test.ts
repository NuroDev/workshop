import { exports } from 'cloudflare:workers';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeEach, describe, it, vi } from 'vite-plus/test';

import type { Catalog, CatalogEntry } from '#/lib/catalog.ts';
import { createUncachedOrigin, getCatalog } from '#/tests/helpers.ts';
import { DOWNLOAD_URL, mockRex, RELEASE_URL } from '#/tests/mocks/rex.mock.ts';
import { server } from '#/tests/mocks/server.mock.ts';
import { mockTailscale } from '#/tests/mocks/tailscale.mock.ts';

const ENCODER = new TextEncoder();
const DECODER = new TextDecoder();

const AMD64_ARCHIVE = ENCODER.encode('rex linux amd64 release archive');
const ARM64_ARCHIVE = ENCODER.encode('rex linux arm64 release archive, a little longer');

const VERSION = '1.0.1-100000101';
const DSM_7_X86_64 = {
	arch: 'v1000',
	build: '90080',
	major: '7',
};
const DSM_7_ARMV8 = {
	arch: 'rtd1296',
	major: '7',
};

const RELEASE_FAILURES = [
	{
		name: 'a release that is down',
		reason: 'HTTP 503',
		respond: () =>
			new HttpResponse(null, {
				status: 503,
			}),
	},
	{
		name: 'a release version DSM cannot hold',
		reason: 'Found no DSM version for Rex 1.1000.0',
		respond: () =>
			HttpResponse.json({
				artifacts: [],
				createdAt: '2026-12-03T16:50:04.649Z',
				version: '1.1000.0',
			}),
	},
];

interface TarFile {
	data: Uint8Array<ArrayBuffer>;
	mode: number;
	mtime: number;
	name: string;
	type: string;
}

beforeEach(() => {
	mockTailscale({
		spks: {},
	});
});

afterEach(() => {
	vi.restoreAllMocks();
});

async function getRexEntry(
	params: Record<string, string>,
	origin = createUncachedOrigin(),
): Promise<CatalogEntry | undefined> {
	const response = await getCatalog(params, origin);
	const catalog: Catalog = await response.json();
	return catalog.packages.find((entry) => entry.package === 'rex');
}

async function download(link: string): Promise<Response> {
	return exports.default.fetch(link);
}

async function downloadBytes(link: string): Promise<Uint8Array<ArrayBuffer>> {
	const response = await download(link);
	return new Uint8Array(await response.arrayBuffer());
}

async function md5(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
	return new Uint8Array(await crypto.subtle.digest('MD5', bytes)).toHex();
}

function readOctal(block: Uint8Array, offset: number, length: number): number {
	return Number.parseInt(DECODER.decode(block.subarray(offset, offset + length)), 8);
}

function readString(block: Uint8Array, offset: number, length: number): string {
	return DECODER.decode(block.subarray(offset, offset + length)).replace(/\0.*$/su, '');
}

function readTar(archive: Uint8Array<ArrayBuffer>): Array<TarFile> {
	const files: Array<TarFile> = [];
	let offset = 0;
	while (offset < archive.length) {
		const block = archive.subarray(offset, offset + 512);
		if (block.every((byte) => byte === 0)) break;

		const checksum = block.reduce(
			(sum, byte, index) => sum + (index >= 148 && index < 156 ? 0x20 : byte),
			0,
		);
		if (
			readOctal(block, 148, 7) !== checksum ||
			readString(block, 257, 6) !== 'ustar'
		) {
			return [];
		}

		const size = readOctal(block, 124, 12);
		files.push({
			data: archive.slice(offset + 512, offset + 512 + size),
			mode: readOctal(block, 100, 8),
			mtime: readOctal(block, 136, 12),
			name: readString(block, 0, 100),
			type: String.fromCodePoint(block[156] ?? 0),
		});
		offset += 512 + Math.ceil(size / 512) * 512;
	}
	return files;
}

function readInfo(files: Array<TarFile>): Record<string, string> {
	const info = DECODER.decode(files.find(({ name }) => name === 'INFO')?.data);
	return Object.fromEntries(
		[...info.matchAll(/^(?<key>\w+)="(?<value>[^"]*)"$/gmu)].map(
			(match): [string, string] => [
				match.groups?.key ?? '',
				match.groups?.value ?? '',
			],
		),
	);
}

describe('the Rex entry', () => {
	it('for an `x86_64` platform on DSM 7 links the `amd64` build', async ({
		expect,
	}) => {
		await mockRex({
			archives: {
				amd64: AMD64_ARCHIVE,
				arm64: ARM64_ARCHIVE,
			},
		});
		const origin = createUncachedOrigin();

		const entry = await getRexEntry(DSM_7_X86_64, origin);
		expect(entry).toEqual({
			desc: expect.stringContaining('rex and rex-open'),
			distributor: 'NuroDev',
			distributor_url: 'https://nuro.dev',
			dname: 'Rex',
			download_count: 0,
			link: expect.stringMatching(
				new RegExp(
					`^${origin}/rex/[\\da-f]{16}/rex-x86_64-${VERSION}\\.spk$`,
					'u',
				),
			),
			maintainer: 'Superlogical',
			maintainer_url: 'https://www.superlogical.com/rex',
			md5: expect.stringMatching(/^[\da-f]{32}$/u),
			package: 'rex',
			price: 0,
			qinst: true,
			qstart: true,
			qupgrade: true,
			recent_download_count: 0,
			size: expect.any(Number),
			thumbnail: [`${origin}/rex/icon.png`],
			version: VERSION,
		});
	});

	it('follows the catalog order, after Tailscale', async ({ expect }) => {
		await mockRex({
			archives: {
				amd64: AMD64_ARCHIVE,
			},
		});
		mockTailscale({
			spks: {
				dsm7: {
					x86_64: 'tailscale-x86_64-1.106.6-700106006-dsm7.spk',
				},
			},
		});

		const response = await getCatalog(DSM_7_X86_64);
		const catalog: Catalog = await response.json();
		expect(catalog.packages.map((entry) => entry.package)).toEqual([
			'Tailscale',
			'rex',
		]);
	});

	it.for([
		{
			name: 'DSM 6',
			params: {
				arch: 'v1000',
				major: '6',
			},
		},
		{
			name: 'an `armv7` platform',
			params: {
				arch: 'alpine',
				major: '7',
			},
		},
		{
			name: 'a platform in no family',
			params: {
				arch: '88f6281',
				major: '7',
			},
		},
	])('is left out for $name', async ({ params }, { expect }) => {
		await mockRex({
			archives: {
				amd64: AMD64_ARCHIVE,
				arm64: ARM64_ARCHIVE,
			},
		});

		const entry = await getRexEntry(params);
		expect(entry).toBeUndefined();
	});

	it('is left out when the release has no build for the family', async ({ expect }) => {
		await mockRex({
			archives: {
				amd64: AMD64_ARCHIVE,
			},
		});

		const entry = await getRexEntry(DSM_7_ARMV8);
		expect(entry).toBeUndefined();
	});

	it('has the `md5` and `size` of the bytes the link serves', async ({ expect }) => {
		await mockRex({
			archives: {
				amd64: AMD64_ARCHIVE,
			},
		});

		const entry = await getRexEntry(DSM_7_X86_64);
		const response = await download(entry?.link ?? '');
		expect(response.status).toBe(200);
		expect(response.headers.get('Content-Type')).toBe('application/octet-stream');
		expect(response.headers.get('Content-Length')).toBe(String(entry?.size));

		const bytes = new Uint8Array(await response.arrayBuffer());
		expect(bytes.length).toBe(entry?.size);
		expect(bytes.length % 10_240).toBe(0);

		const digest = await md5(bytes);
		expect(digest).toBe(entry?.md5);
	});

	it('is hashed once, then read from the cache', async ({ expect }) => {
		const calls = await mockRex({
			archives: {
				amd64: AMD64_ARCHIVE,
			},
		});
		const origin = createUncachedOrigin();

		const first = await getRexEntry(DSM_7_X86_64, origin);
		const second = await getRexEntry(DSM_7_X86_64, origin);
		expect(second).toEqual(first);
		expect(calls.downloads).toBe(1);
	});

	it('keeps its build until `PACKAGE_REVISION` changes, so DSM updates to each new layout', async ({
		expect,
	}) => {
		await mockRex({
			archives: {
				amd64: AMD64_ARCHIVE,
			},
		});

		const entry = await getRexEntry(DSM_7_X86_64);
		expect(entry?.link).toMatch(
			/\/rex\/ced4f06dbabe640a\/rex-x86_64-1\.0\.1-100000101\.spk$/u,
		);
	});

	it('changes its link when the release does', async ({ expect }) => {
		await mockRex({
			archives: {
				amd64: AMD64_ARCHIVE,
			},
		});
		const before = await getRexEntry(DSM_7_X86_64);

		await mockRex({
			archives: {
				amd64: ENCODER.encode('a rebuilt archive of the same version'),
			},
		});
		const after = await getRexEntry(DSM_7_X86_64);

		expect(after?.version).toBe(before?.version);
		expect(after?.link).not.toBe(before?.link);
		expect(after?.md5).not.toBe(before?.md5);
	});
});

describe('the Rex `.spk`', () => {
	it('is the same bytes on every download', async ({ expect }) => {
		await mockRex({
			archives: {
				amd64: AMD64_ARCHIVE,
			},
		});
		const entry = await getRexEntry(DSM_7_X86_64);

		const first = await downloadBytes(entry?.link ?? '');
		const second = await downloadBytes(entry?.link ?? '');
		expect(second).toEqual(first);
	});

	it('holds the package around the upstream archive', async ({ expect }) => {
		await mockRex({
			archives: {
				arm64: ARM64_ARCHIVE,
			},
		});
		const entry = await getRexEntry(DSM_7_ARMV8);
		expect(entry?.link).toMatch(/\/rex-armv8-1\.0\.1-100000101\.spk$/u);

		const files = readTar(await downloadBytes(entry?.link ?? ''));
		expect(
			files.map(({ mode, name, type }) => `${type} ${mode.toString(8)} ${name}`),
		).toEqual([
			'0 644 INFO',
			'0 644 PACKAGE_ICON.PNG',
			'0 644 PACKAGE_ICON_256.PNG',
			'5 755 conf/',
			'0 644 conf/privilege',
			'0 644 conf/resource',
			'5 755 scripts/',
			'0 755 scripts/postinst',
			'0 755 scripts/postuninst',
			'0 755 scripts/postupgrade',
			'0 755 scripts/preinst',
			'0 755 scripts/preuninst',
			'0 755 scripts/preupgrade',
			'0 755 scripts/start-stop-status',
			'0 644 package.tgz',
		]);

		const createdAt = Date.parse('2026-12-03T16:50:04.649Z') / 1_000;
		expect(files.every(({ mtime }) => mtime === Math.floor(createdAt))).toBe(true);
		expect(files.at(-1)?.data).toEqual(ARM64_ARCHIVE);
		expect(files[1]?.data.subarray(1, 4)).toEqual(ENCODER.encode('PNG'));
	});

	it('declares the package in `INFO` and `conf`', async ({ expect }) => {
		await mockRex({
			archives: {
				amd64: AMD64_ARCHIVE,
			},
		});
		const entry = await getRexEntry(DSM_7_X86_64);
		const files = readTar(await downloadBytes(entry?.link ?? ''));

		expect(readInfo(files)).toEqual({
			arch: 'x86_64',
			create_time: '20261203-16:50:04',
			description: entry?.desc,
			displayname: 'Rex',
			distributor: 'NuroDev',
			distributor_url: 'https://nuro.dev',
			maintainer: 'Superlogical',
			maintainer_url: 'https://www.superlogical.com/rex',
			os_min_ver: '7.0-40000',
			package: 'rex',
			silent_install: 'yes',
			silent_uninstall: 'yes',
			silent_upgrade: 'yes',
			thirdparty: 'yes',
			version: VERSION,
		});

		const conf = Object.fromEntries(
			files
				.filter(({ name }) => name.startsWith('conf/') && name !== 'conf/')
				.map(({ data, name }) => [name, JSON.parse(DECODER.decode(data))]),
		);
		expect(conf).toEqual({
			'conf/privilege': {
				defaults: {
					'run-as': 'package',
				},
			},
			'conf/resource': {
				'usr-local-linker': {
					bin: ['rex', 'rex-open'],
				},
			},
		});
	});

	it.for([
		{
			name: 'a build that is not the current one',
			rewrite: (link: string) =>
				link.replace(/\/[\da-f]{16}\//u, '/0000000000000000/'),
		},
		{
			name: 'a version that is not the current one',
			rewrite: (link: string) => link.replace(VERSION, '1.0.0-100000001'),
		},
		{
			name: 'a family Rex does not build for',
			rewrite: (link: string) => link.replace('x86_64', 'armv7'),
		},
		{
			name: 'a family the release has no build for',
			rewrite: (link: string) => link.replace('x86_64', 'armv8'),
		},
		{
			name: 'a filename in no known shape',
			rewrite: (link: string) => link.replace(/[^/]+$/u, 'rex.spk'),
		},
		{
			name: 'a package the registry does not build',
			rewrite: (link: string) => link.replace('/rex/', '/tailscale/'),
		},
		{
			name: 'an unknown package',
			rewrite: (link: string) => link.replace('/rex/', '/unknown/'),
		},
	])('is a 404 for $name', async ({ rewrite }, { expect }) => {
		await mockRex({
			archives: {
				amd64: AMD64_ARCHIVE,
			},
		});
		const entry = await getRexEntry(DSM_7_X86_64);

		const response = await download(rewrite(entry?.link ?? ''));
		expect(response.status).toBe(404);
	});

	it.for(RELEASE_FAILURES)(
		'is a 502 with $name',
		async ({ reason, respond }, { expect }) => {
			await mockRex({
				archives: {
					amd64: AMD64_ARCHIVE,
				},
			});
			const entry = await getRexEntry(DSM_7_X86_64);

			server.use(http.get(RELEASE_URL, respond));
			const logged = vi.spyOn(console, 'error').mockReturnValue();

			const response = await download(entry?.link ?? '');
			expect(response.status).toBe(502);
			expect(logged).toHaveBeenCalledExactlyOnceWith({
				category: 'syno-registry.router',
				error: expect.objectContaining({
					message: expect.stringContaining(reason),
				}),
				message: 'Package build failed',
				package: 'rex',
			});
		},
	);
});

describe('a failed Rex upstream', () => {
	it.for(RELEASE_FAILURES)(
		'with $name is a 502',
		async ({ reason, respond }, { expect }) => {
			server.use(http.get(RELEASE_URL, respond));
			const logged = vi.spyOn(console, 'error').mockReturnValue();

			const response = await getCatalog(DSM_7_X86_64);
			expect(response.status).toBe(502);
			expect(logged).toHaveBeenCalledExactlyOnceWith({
				category: 'syno-registry.router',
				error: expect.objectContaining({
					message: expect.stringContaining(reason),
				}),
				message: 'Catalog build failed',
				package: 'rex',
				platform: 'v1000',
			});
		},
	);

	it.for([
		{
			name: 'is missing',
			respond: () =>
				new HttpResponse(null, {
					status: 404,
				}),
		},
		{
			name: 'has no content',
			respond: () =>
				new HttpResponse(null, {
					status: 204,
				}),
		},
		{
			name: 'breaks off half way',
			respond: () => {
				const body = new ReadableStream<Uint8Array>({
					pull: (controller) => {
						controller.error(new Error('connection lost'));
					},
					start: (controller) => {
						controller.enqueue(ENCODER.encode('rex'));
					},
				});
				return new HttpResponse(body);
			},
		},
	])('with an archive that $name is a 502', async ({ respond }, { expect }) => {
		await mockRex({
			archives: {
				amd64: AMD64_ARCHIVE,
			},
		});
		server.use(http.get(`${DOWNLOAD_URL}/rex-linux-amd64.tar.gz`, respond));
		const logged = vi.spyOn(console, 'error').mockReturnValue();

		const response = await getCatalog(DSM_7_X86_64);
		expect(response.status).toBe(502);
		expect(logged).toHaveBeenCalledOnce();
	});

	it('with an archive that fails its SHA-256 is a 502', async ({ expect }) => {
		await mockRex({
			archives: {
				amd64: AMD64_ARCHIVE,
			},
			sha256: 'f'.repeat(64),
		});
		const logged = vi.spyOn(console, 'error').mockReturnValue();

		const response = await getCatalog(DSM_7_X86_64);
		expect(response.status).toBe(502);
		expect(logged).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({
				category: 'syno-registry.router',
				error: expect.objectContaining({
					message: expect.stringContaining('SHA-256'),
				}),
				message: 'Catalog build failed',
				package: 'rex',
			}),
		);
	});
});

describe('the Rex icon', () => {
	it('is served where the catalog points', async ({ expect }) => {
		const response = await exports.default.fetch(
			`${createUncachedOrigin()}/rex/icon.png`,
		);
		expect(response.status).toBe(200);
		expect(response.headers.get('Content-Type')).toBe('image/png');

		const bytes = new Uint8Array(await response.arrayBuffer());
		expect(bytes.subarray(1, 4)).toEqual(ENCODER.encode('PNG'));
	});
});
