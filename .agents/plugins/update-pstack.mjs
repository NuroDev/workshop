import { execFileSync } from 'node:child_process';
import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempDisposableSync,
	readFileSync,
	readdirSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';

const [, , commit] = process.argv;
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) {
	throw new Error(
		'Usage: node .agents/plugins/update-pstack.mjs <40-character commit>',
	);
}

const manifest = new URL('pstack-skills.json', import.meta.url);
const plugin = new URL('pstack/', import.meta.url);
const repoSkills = new URL('../skills/', import.meta.url);
const owned = existsSync(manifest) ? JSON.parse(readFileSync(manifest, 'utf8')) : [];
const isSkillName = (name) =>
	typeof name === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(name);
if (!Array.isArray(owned) || !owned.every(isSkillName)) {
	throw new Error('Invalid pstack skill ownership manifest');
}

using scratch = mkdtempDisposableSync(`${tmpdir()}/pstack-`);
const archive = `${scratch.path}/upstream.tar.gz`;
execFileSync('curl', [
	'-fsSL',
	'-o',
	archive,
	`https://codeload.github.com/cursor/plugins/tar.gz/${commit}`,
]);
execFileSync('tar', [
	'-xzf',
	archive,
	'-C',
	scratch.path,
	'--strip-components=3',
	`plugins-${commit}/harness/pstack/claude-code`,
]);

const upstream = pathToFileURL(`${scratch.path}/claude-code/`);
const upstreamSkills = new URL('skills/', upstream);
const { name, version } = JSON.parse(
	readFileSync(new URL('plugin.json', upstream), 'utf8'),
);
const incoming = readdirSync(upstreamSkills).sort();
if (
	name !== 'pstack' ||
	!version ||
	!existsSync(new URL('LICENSE', upstream)) ||
	incoming.length === 0 ||
	!incoming.every(isSkillName) ||
	readdirSync(upstreamSkills, { recursive: true, withFileTypes: true }).some(
		(entry) => !entry.isDirectory() && !entry.isFile(),
	)
) {
	throw new Error('Unexpected upstream pstack layout');
}

const existing = existsSync(repoSkills) ? readdirSync(repoSkills) : [];
for (const skill of incoming) {
	if (
		existing.some((entry) => entry.toLowerCase() === skill && !owned.includes(entry))
	) {
		throw new Error(`pstack skill would overwrite a repository skill: ${skill}`);
	}
	readFileSync(new URL(`${skill}/SKILL.md`, upstreamSkills), 'utf8');
}

rmSync(plugin, { force: true, recursive: true });
cpSync(upstream, plugin, { recursive: true });
mkdirSync(repoSkills, { recursive: true });
for (const skill of owned) {
	rmSync(new URL(`${skill}/`, repoSkills), { force: true, recursive: true });
}
for (const skill of incoming) {
	const source = new URL(`${skill}/`, upstreamSkills);
	const destination = new URL(`${skill}/`, repoSkills);
	cpSync(source, destination, { recursive: true });
	const skillFile = new URL('SKILL.md', destination);
	const text = readFileSync(skillFile, 'utf8');
	writeFileSync(
		skillFile,
		text.replace(
			/\]\(\.\.\/\.\.\/(?=docs\/|README\.md\b)/g,
			'](../../plugins/pstack/',
		),
	);
}
writeFileSync(manifest, `${JSON.stringify(incoming, null, '\t')}\n`);
process.stdout.write(
	`pstack ${version} at ${commit}: ${incoming.length} repository skills\n`,
);
