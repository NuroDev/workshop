import { env } from 'cloudflare:workers';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { app } from '#/router.ts';
import { REX_COMMIT, REX_RELEASE_URL, useRexRelease } from '#/tests/mocks/rex.ts';
import { server } from '#/tests/mocks/server.ts';

const TAILSCALE_INDEX_URL = 'https://pkgs.tailscale.com/stable/';

/** The origin test requests are issued against. */
const ORIGIN = 'http://localhost';

const ENCODER = new TextEncoder();
const DECODER = new TextDecoder();

/**
 * Stand-ins for Rex's release archives. Their lengths are not multiples of
 * 512, so every package exercises the tar padding after `package.tgz`.
 */
const AMD64_ARCHIVE = ENCODER.encode('rex linux amd64 release archive');
const ARM64_ARCHIVE = ENCODER.encode('rex linux arm64 release archive, a little longer');

const VERSION = '1.0.1-10000011';
const X86_64_LINK = `${ORIGIN}/rex/${REX_COMMIT}/rex-x86_64-${VERSION}.spk`;

interface TarFile {
	data: Uint8Array;
	mode: number;
	mtime: number;
	name: string;
	type: string;
}

function readOctal(block: Uint8Array, offset: number, length: number): number {
	return Number.parseInt(DECODER.decode(block.subarray(offset, offset + length)), 8);
}

function readString(block: Uint8Array, offset: number, length: number): string {
	return DECODER.decode(block.subarray(offset, offset + length)).replace(/\0.*$/s, '');
}

/** Reads a ustar archive, checking every header's checksum on the way. */
function readTar(archive: Uint8Array): Array<TarFile> {
	const files: Array<TarFile> = [];
	let offset = 0;
	while (offset < archive.length) {
		const block = archive.subarray(offset, offset + 512);
		if (block.every((byte) => byte === 0)) break;

		const checksum = block.reduce(
			(sum, byte, index) => sum + (index >= 148 && index < 156 ? 0x20 : byte),
			0,
		);
		expect(readOctal(block, 148, 7)).toBe(checksum);
		expect(readString(block, 257, 6)).toBe('ustar');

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

function parseInfo(info: string): Record<string, string> {
	return Object.fromEntries(
		[...info.matchAll(/^(\w+)="([^"]*)"$/gm)].map(([, key = '', value = '']) => [
			key,
			value,
		]),
	);
}

async function md5(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
	const digest = await crypto.subtle.digest('MD5', bytes);
	return [...new Uint8Array(digest)]
		.map((byte) => byte.toString(16).padStart(2, '0'))
		.join('');
}

async function getCatalog(query: string): Promise<Response> {
	return app.fetch(new Request(`${ORIGIN}/?${query}`), env);
}

/** Vault's own catalog request: a DS with the v1000 platform on DSM 7.4.1. */
const VAULT_QUERY =
	'language=enu&arch=v1000&major=7&minor=4&build=90080&package_update_channel=stable';

async function download(link: string): Promise<Uint8Array<ArrayBuffer>> {
	const response = await app.fetch(new Request(link), env);
	expect(response.status).toBe(200);
	return new Uint8Array(await response.arrayBuffer());
}

