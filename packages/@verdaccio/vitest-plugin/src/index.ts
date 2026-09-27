import { execFile as execFileCallback } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

import { runServer } from 'verdaccio';
import { test as baseTest } from 'vitest';

const execFile = promisify(execFileCallback);

export interface MockPackage {
	files?: Record<string, string | Uint8Array>;
	manifest?: Record<string, unknown>;
	name: string;
	version: string;
}

export interface MockRegistry {
	addPackage(pkg: MockPackage): Promise<void>;
	close(): Promise<void>;
	url: string;
}

/** Start an isolated, offline Verdaccio registry on an available local port. */
export async function startRegistry(): Promise<MockRegistry> {
	const root = await mkdtemp(`${tmpdir()}/verdaccio-vitest-`);
	const rootUrl = pathToFileURL(`${root}/`);
	const packageRules = { access: '$all', publish: '$all', unpublish: '$all' };
	const config = {
		auth: { htpasswd: { file: fileURLToPath(new URL('htpasswd', rootUrl)) } },
		log: { level: 'fatal', type: 'stdout' },
		packages: { '**': packageRules, '@*/*': packageRules },
		self_path: root,
		storage: fileURLToPath(new URL('storage', rootUrl)),
		uplinks: {},
		web: { enable: false },
	};

	try {
		const server = (await runServer(
			config as Parameters<typeof runServer>[0],
		)) as Server;
		server.listen(0, '127.0.0.1');
		await once(server, 'listening');
		const address = server.address();
		if (!address || typeof address === 'string') {
			throw new Error('Verdaccio did not bind a TCP port');
		}

		const url = `http://127.0.0.1:${address.port}/`;
		return {
			addPackage: async (pkg) => addPackage(root, url, pkg),
			close: async () => closeRegistry(server, root),
			url,
		};
	} catch (error) {
		await rm(root, { force: true, recursive: true });
		throw error;
	}
}

/** Vitest test fixture with one registry per test and automatic cleanup. */
export const test = baseTest.extend<{ registry: MockRegistry }>({
	registry: async ({ task: _task }, use) => {
		const registry = await startRegistry();
		try {
			await use(registry);
		} finally {
			await registry.close();
		}
	},
});

async function addPackage(root: string, url: string, pkg: MockPackage): Promise<void> {
	const packageRoot = await mkdtemp(`${root}/package-`);
	const packageUrl = pathToFileURL(`${packageRoot}/`);
	const rootUrl = pathToFileURL(`${root}/`);
	const manifest = {
		...pkg.manifest,
		name: pkg.name,
		version: pkg.version,
	};
	await writeFile(new URL('package.json', packageUrl), JSON.stringify(manifest));

	for (const [file, content] of Object.entries(pkg.files ?? {})) {
		const destination = new URL(file, packageUrl);
		if (
			!destination.href.startsWith(packageUrl.href) ||
			destination.href === new URL('package.json', packageUrl).href
		) {
			throw new Error(`Invalid package file path: ${file}`);
		}
		await mkdir(new URL('.', destination), { recursive: true });
		await writeFile(destination, content);
	}

	const { stdout } = await execFile(
		'npm',
		['pack', '--ignore-scripts', '--json', `--pack-destination=${root}`],
		{ cwd: packageRoot },
	);
	const packResult = JSON.parse(stdout) as Array<{ filename: string }>;
	const filename = packResult[0]?.filename;
	if (!filename) {
		throw new Error('npm pack did not produce a tarball');
	}

	const tarball = await readFile(new URL(filename, rootUrl));
	const body = {
		_attachments: {
			[filename]: {
				content_type: 'application/octet-stream',
				data: tarball.toString('base64'),
				length: tarball.length,
			},
		},
		_id: pkg.name,
		'dist-tags': { latest: pkg.version },
		name: pkg.name,
		versions: {
			[pkg.version]: {
				...manifest,
				dist: {
					integrity: `sha512-${createHash('sha512').update(tarball).digest('base64')}`,
					shasum: createHash('sha1').update(tarball).digest('hex'),
					tarball: new URL(`${encodeURIComponent(pkg.name)}/-/${filename}`, url)
						.href,
				},
			},
		},
	};
	const response = await fetch(new URL(encodeURIComponent(pkg.name), url), {
		body: JSON.stringify(body),
		headers: { 'content-type': 'application/json' },
		method: 'PUT',
	});
	if (!response.ok) {
		throw new Error(
			`Verdaccio rejected ${pkg.name}@${pkg.version}: ${response.status} ${await response.text()}`,
		);
	}
}

async function closeRegistry(server: Server, root: string): Promise<void> {
	try {
		await new Promise<void>((resolveClose, rejectClose) => {
			server.close((error) => (error ? rejectClose(error) : resolveClose()));
		});
	} finally {
		await rm(root, { force: true, recursive: true });
	}
}
