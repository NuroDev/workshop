import { execFileSync } from 'node:child_process';

import cloudflare from '@cloudflare/oxlint-config/vite-plus';
import { format } from 'vite-plus/fmt';
import { describe, it } from 'vite-plus/test';

import { coverage, oxfmt, oxlint } from '#/vite-plus/index.ts';

const PRINT_WIDTH = 90;
const REPO_ROOT = new URL('../../../../', import.meta.url);
const RESOLVED_SEVERITIES = { error: 'deny', off: 'allow', warn: 'warn' };

type Severity = keyof typeof RESOLVED_SEVERITIES;

interface ResolvedConfig {
	rules: Record<string, unknown>;
}

function isResolvedConfig(value: unknown): value is ResolvedConfig {
	return (
		typeof value === 'object' &&
		value !== null &&
		'rules' in value &&
		typeof value.rules === 'object' &&
		value.rules !== null
	);
}

/**
 * Asks Oxlint for the config it resolves at the repository root, which extends the
 * preset.
 *
 * Oxlint prints the `jsx-a11y` plugin as `jsx_a11y`, so its rules are renamed back.
 *
 * @returns The resolved rules, keyed by the name Oxlint gives each rule
 */
function readResolvedRules(): Record<string, unknown> {
	const config: unknown = JSON.parse(
		execFileSync('node_modules/.bin/vp', ['lint', '--print-config'], {
			cwd: REPO_ROOT,
			encoding: 'utf8',
		}),
	);
	if (!isResolvedConfig(config)) {
		throw new TypeError('`vp lint --print-config` did not print a config');
	}

	return Object.fromEntries(
		Object.entries(config.rules).map(([name, setting]) => [
			name.replace(/^jsx_a11y\//u, 'jsx-a11y/'),
			setting,
		]),
	);
}

/**
 * Finds the name Oxlint resolves a preset rule to, such as `typescript/array-type` for
 * `array-type`.
 *
 * @param name Rule name as the preset writes it
 * @param resolvedRules The rules Oxlint resolved
 * @returns The resolved name, or `undefined` when Oxlint resolves no such rule
 */
function findResolvedName(
	name: string,
	resolvedRules: Record<string, unknown>,
): string | undefined {
	if (name in resolvedRules) {
		return name;
	}

	const matches = Object.keys(resolvedRules).filter((resolved) =>
		resolved.endsWith(`/${name}`),
	);

	return matches.length === 1 ? matches[0] : undefined;
}

/**
 * Reads the severity Oxlint resolved for a rule.
 *
 * Oxlint leaves a rule of a JS plugin out of the resolved config when the rule is off, so
 * a missing rule counts as `allow`.
 *
 * @param setting Resolved setting of the rule, a severity or a severity with options
 * @returns The resolved severity
 */
function getResolvedSeverity(setting: unknown): unknown {
	const severity: unknown = Array.isArray(setting) ? setting[0] : setting;
	return severity ?? 'allow';
}

const resolvedRules = readResolvedRules();
const presetRules = Object.entries<Severity | [Severity, ...Array<unknown>]>(
	oxlint.rules,
).map(([name, setting]) => ({
	name,
	resolvedName: findResolvedName(name, resolvedRules),
	severity: Array.isArray(setting) ? setting[0] : setting,
}));

/**
 * Formats source text with the shared `oxfmt` preset.
 *
 * @param fileName File name used to pick the parser, it is never read from disk
 * @param source Source text to format
 * @returns The formatted code and any errors the formatter reported
 */
async function formatWithPreset(
	fileName: string,
	source: string,
): Promise<ReturnType<typeof format>> {
	return format(fileName, source, oxfmt);
}

/**
 * Builds a single-line call statement of an exact width.
 *
 * @param width Number of columns the statement fills
 * @returns The statement, terminated with a newline
 */
function createCallStatement(width: number): string {
	const prefix = `const value = call('${'x'.repeat(40)}', '`;
	const suffix = `');`;
	const fill = 'y'.repeat(width - prefix.length - suffix.length);
	return `${prefix}${fill}${suffix}\n`;
}

describe('oxfmt', () => {
	it('formats TypeScript to the house style', async ({ expect }) => {
		const source = [
			'export function getUser(id: string) {',
			'  const user = {id, name: "Ben", tags: ["a", "b"]}',
			'  return [user].map(u => u.name)',
			'}',
			'',
		].join('\n');

		const result = await formatWithPreset('user.ts', source);

		expect(result.errors).toEqual([]);
		expect(result.code).toBe(
			[
				'export function getUser(id: string) {',
				"\tconst user = { id, name: 'Ben', tags: ['a', 'b'] };",
				'\treturn [user].map((u) => u.name);',
				'}',
				'',
			].join('\n'),
		);
	});

	it('adds trailing commas when a structure breaks across lines', async ({
		expect,
	}) => {
		const source = `export const config = {alpha: "${'a'.repeat(30)}", beta: "${'b'.repeat(30)}", gamma: 1}\n`;
		const result = await formatWithPreset('config.ts', source);

		expect(result.code).toBe(
			[
				'export const config = {',
				`\talpha: '${'a'.repeat(30)}',`,
				`\tbeta: '${'b'.repeat(30)}',`,
				'\tgamma: 1,',
				'};',
				'',
			].join('\n'),
		);
	});

	it('keeps a line that exactly fills the print width', async ({ expect }) => {
		const source = createCallStatement(PRINT_WIDTH);
		expect(source.trimEnd()).toHaveLength(PRINT_WIDTH);

		const result = await formatWithPreset('width.ts', source);
		expect(result.code).toBe(source);
	});

	it('breaks a line that is one column over the print width', async ({ expect }) => {
		const source = createCallStatement(PRINT_WIDTH + 1);
		expect(source.trimEnd()).toHaveLength(PRINT_WIDTH + 1);

		const result = await formatWithPreset('width.ts', source);
		expect(result.code).toBe(
			[
				'const value = call(',
				`\t'${'x'.repeat(40)}',`,
				`\t'${'y'.repeat(24)}',`,
				');',
				'',
			].join('\n'),
		);
	});

	it('sorts imports', async ({ expect }) => {
		const source = "import { z } from 'zod';\nimport { a } from 'a';\n";
		const result = await formatWithPreset('imports.ts', source);

		expect(result.code).toBe("import { a } from 'a';\nimport { z } from 'zod';\n");
	});

	it('normalises CRLF line endings to LF', async ({ expect }) => {
		const result = await formatWithPreset(
			'endings.ts',
			'const a = 1;\r\nconst b = 2;\r\n',
		);

		expect(result.code).toBe('const a = 1;\nconst b = 2;\n');
	});

	it('puts each JSX attribute on its own line with single quotes', async ({
		expect,
	}) => {
		const source = `export const App = () => <a href="/x" className="link" target="_blank">hi</a>\n`;
		const result = await formatWithPreset('app.tsx', source);

		expect(result.code).toBe(
			[
				'export const App = () => (',
				'\t<a',
				"\t\thref='/x'",
				"\t\tclassName='link'",
				"\t\ttarget='_blank'>",
				'\t\thi',
				'\t</a>',
				');',
				'',
			].join('\n'),
		);
	});

	it.for(['clsx', 'cn', 'cva'])(
		'sorts Tailwind classes inside %s()',
		async (helper, { expect }) => {
			const source = `export const A = () => <div className={${helper}('p-4 flex mt-2')} />;\n`;
			const result = await formatWithPreset('classes.tsx', source);

			expect(result.code).toBe(
				`export const A = () => <div className={${helper}('mt-2 flex p-4')} />;\n`,
			);
		},
	);

	it('leaves Tailwind classes alone inside an unlisted helper', async ({ expect }) => {
		const source = `export const A = () => <div className={join('p-4 flex mt-2')} />;\n`;
		const result = await formatWithPreset('classes.tsx', source);

		expect(result.code).toBe(source);
	});

	it('normalises JSDoc comments', async ({ expect }) => {
		const source = [
			'/**',
			' * Gets a user.',
			' * @param id the id',
			' * @returns   the user',
			' */',
			'export function getUser(id: string) {',
			'\treturn id;',
			'}',
			'',
		].join('\n');
		const result = await formatWithPreset('jsdoc.ts', source);

		expect(result.code).toBe(
			[
				'/**',
				' * Gets a user.',
				' *',
				' * @param id The id',
				' * @returns The user',
				' */',
				'export function getUser(id: string) {',
				'\treturn id;',
				'}',
				'',
			].join('\n'),
		);
	});

	it('is idempotent', async ({ expect }) => {
		const source = [
			'import {z} from "zod"',
			'import {a} from "a"',
			'/** @returns the thing */',
			'export const App = () => <a href="/x" className={cn("p-4 flex")} target="_blank">{a(z)}</a>',
			'',
		].join('\n');

		const first = await formatWithPreset('app.tsx', source);
		const second = await formatWithPreset('app.tsx', first.code);

		expect(first.errors).toEqual([]);
		expect(second.code).toBe(first.code);
	});

	it('returns an empty file unchanged', async ({ expect }) => {
		const result = await formatWithPreset('empty.ts', '');
		expect(result).toEqual({ code: '', errors: [] });
	});

	it('reports a syntax error and leaves the source untouched', async ({ expect }) => {
		const source = 'const = ;';
		const result = await formatWithPreset('broken.ts', source);

		expect(result.code).toBe(source);
		expect(result.errors).toHaveLength(1);
		expect(result.errors[0]?.message).toBe('Unexpected token');
	});

	it('reports an unsupported file type and leaves the source untouched', async ({
		expect,
	}) => {
		const result = await formatWithPreset('notes.unknown', 'x');

		expect(result.code).toBe('x');
		expect(result.errors[0]?.message).toBe('Unsupported file type: notes.unknown');
	});

	it.for(['pnpm-lock.yaml', 'skills-lock.json'])(
		'ignores the generated %s',
		(fileName, { expect }) => {
			expect(oxfmt.ignorePatterns).toContain(fileName);
		},
	);
});

describe('oxlint', () => {
	it('uses the Cloudflare environment', ({ expect }) => {
		expect(oxlint.env).toEqual(cloudflare.env);
	});

	it('uses the Cloudflare ignore patterns', ({ expect }) => {
		expect(oxlint.ignorePatterns).toEqual(cloudflare.ignorePatterns);
	});

	it('extends the Cloudflare config', ({ expect }) => {
		expect(oxlint.extends).toEqual([cloudflare]);
	});

	it('warns on functions without an explicit return type', ({ expect }) => {
		expect(oxlint.rules['typescript/explicit-function-return-type']).toEqual([
			'warn',
			{ allowExpressions: true },
		]);
	});

	it('errors on deprecated APIs', ({ expect }) => {
		expect(oxlint.rules['typescript/no-deprecated']).toBe('error');
	});

	it('errors on upstream imports that Vite+ wraps', ({ expect }) => {
		expect(oxlint.jsPlugins).toContainEqual({
			name: 'vite-plus',
			specifier: 'vite-plus/oxlint-plugin',
		});
		expect(oxlint.rules['vite-plus/prefer-vite-plus-imports']).toBe('error');
	});

	it('allows the namespace import of a Worker entrypoint in the cf config', ({
		expect,
	}) => {
		expect(oxlint.overrides).toContainEqual({
			files: ['**/cloudflare.config.ts'],
			rules: { 'import/no-namespace': 'off' },
		});
	});

	it('lints and typechecks with type information', ({ expect }) => {
		expect(oxlint.options).toMatchObject({ typeAware: true, typeCheck: true });
	});

	it('fails the check on warnings', ({ expect }) => {
		expect(oxlint.options.denyWarnings).toBe(true);
	});

	it('does not share its ignore patterns array with the Cloudflare config', ({
		expect,
	}) => {
		expect(oxlint.ignorePatterns).not.toBe(cloudflare.ignorePatterns);
	});

	it.for(presetRules)(
		'resolves $name to the severity the preset sets',
		({ name, resolvedName, severity }, { expect }) => {
			expect(getResolvedSeverity(resolvedRules[resolvedName ?? name])).toBe(
				RESOLVED_SEVERITIES[severity],
			);
		},
	);

	it('sets no rule under two names', ({ expect }) => {
		const names = presetRules.map(({ name, resolvedName }) => resolvedName ?? name);
		const duplicates = names.filter((name, index) => names.indexOf(name) !== index);

		expect(duplicates, 'two keys of the preset set the same rule').toEqual([]);
	});
});

describe('coverage preset', () => {
	it.for(['branches', 'functions', 'lines', 'statements'] as const)(
		'fails a run below 80% of %s',
		(metric, { expect }) => {
			expect(coverage.thresholds[metric]).toBe(80);
		},
	);
});