describe('rex', () => {
	beforeEach(async () => {
		server.use(http.get(TAILSCALE_INDEX_URL, () => HttpResponse.json({ SPKs: {} })));
		await useRexRelease({
			artifacts: { amd64: AMD64_ARCHIVE, arm64: ARM64_ARCHIVE },
		});
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('serves Rex to an x86_64 platform on DSM 7', async () => {
		const response = await getCatalog(VAULT_QUERY);
		expect(response.status).toBe(200);

		const json = await response.json();
		expect(json).toEqual({
			packages: [
				{
					desc: expect.stringContaining('does not run a Rex server'),
					distributor: 'NuroDev',
					distributor_url: 'https://nuro.dev',
					dname: 'Rex',
					download_count: 0,
					link: X86_64_LINK,
					maintainer: 'Superlogical',
					maintainer_url: 'https://www.superlogical.com/rex',
					md5: expect.stringMatching(/^[0-9a-f]{32}$/),
					package: 'rex',
					price: 0,
					qinst: true,
					qstart: true,
					qupgrade: true,
					recent_download_count: 0,
					size: expect.any(Number),
					thumbnail: [`${ORIGIN}/rex/icon.png`],
					version: VERSION,
				},
			],
		});
	});

	it('serves the same bytes on every download, matching the catalog md5 and size', async () => {
		const catalog = await getCatalog(VAULT_QUERY);
		const json = await catalog.json<{
			packages: Array<{ md5: string; size: number }>;
		}>();
		const [entry] = json.packages;

		const response = await app.fetch(new Request(X86_64_LINK), env);
		expect(response.status).toBe(200);
		expect(response.headers.get('content-length')).toBe(String(entry?.size));
		const first = new Uint8Array(await response.arrayBuffer());
		const second = await download(X86_64_LINK);

		expect(first.length).toBe(entry?.size);
		expect(await md5(first)).toBe(entry?.md5);
		expect(second).toEqual(first);
	});

	it('lays out the package as a DSM 7 SPK around the release archive', async () => {
		const spk = await download(X86_64_LINK);
		expect(spk.length % 10_240).toBe(0);

		const files = readTar(spk);
		expect(
			files.map(({ mode, name, type }) => [name, type, mode.toString(8)]),
		).toEqual([
			['INFO', '0', '644'],
			['PACKAGE_ICON.PNG', '0', '644'],
			['PACKAGE_ICON_256.PNG', '0', '644'],
			['conf/', '5', '755'],
			['conf/privilege', '0', '644'],
			['conf/resource', '0', '644'],
			['scripts/', '5', '755'],
			['scripts/postinst', '0', '755'],
			['scripts/postuninst', '0', '755'],
			['scripts/postupgrade', '0', '755'],
			['scripts/preinst', '0', '755'],
			['scripts/preuninst', '0', '755'],
			['scripts/preupgrade', '0', '755'],
			['scripts/start-stop-status', '0', '755'],
			['package.tgz', '0', '644'],
		]);

		const file = (name: string): Uint8Array =>
			files.find((entry) => entry.name === name)?.data ?? new Uint8Array();
		const text = (name: string): string => DECODER.decode(file(name));

		// The release's own timestamp, so a rebuild never changes the bytes.
		expect(new Set(files.map(({ mtime }) => mtime))).toEqual(
			new Set([1_796_316_604]),
		);

		expect(parseInfo(text('INFO'))).toEqual({
			arch: 'x86_64',
			create_time: '20261203-16:50:04',
			description: expect.stringContaining('rex and rex-open'),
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

		expect(JSON.parse(text('conf/privilege'))).toEqual({
			defaults: { 'run-as': 'package' },
		});
		expect(JSON.parse(text('conf/resource'))).toEqual({
			'usr-local-linker': { bin: ['rex', 'rex-open'] },
		});

		expect(text('scripts/postinst')).toContain(
			'ln -sf rex "${SYNOPKG_PKGDEST}/rex-open"',
		);
		for (const { name } of files.filter((entry) => entry.name.startsWith('scripts/')))
			if (!name.endsWith('/')) expect(text(name)).toMatch(/^#!\/bin\/sh\n/);

		const pngSignature = [0x89, 0x50, 0x4e, 0x47];
		expect([...file('PACKAGE_ICON.PNG').subarray(0, 4)]).toEqual(pngSignature);
		expect([...file('PACKAGE_ICON_256.PNG').subarray(0, 4)]).toEqual(pngSignature);

		expect(file('package.tgz')).toEqual(AMD64_ARCHIVE);
	});

	it('serves the arm64 build to an armv8 platform', async () => {
		await useRexRelease({
			artifacts: { amd64: AMD64_ARCHIVE, arm64: ARM64_ARCHIVE },
			version: '1.2.3',
		});

		const response = await getCatalog('arch=rtd1296&major=7&build=72806');
		const json = await response.json<{
			packages: Array<{ link: string; version: string }>;
		}>();
		expect(json.packages).toHaveLength(1);

		const [entry] = json.packages;
		expect(entry?.version).toBe('1.2.3-10020031');
		expect(entry?.link).toBe(
			`${ORIGIN}/rex/${REX_COMMIT}/rex-armv8-1.2.3-10020031.spk`,
		);

		const files = readTar(await download(entry?.link ?? ''));
		const info = files.find(({ name }) => name === 'INFO');
		expect(parseInfo(DECODER.decode(info?.data))).toHaveProperty('arch', 'armv8');
		expect(files.find(({ name }) => name === 'package.tgz')?.data).toEqual(
			ARM64_ARCHIVE,
		);
	});

	it('serves Rex next to Tailscale', async () => {
		server.use(
			http.get(TAILSCALE_INDEX_URL, () =>
				HttpResponse.json({
					SPKs: {
						dsm7: { x86_64: 'tailscale-x86_64-1.106.6-700106006-dsm7.spk' },
					},
				}),
			),
			http.get(`${TAILSCALE_INDEX_URL}:filename`, () => new HttpResponse('hello')),
		);

		const response = await getCatalog(VAULT_QUERY);
		const json = await response.json<{ packages: Array<{ package: string }> }>();
		expect(json.packages.map((entry) => entry.package)).toEqual(['Tailscale', 'rex']);
	});

	it('serves nothing to a platform Rex does not build for, or to DSM 6', async () => {
		for (const query of [
			'arch=armada38x&major=7&build=72806',
			'arch=evansport&major=7&build=72806',
			'arch=qoriq&major=7&build=72806',
			'arch=v1000&major=6&build=25556',
		]) {
			const response = await getCatalog(query);
			expect(response.status).toBe(200);
			expect(await response.json()).toEqual({ packages: [] });
		}
	});

	it('answers 502 when the artifact fails its SHA-256 check', async () => {
		await useRexRelease({
			artifacts: { amd64: AMD64_ARCHIVE },
			sha256: 'f'.repeat(64),
		});
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

		const response = await getCatalog(VAULT_QUERY);
		expect(response.status).toBe(502);
		expect(errorSpy).toHaveBeenCalledExactlyOnceWith(
			'[syno-registry] Catalog build failed',
			{
				error: 'Rex artifact failed its SHA-256 check: rex-linux-amd64.tar.gz',
				platform: 'v1000',
			},
		);
	});

	it('answers 502 when the release cannot be read', async () => {
		server.use(
			http.get(REX_RELEASE_URL, () => new HttpResponse(null, { status: 503 })),
		);
		vi.spyOn(console, 'error').mockImplementation(() => {});

		const catalog = await getCatalog(VAULT_QUERY);
		expect(catalog.status).toBe(502);

		const spk = await app.fetch(new Request(X86_64_LINK), env);
		expect(spk.status).toBe(502);
	});

	it('answers 502 for a stable version DSM cannot represent', async () => {
		await useRexRelease({
			artifacts: { amd64: AMD64_ARCHIVE },
			version: '1.1.0-rc.1',
		});
		vi.spyOn(console, 'error').mockImplementation(() => {});

		const response = await getCatalog(VAULT_QUERY);
		expect(response.status).toBe(502);
	});

	it('answers 404 for a link that is not the current release', async () => {
		await useRexRelease({
			artifacts: { amd64: AMD64_ARCHIVE },
			commit: 'a'.repeat(40),
			version: '1.0.2',
		});

		for (const link of [
			X86_64_LINK,
			`${ORIGIN}/rex/${'a'.repeat(40)}/rex-x86_64-${VERSION}.spk`,
			`${ORIGIN}/rex/${'a'.repeat(40)}/rex-armv8-1.0.2-10000021.spk`,
			`${ORIGIN}/rex/${'a'.repeat(40)}/rex-i686-1.0.2-10000021.spk`,
		]) {
			const response = await app.fetch(new Request(link), env);
			expect(response.status, link).toBe(404);
		}

		const current = await app.fetch(
			new Request(`${ORIGIN}/rex/${'a'.repeat(40)}/rex-x86_64-1.0.2-10000021.spk`),
			env,
		);
		expect(current.status).toBe(200);
	});

	it('serves the icon the catalog points at', async () => {
		const response = await app.fetch(new Request(`${ORIGIN}/rex/icon.png`), env);
		expect(response.status).toBe(200);
		expect(response.headers.get('content-type')).toBe('image/png');

		const bytes = new Uint8Array(await response.arrayBuffer());
		expect([...bytes.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
	});
});
