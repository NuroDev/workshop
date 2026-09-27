import { execFile as execFileCallback } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

import { afterAll, beforeAll, expect, test } from 'vitest';

import { createRegistry } from '../src/index';

const execFile = promisify(execFileCallback);
const registry = createRegistry();

beforeAll(() => registry.listen());
afterAll(() => registry.close());

test('publishes a package that npm can resolve', async () => {
	await registry.addPackage({
		files: { 'index.js': 'export const answer = 42;\n' },
		name: 'mock-registry-example',
		version: '1.2.3',
	});
	await registry.addPackage({
		manifest: { dependencies: { 'mock-registry-example': '1.2.3' } },
		name: 'mock-registry-parent',
		version: '1.0.0',
	});

	const { stdout } = await execFile('npm', [
		'view',
		'mock-registry-example',
		'version',
		`--registry=${registry.url}`,
	]);
	expect(stdout.trim()).toBe('1.2.3');

	const installRoot = await mkdtemp(`${tmpdir()}/verdaccio-install-`);
	try {
		await execFile('npm', [
			'install',
			'mock-registry-parent@1.0.0',
			'--ignore-scripts',
			'--no-audit',
			'--no-fund',
			'--package-lock=false',
			`--prefix=${installRoot}`,
			`--registry=${registry.url}`,
		]);
		const installed = await readFile(
			new URL(
				'node_modules/mock-registry-example/index.js',
				pathToFileURL(`${installRoot}/`),
			),
			'utf8',
		);
		expect(installed).toBe('export const answer = 42;\n');
	} finally {
		await rm(installRoot, { force: true, recursive: true });
	}
});

test('publishes a scoped package', async () => {
	await registry.addPackage({ name: '@example/scoped', version: '2.0.0' });
	const { stdout } = await execFile('npm', [
		'view',
		'@example/scoped',
		'version',
		`--registry=${registry.url}`,
	]);
	expect(stdout.trim()).toBe('2.0.0');
});

test('adds another version to an existing package', async () => {
	await registry.addPackage({ name: 'versioned-example', version: '1.0.0' });
	await registry.addPackage({ name: 'versioned-example', version: '2.0.0' });
	const { stdout } = await execFile('npm', [
		'view',
		'versioned-example',
		'versions',
		'--json',
		`--registry=${registry.url}`,
	]);
	expect(JSON.parse(stdout)).toEqual(['1.0.0', '2.0.0']);
});

test('sets, reads, and removes dist-tags for a scoped package', async () => {
	const name = '@example/tagged';
	await registry.addPackage({ name, version: '1.0.0' });
	await registry.addPackage({ name, version: '2.0.0' });
	await registry.setDistTag(name, 'stable', '1.0.0');

	expect(await registry.getDistTags(name)).toEqual({
		latest: '2.0.0',
		stable: '1.0.0',
	});
	const { stdout } = await execFile('npm', [
		'view',
		`${name}@stable`,
		'version',
		`--registry=${registry.url}`,
	]);
	expect(stdout.trim()).toBe('1.0.0');

	await registry.removeDistTag(name, 'stable');
	expect(await registry.getDistTags(name)).toEqual({ latest: '2.0.0' });
});

test('removes an entire package', async () => {
	const name = 'removed-example';
	await registry.addPackage({ name, version: '1.0.0' });
	await registry.removePackage(name);

	const response = await fetch(new URL(name, registry.url));
	expect(response.status).toBe(404);
	await expect(registry.getDistTags(name)).rejects.toThrow('404');
});

test('does not proxy unknown packages to npmjs', async () => {
	const response = await fetch(new URL('not-in-this-registry', registry.url));
	expect(response.status).toBe(404);
});

test('rejects package files outside the temporary package directory', async () => {
	await expect(
		registry.addPackage({
			files: { '../outside.js': 'not allowed' },
			name: 'unsafe-example',
			version: '1.0.0',
		}),
	).rejects.toThrow('Invalid package file path');
});

test('requires the registry to be listening before use', async () => {
	const unstarted = createRegistry();
	expect(() => unstarted.url).toThrow('Registry is not listening');
	await expect(
		unstarted.addPackage({ name: 'missing', version: '1.0.0' }),
	).rejects.toThrow('Registry is not listening');
});

test('can stop and restart a registry instance', async () => {
	const instance = createRegistry();
	await instance.listen();
	try {
		expect(instance.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
		await instance.close();
		expect(() => instance.url).toThrow('Registry is not listening');
		await instance.listen();
		expect(instance.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
	} finally {
		await instance.close();
	}
});
