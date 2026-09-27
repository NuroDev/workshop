import { execFile as execFileCallback } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

import { expect } from 'vitest';

import { test } from '../src/index';

const execFile = promisify(execFileCallback);

test('publishes a package that npm can resolve', async ({ registry }) => {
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

test('publishes a scoped package', async ({ registry }) => {
	await registry.addPackage({ name: '@example/scoped', version: '2.0.0' });
	const { stdout } = await execFile('npm', [
		'view',
		'@example/scoped',
		'version',
		`--registry=${registry.url}`,
	]);
	expect(stdout.trim()).toBe('2.0.0');
});

test('adds another version to an existing package', async ({ registry }) => {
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

test('does not proxy unknown packages to npmjs', async ({ registry }) => {
	const response = await fetch(new URL('not-in-this-registry', registry.url));
	expect(response.status).toBe(404);
});

test('rejects package files outside the temporary package directory', async ({
	registry,
}) => {
	await expect(
		registry.addPackage({
			files: { '../outside.js': 'not allowed' },
			name: 'unsafe-example',
			version: '1.0.0',
		}),
	).rejects.toThrow('Invalid package file path');
});
