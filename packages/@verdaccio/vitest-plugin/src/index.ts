import { execFile as execFileCallback } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

import { runServer } from 'verdaccio';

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
	getDistTags(name: string): Promise<Record<string, string>>;
	listen(): Promise<void>;
	removeDistTag(name: string, tag: string): Promise<void>;
	removePackage(name: string): Promise<void>;
	setDistTag(name: string, tag: string, version: string): Promise<void>;
	url: string;
}

/** Create an offline registry that can be started and stopped in test hooks. */
export function createRegistry(): MockRegistry {
	let running: Awaited<ReturnType<typeof startRegistry>> | undefined;
	let starting: ReturnType<typeof startRegistry> | undefined;

	function getRunning(): Awaited<ReturnType<typeof startRegistry>> {
		if (!running) {
			throw new Error('Registry is not listening');
		}
		return running;
	}

	return {
		addPackage: async (pkg: MockPackage) => getRunning().addPackage(pkg),
		close: async () => {
			if (starting) {
				await starting;
			}
			if (running) {
				const current = running;
				running = undefined;
				await current.close();
			}
		},
		getDistTags: async (name) => getRunning().getDistTags(name),
		listen: async () => {
			if (running || starting) {
				throw new Error('Registry is already listening');
			}
			starting = startRegistry();
			try {
				running = await starting;
			} finally {
				starting = undefined;
			}
		},
		removeDistTag: async (name, tag) => getRunning().removeDistTag(name, tag),
		removePackage: async (name) => getRunning().removePackage(name),
		setDistTag: async (name, tag, version) =>
			getRunning().setDistTag(name, tag, version),
		get url() {
			return getRunning().url;
		},
	};
}

async function startRegistry(): Promise<Omit<MockRegistry, 'listen'>> {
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
			getDistTags: async (name) => {
				const response = await requestRegistry(
					new URL(`-/package/${encodeURIComponent(name)}/dist-tags`, url),
				);
				return (await response.json()) as Record<string, string>;
			},
			removeDistTag: async (name, tag) => {
				await requestRegistry(
					new URL(
						`-/package/${encodeURIComponent(name)}/dist-tags/${encodeURIComponent(tag)}`,
						url,
					),
					{ method: 'DELETE' },
				);
			},
			removePackage: async (name) => {
				const metadata = await requestRegistry(
					new URL(`${encodeURIComponent(name)}?write=true`, url),
				);
				const { _rev } = (await metadata.json()) as { _rev?: string };
				if (!_rev) {
					throw new Error(`Verdaccio did not return a revision for ${name}`);
				}
				await requestRegistry(
					new URL(
						`${encodeURIComponent(name)}/-rev/${encodeURIComponent(_rev)}`,
						url,
					),
					{ method: 'DELETE' },
				);
			},
			setDistTag: async (name, tag, version) => {
				await requestRegistry(
					new URL(
						`-/package/${encodeURIComponent(name)}/dist-tags/${encodeURIComponent(tag)}`,
						url,
					),
					{
						body: JSON.stringify(version),
						headers: { 'content-type': 'application/json' },
						method: 'PUT',
					},
				);
			},
			url,
		};
	} catch (error) {
		await rm(root, { force: true, recursive: true });
		throw error;
	}
}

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
	await requestRegistry(new URL(encodeURIComponent(pkg.name), url), {
		body: JSON.stringify(body),
		headers: { 'content-type': 'application/json' },
		method: 'PUT',
	});
}

async function requestRegistry(url: URL, options?: RequestInit): Promise<Response> {
	const response = await fetch(url, options);
	if (!response.ok) {
		throw new Error(
			`Verdaccio rejected ${options?.method ?? 'GET'} ${url.pathname}: ${response.status} ${await response.text()}`,
		);
	}
	return response;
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
