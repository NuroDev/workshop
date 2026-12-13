import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

import { describe, it } from 'vite-plus/test';

import { coverage } from '#/vite-plus/index.ts';

import rootConfig from '../../../../vite.config.ts';

const REPO_ROOT = new URL('../../../../', import.meta.url);
const DEPENDENCY_FIELDS = [
	'dependencies',
	'devDependencies',
	'optionalDependencies',
	'peerDependencies',
] as const satisfies Array<string>;
const EM_DASH = /\u2014/u;
const MARKDOWN_LINK = /\]\((?<target>[^)\s]+)\)/gu;
const ACTION_USES = /^\s*(?:- )?uses: (?<action>\S+)(?<comment>.*)$/u;
const PINNED_ACTION = /^[^@\s]+@[0-9a-f]{40}$/u;
const VERSION_COMMENT = /^ # v\d+\.\d+\.\d+$/u;
const TODO_COMMENT = /(\/\/|\/\*|^\s*\*|#)\s*TODO\b/u;
const TODO_FORMAT = /TODO\(@[\w-]+\):? /u;
const LINT_PRESET = 'packages/@nurodev/workspace/src/vite-plus/oxlint.ts';
const RULE_OFF = /: \[?'off'/u;
const WRANGLER_CONFIG = /(^|\/)wrangler\.(json|jsonc|toml)$/u;

type Manifest = Partial<
	Record<(typeof DEPENDENCY_FIELDS)[number] | 'scripts', Record<string, string>>
>;

/**
 * Reads a file relative to the repository root.
 *
 * @param path Path relative to the repository root
 * @returns The file contents
 */
function readRepoFile(path: string): string {
	return readFileSync(new URL(path, REPO_ROOT), 'utf8');
}

/**
 * Reads and parses a `package.json` relative to the repository root.
 *
 * @param path Path relative to the repository root
 * @returns The parsed manifest
 */
function readManifest(path: string): Manifest {
	const manifest: unknown = JSON.parse(readRepoFile(path));
	if (!isManifest(manifest)) {
		throw new TypeError(`${path} is not a JSON object`);
	}

	return manifest;
}

function isManifest(value: unknown): value is Manifest {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Runs the `commit-msg` hook on a subject line.
 *
 * @param subject First line of a commit message or a pull request title
 * @returns Whether the hook accepts the subject
 */
function isAcceptedSubject(subject: string): boolean {
	const hook = spawnSync('sh', ['.vite-hooks/commit-msg', '/dev/stdin'], {
		cwd: REPO_ROOT,
		input: `${subject}\n\nBody text.\n`,
	});

	return hook.status === 0;
}

const workingTreeFiles = execFileSync(
	'git',
	['ls-files', '--cached', '--others', '--exclude-standard'],
	{ cwd: REPO_ROOT, encoding: 'utf8' },
)
	.split('\n')
	.filter((file) => file !== '' && existsSync(new URL(file, REPO_ROOT)));

const manifests = workingTreeFiles.filter((file) => file.endsWith('package.json'));
const workspaces = manifests
	.filter((file) => file.includes('/'))
	.map((file) => file.slice(0, file.lastIndexOf('/')));
const workers = workspaces.filter((dir) => dir.startsWith('workers/'));
const testedWorkspaces = workspaces.filter((dir) =>
	workingTreeFiles.some((file) => file.startsWith(`${dir}/__tests__/`)),
);
const coveredWorkspaces = workspaces.filter(
	(dir) => readManifest(`${dir}/package.json`).scripts?.['test:coverage'] !== undefined,
);

describe('dependencies', () => {
	it.for(manifests)('%s takes every version from a catalog', (file, { expect }) => {
		const manifest = readManifest(file);
		const pinned = DEPENDENCY_FIELDS.flatMap((field) =>
			Object.entries(manifest[field] ?? {}),
		).flatMap(([name, spec]) =>
			/^(catalog|workspace):/u.test(spec) ? [] : [`${name}@${spec}`],
		);

		expect(pinned, 'move these versions into a pnpm-workspace.yaml catalog').toEqual(
			[],
		);
	});

	it('keeps supply-chain hardening on', ({ expect }) => {
		const settings = readRepoFile('pnpm-workspace.yaml');
		const releaseAge = /^minimumReleaseAge: (?<minutes>\d+)/mu.exec(settings);

		expect(Number(releaseAge?.groups?.['minutes'])).toBeGreaterThanOrEqual(1440);
		expect(settings).toMatch(/^blockExoticSubdeps: true$/mu);
		expect(settings).toMatch(/^dangerouslyAllowAllBuilds: false$/mu);
		expect(settings).toMatch(/^strictDepBuilds: true$/mu);
	});
});

describe('tests', () => {
	it('live in a `__tests__` folder', ({ expect }) => {
		const misplaced = workingTreeFiles.filter(
			(file) => /\.test\.[cm]?[jt]sx?$/u.test(file) && !file.includes('__tests__/'),
		);

		expect(misplaced).toEqual([]);
	});

	it.for(coveredWorkspaces)(
		'%s holds coverage to the shared thresholds',
		async (dir, { expect }) => {
			const { default: config } = await import(
				new URL(`${dir}/vite.config.ts`, REPO_ROOT).href
			);

			expect(config.test.coverage).toBe(coverage);
		},
	);

	it('measures coverage in CI', ({ expect }) => {
		expect(coveredWorkspaces).not.toEqual([]);
		expect(readRepoFile('.github/workflows/ci.yml')).toContain(
			'run: pnpm -r test:coverage',
		);
	});

	it.for(testedWorkspaces)('%s is a root test project', (dir, { expect }) => {
		expect(rootConfig.test?.projects).toContain(dir);
	});

	it.for(testedWorkspaces)(
		'%s typechecks its tests and defines `task:test`',
		(dir, { expect }) => {
			const config = readRepoFile(`${dir}/vite.config.ts`);

			expect(workingTreeFiles).toContain(`${dir}/__tests__/tsconfig.json`);
			expect(config).toContain('__tests__/tsconfig.json');
			expect(config).toContain("'task:test'");
		},
	);
});

describe('workspaces', () => {
	it.for(workspaces)(
		'%s defines the tasks the root scripts fan out to',
		(dir, { expect }) => {
			const config = readRepoFile(`${dir}/vite.config.ts`);

			expect(config).toContain("'task:build'");
			expect(config).toContain("'task:typecheck'");
		},
	);

	it.for(workers)(
		'%s is configured through `cloudflare.config.ts`',
		(dir, { expect }) => {
			expect(workingTreeFiles).toContain(`${dir}/cloudflare.config.ts`);
		},
	);

	it('dry-runs a deploy of every Worker in CI', ({ expect }) => {
		const matrix = /^\s+worker: \[(?<workers>.*)\]$/mu.exec(
			readRepoFile('.github/workflows/ci.yml'),
		);
		const deployed = matrix?.groups?.['workers']
			?.split(',')
			.map((name) => name.trim());

		expect(deployed?.toSorted()).toEqual(
			workers.map((dir) => dir.replace('workers/', '')).toSorted(),
		);
	});

	it.for(workers)(
		'%s has root build, deploy and preview scripts',
		(dir, { expect }) => {
			const name = dir.replace('workers/', '');

			expect(Object.keys(readManifest('package.json').scripts ?? {})).toEqual(
				expect.arrayContaining([
					`build:${name}`,
					`deploy:${name}`,
					`preview:${name}`,
				]),
			);
		},
	);

	it('has no Wrangler config', ({ expect }) => {
		expect(workingTreeFiles.filter((file) => WRANGLER_CONFIG.test(file))).toEqual([]);
	});
});

describe('workflows', () => {
	it('pins every action to a commit SHA with a version comment', ({ expect }) => {
		const workflows = workingTreeFiles.filter((file) =>
			/^\.github\/workflows\/.+\.ya?ml$/u.test(file),
		);
		const unpinned = workflows.flatMap((file) =>
			readRepoFile(file)
				.split('\n')
				.flatMap((line, index) => {
					const uses = ACTION_USES.exec(line)?.groups;
					if (uses === undefined) {
						return [];
					}
					if (uses['action']?.startsWith('./') === true) {
						return [];
					}

					const pinned =
						PINNED_ACTION.test(uses['action'] ?? '') &&
						VERSION_COMMENT.test(uses['comment'] ?? '');

					return pinned ? [] : [`${file}:${index + 1}`];
				}),
		);

		expect(unpinned, 'pin these as `owner/repo@<40-character sha> # vX.Y.Z`').toEqual(
			[],
		);
	});
});

describe('commit messages', () => {
	it.for([
		'feat: add a lint rule',
		'fix(pds): use the right deploy command',
		'chore(deps): update dependency hono to v5',
		'refactor(workspace)!: rename the task helpers',
		"Merge remote-tracking branch 'origin/main' into phoenix",
	])('accepts "%s"', (subject, { expect }) => {
		expect(isAcceptedSubject(subject)).toBe(true);
	});

	it.for([
		'Minor refactoring',
		'Feat: add a lint rule',
		'feat add a lint rule',
		'feat:add a lint rule',
		'feat(): add a lint rule',
		'feature: add a lint rule',
	])('rejects "%s"', (subject, { expect }) => {
		expect(isAcceptedSubject(subject)).toBe(false);
	});

	it('installs the hook on `pnpm install`', ({ expect }) => {
		expect(readManifest('package.json').scripts?.['prepare']).toBe(
			'vp config --hooks --no-agent',
		);
	});

	it('runs the hook on the pull request title and on each commit in CI', ({
		expect,
	}) => {
		const workflow = readRepoFile('.github/workflows/semantic-prefix.yml');

		expect(workflow).toContain('types: [edited, opened, reopened, synchronize]');
		expect(workflow.match(/sh \.vite-hooks\/commit-msg/gu)).toHaveLength(2);
	});
});

describe('lint preset', () => {
	it('says why it turns each rule off', ({ expect }) => {
		const lines = readRepoFile(LINT_PRESET).split('\n');
		const unexplained = lines.flatMap((line, index) => {
			const isExplained =
				line.includes('//') || lines[index - 1]?.trim().startsWith('//') === true;

			return RULE_OFF.test(line) && !isExplained
				? [`${LINT_PRESET}:${index + 1}`]
				: [];
		});

		expect(unexplained, 'add a comment above the rule that says why').toEqual([]);
	});
});

describe('comments', () => {
	it('attributes every TODO as TODO(@github-username)', ({ expect }) => {
		const sources = workingTreeFiles.filter((file) =>
			/\.(ts|tsx|js|mjs|json|jsonc|ya?ml)$/u.test(file),
		);
		const unattributed = sources.flatMap((file) =>
			readRepoFile(file)
				.split('\n')
				.map((line, index) => ({ line, location: `${file}:${index + 1}` }))
				.filter(({ line }) => TODO_COMMENT.test(line) && !TODO_FORMAT.test(line))
				.map(({ location }) => location),
		);

		expect(unattributed).toEqual([]);
	});
});

describe('prose', () => {
	it('has no em dashes in docs or source', ({ expect }) => {
		const offenders = workingTreeFiles
			.filter((file) => /\.(md|ts|tsx|js|mjs|json|jsonc)$/u.test(file))
			.filter((file) => EM_DASH.test(readRepoFile(file)));

		expect(offenders, 'use a comma or a separate sentence').toEqual([]);
	});

	it('only links to files that exist', ({ expect }) => {
		const broken = workingTreeFiles
			.filter((file) => file.endsWith('.md'))
			.flatMap((file) =>
				[...readRepoFile(file).matchAll(MARKDOWN_LINK)].flatMap((match) => {
					const target = match.groups?.['target']?.split('#')[0] ?? '';
					const isLocal = target !== '' && !/^[a-z]+:/u.test(target);

					return isLocal &&
						!existsSync(new URL(target, new URL(file, REPO_ROOT)))
						? [`${file} -> ${target}`]
						: [];
				}),
			);

		expect(broken).toEqual([]);
	});
});
